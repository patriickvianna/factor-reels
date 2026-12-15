# Conferente da Factor Ofertas (PTK, 15/12) — roda logo depois de cada busca (6h e 14h), para TODAS as lojas.
# 1) Categoria: põe cada produto novo na categoria certa pelo que ele é. Usa uma categoria existente sempre que servir;
#    cria uma nova só quando nenhuma serve, com o nome do tipo de produto (nunca marca, nunca "Outros").
# 2) Repetidos: junta anúncios do MESMO produto (inclusive de lojas diferentes). Variação (kit x unidade, tamanho,
#    volume, cor, aroma, quantidade, preço bem diferente) NÃO é repetido. Quem fica em cada grupo é decidido no banco
#    pela regra do PTK: melhor posição em mais vendidos → maior comissão → mais vendas.
# Entrada e saída pelo porteiro (reels-runner) com o token OIDC do GitHub. Chave do Gemini: segredo GEMINI_API_KEY.
import json
import os
import subprocess
import sys
import time
import urllib.error
import urllib.request

MODELOS = ["gemini-2.5-flash", "gemini-2.5-flash-lite", "gemini-2.0-flash"]
API = os.path.join(os.path.dirname(__file__), "api.sh")


def api(payload: dict) -> dict:
    out = subprocess.run(["bash", API, json.dumps(payload, ensure_ascii=False)], capture_output=True, text=True, check=True)
    return json.loads(out.stdout or "{}")


def log(ok: bool, texto: str) -> None:
    try:
        api({"action": "log", "agent": "conferente", "ok": ok, "step": "conferencia", "text": texto[-2500:]})
    except Exception as e:  # o log nunca derruba a rodada
        print("log falhou:", e, file=sys.stderr)


def modelos_disponiveis(key: str) -> list[str]:
    """Os nomes dos modelos mudam com o tempo: pergunta ao Gemini quais 'flash' de texto existem hoje (mais novo primeiro)."""
    try:
        url = f"https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key={key}"
        with urllib.request.urlopen(url, timeout=30) as r:
            lista = json.loads(r.read()).get("models", [])
    except Exception as e:
        print("lista de modelos falhou:", e, file=sys.stderr)
        return MODELOS
    bons = []
    for m in lista:
        nome = m.get("name", "").removeprefix("models/")
        if "generateContent" not in m.get("supportedGenerationMethods", []):
            continue
        if "flash" not in nome or any(x in nome for x in ("tts", "image", "live", "audio", "embedding", "thinking", "exp")):
            continue
        bons.append(nome)

    def ordem(n: str):
        import re
        v = re.search(r"gemini-(\d+(?:\.\d+)?)", n)
        return (-(float(v.group(1)) if v else 0), "lite" in n, "preview" in n, n)

    bons.sort(key=ordem)
    print("modelos flash disponíveis:", bons[:6])
    return bons[:4] or MODELOS


def gemini(prompt: str, key: str) -> tuple[dict, str]:
    corpo = json.dumps({
        "contents": [{"role": "user", "parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": 0.1, "responseMimeType": "application/json"},
    }).encode()
    ultimo = ""
    for modelo in modelos_disponiveis(key):
        for tentativa in range(3):
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{modelo}:generateContent?key={key}"
            req = urllib.request.Request(url, data=corpo, headers={"Content-Type": "application/json"})
            try:
                with urllib.request.urlopen(req, timeout=240) as r:
                    data = json.loads(r.read())
                texto = data["candidates"][0]["content"]["parts"][0]["text"]
                return json.loads(texto), modelo
            except urllib.error.HTTPError as e:
                ultimo = f"{modelo} HTTP {e.code}: {e.read()[:300]!r}"
                print(ultimo, file=sys.stderr)
                if e.code in (404, 400) or (e.code == 503 and tentativa >= 1):
                    break  # modelo indisponível ou sobrecarregado: passa para o próximo
                time.sleep(10 if e.code == 503 else 20 * (tentativa + 1))  # 429/5xx: espera e tenta de novo
            except Exception as e:  # resposta fora do formato
                ultimo = f"{modelo}: {e}"
                time.sleep(5)
    raise RuntimeError(f"Gemini não respondeu: {ultimo}")


def linha(p: dict) -> str:
    return f"{p['id']} | {p['loja']} | {p.get('vendedor') or '-'} | R$ {p.get('preco')} | {p['titulo']}"


def montar_prompt(lote: dict) -> str:
    cats = "\n".join(f"- {c['key']}: {c['label']}" for c in lote["categorias"])
    novos = "\n".join(linha(p) for p in lote["novos"])
    fila = "\n".join(linha(p) for p in lote["na_fila"])
    licoes = "\n".join(f"- {a['regra']}" for a in (lote.get("aprendizados") or []))
    return f"""Você confere os produtos que um site brasileiro de ofertas acabou de encontrar nas lojas (Shopee, Mercado Livre e outras).

LIÇÕES DE ERROS ANTERIORES (siga todas):
{licoes or "(nenhuma)"}

CATEGORIAS QUE JÁ EXISTEM (chave: nome):
{cats}

PRODUTOS NOVOS (id | loja | vendedor | preço | título):
{novos}

PRODUTOS QUE JÁ ESTÃO NA FILA OU SAÍRAM NOS ÚLTIMOS 3 DIAS (id | loja | vendedor | preço | título):
{fila or "(nenhum)"}

TAREFA 1 — CATEGORIA de cada produto NOVO, pelo que o produto É (não pela palavra que achou ele):
- Use a chave de uma categoria existente sempre que ela servir bem.
- Só se nenhuma servir, proponha uma categoria nova em "nova": nome curto do TIPO de produto, em português, 1 ou 2 palavras,
  como uma seção de loja (ex.: "Pet", "Ferramentas", "Bebês", "Papelaria"). Nunca marca, nunca nome do produto,
  nunca "Outros", "Diversos" ou "Variados". Produtos parecidos deste lote vão para a MESMA categoria nova.

TAREFA 2 — REPETIDOS: agrupe anúncios do MESMO produto (mesmo item, mesma versão), inclusive de lojas ou vendedores diferentes.
- Compare os novos entre si e com os da fila.
- NÃO é repetido quando muda qualquer variação: kit x unidade, quantidade, tamanho, volume (100 ml x 200 ml), cor, aroma/fragrância,
  modelo ou composição do kit. Preço muito diferente (mais de 15%) normalmente indica variação.
- Na dúvida, NÃO agrupe.

Responda SÓ com JSON neste formato:
{{"categorias": [{{"id": <id>, "categoria": "<chave existente ou null>", "nova": "<nome da nova ou null>"}}],
  "grupos": [[<id>, <id>], ...]}}
"categorias" precisa ter TODOS os produtos novos. "grupos" só com grupos de 2 ou mais ids."""


def validar(res: dict, lote: dict) -> dict:
    novos = {int(p["id"]) for p in lote["novos"]}
    todos = novos | {int(p["id"]) for p in lote["na_fila"]}
    chaves = {c["key"] for c in lote["categorias"]}
    cats = []
    for c in res.get("categorias", []):
        try:
            i = int(c.get("id"))
        except (TypeError, ValueError):
            continue
        if i not in novos:
            continue
        chave = c.get("categoria") if c.get("categoria") in chaves else None
        nova = (c.get("nova") or "").strip() if not chave else None
        if nova and (len(nova) > 30 or nova.lower() in {"outros", "diversos", "variados", "geral"}):
            nova = None
        cats.append({"id": i, "categoria": chave, "nova": nova or None})
    vistos = {c["id"] for c in cats}
    cats += [{"id": i, "categoria": None, "nova": None} for i in novos - vistos]  # conferido, mantém a categoria atual
    grupos = []
    for g in res.get("grupos", []):
        ids = sorted({int(x) for x in g if str(x).lstrip("-").isdigit() and int(x) in todos})
        if len(ids) >= 2 and any(i in novos for i in ids):
            grupos.append(ids)
    return {"categorias": cats, "grupos": grupos}


def acervo(key: str, rodadas: int = 6) -> None:
    """Põe na categoria certa os produtos ativos ainda não conferidos (até 6 lotes de 300 por rodada)."""
    for rodada in range(rodadas):
        inicio = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        lote = api({"action": "acervo_lote", "limit": 300})
        itens = lote.get("itens") or []
        if not itens:
            print("acervo: nada mais para recategorizar")
            return
        fake = {"categorias": lote["categorias"], "na_fila": [], "aprendizados": lote.get("aprendizados") or [],
                "novos": [{"id": i + 1, **p} for i, p in enumerate(itens)]}
        prompt = montar_prompt(fake).split("TAREFA 2")[0] + (
            'Responda SÓ com JSON: {"categorias": [{"id": <id>, "categoria": "<chave existente ou null>", "nova": "<nome da nova ou null>"}]}'
            "\nInclua TODOS os produtos.")
        res, modelo = gemini(prompt, key)
        final = validar({"categorias": res.get("categorias", []), "grupos": []}, fake)
        por_pid = [{"pid": itens[c["id"] - 1]["pid"], "categoria": c["categoria"], "nova": c["nova"]}
                   for c in final["categorias"]]
        salvo = api({"action": "acervo_salvar", "resultado": {"categorias": por_pid}, "modelo": modelo, "started_at": inicio})
        print(f"acervo rodada {rodada + 1}:", json.dumps(salvo, ensure_ascii=False))
        if not salvo.get("conferidos"):
            return  # nada andou: evita repetir o mesmo lote


def main() -> None:
    inicio = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    key = os.environ.get("GEMINI_API_KEY", "")
    if os.environ.get("MODO") == "acervo":
        if not key:
            raise SystemExit("sem chave do Gemini")
        acervo(key)
        return
    lote = api({"action": "conferente_lote", "limit": 400})
    if not lote.get("ok"):
        raise SystemExit(f"lote: {lote}")
    if not lote.get("novos"):
        print("nada novo para conferir")
        if key:
            acervo(key, rodadas=2)
        return
    if not key:
        log(False, "GEMINI_API_KEY não cadastrada nos segredos do factor-reels; a aprovação segue sem conferência em 90 min.")
        raise SystemExit("sem chave do Gemini")
    try:
        res, modelo = gemini(montar_prompt(lote), key)
        final = validar(res, lote)
    except Exception as e:
        log(False, f"conferência não terminou: {e}. A aprovação segue sem conferência em 90 min.")
        raise
    salvo = api({"action": "conferente_salvar", "resultado": final, "modelo": modelo, "started_at": inicio})
    print(json.dumps({"novos": len(lote["novos"]), "grupos": final["grupos"], "salvo": salvo}, ensure_ascii=False))
    if not salvo.get("ok"):
        raise SystemExit(f"salvar: {salvo}")
    # Sobra de tempo: confere mais um pouco do acervo antigo (até todo produto ativo estar na categoria certa).
    try:
        acervo(key, rodadas=2)
    except Exception as e:
        print("acervo depois da busca:", e, file=sys.stderr)


if __name__ == "__main__":
    main()
