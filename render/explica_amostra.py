"""Amostra do Reels explicativo 3D (GUT #112): gera a narração, o instante de cada palavra e os cues dos movimentos.

Uso local: python render/explica_amostra.py airfryer out/explica   →  out/explica/props.json + voz.wav

Voz (EXPLICA_VOZ):
  - gm_achird (padrão desde 04/12): Gemini-TTS, voz Achird, texto inteiro numa chamada; o Whisper dá o instante
    de cada palavra. Precisa de GEMINI_API_KEY (segredo do GitHub).
  - cb_dora (padrão, decisão do PTK em 27/11): Chatterbox com o timbre da Dora; o instante de cada palavra
    vem do Whisper (asr.py), que ouve a fala gerada. Roda no GitHub (modelos em cache).
  - pm_alex/pf_dora: Kokoro (reserva, sotaque de estrangeiro). Cada trecho entre vírgulas/pontos é falado
    separado e, dentro do trecho, o tempo é dividido pelo nº de fonemas de cada palavra.
Música: trilha "curiosidade" gerada em código (trilha_explica.py), uns 12 dB abaixo da voz e abaixando
mais quando o locutor fala. Volume final de -12 LUFS (o PTK achou -14 baixo).
"""
from __future__ import annotations

import json
import os
import re
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

sys.path.insert(0, str(Path(__file__).parent))
import audio  # noqa: E402
import trilha_explica  # noqa: E402

SR = 24000
MODEL = os.environ.get("KOKORO_DIR", "/home/claude/models")
VOICE = os.environ.get("EXPLICA_VOZ", "gm_achird")
LUFS = -12.0
SPEED = 1.06

# (legenda, fala). A fala só muda a pronúncia; precisa ter o mesmo nº de palavras da legenda.
# cues: palavra da legenda (sem pontuação, minúscula) → nome do movimento que ela dispara.
TEMAS = {
    "airfryer": {
        "titulo": "Sua air fryer NÃO frita",
        "gancho_pixabay": 72025,  # fritadeira com óleo (clipe real nos primeiros segundos, aprovado pelo PTK em 04/12)
        # roteiro v2 (aprovado pelo PTK em 04/12, GUT #125): gancho contrariando o senso comum, promessa de um erro,
        # explicação, revelação do erro, pergunta da parte 2 e pedido de tema nos comentários
        "linhas": [
            ("Sua air fryer não frita. Nunca fritou.", None, {"frita": "hook_air"}),
            ("E tem um erro que quase todo mundo comete. Já já eu te mostro.", None, {"erro": "corte"}),
            ("Em cima tem uma resistência, igual à do forno, que chega a 200 graus.",
             "Em cima tem uma resistência, igual à do forno, que chega a duzentos graus.",
             {"resistência": "coil", "chega": "hot"}),
            ("Colado nela, um ventilador gira rápido e joga esse calor pra baixo.", None, {"ventilador": "fan", "joga": "push"}),
            ("O ar desce pelas laterais, bate no fundo e sobe por dentro do cesto.", None,
             {"desce": "down", "fundo": "bottom", "sobe": "up", "cesto": "holes"}),
            ("Ele seca a superfície da comida, e é isso que deixa crocante. Quase sem óleo.", None,
             {"seca": "around", "crocante": "brown", "óleo": "oil"}),
            ("Agora o erro: encher o cesto. Sem espaço, o ar não passa, a batata cozinha no vapor e sai murcha.", None,
             {"encher": "crowd", "passa": "block", "murcha": "soggy"}),
            ("Na parte 2: air fryer ou forno, quem gasta menos luz? Comenta seu palpite.",
             "Na parte dois: air fryer ou forno, quem gasta menos luz? Comenta seu palpite.",
             {"parte": "parte2", "palpite": "pergunta"}),
            ("E me diz qual aparelho da sua casa você quer ver por dentro.", None, {"aparelho": "end"}),
        ],
    },
}

PAUSE_COMMA = 0.14
PAUSE_STOP = 0.30
PAUSE_LINE = 0.34
LEAD_IN = 0.45
TAIL = 1.4


def _kokoro():
    from kokoro_onnx import Kokoro
    from kokoro_onnx.tokenizer import Tokenizer
    return Kokoro(f"{MODEL}/kokoro-v1.0.onnx", f"{MODEL}/voices-v1.0.bin"), Tokenizer()


def _trim(a: np.ndarray, thr: float = 0.012) -> np.ndarray:
    idx = np.where(np.abs(a) > thr)[0]
    if not len(idx):
        return a
    s = max(0, idx[0] - int(0.015 * SR))
    e = min(len(a), idx[-1] + int(0.03 * SR))
    return a[s:e]


def _pieces(text: str) -> list[tuple[str, str]]:
    """Divide em trechos que terminam em vírgula, ponto ou dois-pontos. Devolve (trecho, pontuação final)."""
    out = []
    for m in re.finditer(r"[^,.:;!?]+[,.:;!?]?", text):
        s = m.group(0).strip()
        if s:
            out.append((s, s[-1] if s[-1] in ",.:;!?" else ""))
    return out


def _norm(w: str) -> str:
    return re.sub(r"[^\wà-úÀ-Ú]", "", w.lower())


def _voz_kokoro(cfg: dict, outdir: Path) -> tuple[Path, list, float]:
    tts, tok = _kokoro()
    chunks: list[np.ndarray] = [np.zeros(int(LEAD_IN * SR), dtype=np.float32)]
    t = LEAD_IN
    lines = []
    for cap, say, _cues in cfg["linhas"]:
        say = say or cap
        cap_pieces, say_pieces = _pieces(cap), _pieces(say)
        assert len(cap_pieces) == len(say_pieces), (cap, say)
        line_words = []
        line_start = t
        for (cp, punct), (sp, _) in zip(cap_pieces, say_pieces):
            cw, sw = cp.split(), sp.split()
            assert len(cw) == len(sw), (cp, sp)
            wav, _ = tts.create(sp, voice=VOICE, speed=SPEED, lang="pt-br")
            wav = _trim(np.asarray(wav, dtype=np.float32))
            dur = len(wav) / SR
            weights = [len(tok.phonemize(_norm(w) or w, lang="pt-br")) + 1.5 for w in sw]
            tot = sum(weights)
            acc = t
            for w, wt in zip(cw, weights):
                d = dur * wt / tot
                line_words.append({"text": w, "start": round(acc, 3), "end": round(acc + d, 3)})
                acc += d
            chunks.append(wav)
            t += dur
            gap = PAUSE_STOP if punct in ".:;!?" else PAUSE_COMMA if punct == "," else 0.05
            chunks.append(np.zeros(int(gap * SR), dtype=np.float32))
            t += gap
        lines.append({"text": cap, "start": round(line_start, 3), "end": line_words[-1]["end"], "words": line_words})
        chunks.append(np.zeros(int(PAUSE_LINE * SR), dtype=np.float32))
        t += PAUSE_LINE
    chunks.append(np.zeros(int(TAIL * SR), dtype=np.float32))
    raw = outdir / "voz_bruta.wav"
    sf.write(raw, np.concatenate(chunks), SR)
    return raw, lines, round(t + TAIL - PAUSE_LINE, 2)


def _voz_chatterbox(cfg: dict, outdir: Path) -> tuple[Path, list, float]:
    import tts
    script = {"scenes": [{"lines": [{"text": cap, "say": say or cap}]} for cap, say, _ in cfg["linhas"]]}
    raw = outdir / "voz_bruta.wav"
    tl = tts.narrate(script, VOICE, raw, lead_in=LEAD_IN, tail=TAIL)
    lines = [ln for sc in tl["scenes"] for ln in sc["lines"]]
    falta = [ln["text"] for ln in lines if not ln.get("words")]
    if falta:
        raise RuntimeError(f"sem o tempo das palavras (Whisper) em: {falta[0]!r}")
    return raw, lines, tl["duration"]


# Gemini-TTS (decisão do PTK em 04/12: voz Achird). O texto inteiro vai numa chamada só, para a fala sair corrida,
# e o Whisper ouve o resultado para dar o instante de cada palavra da legenda (é isso que sincroniza legenda e quadros).
GEMINI_MODEL = os.environ.get("GEMINI_TTS_MODEL", "gemini-2.5-flash-preview-tts")
GEMINI_ESTILO = (
    "Leia em português do Brasil, com sotaque brasileiro neutro, como um criador de conteúdo explicando uma curiosidade "
    "para um amigo: tom de conversa, volume normal, ritmo ágil e fluido, sem gritar, sem exagero e sem pausas longas "
    "entre as frases. A primeira frase é um gancho: diga com convicção. Texto:\n"
)
GEMINI_MAX_WER = 0.15


def _gemini_pcm(texto: str, voice: str) -> np.ndarray:
    import base64
    import time
    import urllib.error
    import urllib.request
    key = os.environ["GEMINI_API_KEY"]
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent?key={key}"
    body = {"contents": [{"parts": [{"text": GEMINI_ESTILO + texto}]}],
            "generationConfig": {"responseModalities": ["AUDIO"],
                                 "speechConfig": {"voiceConfig": {"prebuiltVoiceConfig": {"voiceName": voice}}}}}
    for tentativa in range(4):
        try:
            req = urllib.request.Request(url, data=json.dumps(body).encode(), headers={"Content-Type": "application/json"})
            with urllib.request.urlopen(req, timeout=180) as r:
                data = json.loads(r.read())
            pcm = base64.b64decode(data["candidates"][0]["content"]["parts"][0]["inlineData"]["data"])
            return np.frombuffer(pcm, dtype=np.int16).astype(np.float32) / 32768.0
        except urllib.error.HTTPError as e:
            print(f"gemini: HTTP {e.code} {e.read().decode(errors='ignore')[:200]}", flush=True)
            if e.code in (429, 500, 503) and tentativa < 3:
                time.sleep(40)
                continue
            raise
    raise RuntimeError("gemini: sem resposta")


def _voz_gemini(cfg: dict, outdir: Path) -> tuple[Path, list, float]:
    import asr
    voice = VOICE.split("_", 1)[1].capitalize()  # gm_achird → Achird
    falas = [say or cap for cap, say, _ in cfg["linhas"]]
    texto = " ".join(falas)
    melhor = None
    for tentativa in range(3):
        a = _trim(_gemini_pcm(texto, voice))
        erro, heard = asr.hear_line(a, texto)
        print(f"gemini {voice}: {len(a) / SR:.1f} s, erro da fala {erro:.3f}", flush=True)
        if melhor is None or erro < melhor[0]:
            melhor = (erro, a, heard)
        if erro <= GEMINI_MAX_WER:
            break
    erro, a, heard = melhor
    if erro > GEMINI_MAX_WER:
        raise RuntimeError(f"a voz trocou ou engoliu palavras demais (erro {erro:.2f})")
    full = np.concatenate([np.zeros(int(LEAD_IN * SR), np.float32), a, np.zeros(int(TAIL * SR), np.float32)])
    duration = round(len(full) / SR, 2)
    raw = outdir / "voz_bruta.wav"
    sf.write(raw, full, SR)
    # casa as palavras da legenda com o que foi ouvido (a fala diz "duzentos", a legenda mostra "200")
    toks, dono = [], []
    for i, (cap, say, _) in enumerate(cfg["linhas"]):
        cw, sw = cap.split(), (say or cap).split()
        assert len(cw) == len(sw), (cap, say)
        toks += sw
        dono += [(i, w) for w in cw]
    tempos = asr.align(toks, heard, len(a) / SR)
    lines = []
    for i, (cap, _, _) in enumerate(cfg["linhas"]):
        ws = [{"text": dono[k][1], "start": round(tempos[k]["start"] + LEAD_IN, 3), "end": round(tempos[k]["end"] + LEAD_IN, 3)}
              for k in range(len(toks)) if dono[k][0] == i]
        lines.append({"text": cap, "start": ws[0]["start"], "end": ws[-1]["end"], "words": ws})
    (outdir / "fala_ouvida.json").write_text(json.dumps({"erro": erro, "ouvido": heard}, ensure_ascii=False, indent=1))
    return raw, lines, duration


def legenda_teste(props: dict, outdir: Path) -> Path:
    """Vídeo simples (fundo escuro + legenda palavra a palavra) para conferir a sincronia antes do render 3D."""
    def ts(t: float) -> str:
        ms = int(round(t * 1000))
        return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"
    cues, n = [], 1
    for ln in props["lines"]:
        ws = ln["words"]
        for k, w in enumerate(ws):
            fim = ws[k + 1]["start"] if k + 1 < len(ws) else w["end"] + 0.25
            txt = " ".join(x["text"].upper() if j == k else x["text"] for j, x in enumerate(ws))
            cues.append(f"{n}\n{ts(w['start'])} --> {ts(fim)}\n{txt}\n")
            n += 1
    srt = outdir / "legenda.srt"
    srt.write_text("\n".join(cues))
    out = outdir / "sincronia-teste.mp4"
    style = "FontName=DejaVu Sans,FontSize=13,PrimaryColour=&H00FFFFFF,Outline=1,Alignment=2,MarginV=60,MarginL=30,MarginR=30"
    import subprocess
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", f"color=c=0x101418:s=720x1280:d={props['duration']}",
                    "-i", props["audio_file"], "-vf", f"subtitles={srt}:force_style='{style}'", "-c:v", "libx264",
                    "-preset", "veryfast", "-crf", "26", "-c:a", "aac", "-b:a", "160k", "-shortest", str(out)], check=True)
    return out


def _forca(raw: Path, lines: list) -> None:
    """Intensidade de cada palavra (0 a 1), medida no volume da própria fala: a legenda cresce junto com a voz."""
    a, sr = sf.read(raw, dtype="float32")
    if a.ndim > 1:
        a = a.mean(1)
    ws = [w for ln in lines for w in ln["words"]]
    db = []
    for w in ws:
        seg = a[int(w["start"] * sr): max(int(w["start"] * sr) + 1, int(w["end"] * sr))]
        db.append(20 * np.log10(np.sqrt(np.mean(seg ** 2)) + 1e-6))
    lo, hi = np.percentile(db, 10), np.percentile(db, 90)
    for w, d in zip(ws, db):
        w["forca"] = round(float(np.clip((d - lo) / max(hi - lo, 1e-3), 0, 1)), 2)


def _gancho(cfg: dict, outdir: Path) -> str | None:
    """Clipe real do gancho (Pixabay, uso comercial livre): baixa a maior versão e recorta em vertical 1080x1920, 4 s, sem som."""
    vid = cfg.get("gancho_pixabay")
    key = os.environ.get("PIXABAY_API_KEY", "").strip()
    if not vid or not key:
        return None
    import subprocess
    import urllib.request
    ua = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) FactorOfertas/1.0"}
    url = f"https://pixabay.com/api/videos/?key={key}&id={vid}"
    with urllib.request.urlopen(urllib.request.Request(url, headers=ua), timeout=60) as r:
        hit = json.loads(r.read())["hits"][0]
    v = max((x for x in hit["videos"].values() if x.get("url")), key=lambda x: x.get("width", 0))
    bruto = outdir / "gancho_bruto.mp4"
    with urllib.request.urlopen(urllib.request.Request(v["url"], headers=ua), timeout=300) as r:
        bruto.write_bytes(r.read())
    out = outdir / "gancho.mp4"
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(bruto), "-t", "4", "-an",
                    "-vf", "scale=-2:1920:flags=lanczos,crop=1080:1920,fps=30,eq=saturation=1.05",
                    "-c:v", "libx264", "-preset", "slow", "-crf", "16", "-pix_fmt", "yuv420p", str(out)], check=True)
    bruto.unlink()
    print(f"gancho: pixabay {vid}, origem {v.get('width')}x{v.get('height')}", flush=True)
    return out.name


def complementar(tema: str, outdir: Path) -> dict:
    """Reaproveita a voz já aprovada (props.json + voz_bruta.wav) e acrescenta o que veio depois: intensidade e gancho."""
    cfg = TEMAS[tema]
    props = json.loads((outdir / "props.json").read_text())
    _forca(outdir / "voz_bruta.wav", props["lines"])
    props["titulo"] = cfg["titulo"]
    g = _gancho(cfg, outdir)
    if g:
        props["gancho_file"] = g
    (outdir / "props.json").write_text(json.dumps(props, ensure_ascii=False, indent=1))
    return props


def _mix(raw: Path, duration: float, outdir: Path) -> Path:
    """Voz tratada + trilha baixa que abaixa mais quando o locutor fala; volume final em LUFS."""
    trilha = outdir / "trilha.wav"
    y = trilha_explica.build(duration + 0.5)
    sf.write(trilha, np.stack([y, y], 1), trilha_explica.SR)
    graph = (f"[0:a]{audio.VOICE_CHAIN},apad=whole_dur={duration:.3f}[v];"
             f"[1:a]aresample=48000,loudnorm=I=-26:TP=-8:LRA=7,afade=t=in:st=0:d=1.0,"
             f"afade=t=out:st={max(0.1, duration - 2):.3f}:d=2[m];"
             "[v]asplit=2[vk][vm];"
             "[m][vk]sidechaincompress=threshold=0.03:ratio=3:attack=30:release=450:makeup=1[duck];"
             "[vm][duck]amix=inputs=2:normalize=0:duration=first[mix]")
    pre = outdir / "mix_pre.wav"
    audio._run(["-i", str(raw), "-i", str(trilha), "-filter_complex", graph, "-map", "[mix]", "-t", f"{duration:.3f}",
                "-ac", "2", "-c:a", "pcm_s16le", str(pre)])
    audio.TARGET_I = LUFS
    final = outdir / "voz.wav"
    audio.normalize(pre, final)
    m = audio.measure(final)
    if abs(m["lufs"] - LUFS) > 1.0 or m["true_peak"] > -0.85:
        raise audio.QualityError(f"som fora do padrão: {m['lufs']} LUFS, pico {m['true_peak']} dBTP")
    return final


def build(tema: str, outdir: Path) -> dict:
    return build_cfg(TEMAS[tema], tema, outdir)


def build_cfg(cfg: dict, tema: str, outdir: Path) -> dict:
    """Monta voz, legenda, cues e mixagem a partir de um roteiro (cfg: titulo, linhas [(legenda, fala, cues)]).
    tema = a cena 3D pronta que vai por trás (ex.: "airfryer"). Usado pela amostra e pelo robô de cinema."""
    outdir.mkdir(parents=True, exist_ok=True)
    fn = _voz_gemini if VOICE.startswith("gm_") else _voz_chatterbox if VOICE.startswith("cb_") else _voz_kokoro
    raw, lines, duration = fn(cfg, outdir)
    cues = {}
    for ln, (_, _, cue_words) in zip(lines, cfg["linhas"]):
        for w in ln["words"]:
            k = _norm(w["text"])
            if k in cue_words and cue_words[k] not in cues:
                cues[cue_words[k]] = w["start"]
            # legenda v2: palavra-chave (a que dispara um movimento, com 4+ letras) e números em itálico com serifa
            if (k in cue_words and len(k) >= 4) or re.fullmatch(r"\d[\d.,%]*", k or ""):
                w["destaque"] = True
    _forca(raw, lines)
    missing = sorted({v for _, _, c in cfg["linhas"] for v in c.values()} - set(cues))
    assert not missing, f"cues sem palavra: {missing}"
    final = _mix(raw, duration, outdir)
    props = {"tema": tema, "titulo": cfg["titulo"], "lines": lines, "cues": cues, "audio_file": str(final.resolve()),
             "audio": "", "duration": duration, "handle": "@factorofertas", "voz": VOICE}
    g = _gancho(cfg, outdir)
    if g:
        props["gancho_file"] = g
    (outdir / "props.json").write_text(json.dumps(props, ensure_ascii=False, indent=1))
    return props


if __name__ == "__main__":
    if len(sys.argv) > 1 and sys.argv[1] == "--complementar":
        complementar(sys.argv[2], Path(sys.argv[3]))
        sys.exit(0)
    p = build(sys.argv[1] if len(sys.argv) > 1 else "airfryer", Path(sys.argv[2] if len(sys.argv) > 2 else "out/explica"))
    if os.environ.get("LEGENDA_TESTE"):
        legenda_teste(p, Path(p["audio_file"]).parent)
    print(json.dumps({"duration": p["duration"], "cues": p["cues"], "palavras": sum(len(l["words"]) for l in p["lines"])}, ensure_ascii=False))
