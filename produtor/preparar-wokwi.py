"""Gera o cabeçalho local dos dois ESP32 com a CA, senhas distintas e o broker.

Uso: preparar-wokwi.py [broker]   (padrão: host.wokwi.internal, o broker local;
na AWS, o endereço de `terraform -chdir=infra output broker`, sem a porta)
"""

import json
import sys
from pathlib import Path


raiz = Path(__file__).resolve().parent.parent
segredos = raiz / ".local" / "mqtt"
broker = sys.argv[1] if len(sys.argv) > 1 else "host.wokwi.internal"
ca = (segredos / "ca.crt").read_text(encoding="ascii")
for papel, nome in (("produtor", "segredos.h"),
                    ("consumidor", "segredos_consumidor.h")):
    senha = (segredos / f"{papel}.password").read_text(encoding="ascii").strip()
    if not senha:
        raise RuntimeError(f"Senha MQTT vazia para {papel}")
    destino = raiz / "produtor" / "include" / nome
    destino.parent.mkdir(parents=True, exist_ok=True)
    destino.write_text(
        "#pragma once\n"
        "// Arquivo local gerado; não versionar.\n"
        f"static const char MQTT_BROKER[] = {json.dumps(broker)};\n"
        f"static const char MQTT_SENHA[] = {json.dumps(senha)};\n"
        f"static const char MQTT_CA[] = R\"CERT({ca})CERT\";\n",
        encoding="utf-8",
    )
    destino.chmod(0o600)
    print(f"Credencial de {papel} preparada em {destino} (broker {broker})")
