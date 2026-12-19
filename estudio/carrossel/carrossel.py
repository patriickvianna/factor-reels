# Estúdio de Design (GUT #311 e #313): monta o carrossel de ofertas do feed em PNG 1080x1350.
# Um carrossel = UM estilo (A Revista, B Pop ou C Caderno), escolhido pela categoria (manual-design.md, seção 4b).
# Cards: capa (só problema, promessa e contador) · um por produto (3 a 6) · resumo para salvar · último card.
# Sem preço em nenhum card. Selo "publi" na capa e no último card (CONAR 2026). Loja vem do cadastro.
# Uso: python carrossel.py pedido.json saida/
import html, json, sys, urllib.request
from pathlib import Path

E = html.escape
W, H = 1080, 1350

FONTES = {
    "A": "family=Instrument+Serif:ital@0;1&family=Inter:wght@400;600;700",
    "B": "family=Anton&family=Archivo:wght@500;700;800",
    "C": "family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,800&family=Caveat:wght@600",
}

def vendidos(n):
    if not n: return ""
    n = int(n)
    return f"+{n // 1000} mil vendidos" if n >= 1000 else f"+{n} vendidos"

def ranking(r):
    if not r: return ""
    r = int(r)
    # sem "3º"/"8º": o número grande do card é a ordem da lista e não pode brigar com o ranking da loja
    return "o mais vendido da categoria" if r == 1 else ("entre os 3 mais vendidos" if r <= 3 else ("entre os 10 mais vendidos" if r <= 10 else ""))

def nota(n):
    return f"★ {float(n):.1f}".replace(".", ",") if n else ""

def pagina(estilo, corpo):
    return f"""<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?{FONTES[estilo]}&display=swap" rel="stylesheet">
<style>html,body{{margin:0;padding:0}} *{{box-sizing:border-box}} .card{{width:{W}px;height:{H}px;position:relative;overflow:hidden}}</style>
</head><body>{corpo}</body></html>"""

# ---------------- A · Revista ----------------
def a_topo(secao, cont, publi=False):
    selo = '<span style="font-size:22px;font-weight:600;border:2px solid #231B16;border-radius:999px;padding:6px 18px">publi</span>' if publi else ""
    return f"""<div style="position:absolute;top:64px;left:72px;right:72px;display:flex;justify-content:space-between;align-items:center">
<span style="font-size:24px;font-weight:700;letter-spacing:6px">FACTOR · {E(secao.upper())}</span>
<div style="display:flex;gap:16px;align-items:center">{selo}<span style="font-size:24px;font-weight:600">{cont}</span></div></div>"""

def a_capa(p, cont, n):
    c = p["capa"]
    return f"""<div class="card" style="background:#F3ECE2;font-family:Inter,sans-serif;color:#231B16">{a_topo(p['secao'], cont, True)}
<h1 style="position:absolute;top:190px;left:72px;right:72px;margin:0;font-family:'Instrument Serif',serif;font-weight:400;font-size:168px;line-height:.9;letter-spacing:-3px">{E(c['problema'])} <span style="font-style:italic;color:#A8452A">{E(c.get('destaque',''))}</span></h1>
<span style="position:absolute;right:30px;bottom:150px;font-family:'Instrument Serif',serif;font-style:italic;font-size:520px;line-height:.8;color:#E6D9C7">{n}</span>
<div style="position:absolute;left:72px;right:72px;bottom:96px;display:flex;flex-direction:column;gap:28px">
<div style="height:2px;background:#231B16"></div>
<span style="font-size:24px;font-weight:700;letter-spacing:6px;color:#A8452A">{E(c['etiqueta'].upper())}</span>
<div style="display:flex;justify-content:space-between;align-items:flex-end;gap:40px">
<p style="margin:0;font-family:'Instrument Serif',serif;font-size:76px;line-height:1;max-width:760px">{E(c['promessa'])} <span style="font-style:italic">{E(c.get('promessa_destaque',''))}</span></p>
<svg width="120" height="48" viewBox="0 0 120 48" style="flex:none;margin-bottom:10px"><path d="M2 24h112M92 4l22 20-22 20" fill="none" stroke="#231B16" stroke-width="3"/></svg>
</div></div></div>"""

def a_produto(p, it, i, cont):
    rk = ranking(it.get("ranking"))
    chips = "".join(f'<span style="font-size:28px;font-weight:600;{s}border-radius:999px;padding:9px 24px">{E(t)}</span>'
                    for t, s in [(nota(it.get('nota')), "background:#231B16;color:#F3ECE2;"), (vendidos(it.get('vendidos')), "border:2px solid #231B16;"), (it['loja'], "border:2px solid #231B16;")] if t)
    return f"""<div class="card" style="background:#F3ECE2;font-family:Inter,sans-serif;color:#231B16">{a_topo(p['secao'], cont)}
<span style="position:absolute;top:120px;left:60px;font-family:'Instrument Serif',serif;font-size:360px;line-height:1;color:#E4D6C4">{i:02d}</span>
<div style="position:absolute;top:140px;right:40px;width:600px;height:660px;border-radius:300px 300px 0 0;background:#E9DCCB"></div>
<div style="position:absolute;top:170px;right:70px;width:540px;height:620px;display:flex;align-items:center;justify-content:center"><img src="{it['foto_local']}" style="max-width:100%;max-height:100%"></div>
<div style="position:absolute;left:72px;right:72px;bottom:80px;display:flex;flex-direction:column;gap:24px">
{f'<span style="font-size:24px;font-weight:700;letter-spacing:4px;color:#A8452A">{E(rk.upper())}</span>' if rk else ''}
<h2 style="margin:0;font-family:'Instrument Serif',serif;font-weight:400;font-size:92px;line-height:.95">{E(it['nome'])} <span style="font-style:italic">{E(it.get('nome_destaque',''))}</span></h2>
<p style="margin:0;font-size:36px;line-height:1.35;max-width:880px">{E(it['beneficio'])}</p>
<div style="display:flex;gap:16px;flex-wrap:wrap">{chips}</div></div></div>"""

def a_resumo(p, cont):
    linhas = "".join(f"""<div style="display:flex;gap:28px;align-items:center;border-top:2px solid #D9CBB8;padding:20px 0">
<span style="font-family:'Instrument Serif',serif;font-size:64px;width:80px;color:#A8452A">{i:02d}</span>
<div style="width:120px;height:120px;display:flex;align-items:center;justify-content:center;flex:none"><img src="{it['foto_local']}" style="max-width:100%;max-height:100%"></div>
<div style="display:flex;flex-direction:column;gap:6px"><span style="font-family:'Instrument Serif',serif;font-size:44px;line-height:1">{E(it['nome'])} {E(it.get('nome_destaque',''))}</span><span style="font-size:26px">{E(it['beneficio_curto'])}</span></div></div>"""
                     for i, it in enumerate(p["produtos"], 1))
    return f"""<div class="card" style="background:#F3ECE2;font-family:Inter,sans-serif;color:#231B16">{a_topo(p['secao'], cont)}
<div style="position:absolute;top:150px;left:72px;right:72px;display:flex;flex-direction:column;gap:16px">
<h2 style="margin:0 0 24px;font-family:'Instrument Serif',serif;font-weight:400;font-size:110px;line-height:.95">{E(p['resumo']['titulo'])} <span style="font-style:italic;color:#A8452A">{E(p['resumo'].get('destaque',''))}</span></h2>
{linhas}</div></div>"""

def a_final(p, cont):
    f = p["final"]
    return f"""<div class="card" style="background:#231B16;font-family:Inter,sans-serif;color:#F3ECE2;padding:64px 72px;display:flex;flex-direction:column;justify-content:space-between">
<div style="display:flex;justify-content:space-between"><span style="font-size:24px;font-weight:700;letter-spacing:6px">FACTOR · {E(p['secao'].upper())}</span><span style="font-size:24px;font-weight:600">{cont}</span></div>
<div style="display:flex;flex-direction:column;gap:40px">
<h2 style="margin:0;font-family:'Instrument Serif',serif;font-weight:400;font-size:132px;line-height:.95;letter-spacing:-2px">{E(f['chamada'])} <span style="font-style:italic;color:#E9B79F">{E(f.get('chamada_destaque',''))}</span></h2>
<p style="margin:0;font-size:36px;line-height:1.4;max-width:780px">{E(f['sub'])}</p></div>
<div style="display:flex;justify-content:space-between;align-items:center;border-top:2px solid #5A4A40;padding-top:32px">
<span style="font-size:40px;font-weight:700">@factorofertas</span><span style="font-size:26px;color:#CBBBAA">publi · links de afiliado</span></div></div>"""

# ---------------- B · Pop ----------------
def b_topo(cont, publi=False):
    selo = '<span style="font-size:22px;font-weight:700;background:#141414;color:#F05A1A;border-radius:999px;padding:6px 18px">publi</span>' if publi else ""
    return f"""<div style="position:absolute;top:56px;left:64px;right:64px;display:flex;justify-content:space-between;align-items:center">
<span style="font-size:26px;font-weight:800;letter-spacing:2px">FACTOR</span><div style="display:flex;gap:14px;align-items:center">{selo}<span style="font-size:26px;font-weight:800">{cont}</span></div></div>"""

def b_capa(p, cont, n):
    c = p["capa"]
    return f"""<div class="card" style="background:#F05A1A;font-family:Archivo,sans-serif;color:#141414">{b_topo(cont, True)}
<h1 style="position:absolute;top:110px;left:56px;right:40px;margin:0;font-family:Anton,sans-serif;font-weight:400;line-height:.86;text-transform:uppercase">
<span style="display:block;font-size:{c.get('tamanho_problema',300)}px;letter-spacing:-3px">{E(c['problema'])}</span>
<span style="display:block;margin-top:24px;font-size:120px;color:#FFF1E6">{E(c.get('destaque',''))}</span></h1>
<div style="position:absolute;left:64px;right:64px;bottom:90px;display:flex;flex-direction:column;gap:32px">
<div style="align-self:flex-start;background:#141414;color:#FFF1E6;font-size:28px;font-weight:800;letter-spacing:3px;padding:12px 22px;transform:rotate(-2deg)">{E(c['etiqueta'].upper())}</div>
<p style="margin:0;font-family:Anton,sans-serif;font-size:110px;line-height:.95;text-transform:uppercase">{E(c['promessa'])} {E(c.get('promessa_destaque',''))}</p>
<div style="display:flex;justify-content:space-between;align-items:center"><span style="font-size:30px;font-weight:800">um por card</span>
<span style="width:150px;height:150px;border-radius:50%;background:#FFF1E6;display:flex;align-items:center;justify-content:center;font-family:Anton,sans-serif;font-size:44px;transform:rotate(-8deg)">ARRASTA</span></div></div></div>"""

def b_produto(p, it, i, cont):
    return f"""<div class="card" style="background:#FFF1E6;font-family:Archivo,sans-serif;color:#141414">{b_topo(cont)}
<span style="position:absolute;top:90px;left:48px;font-family:Anton,sans-serif;font-size:420px;line-height:1;color:#F05A1A">#{i}</span>
<div style="position:absolute;top:120px;right:40px;width:560px;height:720px;display:flex;align-items:center;justify-content:center;transform:rotate(5deg)"><img src="{it['foto_local']}" style="max-width:100%;max-height:100%"></div>
<div style="position:absolute;top:620px;left:64px;width:250px;height:250px;border-radius:50%;background:#141414;color:#FFF1E6;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;transform:rotate(-10deg)">
<span style="font-family:Anton,sans-serif;font-size:76px;line-height:1">{E(nota(it.get('nota')))}</span><span style="font-size:24px;font-weight:800">{E(vendidos(it.get('vendidos')))}</span></div>
<h2 style="position:absolute;left:64px;right:64px;bottom:210px;margin:0;font-family:Anton,sans-serif;font-weight:400;font-size:{it.get('tamanho_nome',96)}px;line-height:.95;text-transform:uppercase">{E(it['nome'])} {E(it.get('nome_destaque',''))}</h2>
<div style="position:absolute;left:0;right:0;bottom:0;height:170px;background:#F05A1A;display:flex;align-items:center;justify-content:space-between;padding:0 64px;gap:24px">
<span style="font-size:36px;font-weight:800;line-height:1.15">{E(it['beneficio_curto'])}</span>
<span style="font-size:24px;font-weight:800;background:#141414;color:#FFF1E6;border-radius:999px;padding:10px 22px;white-space:nowrap">{E(it['loja'])}</span></div></div>"""

def b_resumo(p, cont):
    linhas = "".join(f"""<div style="display:flex;gap:28px;align-items:center;background:#FFF1E6;border-radius:20px;padding:18px 28px">
<span style="font-family:Anton,sans-serif;font-size:72px;color:#F05A1A;width:90px">#{i}</span>
<div style="width:110px;height:110px;display:flex;align-items:center;justify-content:center;flex:none"><img src="{it['foto_local']}" style="max-width:100%;max-height:100%"></div>
<div style="display:flex;flex-direction:column;gap:4px"><span style="font-family:Anton,sans-serif;font-size:40px;text-transform:uppercase;line-height:1">{E(it['nome'])}</span><span style="font-size:26px;font-weight:700">{E(it['beneficio_curto'])}</span></div></div>"""
                     for i, it in enumerate(p["produtos"], 1))
    return f"""<div class="card" style="background:#F05A1A;font-family:Archivo,sans-serif;color:#141414">{b_topo(cont)}
<div style="position:absolute;top:140px;left:64px;right:64px;display:flex;flex-direction:column;gap:18px">
<h2 style="margin:0 0 20px;font-family:Anton,sans-serif;font-weight:400;font-size:120px;line-height:.9;text-transform:uppercase">{E(p['resumo']['titulo'])} <span style="color:#FFF1E6">{E(p['resumo'].get('destaque',''))}</span></h2>
{linhas}</div></div>"""

def b_final(p, cont):
    f = p["final"]
    return f"""<div class="card" style="background:#10213A;font-family:Archivo,sans-serif;color:#FFF1E6;padding:56px 64px;display:flex;flex-direction:column;justify-content:space-between">
<div style="display:flex;justify-content:space-between"><span style="font-size:26px;font-weight:800;letter-spacing:2px">FACTOR</span><span style="font-size:26px;font-weight:800">{cont}</span></div>
<div style="display:flex;flex-direction:column;gap:36px">
<h2 style="margin:0;font-family:Anton,sans-serif;font-weight:400;font-size:160px;line-height:.9;text-transform:uppercase">{E(f['chamada'])} <span style="color:#F05A1A">{E(f.get('chamada_destaque',''))}</span></h2>
<p style="margin:0;font-size:40px;font-weight:700;line-height:1.3;max-width:840px">{E(f['sub'])}</p></div>
<div style="display:flex;flex-direction:column;gap:20px">
<div style="background:#F05A1A;color:#141414;border-radius:24px;padding:32px 40px;display:flex;justify-content:space-between;align-items:center;gap:24px">
<span style="font-size:38px;font-weight:800;line-height:1.15">Links no Telegram e nos stories</span><span style="font-family:Anton,sans-serif;font-size:52px">@factorofertas</span></div>
<span style="font-size:24px;color:#C9D2E0">publi · links de afiliado</span></div></div>"""

# ---------------- C · Caderno ----------------
PAPEL = "background-color:#FBFAF6;background-image:linear-gradient(#ECE9E0 2px,transparent 2px),linear-gradient(90deg,#ECE9E0 2px,transparent 2px);background-size:54px 54px;"

def c_topo(cont, publi=False):
    selo = '<span style="font-size:22px;font-weight:800;border:3px solid #1D1D1B;border-radius:10px;padding:4px 14px">publi</span>' if publi else ""
    return f"""<div style="position:absolute;top:60px;left:72px;right:72px;display:flex;justify-content:space-between;align-items:center">
<span style="font-size:26px;font-weight:800">factor ofertas</span><div style="display:flex;gap:14px;align-items:center">{selo}<span style="font-size:26px;font-weight:800">{cont}</span></div></div>"""

def marca(texto, destaque):
    t = E(texto)
    if destaque and destaque in texto:
        t = t.replace(E(destaque), f'<span style="background:#FFE45C;padding:0 12px;border-radius:8px">{E(destaque)}</span>', 1)
    return t

def c_capa(p, cont, n):
    c = p["capa"]
    return f"""<div class="card" style="{PAPEL}font-family:'Bricolage Grotesque',sans-serif;color:#1D1D1B">{c_topo(cont, True)}
<h1 style="position:absolute;top:150px;left:72px;right:72px;margin:0;font-weight:800;font-size:112px;line-height:1;letter-spacing:-2px">{marca(c['problema'], c.get('destaque'))}</h1>
<div style="position:absolute;left:120px;top:770px;width:560px;height:370px;background:#FFE45C;box-shadow:0 12px 30px rgba(0,0,0,.12);transform:rotate(-3deg);padding:48px 44px;display:flex;flex-direction:column;justify-content:space-between">
<span style="position:absolute;top:-20px;left:210px;width:140px;height:42px;background:rgba(255,255,255,.6);transform:rotate(3deg)"></span>
<span style="font-size:30px;font-weight:800;letter-spacing:2px">{E(c['etiqueta'].upper())}</span>
<span style="font-size:68px;font-weight:800;line-height:1">{E(c['promessa'])} {E(c.get('promessa_destaque',''))}</span></div>
<span style="position:absolute;left:710px;top:690px;width:320px;font-family:Caveat,cursive;font-size:56px;line-height:1.05;transform:rotate(4deg)">{E(c.get('nota_mao','um por card'))}</span>
<svg style="position:absolute;left:740px;top:960px" width="200" height="200" viewBox="0 0 200 200"><path d="M20 10 C 60 120, 110 150, 180 170 M180 170 L 156 150 M180 170 L 152 184" fill="none" stroke="#1D1D1B" stroke-width="5" stroke-linecap="round"/></svg>
<span style="position:absolute;right:72px;bottom:60px;font-family:Caveat,cursive;font-size:56px">arrasta →</span></div>"""

def c_produto(p, it, i, cont):
    rk = ranking(it.get("ranking"))
    partes = []
    if it.get("nota"): partes.append("nota " + nota(it["nota"]).replace("★ ", ""))
    if it.get("vendidos"): partes.append("e " + vendidos(it["vendidos"]).replace(" vendidos", "") + " pessoas já levaram")
    mao = " ".join(partes)
    return f"""<div class="card" style="{PAPEL}font-family:'Bricolage Grotesque',sans-serif;color:#1D1D1B">{c_topo(cont)}
<div style="position:absolute;left:130px;top:150px;width:580px;height:680px;background:#fff;box-shadow:0 12px 36px rgba(0,0,0,.12);transform:rotate(-3deg);display:flex;align-items:center;justify-content:center;padding:40px">
<img src="{it['foto_local']}" style="max-width:100%;max-height:100%">
<span style="position:absolute;top:-20px;left:220px;width:150px;height:44px;background:rgba(255,228,92,.75);transform:rotate(3deg)"></span></div>
<span style="position:absolute;right:60px;top:250px;width:250px;font-family:Caveat,cursive;font-size:52px;line-height:1.05;transform:rotate(5deg)">{E(mao)}</span>
<svg style="position:absolute;right:270px;top:520px" width="110" height="90" viewBox="0 0 110 90"><path d="M100 10 C 70 20, 40 40, 14 76 M14 76 L 16 58 M14 76 L 32 72" fill="none" stroke="#1D1D1B" stroke-width="4" stroke-linecap="round"/></svg>
<div style="position:absolute;left:72px;right:72px;bottom:80px;display:flex;flex-direction:column;gap:22px">
<span style="font-size:30px;font-weight:800">{E(rk) if rk else f'achado nº {i}'}</span>
<h2 style="margin:0;font-weight:800;font-size:80px;line-height:1;letter-spacing:-1px">{E(it['nome'])} <span style="background:#FFE45C;padding:0 10px;border-radius:8px">{E(it.get('nome_destaque',''))}</span></h2>
<p style="margin:0;font-size:36px;font-weight:500;line-height:1.35">{E(it['beneficio'])}</p>
<span style="align-self:flex-start;font-size:26px;font-weight:800;border:3px solid #1D1D1B;border-radius:10px;padding:6px 16px">{E(it['loja'])}</span></div></div>"""

def c_resumo(p, cont):
    linhas = "".join(f"""<div style="display:flex;gap:24px;align-items:center;padding:14px 0;border-bottom:3px dashed #D8D3C4">
<span style="width:48px;height:48px;border:4px solid #1D1D1B;border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:34px;font-weight:800;flex:none">✓</span>
<div style="width:110px;height:110px;display:flex;align-items:center;justify-content:center;flex:none;background:#fff"><img src="{it['foto_local']}" style="max-width:92%;max-height:92%"></div>
<div style="display:flex;flex-direction:column;gap:4px"><span style="font-size:40px;font-weight:800;line-height:1">{E(it['nome'])}</span><span style="font-size:28px;font-weight:500">{E(it['beneficio_curto'])}</span></div></div>"""
                     for it in p["produtos"])
    r = p["resumo"]
    titulo = r["titulo"] + (" " + r["destaque"] if r.get("destaque") and r["destaque"].lower() not in r["titulo"].lower() else "")
    return f"""<div class="card" style="{PAPEL}font-family:'Bricolage Grotesque',sans-serif;color:#1D1D1B">{c_topo(cont)}
<div style="position:absolute;top:150px;left:72px;right:72px;display:flex;flex-direction:column;gap:8px">
<span style="font-family:Caveat,cursive;font-size:60px;transform:rotate(-2deg);align-self:flex-start">salva essa lista</span>
<h2 style="margin:0 0 16px;font-weight:800;font-size:96px;line-height:1">{marca(titulo, r.get('destaque'))}</h2>
{linhas}</div></div>"""

def c_final(p, cont):
    f = p["final"]
    return f"""<div class="card" style="background:#FFE45C;font-family:'Bricolage Grotesque',sans-serif;color:#1D1D1B;padding:60px 72px;display:flex;flex-direction:column;justify-content:space-between">
<div style="display:flex;justify-content:space-between"><span style="font-size:26px;font-weight:800">factor ofertas</span><span style="font-size:26px;font-weight:800">{cont}</span></div>
<div style="display:flex;flex-direction:column;gap:36px">
<span style="font-family:Caveat,cursive;font-size:64px;transform:rotate(-3deg);align-self:flex-start">{E(f.get('nota_mao','conhece alguém assim?'))}</span>
<h2 style="margin:0;font-weight:800;font-size:124px;line-height:.98;letter-spacing:-2px">{E(f['chamada'])} {E(f.get('chamada_destaque',''))}</h2></div>
<div style="display:flex;flex-direction:column;gap:22px">
<div style="background:#1D1D1B;color:#FBFAF6;border-radius:18px;padding:30px 36px;display:flex;flex-direction:column;gap:8px">
<span style="font-size:40px;font-weight:800">Os links estão no Telegram e nos stories</span><span style="font-size:32px;font-weight:500">@factorofertas · {E(f['sub'])}</span></div>
<span style="font-size:24px;font-weight:500">publi · links de afiliado</span></div></div>"""

def _sem_dobra(texto, destaque):
    """Evita frase dobrada (PTK 19/12): o desenho escreve texto + destaque. Se o destaque já está no fim do texto,
    tira do texto; se está no começo ou no meio, mantém o texto inteiro e zera o destaque."""
    t, d = (texto or "").strip(), (destaque or "").strip()
    if not d:
        return t, ""
    tl, dl = t.lower(), d.lower()
    if tl.endswith(dl):
        base = t[: len(t) - len(d)].rstrip(" ,:;-")
        return (base, d) if base else (t, "")
    if dl in tl:
        return t, ""
    return t, d

def _repetido(texto, n=3):
    """Acha uma sequência de n palavras repetida no mesmo texto (revisão final antes de desenhar)."""
    w = [x.strip(".,!?:;").lower() for x in (texto or "").split()]
    vistos = set()
    for i in range(len(w) - n + 1):
        g = tuple(w[i:i + n])
        if g in vistos:
            return " ".join(g)
        vistos.add(g)
    return None

def revisar_textos(pedido):
    """Corrige campo + destaque repetidos e recusa qualquer frase que ainda saia dobrada."""
    pares = [(pedido["capa"], "problema", "destaque"), (pedido["capa"], "promessa", "promessa_destaque"),
             (pedido["resumo"], "titulo", "destaque"), (pedido["final"], "chamada", "chamada_destaque")]
    pares += [(it, "nome", "nome_destaque") for it in pedido["produtos"]]
    # No estilo C, o destaque do problema da capa e do título do resumo é marcado DENTRO da frase (marca()).
    inline = {("capa", "problema"), ("resumo", "titulo")} if pedido.get("estilo") == "C" else set()
    nomes = {id(pedido["capa"]): "capa", id(pedido["resumo"]): "resumo"}
    for obj, campo, dest in pares:
        if campo in obj:
            t, d = (obj.get(campo) or "").strip(), (obj.get(dest) or "").strip()
            if (nomes.get(id(obj)), campo) in inline and d and d.lower() in t.lower():
                frase = t
            else:
                obj[campo], obj[dest] = _sem_dobra(t, d)
                frase = f"{obj[campo]} {obj[dest]}".strip()
            r = _repetido(frase)
            if r:
                raise SystemExit(f"texto dobrado no carrossel ({campo}): '{r}' em '{frase}'")
    return pedido

ESTILOS = {
    "A": (a_capa, a_produto, a_resumo, a_final),
    "B": (b_capa, b_produto, b_resumo, b_final),
    "C": (c_capa, c_produto, c_resumo, c_final),
}

def montar(pedido, saida: Path):
    from playwright.sync_api import sync_playwright
    estilo = pedido["estilo"]
    if estilo not in ESTILOS: raise SystemExit(f"estilo inválido: {estilo}")
    n = len(pedido["produtos"])
    if not 3 <= n <= 6: raise SystemExit(f"carrossel precisa de 3 a 6 produtos (veio {n})")
    revisar_textos(pedido)  # frase dobrada nunca chega ao desenho (PTK 19/12)
    capa, produto, resumo, final = ESTILOS[estilo]
    total = n + 3
    cards = [capa(pedido, f"1/{total}", n)]
    cards += [produto(pedido, it, i, f"{i + 1}/{total}") for i, it in enumerate(pedido["produtos"], 1)]
    cards += [resumo(pedido, f"{total - 1}/{total}"), final(pedido, f"{total}/{total}")]
    saida.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        b = pw.chromium.launch(args=["--allow-file-access-from-files"])
        pg = b.new_page(viewport={"width": W, "height": H})
        for k, corpo in enumerate(cards, 1):
            f = saida / f"card{k:02d}.html"
            f.write_text(pagina(estilo, corpo), encoding="utf-8")
            pg.goto(f.as_uri(), wait_until="networkidle")
            pg.evaluate("() => document.fonts.ready")
            pg.screenshot(path=str(saida / f"{k:02d}.png"), clip={"x": 0, "y": 0, "width": W, "height": H})
            f.unlink()
        b.close()
    print("ok", pedido["id"], total, "cards")

def preparar_fotos(pedido, pasta: Path):
    from rembg import remove, new_session
    from PIL import Image
    s = new_session("isnet-general-use")
    pasta.mkdir(parents=True, exist_ok=True)
    for i, it in enumerate(pedido["produtos"], 1):
        req = urllib.request.Request(it["foto"], headers={"User-Agent": "Mozilla/5.0"})
        raw = urllib.request.urlopen(req, timeout=30).read()
        bruto = pasta / f"p{i}.img"; bruto.write_bytes(raw)
        im = remove(Image.open(bruto).convert("RGBA"), session=s)
        a = im.getchannel("A").point(lambda v: 255 if v > 24 else 0)
        if a.getbbox(): im = im.crop(a.getbbox())
        im.thumbnail((900, 900))
        dest = pasta / f"p{i}.png"; im.save(dest)
        it["foto_local"] = dest.resolve().as_uri()

if __name__ == "__main__":
    pedido = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    saida = Path(sys.argv[2]).resolve()
    preparar_fotos(pedido, saida / "_fotos")
    montar(pedido, saida)
