// Tema "grampeador" (Reels #109, GUT #234): quem dobra o grampo é a bigorna, a chapinha de baixo.
// Cena 3D (cenas/Grampeador3D.tsx) + títulos + cartelas do fim + cortes + alfinete do segredo.
import React from "react";
import { Grampeador3D, fimP2, hookEnd, janelas, problema, reinicio } from "../cenas/Grampeador3D";
import { centro, eo, Mascara, OURO, slam, sombra, VERMELHO, type Bloco } from "../kit";
import type { ExplicaProps } from "../types";
import type { TemaCinema } from "./tipo";

const anton = (size: number, color = "#fff"): React.CSSProperties => ({ fontFamily: "Anton", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });
const serif = (size: number, color = OURO): React.CSSProperties => ({ fontFamily: "Instrument Serif", fontStyle: "italic", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });

// contador dos 3 passos
const Passo: React.FC<{ n: number; k: number }> = ({ n, k }) => (
  <div style={{ display: "flex", gap: 14, marginBottom: 18, opacity: eo(k / 0.3) }}>
    {[1, 2, 3].map((i) => (
      <div key={i} style={{ width: 72, height: 12, borderRadius: 6, background: i <= n ? OURO : "rgba(255,255,255,.25)", boxShadow: i === n ? "0 0 18px rgba(241,196,107,.8)" : "none" }} />
    ))}
  </div>
);

// 10 títulos, cada um na sua janela (as mesmas que a cena usa para liberar o terço de cima)
type T = { a: string; cor?: string; size?: number; b: string; bcor?: string; passo?: number };
const LISTA: T[] = [
  { a: "A CHAPINHA", size: 170, b: "de baixo", bcor: OURO },
  { a: "2º LADO", cor: OURO, size: 200, b: "que quase ninguém usa", bcor: "#f2ead8" },
  { a: "3 PASSOS", size: 190, b: "a mola empurra", bcor: OURO, passo: 1 },
  { a: "APERTA", size: 200, b: "a plaquinha desce", bcor: OURO, passo: 2 },
  { a: "FURA", size: 210, b: "o papel inteiro", bcor: "#f2ead8", passo: 2 },
  { a: "BIGORNA", cor: OURO, size: 200, b: "a chapinha de baixo", bcor: "#f2ead8" },
  { a: "PRA DENTRO", size: 170, b: "o sulco entorta", bcor: OURO, passo: 3 },
  { a: "TRANCA", cor: OURO, size: 200, b: "as folhas", bcor: "#f2ead8", passo: 3 },
  { a: "RASGA", cor: VERMELHO, size: 210, b: "na hora de tirar", bcor: "#f2ead8" },
  { a: "MEIA VOLTA", cor: OURO, size: 170, b: "no pino do meio", bcor: "#f2ead8" },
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

// este roteiro não promete parte 2: a 1ª cartela do fim mostra o segredo
const parte2 = (
  <>
    <div style={{ fontWeight: 500, fontSize: 34, letterSpacing: "0.12em", color: OURO }}>O SEGREDO</div>
    <div style={{ fontWeight: 600, fontSize: 70, lineHeight: 1.08, marginTop: 10 }}>
      pontas <span style={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontWeight: 400, color: "#F1DDB4" }}>pra fora</span>
    </div>
    <div style={{ fontWeight: 500, fontSize: 42, marginTop: 14, opacity: 0.9 }}>o grampo sai bem mais fácil</div>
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

export const grampeador: TemaCinema = {
  Cena: Grampeador3D,
  titulos,
  fim: { parte2, proximo },
  cortes: (c) => {
    const f = (k: string) => c[k] ?? 999;
    const fimT = janelas(f).map(([, ate]) => ate + 0.08);
    return [hookEnd(f), f("erro_promessa"), f("passo_1"), f("mola_empurra"), f("passo_2"), f("plaquinha_desce"), f("pontas_furam"), f("bigorna_acende"),
      f("bigorna_dobra"), f("pontas_trancam"), problema(f), f("papel_rasga"), reinicio(f), f("bigorna_gira"), fimP2(f), f("pontas_fora"), f("pontas_fora") + 1.7, f("end"), ...fimT]
      .filter((x) => x < 900).sort((a, b) => a - b);
  },
  alfinete: (c) => ({ de: c.erro_promessa ?? 999, ate: (c.bigorna_gira ?? 999) - 0.1, rotulo: "O 2º LADO: ???" }),
};
