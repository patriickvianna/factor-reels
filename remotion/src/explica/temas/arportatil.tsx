// Tema "arportatil" (Reels #115, GUT #234): o ar-condicionado portátil esquenta ar pra esfriar o quarto.
// Cena 3D (cenas/ArPortatil3D.tsx) + títulos + cartelas do fim + cortes + alfinete do segredo.
import React from "react";
import { ArPortatil3D, fimP2, janelas } from "../cenas/ArPortatil3D";
import { centro, eo, Mascara, OURO, slam, sombra, VERMELHO, type Bloco } from "../kit";
import type { ExplicaProps } from "../types";
import type { TemaCinema } from "./tipo";

const anton = (size: number, color = "#fff"): React.CSSProperties => ({ fontFamily: "Anton", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });
const serif = (size: number, color = OURO): React.CSSProperties => ({ fontFamily: "Instrument Serif", fontStyle: "italic", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });

// contador das 3 partes (compressor, serpentina, ventilador)
const Passo: React.FC<{ n: number; k: number }> = ({ n, k }) => (
  <div style={{ display: "flex", gap: 14, marginBottom: 18, opacity: eo(k / 0.3) }}>
    {[1, 2, 3].map((i) => (
      <div key={i} style={{ width: 72, height: 12, borderRadius: 6, background: i <= n ? OURO : "rgba(255,255,255,.25)", boxShadow: i === n ? "0 0 18px rgba(241,196,107,.8)" : "none" }} />
    ))}
  </div>
);

// 7 títulos, cada um na sua janela (as mesmas que a cena usa para liberar os closes)
type T = { a: string; cor?: string; size?: number; b: string; bcor?: string; passo?: number };
const LISTA: T[] = [
  { a: "ESQUENTA", size: 200, b: "pra esfriar o quarto", bcor: OURO },
  { a: "ATÉ 30%", cor: VERMELHO, size: 200, b: "de desempenho a menos", bcor: "#f2ead8" },
  { a: "COMPRESSOR", size: 165, b: "aperta o gás", bcor: OURO, passo: 1 },
  { a: "SERPENTINA", size: 170, b: "o gás puxa o calor", bcor: "#a9dcff", passo: 2 },
  { a: "MANGUEIRA", size: 180, b: "o calor vai pra fora", bcor: "#ffb35c", passo: 3 },
  { a: "O SEGREDO", cor: VERMELHO, size: 190, b: "o ar do quarto sai junto", bcor: "#f2ead8" },
  { a: "FRESTAS", size: 200, b: "o ar quente de fora entra", bcor: "#ffb35c" },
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
          <Mascara texto={x.b} k={k - 0.22} estilo={serif(x.b.length > 18 ? 84 : 96, x.bcor ?? "#f2ead8")} />
        </div>
      ),
    } as Bloco;
  });
};

// este roteiro não promete parte 2: a 1ª cartela do fim mostra o certo
const parte2 = (
  <>
    <div style={{ fontWeight: 500, fontSize: 34, letterSpacing: "0.12em", color: OURO }}>O CERTO</div>
    <div style={{ fontWeight: 600, fontSize: 72, lineHeight: 1.08, marginTop: 10 }}>
      <span style={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontWeight: 400, color: "#F1DDB4" }}>vede</span> a janela
    </div>
    <div style={{ fontWeight: 500, fontSize: 42, marginTop: 14, opacity: 0.9 }}>mangueira curta e reta</div>
  </>
);

const proximo = (
  <>
    <div style={{ fontWeight: 600, fontSize: 70, lineHeight: 1.12 }}>
      Comenta o <span style={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontWeight: 400, color: "#F1DDB4" }}>aparelho</span>
    </div>
    <div style={{ fontWeight: 500, fontSize: 42, marginTop: 16, opacity: 0.85 }}>o mais pedido vira o próximo</div>
  </>
);

export const arportatil: TemaCinema = {
  Cena: ArPortatil3D,
  titulos,
  fim: { parte2, proximo },
  cortes: (c) => {
    const f = (k: string) => c[k] ?? 999;
    const fimT = janelas(f).map(([, ate]) => ate + 0.08);
    return [f("erro_promessa"), f("passo_1"), f("compressor_aperta"), f("passo_2"), f("ar_frio_sai"), f("passo_3"), f("ar_quente_mangueira"),
      f("erro_revela"), f("ar_quarto_sai"), f("frestas_puxam"), fimP2(f), f("mangueira_reta"), f("end"), ...fimT].filter((x) => x < 900).sort((a, b) => a - b);
  },
  alfinete: (c) => ({ de: c.erro_promessa ?? 999, ate: (c.erro_revela ?? 999) - 0.1, rotulo: "O DETALHE: ???" }),
};
