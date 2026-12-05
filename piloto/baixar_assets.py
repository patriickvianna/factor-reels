"""Piloto Blender (GUT #137, só teste): baixa recursos CC0 para montar a cena.

- Pacote de sistema do MakeHuman (pele, olhos, cabelo, roupas, expressões).
- Modelos da Poly Haven cujo nome/etiquetas casem com as palavras do JSON (glTF 1k + texturas).
- HDRIs de interior/rua da Poly Haven (luz da cena).
Saída em piloto/saida/: makehuman_system_assets_cc0.zip, polyhaven_modelos.zip, polyhaven_hdri.zip, catalogo.json
Uso: python piloto/baixar_assets.py piloto/assets.json
"""
import json
import sys
import time
import urllib.request
import zipfile
from pathlib import Path

UA = {"User-Agent": "FactorOfertas-piloto/1.0 (contato pelo GitHub patriickvianna)"}


def get(url: str, tentativas: int = 4) -> bytes:
    for i in range(tentativas):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=300) as r:
                return r.read()
        except Exception as e:  # noqa: BLE001
            print(f"falhou ({i + 1}) {url}: {e}", flush=True)
            time.sleep(5 * (i + 1))
    raise RuntimeError(f"não baixou: {url}")


def casa(aid: str, info: dict, palavras: list[str]) -> bool:
    texto = " ".join([aid, info.get("name", ""), *info.get("tags", []), *info.get("categories", [])]).lower()
    return any(p in texto for p in palavras)


def main() -> None:
    cfg = json.loads(Path(sys.argv[1]).read_text())
    out = Path("piloto/saida")
    out.mkdir(parents=True, exist_ok=True)
    catalogo: dict = {"modelos": [], "hdris": []}

    # 1) MakeHuman (CC0)
    destino = out / "makehuman_system_assets_cc0.zip"
    for url in (cfg["makehuman_system_assets"], cfg["makehuman_mirror"]):
        try:
            destino.write_bytes(get(url, 2))
            print(f"makehuman ok: {destino.stat().st_size / 1e6:.0f} MB", flush=True)
            break
        except RuntimeError as e:
            print(e, flush=True)

    # 2) Modelos Poly Haven
    modelos = json.loads(get("https://api.polyhaven.com/assets?type=models"))
    escolhidos = [a for a, i in sorted(modelos.items(), key=lambda kv: -kv[1].get("download_count", 0))
                  if casa(a, i, cfg["polyhaven_modelos_palavras"])][: cfg["polyhaven_modelos_max"]]
    res = cfg["polyhaven_resolucao"]
    with zipfile.ZipFile(out / "polyhaven_modelos.zip", "w", zipfile.ZIP_DEFLATED) as z:
        for aid in escolhidos:
            try:
                f = json.loads(get(f"https://api.polyhaven.com/files/{aid}"))
                g = f["gltf"][res]["gltf"]
                z.writestr(f"{aid}/{aid}.gltf", get(g["url"]))
                for rel, inc in g.get("include", {}).items():
                    z.writestr(f"{aid}/{rel}", get(inc["url"]))
                i = modelos[aid]
                catalogo["modelos"].append({"id": aid, "nome": i.get("name"), "tags": i.get("tags", []), "categorias": i.get("categories", [])})
                print(f"modelo ok: {aid}", flush=True)
            except Exception as e:  # noqa: BLE001
                print(f"modelo pulado {aid}: {e}", flush=True)

    # 3) HDRIs Poly Haven
    hdris = json.loads(get("https://api.polyhaven.com/assets?type=hdris"))
    esc_h = [a for a, i in sorted(hdris.items(), key=lambda kv: -kv[1].get("download_count", 0))
             if casa(a, i, cfg["polyhaven_hdri_palavras"])][: cfg["polyhaven_hdri_max"]]
    rh = cfg["polyhaven_hdri_resolucao"]
    with zipfile.ZipFile(out / "polyhaven_hdri.zip", "w", zipfile.ZIP_STORED) as z:
        for aid in esc_h:
            try:
                f = json.loads(get(f"https://api.polyhaven.com/files/{aid}"))
                z.writestr(f"{aid}_{rh}.hdr", get(f["hdri"][rh]["hdr"]["url"]))
                catalogo["hdris"].append({"id": aid, "nome": hdris[aid].get("name"), "tags": hdris[aid].get("tags", [])})
                print(f"hdri ok: {aid}", flush=True)
            except Exception as e:  # noqa: BLE001
                print(f"hdri pulado {aid}: {e}", flush=True)

    (out / "catalogo.json").write_text(json.dumps(catalogo, ensure_ascii=False, indent=1))
    print(f"{len(catalogo['modelos'])} modelos, {len(catalogo['hdris'])} hdris", flush=True)


if __name__ == "__main__":
    main()
