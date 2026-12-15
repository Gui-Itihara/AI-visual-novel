"""
Servidor local que faz a ponte entre o navegador e o edge-tts (motor de voz
neural do Microsoft Edge, gratuito, uso não-oficial via biblioteca edge-tts).

O navegador não chama o edge-tts direto (é uma lib Python), então este
servidor recebe o texto, gera o áudio e devolve um MP3.

    pip install -r requirements.txt
    python server.py          # sobe em http://localhost:5055

Mude a porta com a variável de ambiente VOICE_PORT.

Também oferece /remove-bg (recorte do fundo de uma imagem, para o avatar),
que usa a biblioteca `rembg` — opcional: pip install -r requirements-bg.txt
"""

import asyncio
import base64
import io
import os
import threading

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


async def _synthesize(text, profile):
    """Gera o MP3 e, junto, o tempo (s) de cada palavra — usado para sincronizar a boca."""
    kwargs = dict(rate=profile["rate"], pitch=profile["pitch"])
    try:
        # edge-tts 7+: por padrão só avisa por frase; pedimos por palavra.
        communicate = edge_tts.Communicate(text, profile["voice"], boundary="WordBoundary", **kwargs)
    except TypeError:
        # edge-tts 6.x: não tem o parâmetro (e já avisa por palavra sempre).
        communicate = edge_tts.Communicate(text, profile["voice"], **kwargs)

    audio = io.BytesIO()
    words = []
    async for chunk in communicate.stream():
        if chunk["type"] == "audio":
            audio.write(chunk["data"])
        elif chunk["type"] == "WordBoundary":
            # offset/duration vêm em unidades de 100 ns
            words.append(
                {
                    "t": round(chunk["offset"] / 1e7, 3),
                    "d": round(chunk["duration"] / 1e7, 3),
                    "w": chunk["text"],
                }
            )
    return audio.getvalue(), words


@app.route("/speak", methods=["POST"])
def speak():
    data = request.get_json(force=True, silent=True) or {}
    text = (data.get("text") or "").strip()[:2000]
    if not text:
        return jsonify({"error": "texto vazio"}), 400

    profile = VOICE_MAP.get(data.get("voice") or DEFAULT_VOICE, VOICE_MAP[DEFAULT_VOICE])
    try:
        audio, _words = asyncio.run(_synthesize(text, profile))
    except Exception as exc:  # noqa: BLE001
        return jsonify({"error": f"Falha ao gerar áudio: {exc}"}), 500
    return send_file(io.BytesIO(audio), mimetype="audio/mpeg")


@app.route("/speak-sync", methods=["POST"])
def speak_sync():
    """Como /speak, mas devolve JSON: {audio: <mp3 em base64>, words: [{t, d, w}]}."""
    data = request.get_json(force=True, silent=True) or {}
    text = (data.get("text") or "").strip()[:2000]
    if not text:
        return jsonify({"error": "texto vazio"}), 400

    profile = VOICE_MAP.get(data.get("voice") or DEFAULT_VOICE, VOICE_MAP[DEFAULT_VOICE])
    try:
        audio, words = asyncio.run(_synthesize(text, profile))
    except Exception as exc:  # noqa: BLE001
        return jsonify({"error": f"Falha ao gerar áudio: {exc}"}), 500
    return jsonify({"audio": base64.b64encode(audio).decode("ascii"), "words": words})


# ---------------------------------------------------------------------------
# Recorte de fundo (opcional). Modelo configurável: BG_MODEL=u2net_human_seg
# (mais rápido, só pessoas), isnet-anime (desenhos/anime), birefnet-portrait
# (melhor qualidade, bem mais pesado)... Veja a lista na doc do rembg.
# O modelo (~180 MB) é baixado na primeira vez e fica em ~/.u2net ou ~/.rembg.
# ---------------------------------------------------------------------------
BG_MODEL = os.environ.get("BG_MODEL", "isnet-general-use")
_bg_session = None
_bg_lock = threading.Lock()


@app.route("/remove-bg", methods=["POST"])
def remove_bg():
    try:
        from rembg import new_session, remove
        from PIL import Image, ImageFilter
    except ImportError:
        return (
            jsonify({"error": "O recorte de fundo não está instalado. Rode: pip install -r requirements-bg.txt"}),
            501,
        )

    global _bg_session
    data = request.get_json(force=True, silent=True) or {}
    payload = data.get("image") or ""
    if payload.startswith("data:") and "," in payload:
        payload = payload.split(",", 1)[1]
    try:
        img = Image.open(io.BytesIO(base64.b64decode(payload))).convert("RGB")
    except Exception:  # noqa: BLE001
        return jsonify({"error": "Imagem inválida"}), 400

    img.thumbnail((1536, 1536))  # limita o tamanho: mais rápido e sem perder qualidade útil
    try:
        with _bg_lock:  # um recorte por vez (modelo grande, evita estourar memória)
            if _bg_session is None:
                _bg_session = new_session(BG_MODEL)
            out = remove(img, session=_bg_session, post_process_mask=True)
    except Exception as exc:  # noqa: BLE001
        return jsonify({"error": f"Falha ao recortar: {exc}"}), 500

    # Suaviza a borda: come 1px do contorno (tira o "halo" do fundo) e dá um
    # leve desfoque no alfa para não ficar serrilhado.
    r, g, b, a = out.split()
    a = a.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(0.8))
    out = Image.merge("RGBA", (r, g, b, a))

    buf = io.BytesIO()
    out.save(buf, format="PNG")
    buf.seek(0)
    return send_file(buf, mimetype="image/png")


@app.route("/voices", methods=["GET"])
def voices():
    return jsonify(VOICE_MAP)


@app.route("/health", methods=["GET"])
def health():
    return jsonify({"status": "ok"})


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.environ.get("VOICE_PORT", "5055")))
