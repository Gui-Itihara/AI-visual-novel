"""
Servidor local que faz a ponte entre o navegador e o edge-tts (motor de voz
neural do Microsoft Edge, gratuito, uso não-oficial via biblioteca edge-tts).

O navegador não chama o edge-tts direto (é uma lib Python), então este
servidor recebe o texto, gera o áudio e devolve um MP3.

    pip install -r requirements.txt
    python server.py          # sobe em http://localhost:5055

Mude a porta com a variável de ambiente VOICE_PORT.
"""

import asyncio
import io
import os

from flask import Flask, request, send_file, jsonify
from flask_cors import CORS
import edge_tts

app = Flask(__name__)
CORS(app)

# Vozes do app -> vozes reais e distintas do edge-tts (pt-BR).
# Lista completa:  edge-tts --list-voices | grep pt-BR
VOICE_MAP = {
    "river": {"voice": "pt-BR-AntonioNeural", "rate": "+0%", "pitch": "+0Hz"},
    "honey": {"voice": "pt-BR-FranciscaNeural", "rate": "-5%", "pitch": "-2Hz"},
    "sunny": {"voice": "pt-BR-ThalitaMultilingualNeural", "rate": "+12%", "pitch": "+6Hz"},
    "storm": {"voice": "pt-BR-AntonioNeural", "rate": "-12%", "pitch": "-8Hz"},
    "spark": {"voice": "pt-BR-ThalitaMultilingualNeural", "rate": "+22%", "pitch": "+8Hz"},
}
DEFAULT_VOICE = "river"


async def _generate_mp3(text, profile):
    communicate = edge_tts.Communicate(
        text, profile["voice"], rate=profile["rate"], pitch=profile["pitch"]
    )
    buf = io.BytesIO()
    async for chunk in communicate.stream():
        if chunk["type"] == "audio":
            buf.write(chunk["data"])
    buf.seek(0)
    return buf


@app.route("/speak", methods=["POST"])
def speak():
    data = request.get_json(force=True, silent=True) or {}
    text = (data.get("text") or "").strip()[:2000]
    if not text:
        return jsonify({"error": "texto vazio"}), 400

    profile = VOICE_MAP.get(data.get("voice") or DEFAULT_VOICE, VOICE_MAP[DEFAULT_VOICE])
    try:
        buf = asyncio.run(_generate_mp3(text, profile))
    except Exception as exc:  # noqa: BLE001
        return jsonify({"error": f"Falha ao gerar áudio: {exc}"}), 500
    return send_file(buf, mimetype="audio/mpeg")


@app.route("/voices", methods=["GET"])
def voices():
    return jsonify(VOICE_MAP)


@app.route("/health", methods=["GET"])
def health():
    return jsonify({"status": "ok"})


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.environ.get("VOICE_PORT", "5055")))
