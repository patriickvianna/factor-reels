"""Robô do modelo "cinema" (GUT #233, aprovado pelo PTK em 13/12): Reels explicativo 100% 3D.

Roda no workflow cinema.yml, em três etapas (a cena 3D é pesada e é renderizada em várias máquinas):
  python render/cinema.py preparar job.json out      → voz (Gemini), instante de cada palavra, cues e mixagem
  (as máquinas renderizam as partes com remotion/render-explica.mjs e join-explica.sh junta tudo)
  python render/cinema.py entregar job.json out video.mp4   → capa, Release e aviso de "pronto" ao Supabase

O roteiro vem do banco (formato cinema, validado por reel_validate_cinema) e a cena 3D vem de job["cena"],
escolhida pelo banco entre as cenas prontas. A voz vem de job["voice"] (padrão gm_achird).
"""
from __future__ import annotations

import json
import os
import subprocess
import sys
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))


def _cfg(job: dict) -> dict:
    r = job.get("roteiro") or {}
    titulo = str(r.get("titulo") or job.get("title") or "").split(":", 1)[-1].strip()
    linhas = []
    for ln in r.get("linhas") or []:
        cues = {}
        for palavra, mov in (ln.get("cues") or {}).items():
            import explica_amostra as ea
            cues[ea._norm(palavra)] = mov
        linhas.append((ln["legenda"].strip(), (ln.get("fala") or "").strip() or None, cues))
    if not linhas:
        raise RuntimeError("roteiro sem linhas")
    return {"titulo": titulo, "linhas": linhas}


def preparar(job: dict, out: Path) -> dict:
    voice = job.get("voice") or "gm_achird"
    if not voice.startswith("gm_"):
        voice = "gm_achird"  # o cinema usa as vozes do Gemini (padrão aprovado: Achird)
    os.environ["EXPLICA_VOZ"] = voice
    import explica_amostra as ea
    ea.VOICE = voice
    cena = job.get("cena")
    if not cena:
        raise RuntimeError("sem cena 3D pronta para este tema")
    props = ea.build_cfg(_cfg(job), cena, out)
    props["handle"] = job.get("handle") or props.get("handle")
    props["estilo"] = "cinema"
    (out / "props.json").write_text(json.dumps(props, ensure_ascii=False, indent=1))
    print(json.dumps({"reel": job["id"], "cena": cena, "voz": voice, "duracao": props["duration"]}, ensure_ascii=False))
    return props


def _sh(*args: str) -> str:
    p = subprocess.run(list(args), capture_output=True, text=True)
    if p.returncode != 0:
        raise RuntimeError(f"{args[0]} falhou: {p.stderr[-800:]}")
    return p.stdout


def entregar(job: dict, out: Path, video: Path) -> dict:
    import main  # mesmas funções do robô principal: Release, porteiro e conferência
    import audio
    import explica_amostra as ea
    audio.TARGET_I = ea.LUFS  # o cinema foi aprovado em -12 LUFS (o PTK achou -14 baixo)
    rid = int(job["id"])
    props = json.loads((out / "props.json").read_text())
    dur = float(props["duration"])
    final = out / f"reel-{rid}.mp4"
    video.replace(final)
    info = main.video.probe(final)
    main.video.check(info, dur)
    a_mp4 = audio.check(final, dur, "som do vídeo final")
    capa = out / f"reel-{rid}-capa.jpg"
    _sh("ffmpeg", "-v", "error", "-y", "-ss", "1.2", "-i", str(final), "-frames:v", "1", "-q:v", "3", str(capa))
    # versão só com a voz (sem trilha), para quem quiser pôr música pelo próprio Instagram
    so_voz = out / f"reel-{rid}-so-voz.mp4"
    main.remux_voice_only(final, out / "voz_bruta.wav", so_voz)
    r = job.get("roteiro") or {}
    titulo = str(r.get("titulo") or job.get("title") or f"Reels #{rid}")
    tag, urls = main.publish(rid, int(job.get("attempt", 1)), [final, so_voz, capa], titulo)
    script = {"title": titulo, "modelo": "cinema", "cena": job.get("cena"), "voz": props.get("voz"), "lines": props["lines"]}
    return {"ok": True, "script": script, "caption": r.get("legenda") or "", "hashtags": r.get("hashtags") or "",
            "duration_s": round(dur, 2), "audio": {"com_musica": a_mp4, "voz": props.get("voz"), "video": info},
            "release_tag": tag, **urls}


if __name__ == "__main__":
    etapa, job_file, out_dir = sys.argv[1], Path(sys.argv[2]), Path(sys.argv[3])
    job = json.loads(job_file.read_text())
    out_dir.mkdir(parents=True, exist_ok=True)
    if etapa == "preparar":
        preparar(job, out_dir)
    elif etapa == "entregar":
        import main
        t0 = time.time()
        try:
            res = entregar(job, out_dir, Path(sys.argv[4]))
            res["audio"]["render_s"] = round(time.time() - t0)
        except Exception as e:
            import traceback
            res = {"ok": False, "error": f"[erro] {e}"[:600] + "\n" + traceback.format_exc()[-280:]}
        print(main.api("done", id=int(job["id"]), result=res, started_at=job.get("started_at")))
        sys.exit(0 if res.get("ok") else 1)
    else:
        raise SystemExit("etapa desconhecida: " + etapa)
