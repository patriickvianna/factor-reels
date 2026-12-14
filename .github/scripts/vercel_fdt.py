"""Extrai o Fast Data Transfer (em GB) da saída de `vercel billing usage --json` (workflow vercel-uso.yml).

Procura o serviço cujo nome fala em "Fast Data Transfer" e converte a quantidade para GB.
Se não achar, mostra os nomes dos serviços e sai com erro, para a gente ajustar.
Uso: python3 vercel_fdt.py uso.json
"""
import json
import re
import sys

UNIT = {"b": 1e-9, "byte": 1e-9, "bytes": 1e-9, "kb": 1e-6, "mb": 1e-3, "gb": 1.0, "tb": 1e3}


def to_gb(qtd: float, unit: str) -> float:
    u = (unit or "gb").strip().lower()
    return qtd * UNIT.get(u, 1.0)


def main() -> None:
    data = json.load(open(sys.argv[1]))
    services = data.get("services") or []
    names = []
    for s in services:
        name = str(s.get("name") or s.get("service") or s.get("label") or "")
        names.append(name)
        if not re.search(r"fast\s*data\s*transfer", name, re.I):
            continue
        qtd = None
        for k in ("usage", "quantity", "value", "amount", "used"):
            v = s.get(k)
            if isinstance(v, dict):
                v = v.get("value", v.get("quantity"))
            if isinstance(v, (int, float)):
                qtd = float(v)
                break
            if isinstance(v, str) and re.match(r"^[\d.,]+", v.strip()):
                m = re.match(r"^([\d.,]+)\s*([a-zA-Z]*)", v.strip())
                qtd = float(m.group(1).replace(",", ""))
                if m.group(2):
                    s.setdefault("unit", m.group(2))
                break
        if qtd is None:
            continue
        print(round(to_gb(qtd, str(s.get("unit") or s.get("units") or "gb")), 3))
        return
    sys.stderr.write("Fast Data Transfer não encontrado. Serviços: " + ", ".join(names) + "\n")
    resumo = {k: (v if not isinstance(v, (list, dict)) else (v[:3] if isinstance(v, list) else v)) for k, v in data.items()}
    sys.stderr.write("Estrutura recebida: " + json.dumps(resumo, ensure_ascii=False)[:3000] + "\n")
    sys.exit(1)


if __name__ == "__main__":
    main()
