# Carrossel automático (GUT #311, item 1 aprovado pelo PTK 16/12). NÃO publica: grava como rascunho.
# 1) pega no porteiro a melhor categoria da fila (carrossel_lote: até 24 candidatos, estilo já definido pela categoria)
# 2) o Estrategista (Gemini grátis) escolhe 3 a 6 produtos de UM tema e escreve capa, cards e último card
#    seguindo os manuais (claude/manual-marketing.md e manual-design.md)
# 3) monta os cards no estilo da categoria (carrossel.py) e converte para JPEG (o Instagram só aceita JPEG)
# 4) "salvar": depois que o workflow guardou as imagens na branch estudio-fotos, grava o rascunho (carrossel_salvar)
# Uso: python auto.py montar <saida>   |   python auto.py salvar <saida>
import json, os, re, sys, time
from pathlib import Path

AQUI = Path(__file__).resolve().parent
sys.path.insert(0, str(AQUI.parents[1] / ".github" / "scripts"))
sys.path.insert(0, str(AQUI))
from conferente import api, gemini  # noqa: E402  (mesmo porteiro e mesma escolha de modelo do conferente)
import carrossel  # noqa: E402

REPO_RAW = "https://raw.githubusercontent.com/patriickvianna/factor-reels/estudio-fotos/carrosseis"
PROIBIDAS = ["descubra", "confira", "incrível", "imperdível", "nesse vídeo", "vamos lá", "não perca", "fique ligado",
             "segredo revelado", "dica de ouro", "mergulhar", "potencializar", "em resumo", "vale ressaltar", "últimas unidades", "só hoje",
             # PTK 18/12: a Factor não testa nem compra produtos (vale para toda a ferramenta)
             "testei", "testamos", "comprei", "compramos"]

ESTILO_TXT = {
    "A": "A · Revista (editorial elegante): 'destaque' continua a frase do problema em itálico; tom sofisticado.",
    "B": "B · Pop (cor chapada, letra gigante condensada): 'problema' é CURTO (1 a 2 palavras, vira letra enorme) e 'destaque' completa a ideia (até 5 palavras).",
    "C": "C · Caderno (amiga que pesquisou, marca-texto): 'destaque' é UMA palavra que já aparece dentro de 'problema' (vai com marca-texto amarelo).",
}


def log(ok, texto):
    try:
        api({"action": "log", "agent": "carrossel", "ok": ok, "step": "auto", "text": texto[-2500:]})
    except Exception as e:
        print("log falhou:", e, file=sys.stderr)


def prompt(lote):
    linhas = "\n".join(f"- id={p['id']} | {p['title']} | nota {p.get('rating')} | {p.get('sales_count')} vendidos | ranking {p.get('bestseller_rank')} | {p.get('loja')}"
                       for p in lote["produtos"])
    aprend = "\n".join(f"- {a['regra']}" for a in lote.get("aprendizados", [])[:30]) or "- (nenhum ainda)"
    return f"""Você é o Estrategista de Marketing da Factor Ofertas (perfil brasileiro de achadinhos). Monte UM carrossel de ofertas do feed.

Categoria: {lote['categoria']}. Estilo visual (já decidido pela categoria): {ESTILO_TXT[lote['estilo']]}

Candidatos (só estes; não invente produto):
{linhas}

Regras (manual de marketing aprovado pelo PTK):
1. Escolha de 3 a 6 produtos (ideal 5) que formem UM tema só, coerente para a mesma pessoa (ex.: "pele no verão", "cabelo sem frizz"). Ordene do mais forte para o mais curioso.
2. Capa SEM produto: só o PROBLEMA (ou desejo) de quem compra e a PROMESSA de que a solução está nos próximos cards. Até 8 palavras no problema. Abra uma curiosidade que só fecha arrastando; nunca entregue a resposta na capa.
3. Fale do ponto em que a pessoa está (níveis de consciência de Schwartz): na dúvida, ela sabe do problema mas não da solução.
4. Cada produto: resultado concreto para a pessoa (Hormozi: resultado sonhado, menos esforço). Use SÓ o que está no título do produto: não invente medida, efeito, prazo ou promessa.
5. Nunca preço, nunca link, nunca urgência ("só hoje", "últimas unidades", "vai acabar"), nunca exagero.
6. Voz: amiga que entende de compra online. Português falado do Brasil, frases curtas, "pra", "tá". Fala com "você". Sem emoji, sem travessão, sem lista de 3 adjetivos. Palavras proibidas: {", ".join(PROIBIDAS)}.
7. Último card: UM pedido, de preferência de envio ("manda pra quem..."), específico para quem tem esse problema.
8. Datas: estamos em {time.strftime('%d/%m/%Y')}. Pode usar a época do ano (verão, Natal, Ano Novo, volta às aulas) se fizer sentido, sem prometer prazo de entrega.

Aprendizados que já valem (não repetir erros, repetir acertos):
{aprend}

9. Legenda (Instagram e Facebook): 2 a 4 linhas curtas. A 1ª linha diz o problema com as palavras que a pessoa buscaria (a busca do Instagram lê a legenda). Termine com: "Arrasta pra ver e salva pra hora da compra." Não escreva "#publi" nem link: o robô põe sozinho.
10. {REGRA_DESTAQUE}

Responda só JSON neste formato:
{{"tema": "...",
  "legenda": "...",
  "capa": {{"problema": "...", "destaque": "...", "etiqueta": "até 4 palavras, ex.: A solução tá aqui", "promessa": "até 7 palavras", "promessa_destaque": "até 4 palavras ou vazio", "nota_mao": "frase curta escrita à mão (estilo C), até 8 palavras"}},
  "produtos": [{{"id": "...", "nome": "até 3 palavras", "nome_destaque": "até 3 palavras", "beneficio": "até 70 caracteres", "beneficio_curto": "até 32 caracteres"}}],
  "resumo": {{"titulo": "até 4 palavras", "destaque": "1 a 2 palavras"}},
  "final": {{"chamada": "até 9 palavras", "chamada_destaque": "até 3 palavras ou vazio", "sub": "até 12 palavras", "nota_mao": "até 5 palavras"}}}}"""
# PTK 19/12: frase dobrada ("Cinco achados pra organizar seu quarto organizar seu quarto"). O desenho escreve
# campo + destaque em sequência: o destaque é a CONTINUAÇÃO da frase e nunca se repete dentro do campo principal.
REGRA_DESTAQUE = "REGRA: promessa_destaque, nome_destaque, chamada_destaque e (nos estilos A e B) destaque são a CONTINUAÇÃO da frase: NUNCA repita esse pedaço dentro de promessa, nome, chamada ou problema. O texto final é campo + destaque, então leia junto e confira que nenhuma palavra sai dobrada."


def corta(t, n):
    t = re.sub(r"\s+", " ", str(t or "")).strip().replace("—", ",").replace("–", ",")
    return t if len(t) <= n else t[: n - 1].rsplit(" ", 1)[0]


def validar(res, lote):
    por_id = {p["id"]: p for p in lote["produtos"]}
    prods = [x for x in res.get("produtos", []) if x.get("id") in por_id][:6]
    if len(prods) < 3:
        raise ValueError(f"o Estrategista escolheu {len(prods)} produtos válidos (mínimo 3)")
    texto = json.dumps(res, ensure_ascii=False).lower()
    ruins = [w for w in PROIBIDAS if w in texto] + (["R$"] if "r$" in texto else [])
    if ruins:
        raise ValueError(f"texto com termo proibido: {ruins}")
    c = res["capa"]
    estilo = lote["estilo"]
    capa = {"problema": corta(c.get("problema"), 70), "destaque": corta(c.get("destaque"), 40), "etiqueta": corta(c.get("etiqueta"), 30),
            "promessa": corta(c.get("promessa"), 60), "promessa_destaque": corta(c.get("promessa_destaque"), 34), "nota_mao": corta(c.get("nota_mao"), 60)}
    if estilo == "B":
        capa["tamanho_problema"] = max(110, min(300, int(984 / max(1, len(capa["problema"])) / 0.5)))
    if estilo == "C" and capa["destaque"] not in capa["problema"]:
        capa["destaque"] = ""
    pedido = {"estilo": estilo, "secao": lote["categoria"], "capa": capa, "produtos": [],
              "resumo": {"titulo": corta(res["resumo"].get("titulo"), 34), "destaque": corta(res["resumo"].get("destaque"), 20)},
              "final": {k: corta(res["final"].get(k), n) for k, n in [("chamada", 70), ("chamada_destaque", 30), ("sub", 80), ("nota_mao", 40)]}}
    for x in prods:
        p = por_id[x["id"]]
        pedido["produtos"].append({"id": p["id"], "nome": corta(x.get("nome"), 24), "nome_destaque": corta(x.get("nome_destaque"), 22),
                                   "beneficio": corta(x.get("beneficio"), 80), "beneficio_curto": corta(x.get("beneficio_curto"), 36),
                                   "nota": p.get("rating"), "vendidos": p.get("sales_count"), "ranking": p.get("bestseller_rank"),
                                   "loja": p.get("loja") or "", "foto": p["image_url"]})
    pedido["tema"] = corta(res.get("tema"), 80)
    leg = re.sub(r"(?i)#publi\S*|https?://\S+", "", str(res.get("legenda") or "")).strip()[:1500]
    pedido["legenda"] = "#publi · links de afiliado\n\n" + leg + "\nOs links estão no Telegram (link na bio) e nos stories."
    return pedido


def montar(saida: Path):
    key = os.environ.get("GEMINI_API_KEY", "")
    lote = api({"action": "carrossel_lote", "max": 20})
    if lote.get("vazio") or not lote.get("produtos"):
        log(True, f"sem carrossel agora: {lote.get('motivo', 'fila sem categoria com 3 produtos')}")
        print("vazio"); return
    if not key:
        log(False, "GEMINI_API_KEY não cadastrada: o carrossel não foi montado."); sys.exit(1)
    erro = None
    for tentativa in range(3):
        try:
            res, modelo = gemini(prompt(lote), key)
            pedido = validar(res, lote)
            break
        except Exception as e:
            erro = str(e); print("tentativa", tentativa + 1, erro, file=sys.stderr)
    else:
        log(False, f"Estrategista falhou 3 vezes: {erro}"); sys.exit(1)
    cid = f"auto-{time.strftime('%Y%m%d-%H%M')}-{lote['niche']}"
    pedido["id"] = cid
    pasta = saida / cid
    carrossel.preparar_fotos(pedido, pasta / "_fotos")
    carrossel.montar(pedido, pasta)
    from PIL import Image
    imgs = []
    for png in sorted(pasta.glob("*.png")):
        jpg = png.with_suffix(".jpg")
        Image.open(png).convert("RGB").save(jpg, quality=92)
        png.unlink(); imgs.append(f"{REPO_RAW}/{cid}/{jpg.name}")
    for it in pedido["produtos"]: it.pop("foto_local", None)
    meta = {"niche": lote["niche"], "estilo": lote["estilo"], "produto_ids": [p["id"] for p in pedido["produtos"]],
            "pedido": pedido, "imagens": imgs, "legenda": pedido.get("legenda"), "modelo": modelo}
    (saida / "meta.json").write_text(json.dumps(meta, ensure_ascii=False), encoding="utf-8")
    import shutil; shutil.rmtree(pasta / "_fotos", ignore_errors=True)
    print("montado", cid, len(imgs), "cards")


def salvar(saida: Path):
    f = saida / "meta.json"
    if not f.exists():
        print("nada para salvar"); return
    meta = json.loads(f.read_text(encoding="utf-8"))
    modelo = meta.pop("modelo", "")
    r = api({"action": "carrossel_salvar", "carrossel": meta, "modelo": modelo})
    print("salvo", r)


if __name__ == "__main__":
    {"montar": montar, "salvar": salvar}[sys.argv[1]](Path(sys.argv[2]).resolve())
