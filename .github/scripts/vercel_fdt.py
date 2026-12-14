"""Lê a saída de `vercel billing usage --json` (workflow vercel-uso.yml) e resume as cotas do plano Hobby.

No Hobby a Vercel devolve "allowances": cada cota com nome, usado, limite, unidade e % usado
(Active CPU, Fast Origin Transfer, Fast Data Transfer, Provisioned Memory…). Limites mostra a cota
mais apertada (maior %) e lista todas na nota. Saída: JSON {"pct": n, "nota": "..."}.
Uso: python3 vercel_fdt.py uso.json
"""
import json
import sys


def br(n: float, d: int = 1) -> str:
    return f"{n:,.{d}f}".replace(",", "X").replace(".", ",").replace("X", ".")


def main() -> None:
    data = json.load(open(sys.argv[1]))
    cotas = []
    for a in data.get("allowances") or []:
        try:
            pct = float(a.get("percentUsed"))
        except (TypeError, ValueError):
            continue
        cotas.append((pct, str(a.get("name") or a.get("product") or "?"), a.get("used"), a.get("limit") or a.get("included"), a.get("unit") or ""))
    if not cotas:
        sys.stderr.write("Nenhuma cota encontrada. Estrutura: " + json.dumps({k: data[k] for k in list(data)[:8]}, ensure_ascii=False)[:3000] + "\n")
        sys.exit(1)
    cotas.sort(reverse=True)
    partes = [f"{n} {br(p)}% ({br(float(u or 0))} de {br(float(l or 0), 0)} {un})" for p, n, u, l, un in cotas]
    nota = ("Plano Hobby da Vercel, últimos 30 dias, lido sozinho 1x por dia. A barra mostra a cota mais apertada: "
            + cotas[0][1] + ". Todas: " + " · ".join(partes) + ".")
    print(json.dumps({"pct": round(cotas[0][0], 1), "nota": nota}, ensure_ascii=False))


if __name__ == "__main__":
    main()
