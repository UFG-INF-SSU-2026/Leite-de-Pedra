---
title: "Relatório da entrega final — Leite de Pedra"
---

# Relatório da entrega final — Leite de Pedra

**Balanceamento de filas de entrada com decisão na catraca por reconhecimento facial**

| | |
|---|---|
| Disciplina | INF0306 — Software para Computação Ubíqua (2026.2) |
| Professor | Prof. Dr. Otávio Calaça Xavier |
| Grupo | Caio Castro Miranda (202302600), Jaime da Cruz Silva Júnior (202302611), João Pedro de Brito Tomé (202302612), João Victor Braga Queiroz (201810114) |
| Versão entregue | tag `v1.0-final` do repositório |
| Repositório | https://github.com/UFG-INF-SSU-2026/Leite-de-Pedra |

Este relatório organiza a entrega final do projeto. Ele não substitui o artigo técnico (`entregas/Marco4/artigo.pdf`), que analisa o problema, a solução e a avaliação. Aqui ficam o que foi entregue, onde cada item está, como o feedback foi atendido, o que foi verificado e o que continua pendente.

## 1. O sistema em uma página

Em todo evento com ingresso, a chegada se concentra nos minutos antes do início. O público escolhe a catraca pelo tamanho aparente da fila, mas as catracas não atendem no mesmo ritmo, e a fila que parece menor pode ser a mais lenta. O problema não é a capacidade instalada, e sim a distribuição do público entre os acessos.

O sistema trata a espera estimada de cada fila como contexto e a sinaliza num semáforo: verde é siga, amarelo é atenção, vermelho é procure outro acesso. A pessoa não configura nada; olha a cor e segue, ou vê a fila recomendada na tela do próprio ingresso. Na catraca, o rosto substitui o gesto de mostrar o código. O sistema só recomenda e nunca trava a catraca.

- **Produtores:** ESP32 simulado no Wokwi com dois HC-SR04 por fila (entrada e saída), e a catraca, pelo aplicativo do validador.
- **Decisor:** o processador, autoridade única. Calcula ocupação, vazão e espera, aplica histerese, escolhe o destino recomendado e decide a validade do ingresso.
- **Respostas:** semáforo no ESP32 com LCD e LEDs, fila recomendada no app do cliente e resultado na tela da catraca.
- **Infraestrutura:** Mosquitto com MQTT sobre TLS e ACL por papel, TimescaleDB com TLS e um papel por componente, backend HTTPS com JWT, Amazon Rekognition, painel de administração em React.

**Hospedagem na AWS.** Além da execução local documentada no `README.md`, o projeto completo foi implantado e está hospedado na AWS, com diversas outras funcionalidades já implementadas além das mostradas no vídeo. Pelo tempo limitado da apresentação, nem tudo pôde ser demonstrado; o grupo fica à disposição para apresentar o ambiente completo.

## 2. Artefatos da entrega final

| Artefato | Onde está |
|---|---|
| Código de todos os componentes | raiz do repositório (`produtor/`, `processador/`, `backend/`, `observabilidade/`, `admin/`, `mobile/`, `banco/`, `broker/`) |
| APK Android | link do build EAS no `README.md` (o arquivo de 115 MB não cabe no Git) |
| Instalação, configuração e execução | `README.md` e `mobile/README.md` |
| Diagrama e contratos | `docs/diagrama.html`, `docs/ARQUITETURA.md` e seção *Payloads* do `README.md` |
| Testes, comandos e evidências | `entregas/Marco4/testes.md` e `entregas/Marco4/evidencias/` |
| Artigo técnico | `entregas/Marco4/artigo.pdf` (fonte em `artigo.docx`) |
| Registro de atendimento ao feedback | `entregas/Final/feedback.md` |
| Apresentação final (slides) | `entregas/Final/apresentacao.pdf` e `apresentacao.pptx` |
| Vídeo da apresentação final | link publicado no fórum da disciplina e no `README.md` |
| Limitações | `entregas/Marco4/limitacoes.md` |
| Contribuições individuais | `entregas/Marco4/contribuicoes.md` |
| Declaração de uso de IA | `entregas/Marco4/uso-de-ia.md` |

## 3. Itens obrigatórios e onde são atendidos

| Item das orientações | Como o projeto atende |
|---|---|
| Aplicativo móvel | App Expo (TypeScript) para Android, com papéis de cliente e validador. Usa a câmera do celular para cadastrar o rosto e, na catraca, ler o QR e o rosto. Trata carregamento, falta de conexão e resultado da operação. Fala HTTPS com o backend, confiando na CA do projeto. |
| Persistência de dados | TimescaleDB: movimentos e estados em hypertables, agregados por minuto, ingressos, usuários, auditoria e caixa de saída. O saldo das filas sobrevive ao reinício do processador. |
| Testes automatizados | 119 testes (`python -m unittest discover -s tests`), cobrindo contrato, persistência, regras do ingresso, autorização, segurança e falha do processador. Fora da suíte: teste de ACL do broker e ensaio ponta a ponta com os dois simuladores e a AWS. |
| Documentação de implantação | `README.md` com dependências, ordem de subida, credenciais de teste, Docker e execução sem Docker; `mobile/README.md` para o app. |
| Relatório técnico | Artigo ABNT de 13 páginas em `entregas/Marco4/artigo.pdf`, com todas as seções pedidas. |
| Fluxo e contexto | Dois produtores, um decisor e três respostas. A mudança de contexto é a troca de semáforo e de fila recomendada quando a espera passa dos limiares de 15 s e 30 s. |
| Arquitetura e segurança | TLS no MQTT, no banco e no HTTPS; usuário por serviço; ACL por papel; JWT de 8 h; senha em scrypt; limite de tentativas de login; segredos fora do Git; nenhuma credencial administrativa no app. |
| Falhas e limites | Falha escolhida: processador fora do ar. A catraca recebe HTTP 504 em 10 s, o ingresso não é gasto e, na volta do processador, a nova leitura é aceita. Limitações declaradas em `limitacoes.md`. |

## 4. Atendimento ao feedback

O feedback do professor foi atendido do Marco 3 (entrega de 16/10/2026) para o Marco 4 (26/11/2026). O registro completo, no formato apontamento → alteração → evidência → situação, está em `entregas/Final/feedback.md`.

| Apontamento | Antes (Marco 3) | Depois (Marco 4) | Situação |
|---|---|---|---|
| Aplicativo móvel | Página web que simulava a câmera | App Android (APK) com câmera real e HTTPS | Atendido |
| Persistência | SQLite local | TimescaleDB com TLS e papéis por componente | Atendido |
| Testes | 4 testes | 119 testes e ponta a ponta com os simuladores | Atendido |
| Falha e recuperação | Sem caso de falha da catraca | Decisor fora: 504 sem gastar o ingresso | Atendido |
| Segurança | TLS e ACL no broker | JWT, scrypt, limite de login e auditoria | Atendido |
| Painel | Observador no terminal | Painel de administração em React | Atendido |
| Contrato das mensagens | Sem envelope comum | Envelope único e caixa de saída transacional | Atendido |
| Documentação | README do Marco 3 | Roteiro único, testes, limitações e artigo | Atendido |

## 5. Verificação

| Verificação | Evidência |
|---|---|
| Suíte automatizada | 119 testes aprovados em 26/11/2026 (`entregas/Marco4/evidencias/unittest-2026-11-26.txt`) |
| ACL do broker | executada em 25 e 26/11/2026 (`evidencias/acl-*.txt`) |
| Ponta a ponta com os dois simuladores e a AWS | dez passos aprovados em 26/11/2026 (`evidencias/e2e-2026-11-26-execucao2.txt`) |
| Fluxo com o app, persistência, segurança e falha | demonstração ao vivo no vídeo da apresentação final, gravado sem cortes |
| Ambiente completo hospedado na AWS | disponível para exploração mediante contato com o grupo |

O vídeo mostra, nesta ordem: o problema e a proposta; a arquitetura; o fluxo no aplicativo instalado no celular (aceite e reuso recusado); a mudança de contexto no painel e no simulador; o reinício do processador com a ocupação preservada; a rejeição de identidade inválida e de operação sem permissão; o 504 com o processador parado e a recuperação; e a suíte de testes executada.

## 6. Limitações e pendências

- Os sensores são simulados no Wokwi; não houve ensaio com público real.
- Não foram medidos latência sob carga, consumo de energia nem taxa de falso aceite do reconhecimento.
- O APK não é exercitado por teste automatizado; a verificação é a demonstração no vídeo.
- A assinatura do estado em QoS 0 e o keepalive de 60 s entraram depois do último ensaio ponta a ponta registrado.
- A persistência foi testada recriando a conexão com o banco; o reinício do contêiner aparece no vídeo, não na suíte.

O detalhamento está em `entregas/Marco4/limitacoes.md` e `entregas/Marco4/pendencias.md`.

## 7. Melhorias futuras

- Sensores físicos e um ensaio com público real.
- Medição de latência, carga e consumo de energia.
- Teste automatizado do APK instalado.
- Medição de falso aceite do reconhecimento com rostos reais.
- Levar a mesma regra a mais cenários de fila, como mais acessos, filas prioritárias e a saída do evento. A decisão não depende do número de filas.

## 8. Contribuições

| Integrante | Frente principal |
|---|---|
| João Victor Braga Queiroz | Formulação do problema e decisões de projeto; Marco 2; documentação e redação do artigo |
| João Pedro de Brito Tomé | Arquitetura de ponta a ponta: contrato, banco, processador, backend, painel e aplicativo |
| Caio Castro Miranda | Regra de espera, histerese e desvio; teste de apresentação; organização da documentação |
| Jaime da Cruz Silva Júnior | Testes, segurança e confiabilidade; ensaio ponta a ponta |

Detalhes e commits em `entregas/Marco4/contribuicoes.md`.

## 9. Uso de inteligência artificial

Ferramentas de IA foram usadas como apoio na redação e revisão de textos, na organização da apresentação e na geração de trechos de código, sempre revisados e testados pelo grupo. O registro está em `entregas/Marco4/uso-de-ia.md`. A concepção, as decisões de projeto, a execução dos testes e a interpretação dos resultados são de responsabilidade do grupo.
