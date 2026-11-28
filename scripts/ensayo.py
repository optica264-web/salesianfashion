#!/usr/bin/env python3
"""Arranca un ensayo desechable. Solo contiene datos sintéticos."""
import argparse
import base64
import functools
import http.server
import ipaddress
import json
import math
import os
from pathlib import Path
import shutil
import socket
import struct
import subprocess
import tempfile
import time
import urllib.request
import wave

PROYECTO = "demo-salesian-gala"
AUTH, FS, WEB = 19092, 18082, 8000
CLAVE = "Gala-Demo-2026!"
RAIZ = Path(__file__).resolve().parents[1]
REDES = tuple(map(ipaddress.ip_network, ("10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16")))
OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))
JPEG = "/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAsICAoIBwsKCQoNDAsNERwSEQ8PESIZGhQcKSQrKigkJyctMkA3LTA9MCcnOEw5PUNFSElIKzZPVU5GVEBHSEX/2wBDAQwNDREPESESEiFFLicuRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUVFRUX/wAARCAA8ADADASIAAhEBAxEB/8QAGgAAAgMBAQAAAAAAAAAAAAAAAAYDBQcEAv/EADAQAAEDAwIDBQgDAQAAAAAAAAEAAgMEBRESIQYxUTVBYYGyExQWVHOCkaEHo9Hw/8QAGAEBAQEBAQAAAAAAAAAAAAAABQQDBgL/xAAkEQACAgIABgIDAAAAAAAAAAABAgADBBESFCExQVEF0RMVof/aAAwDAQACEQMRAD8AREIXbabZLdrhHSxHTq3c/BIY0cyf+5kKlmCgk9pKASdCcSFrNts1DaWYpIA1+MOkdu93LmfLkNvBS11tpLlEI6yBkrRyJ2LeXIjcchyRp+SXi1w9Jbyba79ZkKFa8QWV1kr/AGQcXwSDVE8ju6HuyPDqOWcKqSKOHUMvYyNlKnRgnL+P2NL695aNbRGA7G4B1ZH6H4SarKw3U2e5sqS0ujILJGtxktPTPiAfJZZNZsqZV7z3SwSwEzVkKGkrKeugE1LMyWM97TnG2cHod+RXuaaKniMs8jI4283vcAB5lc1og68xnY1uLPHjGm0U7y0a2zgB2NwC12R+h+EgK84ovbbzXt9hn3aAFrCRjUTzd1GcDbw7sqjXR4lbV1AN3hGQ4ewkQTHa+H6Wut0VRLJMHvzkNIxsSOnglxPHD3YlP93qKzzrGrrBU66/c0xEV3IYeJFBw9DSvL6arrIXkYLo5A0kdNgvVRYY6vT7zW1s2nOn2kurGemQrVCH5m3e+KJfgr1rUXqvhqjgo55mSTl0cbnAFwxkDPRKy0G5dmVf0X+krPktgWvYpLncOy0VGHCNQTxw92JT/d6ikdd1Pea6lgbDBPpjbnA0NON894WuXQ1yBV9zPHtFTcTR8Qkj4hufzP8AW3/EfENz+Z/rb/iN/W2+x/fqXc7X6Mbrl2ZV/Rf6Ss+VhJfbhNE+OSoyx7S1w0N3B8lXpDEx2oUhvMjybltIKz//2Q=="


def peticion(url, datos=None, metodo=None, token=None):
    encabezados = {"Content-Type": "application/json"}
    if token:
        encabezados["Authorization"] = f"Bearer {token}"
    cuerpo = None if datos is None else json.dumps(datos).encode()
    req = urllib.request.Request(url, cuerpo, encabezados, method=metodo)
    with OPENER.open(req, timeout=5) as respuesta:
        return json.load(respuesta)


def campo(dato):
    if isinstance(dato, bool):
        return {"booleanValue": dato}
    if isinstance(dato, int):
        return {"integerValue": str(dato)}
    if isinstance(dato, dict):
        return {"mapValue": {"fields": {k: campo(v) for k, v in dato.items()}}}
    if isinstance(dato, list):
        return {"arrayValue": {"values": [campo(v) for v in dato]}}
    return {"stringValue": dato}


def sembrar(host, web):
    auth = f"http://{host}:{AUTH}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-local"
    base = f"http://{host}:{FS}/v1/projects/{PROYECTO}/databases/(default)/documents"

    def guardar(ruta, valores):
        peticion(f"{base}/{ruta}", {"fields": {k: campo(v) for k, v in valores.items()}}, "PATCH", "owner")

    carreras = {"derecho": "Derecho", "turismo": "Turismo", "gastronomia": "Gastronomía"}
    cuentas = [("admin", "admin", ""), ("jurado1", "jurado", ""), ("jurado2", "jurado", "")]
    cuentas += [(f"encargado{i}", "encargado", carrera) for i, carrera in enumerate(carreras.values(), 1)]
    for nombre, rol, carrera in cuentas:
        email = f"{nombre}@example.test"
        cuenta = peticion(auth, {"email": email, "password": CLAVE, "returnSecureToken": True})
        guardar("usuarios/" + cuenta["localId"], {"rol": rol, "nombre": nombre, "email": email,
                                                **({"carrera": carrera} if carrera else {})})
    guardar("config/evento", {"carreras": list(carreras.values()), "carrerasIds": carreras,
                             "carrerasNombres": {v: k for k, v in carreras.items()},
                             "fase": "gala", "inscripcionesAbiertas": True, "edicionAbierta": True,
                             "juradoBloqueado": False})
    # Deja el padrón vacío para ensayar altas y comprobantes desde la interfaz.
    muestras = web / "muestras"
    muestras.mkdir()
    (muestras / "foto.jpg").write_bytes(base64.b64decode(JPEG))
    for nombre, hz in [("pista.wav", 440), ("reemplazo.wav", 660)]:
        with wave.open(str(muestras / nombre), "wb") as audio:
            audio.setparams((1, 2, 16000, 0, "NONE", "not compressed"))
            audio.writeframes(b"".join(struct.pack("<h", int(2000 * math.sin(2 * math.pi * hz * n / 16000)))
                                      for n in range(16000 * 6)))


def iniciar(host):
    # Verifica interfaces y puertos antes de dirigir solicitudes a los emuladores.
    for puerto in (AUTH, FS, WEB):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as prueba:
            prueba.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            prueba.bind((host, puerto))

    with tempfile.TemporaryDirectory(prefix="gala-ensayo-") as tmp:
        carpeta = Path(tmp)
        web = carpeta / "web"
        web.mkdir()
        (web / "js").mkdir()
        (web / "assets").mkdir()
        for f in RAIZ.glob("*.html"):
            shutil.copyfile(f, web / f.name)
        for f in (RAIZ / "js").glob("*.js"):
            if f.name != "firebase-config.js":
                shutil.copyfile(f, web / "js" / f.name)
        for f in (RAIZ / "assets").glob("*.css"):
            shutil.copyfile(f, web / "assets" / f.name)
        (web / "js/firebase-config.js").write_text("export const soloEmuladores = true;\n")
        shutil.copyfile(RAIZ / "firestore.rules", carpeta / "firestore.rules")
        (carpeta / "firebase.json").write_text(json.dumps({
            "firestore": {"rules": "firestore.rules"},
            "emulators": {"auth": {"host": host, "port": AUTH}, "firestore": {"host": host, "port": FS},
                          "ui": {"enabled": False}},
        }))
        entorno = dict(os.environ, XDG_CONFIG_HOME=str(carpeta / "config"), CI="true")
        with (carpeta / "firebase.log").open("w+") as log:
            emuladores = subprocess.Popen(["firebase", "emulators:start", "--only", "auth,firestore",
                                           "--project", PROYECTO], cwd=carpeta, env=entorno, stdout=log,
                                          stderr=subprocess.STDOUT)
            try:
                for _ in range(120):
                    if emuladores.poll() is not None:
                        log.seek(0)
                        raise RuntimeError(log.read()[-2500:])
                    try:
                        for puerto in (AUTH, FS):
                            with socket.create_connection((host, puerto), timeout=1):
                                pass
                        break
                    except OSError:
                        time.sleep(1)
                else:
                    raise RuntimeError("Los emuladores no respondieron en el tiempo previsto.")
                sembrar(host, web)
                handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=web)
                with http.server.ThreadingHTTPServer((host, WEB), handler) as servidor:
                    print(f"Ensayo aislado {PROYECTO} — http://{host}:{WEB}/", flush=True)
                    print(f"Usuarios admin, jurado1–2, encargado1–3 con dominio @example.test. Clave sintética {CLAVE}", flush=True)
                    servidor.serve_forever()
            finally:
                if emuladores.poll() is None:
                    import signal
                    emuladores.send_signal(signal.SIGINT)
                    try:
                        emuladores.wait(timeout=15)
                    except subprocess.TimeoutExpired:
                        emuladores.terminate()
                        emuladores.wait(timeout=5)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("host", nargs="?", default="127.0.0.1", type=ipaddress.IPv4Address)
    parser.add_argument("--red-de-confianza", action="store_true", help="Confirma que la LAN es aislada o de confianza.")
    args = parser.parse_args()
    host = str(args.host)
    if host != "127.0.0.1" and not (args.red_de_confianza and any(args.host in red for red in REDES)):
        parser.error("Usa 127.0.0.1 o una IPv4 privada del equipo con --red-de-confianza.")
    try:
        iniciar(host)
    except KeyboardInterrupt:
        print("\nEnsayo terminado.")
    except (OSError, RuntimeError) as exc:
        parser.exit(1, f"Error del ensayo: {exc}\n")


if __name__ == "__main__":
    main()
