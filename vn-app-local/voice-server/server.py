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
import hashlib
import io
import os
import random
import shutil
import subprocess
import threading
import uuid
import wave
from pathlib import Path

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

# TTS local opcional (Kokoro). Ative com TTS_ENGINE=kokoro e coloque os dois
# arquivos do modelo em voice-server/models/ ou configure KOKORO_MODEL/VOICES.
TTS_ENGINE = os.environ.get("TTS_ENGINE", "kokoro").strip().lower()
KOKORO_MODEL = os.environ.get("KOKORO_MODEL", os.path.join(os.path.dirname(__file__), "models", "kokoro-v1.0.onnx"))
KOKORO_VOICES = os.environ.get("KOKORO_VOICES", os.path.join(os.path.dirname(__file__), "models", "voices-v1.0.bin"))
LOCAL_VOICES = {
    "dora": "pf_dora",
    "alex": "pm_alex",
    "santa": "pm_santa",
}
_kokoro = None
_kokoro_g2p = None
_kokoro_lock = threading.Lock()


def _synthesize_local(text, voice_id):
    """Gera WAV em português brasileiro sem fazer requisições externas."""
    global _kokoro, _kokoro_g2p
    try:
        import numpy as np
        from kokoro_onnx import Kokoro
        from misaki.espeak import EspeakG2P
    except ImportError as exc:
        raise RuntimeError("TTS local não instalado. Rode: pip install -r voice-server/requirements-local.txt") from exc
    if not (os.path.isfile(KOKORO_MODEL) and os.path.isfile(KOKORO_VOICES)):
        raise FileNotFoundError(
            "Arquivos do Kokoro ausentes. Baixe kokoro-v1.0.onnx e voices-v1.0.bin para voice-server/models."
        )
    selected_voice = LOCAL_VOICES.get(voice_id, LOCAL_VOICES["dora"])
    with _kokoro_lock:
        if _kokoro is None:
            _kokoro = Kokoro(KOKORO_MODEL, KOKORO_VOICES)
            _kokoro_g2p = EspeakG2P(language="pt-br")
        phonemes, _ = _kokoro_g2p(text)
        samples, sample_rate = _kokoro.create(phonemes, voice=selected_voice, speed=0.98, is_phonemes=True)
    pcm = (np.clip(samples, -1.0, 1.0) * 32767).astype(np.int16).tobytes()
    buf = io.BytesIO()
    with wave.open(buf, "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(sample_rate)
        out.writeframes(pcm)
    return buf.getvalue()


def _synthesize_for_request(text, voice_id):
    if TTS_ENGINE == "kokoro":
        return _synthesize_local(text, voice_id), [], "audio/wav"
    profile = VOICE_MAP.get(voice_id or DEFAULT_VOICE, VOICE_MAP[DEFAULT_VOICE])
    audio, words = asyncio.run(_synthesize(text, profile))
    return audio, words, "audio/mpeg"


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

    try:
        audio, _words, mime_type = _synthesize_for_request(text, data.get("voice") or DEFAULT_VOICE)
    except Exception as exc:  # noqa: BLE001
        status = 503 if isinstance(exc, (FileNotFoundError, RuntimeError)) else 500
        return jsonify({"error": f"Falha ao gerar áudio: {exc}"}), status
    return send_file(io.BytesIO(audio), mimetype=mime_type)


@app.route("/speak-sync", methods=["POST"])
def speak_sync():
    """Como /speak, mas devolve JSON: {audio: <mp3 em base64>, words: [{t, d, w}]}."""
    data = request.get_json(force=True, silent=True) or {}
    text = (data.get("text") or "").strip()[:2000]
    if not text:
        return jsonify({"error": "texto vazio"}), 400

    try:
        audio, words, mime_type = _synthesize_for_request(text, data.get("voice") or DEFAULT_VOICE)
    except Exception as exc:  # noqa: BLE001
        status = 503 if isinstance(exc, (FileNotFoundError, RuntimeError)) else 500
        return jsonify({"error": f"Falha ao gerar áudio: {exc}"}), status
    return jsonify({"audio": base64.b64encode(audio).decode("ascii"), "words": words, "mime_type": mime_type})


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
    if TTS_ENGINE == "kokoro":
        return jsonify({"engine": "kokoro-local", "voices": LOCAL_VOICES})
    return jsonify({"engine": "edge-online", "voices": VOICE_MAP})


@app.route("/talking-video", methods=["POST"])
def talking_video():
    """Lip-sync de um vídeo-base com MuseTalk, em instalação local opcional."""
    source_values = os.environ.get("TALKING_VIDEO_SOURCES", "")
    sources = [Path(value.strip().strip('"')) for value in source_values.split(";") if value.strip()]
    muse_dir = Path(os.environ.get("MUSETALK_DIR", "")).expanduser()
    muse_python = Path(os.environ.get("MUSETALK_PYTHON", ""))
    ffmpeg_dir = os.environ.get("FFMPEG_DIR", "")
    ffmpeg_exe = Path(ffmpeg_dir) / "ffmpeg.exe" if ffmpeg_dir else Path(shutil.which("ffmpeg") or "ffmpeg")
    if not sources:
        return jsonify({"error": "Configure TALKING_VIDEO_SOURCES com os vídeos autorizados."}), 503
    if not muse_dir.is_dir() or not (muse_dir / "scripts" / "inference.py").is_file():
        return jsonify({"error": "MuseTalk não instalado. Consulte voice-server/LOCAL-VIDEO.md."}), 503
    missing = [str(path) for path in sources if not path.is_file()]
    if missing:
        return jsonify({"error": f"Vídeo-base não encontrado: {missing[0]}"}), 503
    if not muse_python.is_file():
        return jsonify({"error": "Configure MUSETALK_PYTHON com o Python do ambiente MuseTalk."}), 503
    if not ffmpeg_exe.is_file() and not shutil.which("ffmpeg"):
        return jsonify({"error": "FFmpeg não encontrado. Configure FFMPEG_DIR para a pasta que contém ffmpeg.exe."}), 503
    upload = request.files.get("audio")
    if upload is None or not upload.filename:
        return jsonify({"error": "Envie o áudio sintetizado no campo audio."}), 400

    request_id = uuid.uuid4().hex
    source = random.choice(sources)
    workspace = muse_dir / "data" / "vn_app" / request_id
    result_dir = muse_dir / "results" / "vn_app" / request_id
    config_path = muse_dir / "configs" / "inference" / f"vn_app_{request_id}.yaml"
    try:
        workspace.mkdir(parents=True, exist_ok=True)
        result_dir.mkdir(parents=True, exist_ok=True)
        config_path.parent.mkdir(parents=True, exist_ok=True)
        # Caminhos relativos evitam que o ffmpeg do MuseTalk quebre com espaços no Windows.
        source_stat = source.stat()
        source_key = hashlib.sha1(
            f"{source.resolve()}:{source_stat.st_size}:{source_stat.st_mtime_ns}".encode("utf-8")
        ).hexdigest()[:12]
        source_rel = Path("data") / "vn_app" / request_id / f"base_{source_key}.mp4"
        audio_suffix = ".wav" if upload.mimetype == "audio/wav" else ".mp3"
        audio_rel = Path("data") / "vn_app" / request_id / f"speech{audio_suffix}"
        prepared_source = subprocess.run(
            [
                str(ffmpeg_exe), "-y", "-i", str(source), "-t", "2.4",
                "-vf", "fps=25,scale='min(720,iw)':-2", "-an",
                "-c:v", "libx264", "-preset", "ultrafast", "-crf", "23",
                str(muse_dir / source_rel),
            ],
            cwd=muse_dir, capture_output=True, text=True, check=False,
        )
        if prepared_source.returncode != 0 or not (muse_dir / source_rel).is_file():
            details = (prepared_source.stderr or prepared_source.stdout or "FFmpeg falhou ao preparar o vídeo-base")[-2000:]
            raise RuntimeError(details)
        upload.save(muse_dir / audio_rel)
        config_path.write_text(
            f"task:\n  video_path: {source_rel.as_posix()}\n  audio_path: {audio_rel.as_posix()}\n",
            encoding="utf-8",
        )

        coord_cache = muse_dir / "results" / "vn_app" / f"{source_rel.stem}.pkl"
        command = [
            str(muse_python), "-m", "scripts.inference",
            "--inference_config", str(config_path.relative_to(muse_dir)),
            "--result_dir", str(result_dir.relative_to(muse_dir)),
            "--unet_model_path", "models/musetalkV15/unet.pth",
            "--unet_config", "models/musetalkV15/musetalk.json",
            "--version", "v15", "--batch_size", "1",
            "--output_vid_name", f"{request_id}.mp4",
            "--saved_coord",
        ]
        if coord_cache.is_file():
            command.append("--use_saved_coord")
        if ffmpeg_dir:
            command.extend(["--ffmpeg_path", ffmpeg_dir])
        if os.environ.get("MUSETALK_FP16", "0") == "1":
            command.append("--use_float16")
        muse_env = os.environ.copy()
        muse_env["PYTHONIOENCODING"] = "utf-8"
        muse_env["PYTHONUTF8"] = "1"
        completed = subprocess.run(
            command, cwd=muse_dir, capture_output=True, text=True, encoding="utf-8", errors="replace", env=muse_env,
            timeout=int(os.environ.get("TALKING_VIDEO_TIMEOUT", "3600")), check=False,
        )
        output = result_dir / "v15" / f"{request_id}.mp4"
        generated_videos = [path for path in result_dir.rglob("*.mp4") if path.is_file() and path.stat().st_size > 0]
        if not output.is_file() and generated_videos:
            output = max(generated_videos, key=lambda path: path.stat().st_mtime)
        if completed.returncode != 0 or not output.is_file() or output.stat().st_size == 0:
            stdout = completed.stdout[-4000:] if completed.stdout else "(vazio)"
            stderr = completed.stderr[-4000:] if completed.stderr else "(vazio)"
            found = ", ".join(f"{path.relative_to(result_dir)} ({path.stat().st_size} bytes)" for path in generated_videos) or "nenhum MP4"
            details = f"stdout:\n{stdout}\nstderr:\n{stderr}\nMP4s encontrados: {found}"
            app.logger.error("MuseTalk falhou (%s): %s", completed.returncode, details)
            app.logger.error("Artefatos MuseTalk preservados em %s", result_dir)
            return jsonify({"error": f"MuseTalk n?o conseguiu gerar o clipe: {details}"}), 500

        def cleanup():
            shutil.rmtree(workspace, ignore_errors=True)
            shutil.rmtree(result_dir, ignore_errors=True)
            config_path.unlink(missing_ok=True)
        response = send_file(output, mimetype="video/mp4", download_name="resposta.mp4")
        response.call_on_close(cleanup)
        return response
    except subprocess.TimeoutExpired:
        shutil.rmtree(workspace, ignore_errors=True)
        shutil.rmtree(result_dir, ignore_errors=True)
        config_path.unlink(missing_ok=True)
        return jsonify({"error": "A geração excedeu o tempo limite configurado."}), 504
    except Exception as exc:  # noqa: BLE001
        shutil.rmtree(workspace, ignore_errors=True)
        shutil.rmtree(result_dir, ignore_errors=True)
        config_path.unlink(missing_ok=True)
        app.logger.exception("Falha no pipeline local de vídeo falante")
        return jsonify({"error": f"Falha na geração local: {exc}"}), 500


@app.route("/health", methods=["GET"])
def health():
    return jsonify({"status": "ok"})


if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.environ.get("VOICE_PORT", "5055")))
