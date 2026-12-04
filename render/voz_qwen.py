"""Amostras de voz para os Reels explicativos (GUT #121): Qwen3-TTS (Apache 2.0) com voz CRIADA por descrição.

Não clona ninguém: a voz nasce de uma descrição de estilo (ritmo, pausas, entonação, energia), e depois
a mesma voz é reaproveitada em todas as frases (para não mudar de timbre no meio do vídeo).
Estilo pedido pelo PTK em 04/12: fala corrida e animada de canal de tecnologia, ~6 sílabas/s, quase sem
pausas, entonação bem variada, destaque nas palavras-chave, dicção clara.

Uso (no GitHub, CPU): python render/voz_qwen.py out/vozes
Saída: out/vozes/<variante>.wav (narração da air fryer) + referencia-<variante>.wav
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import soundfile as sf
import torch

sys.path.insert(0, str(Path(__file__).parent))
from explica_amostra import TEMAS  # noqa: E402

BASE = (
    "Brazilian Portuguese speaker with a natural São Paulo accent. Conversational tech-explainer delivery, "
    "like a popular Brazilian creator talking straight to the camera: fast pace, about six syllables per second, "
    "flowing sentences with almost no pauses, lively and expressive intonation with wide pitch movement, "
    "slight emphasis on key words, crisp clear diction, confident and friendly, smiling voice, never robotic."
)
VARIANTES = {
    "masc-animado": "Young adult male, late twenties, medium-low pitch. " + BASE,
    "masc-calmo": "Young adult male, early thirties, medium-low pitch, a little calmer and warmer. " + BASE.replace("fast pace", "brisk pace"),
    "fem-animado": "Young adult female, late twenties, medium pitch. " + BASE,
}
REF_TEXT = "Você já parou pra pensar como isso funciona? Eu te mostro em menos de um minuto, presta atenção."
GAP = 0.12  # pausa curta entre frases: estilo de fala corrida


def load(name: str):
    from qwen_tts import Qwen3TTSModel
    return Qwen3TTSModel.from_pretrained(name, device_map="cpu", dtype=torch.float32, attn_implementation="sdpa")


def main(out: Path) -> None:
    out.mkdir(parents=True, exist_ok=True)
    falas = [say or cap for cap, say, _ in TEMAS["airfryer"]["linhas"]]
    design = load("Qwen/Qwen3-TTS-12Hz-1.7B-VoiceDesign")
    refs = {}
    for nome, instruct in VARIANTES.items():
        wavs, sr = design.generate_voice_design(text=REF_TEXT, language="Portuguese", instruct=instruct, max_new_tokens=2048)
        sf.write(out / f"referencia-{nome}.wav", wavs[0], sr)
        refs[nome] = (wavs[0], sr)
        print("voz criada:", nome, flush=True)
    del design
    clone = load("Qwen/Qwen3-TTS-12Hz-1.7B-Base")
    for nome, (ref, sr) in refs.items():
        prompt = clone.create_voice_clone_prompt(ref_audio=(ref, sr), ref_text=REF_TEXT)
        partes = []
        for f in falas:
            wavs, sr2 = clone.generate_voice_clone(text=f, language="Portuguese", voice_clone_prompt=prompt, max_new_tokens=2048)
            partes += [np.asarray(wavs[0], dtype=np.float32), np.zeros(int(GAP * sr2), dtype=np.float32)]
        sf.write(out / f"{nome}.wav", np.concatenate(partes), sr2)
        print("narração pronta:", nome, flush=True)


if __name__ == "__main__":
    main(Path(sys.argv[1] if len(sys.argv) > 1 else "out/vozes"))
