"""python3 -m observabilidade: assina o broker e serve a API interna (app.py)."""

import os

import uvicorn

from mqtt_config import conectar, desconectar

from . import recusas_broker
from .app import app, cliente_mqtt

# Sem OBSERVABILIDADE_CERT: HTTP, aceitável só porque não sai da máquina nem da
# rede do compose. Em máquinas separadas (infra/), HTTPS com o certificado da instância.
CERTIFICADO = os.getenv("OBSERVABILIDADE_CERT")
conectar(cliente_mqtt, "observador", assincrono=True)
cliente_mqtt.loop_start()
recusas_broker.iniciar()
try:
    uvicorn.run(app, host=os.getenv("OBSERVABILIDADE_HOST", "127.0.0.1"),
                port=int(os.getenv("OBSERVABILIDADE_PORTA", "8090")),
                ssl_certfile=CERTIFICADO, ssl_keyfile=os.getenv("OBSERVABILIDADE_KEY"),
                access_log=False, server_header=False)  # o painel consulta a cada 2 s
finally:
    desconectar(cliente_mqtt, "observador")
    cliente_mqtt.loop_stop()
