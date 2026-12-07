"""Backend do app: cadastro com rosto, login, compra e leitura na catraca por validador."""

import json
import time
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient

from apoio_backend import carregar_backend, foto, rekognition, s3
from apoio_banco import cadastrar, motor_teste
from estado_filas import EstadoFilas
from modelos import Ingresso, Usuario
from mqtt_config import evento, ler_evento
from senhas import gerar_hash_senha


class BackendTest(unittest.TestCase):
    def test_fluxo_do_app(self):
        motor = motor_teste()
        app_modulo = carregar_backend()
        rekognition.rostos.clear()
        s3.limpar()

        with TestClient(app_modulo.app) as api:
            cadastro = {"login": "ana", "senha": "senha-da-ana", "nome": "Ana", "foto": foto("ana")}
            self.assertEqual(api.post("/usuarios", json=cadastro).status_code, 201)
            self.assertEqual(api.post("/usuarios", json=cadastro).status_code, 409)  # login repetido
            self.assertEqual(api.post("/usuarios", json={**cadastro, "login": "ana2"}).status_code,
                             409)  # mesmo rosto em outra conta
            self.assertEqual(api.post("/usuarios", json={**cadastro, "login": "ana3",
                                                          "foto": "não é base64" * 20}).status_code, 422)

            self.assertEqual(api.post("/sessoes", json={"login": "ana", "senha": "errada"}).status_code, 401)
            sessao = api.post("/sessoes", json={"login": "ana", "senha": "senha-da-ana"}).json()
            self.assertEqual(sessao["papel"], "cliente")
            ana = {"Authorization": f"Bearer {sessao['token']}"}

            ingresso = api.post("/ingressos", headers=ana).json()["ingressoId"]
            meus = api.get("/ingressos", headers=ana).json()
            self.assertEqual([(i["ingressoId"], i["usadoEm"]) for i in meus], [(ingresso, None)])

            leitura = {"ingressoId": ingresso, "filaId": "fila-a", "foto": foto("ana")}
            self.assertEqual(api.post("/leituras", json=leitura).status_code, 401)
            self.assertEqual(api.post("/leituras", json=leitura, headers=ana).status_code, 403)

            # Validador só existe pelo banco: o backend não consegue criar um.
            cadastrar(motor, Usuario(usuario_id="validador-1", login="vera", nome="Vera",
                                     senha_hash=gerar_hash_senha("senha-da-vera"), face_id="f-vera",
                                     papel="validador"))
            vera = {"Authorization": "Bearer " + api.post(
                "/sessoes", json={"login": "vera", "senha": "senha-da-vera"}).json()["token"]}

            publicadas = []
            decisao = {"resultado": "aceito"}

            def processador_falso(topico, conteudo, qos):
                publicadas.append((topico, json.loads(conteudo)))
                app_modulo.receber_resultado(evento(
                    "resultado", "processador", {"filaId": "fila-a", **decisao},
                    correlation_id=publicadas[-1][1]["correlation_id"]))

            with patch.object(app_modulo.cliente_mqtt, "is_connected", return_value=True), \
                 patch.object(app_modulo.cliente_mqtt, "publish", side_effect=processador_falso):
                resposta = api.post("/leituras", json=leitura, headers=vera)
            self.assertEqual(resposta.status_code, 200)
            self.assertEqual((resposta.json()["resultado"], resposta.json()["ingressoId"]),
                             ("aceito", ingresso))
            self.assertEqual(resposta.json()["pessoa"], {"nome": "Ana", "login": "ana"})
            topico, enviada = publicadas[0]
            self.assertEqual(topico, "fila/fila-a/leitura")
            self.assertEqual(ler_evento(topico, json.dumps(enviada)), enviada)
            self.assertNotEqual(enviada["event_id"], enviada["correlation_id"])
            self.assertEqual(resposta.json()["eventId"], enviada["event_id"])
            dados = enviada["payload"]
            ana_id = api.get("/eu", headers=ana).json()["usuarioId"]
            self.assertEqual((enviada["source"], dados["validadorId"], dados["ingressoId"], dados["fotoRef"],
                              dados["reconhecimento"], dados["usuarioReconhecido"]),
                             ("backend", "validador-1", ingresso, s3.chaves[0], "reconhecido", ana_id))

            # Aceita, a foto sai do bucket na hora.
            self.assertEqual(s3.apagadas, [s3.chaves[0]])

            # Rosto fora da coleção e falha da AWS também viram leitura: quem decide é o processador.
            decisao["resultado"] = "recusado"
            with patch.object(app_modulo.cliente_mqtt, "is_connected", return_value=True), \
                 patch.object(app_modulo.cliente_mqtt, "publish", side_effect=processador_falso):
                api.post("/leituras", json={**leitura, "foto": foto("desconhecido")}, headers=vera)
                with patch.object(rekognition, "search_faces_by_image", side_effect=RuntimeError("AWS fora")):
                    api.post("/leituras", json=leitura, headers=vera)
            self.assertEqual([(p["payload"]["reconhecimento"], "usuarioReconhecido" in p["payload"])
                              for _, p in publicadas[1:]],
                             [("nao-reconhecido", False), ("falha", False)])
            self.assertTrue(s3.chaves[0].startswith("leituras/"))
            # Recusadas ficam no bucket para o admin revisar.
            self.assertEqual((len(s3.chaves), s3.apagadas), (3, [s3.chaves[0]]))
            self.assertEqual(api.get("/eu", headers=ana).json()["papel"], "cliente")

            # Processador fora do ar: o backend responde 504 e grava indeterminado. Quando o
            # processador volta, encontra essa decisão e não gasta o ingresso.
            estado = EstadoFilas(motor)
            atrasadas = []

            def decidir(leitura_publicada):
                dados = leitura_publicada["payload"]
                return estado.registrar_resultado(
                    leitura_publicada["event_id"], dados["filaId"], int(time.time() * 1000), dados["ingressoId"],
                    "aceito", None, dados["usuarioReconhecido"], dados["validadorId"])[:2]

            with patch.object(app_modulo.cliente_mqtt, "is_connected", return_value=True), \
                 patch.object(app_modulo, "ESPERA_RESULTADO_SEGUNDOS", 0.05), \
                 patch.object(app_modulo.cliente_mqtt, "publish",
                              side_effect=lambda _t, conteudo, qos: atrasadas.append(json.loads(conteudo))):
                self.assertEqual(api.post("/leituras", json=leitura, headers=vera).status_code, 504)
            self.assertEqual(decidir(atrasadas[0]), ("indeterminado", "sem-resposta-processador"))
            with estado.sessao() as s:
                self.assertIsNone(s.get(Ingresso, ingresso).usado_em)

            # Nova tentativa; o processador decide no limite da espera, sem a resposta chegar
            # a tempo: o backend encontra a decisão gravada e a devolve em vez do 504.
            with patch.object(app_modulo.cliente_mqtt, "is_connected", return_value=True), \
                 patch.object(app_modulo, "ESPERA_RESULTADO_SEGUNDOS", 0.05), \
                 patch.object(app_modulo.cliente_mqtt, "publish",
                              side_effect=lambda _t, conteudo, qos: decidir(json.loads(conteudo))):
                resposta = api.post("/leituras", json=leitura, headers=vera)
            self.assertEqual((resposta.status_code, resposta.json()["resultado"]), (200, "aceito"))
            self.assertEqual(resposta.json()["pessoa"], {"nome": "Ana", "login": "ana"})
        motor.dispose()

    def test_fila_recomendada_para_quem_chega(self):
        motor = motor_teste()
        app_modulo = carregar_backend()
        cadastrar(motor, Usuario(usuario_id="u-ana", login="ana", nome="Ana", face_id="f-ana",
                                 senha_hash=gerar_hash_senha("senha-da-ana")))

        def fila(fila_id, semaforo, espera, ativo=True):
            return {"filaId": fila_id, "enlaceAtivo": ativo,
                    "estado": {"semaforo": semaforo, "ocupacao": 3, "tempoEsperaEstimado": espera}}

        with TestClient(app_modulo.app) as api:
            self.assertEqual(api.get("/filas").status_code, 401)
            ana = {"Authorization": "Bearer " + api.post(
                "/sessoes", json={"login": "ana", "senha": "senha-da-ana"}).json()["token"]}
            casos = (
                ([fila("fila-a", "bloqueada", None), fila("fila-b", "atencao", 20)], "fila-b"),
                ([fila("fila-a", "livre", None), fila("fila-b", "livre", 9)], "fila-b"),
                ([fila("fila-a", "livre", 3), fila("fila-b", "livre", 0, ativo=False)], "fila-a"),
                ([], None),
            )
            for filas, esperada in casos:
                with patch.object(app_modulo.admin, "da_observabilidade", return_value={"filas": filas}):
                    resposta = api.get("/filas", headers=ana).json()
                self.assertEqual(resposta["recomendada"], esperada)
                self.assertEqual(len(resposta["filas"]), sum(f["enlaceAtivo"] for f in filas))
        motor.dispose()

    def test_botao_entrar_na_fila(self):
        motor = motor_teste()
        app_modulo = carregar_backend()
        cadastrar(motor, Usuario(usuario_id="u-ana", login="ana", nome="Ana", face_id="f-ana",
                                 senha_hash=gerar_hash_senha("senha-da-ana")))
        cadastrar(motor, Usuario(usuario_id="u-bia", login="bia", nome="Bia", face_id="f-bia",
                                 senha_hash=gerar_hash_senha("senha-da-bia")))
        ao_vivo = {"filas": [{"filaId": "fila-a", "enlaceAtivo": True,
                              "estado": {"semaforo": "livre", "ocupacao": 0, "tempoEsperaEstimado": 0}}]}
        publicadas = []

        def publicar(topico, conteudo, qos):
            publicadas.append((topico, json.loads(conteudo)))
            # Faz o papel do processador: grava a chegada como ele gravaria.
            EstadoFilas(motor).aplicar("fila-a", ler_evento(topico, conteudo))

        with TestClient(app_modulo.app) as api, \
             patch.object(app_modulo.admin, "da_observabilidade", return_value=ao_vivo), \
             patch.object(app_modulo.cliente_mqtt, "is_connected", return_value=True), \
             patch.object(app_modulo.cliente_mqtt, "publish", side_effect=publicar):
            def entrar(login, senha):
                return {"Authorization": "Bearer " + api.post(
                    "/sessoes", json={"login": login, "senha": senha}).json()["token"]}
            ana, bia = entrar("ana", "senha-da-ana"), entrar("bia", "senha-da-bia")
            ingresso = api.post("/ingressos", headers=ana).json()["ingressoId"]
            caminho = f"/ingressos/{ingresso}/fila"

            self.assertEqual(api.post(caminho, json={"filaId": "fila-a"}, headers=bia).status_code, 404)
            self.assertEqual(api.post(caminho, json={"filaId": "fila-z"}, headers=ana).status_code, 409)
            self.assertEqual(api.post(caminho, json={"filaId": "fila-a"}, headers=ana).status_code, 200)
            self.assertEqual(api.post(caminho, json={"filaId": "fila-a"}, headers=ana).status_code, 409)

        self.assertEqual(len(publicadas), 1)
        topico, chegada = publicadas[0]
        self.assertEqual(topico, "fila/fila-a/contagem")
        self.assertEqual((chegada["event_id"], chegada["source"]), (f"app-{ingresso}", "backend"))
        self.assertEqual(EstadoFilas(motor).ocupacao("fila-a"), 1)
        motor.dispose()


if __name__ == "__main__":
    unittest.main()
