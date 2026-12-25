// Tema "garrafa" (Reels #107, GUT #234): o que segura o calor da garrafa térmica é o nada.
// Cena 3D (cenas/Garrafa3D.tsx) + títulos + cartelas do fim + cortes + alfinete do segredo.
import React from "react";
import { Garrafa3D, fimP2, hookEnd, janelas } from "../cenas/Garrafa3D";
import { centro, eo, Mascara, OURO, slam, sombra, VERMELHO, type Bloco } from "../kit";
import type { ExplicaProps } from "../types";
import type { TemaCinema } from "./tipo";

const anton = (size: number, color = "#fff"): React.CSSProperties => ({ fontFamily: "Anton", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });
const serif = (size: number, color = OURO): React.CSSProperties => ({ fontFamily: "Instrument Serif", fontStyle: "italic", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });
const AZUL = "#8fcaff";

// contador das 3 barreiras (vácuo, espelho, tampa)
const Passo: React.FC<{ n: number; k: number }> = ({ n, k }) => (
  <div style={{ display: "flex", gap: 14, marginBottom: 18, opacity: eo(k / 0.3) }}>
    {[1, 2, 3].map((i) => (
      <div key={i} style={{ width: 72, height: 12, borderRadius: 6, background: i <= n ? OURO : "rgba(255,255,255,.25)", boxShadow: i === n ? "0 0 18px rgba(241,196,107,.8)" : "none" }} />
    ))}
  </div>
);

// 10 títulos, cada um na sua janela (as mesmas que a cena usa para liberar os closes)
type T = { a: string; cor?: string; size?: number; b: string; bcor?: string; passo?: number };
const LISTA: T[] = [
  { a: "O NADA", size: 210, b: "segura o calor", bcor: OURO },
  { a: "2 PAREDES", size: 185, b: "uma dentro da outra", bcor: "#f2ead8" },
  { a: "VÁCUO", cor: AZUL, size: 200, b: "quase sem ar", bcor: "#f2ead8", passo: 1 },
  { a: "QUASE NADA", size: 165, b: "o calor quase não passa", bcor: OURO, passo: 1 },
  { a: "ESPELHO", cor: OURO, size: 190, b: "o calor volta pro café", bcor: "#f2ead8", passo: 2 },
  { a: "A TAMPA", size: 190, b: "o ar não leva o calor", bcor: OURO, passo: 3 },
  { a: "GELADO", cor: AZUL, size: 200, b: "vale também", bcor: "#f2ead8" },
  { a: "O PASSO", cor: VERMELHO, size: 190, b: "que quase ninguém faz", bcor: "#f2ead8" },
  { a: "ESCALDE", cor: OURO, size: 200, b: "com água quente", bcor: "#f2ead8" },
  { a: "SÓ ENTÃO", size: 185, b: "o café", bcor: OURO },
];

const titulos = (p: ExplicaProps): Bloco[] => {
  const c = (k: string) => p.cues[k] ?? 999;
  return janelas(c).map(([de, ate], i) => {
    const x = LISTA[i];
    return {
      de,
      ate,
      render: (k: number, _t: number, s: number) => (
        <div style={{ ...centro, opacity: 1 - s }}>
          {x.passo ? <Passo n={x.passo} k={k} /> : null}
          <div style={{ ...anton(x.size ?? 160, x.cor ?? "#fff"), transform: `scale(${slam(k)})` }}>{x.a}</div>
          <Mascara texto={x.b} k={k - 0.22} estilo={serif(x.b.length > 20 ? 84 : 96, x.bcor ?? "#f2ead8")} />
        </div>
      ),
    } as Bloco;
  });
};

// este roteiro não promete parte 2: a 1ª cartela do fim mostra o jeito certo
const parte2 = (
  <>
    <div style={{ fontWeight: 500, fontSize: 34, letterSpacing: "0.12em", color: OURO }}>O CERTO</div>
    <div style={{ fontWeight: 600, fontSize: 70, lineHeight: 1.08, marginTop: 10 }}>
      escalde <span style={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontWeight: 400, color: "#F1DDB4" }}>antes</span>
    </div>
    <div style={{ fontWeight: 500, fontSize: 42, marginTop: 14, opacity: 0.9 }}>e o café demora mais pra esfriar</div>
  </>
);

const proximo = (
  <>
    <div style={{ fontWeight: 600, fontSize: 70, lineHeight: 1.12 }}>
      Comenta o <span style={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontWeight: 400, color: "#F1DDB4" }}>objeto</span>
    </div>
    <div style={{ fontWeight: 500, fontSize: 42, marginTop: 16, opacity: 0.85 }}>o mais pedido vira o próximo</div>
  </>
);

export const garrafa: TemaCinema = {
  Cena: Garrafa3D,
  titulos,
  fim: { parte2, proximo },
  cortes: (c) => {
    const f = (k: string) => c[k] ?? 999;
    const fimT = janelas(f).map(([, ate]) => ate + 0.08);
    return [hookEnd(f), f("erro_promessa"), f("corte"), f("paredes_acendem"), f("passo_1"), f("vacuo_aparece"), f("calor_bate"), f("passo_2"), f("calor_reflete"),
      f("passo_3"), f("tampa_fecha"), f("agua_gelada"), f("erro_revela"), f("agua_escalda"), f("agua_sai"), f("cafe_entra"), fimP2(f), f("end"), ...fimT].filter((x) => x < 900).sort((a, b) => a - b);
  },
  alfinete: (c) => ({ de: c.erro_promessa ?? 999, ate: (c.erro_revela ?? 999) - 0.1, rotulo: "O PASSO: ???" }),
};
