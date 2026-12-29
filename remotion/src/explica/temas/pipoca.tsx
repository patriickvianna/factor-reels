// Tema "pipoca" (Reels #111, GUT #234): cada grão de pipoca é uma panela de pressão; o grão que sobra tem trinca na casca.
// Cena 3D (cenas/Pipoca3D.tsx) + títulos + cartelas do fim + cortes + alfinete do segredo.
import React from "react";
import { fimP2, hookEnd, janelas, Pipoca3D } from "../cenas/Pipoca3D";
import { centro, eo, Mascara, OURO, slam, sombra, VERMELHO, type Bloco } from "../kit";
import type { ExplicaProps } from "../types";
import type { TemaCinema } from "./tipo";

const anton = (size: number, color = "#fff"): React.CSSProperties => ({ fontFamily: "Anton", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });
const serif = (size: number, color = OURO): React.CSSProperties => ({ fontFamily: "Instrument Serif", fontStyle: "italic", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });

// contador dos 3 passos (calor, pressão, estouro)
const Passo: React.FC<{ n: number; k: number }> = ({ n, k }) => (
  <div style={{ display: "flex", gap: 14, marginBottom: 18, opacity: eo(k / 0.3) }}>
    {[1, 2, 3].map((i) => (
      <div key={i} style={{ width: 72, height: 12, borderRadius: 6, background: i <= n ? OURO : "rgba(255,255,255,.25)", boxShadow: i === n ? "0 0 18px rgba(241,196,107,.8)" : "none" }} />
    ))}
  </div>
);

// 8 títulos, cada um na sua janela (as mesmas que a cena usa para liberar o terço de cima)
type T = { a: string; cor?: string; size?: number; b: string; bcor?: string; passo?: number };
const LISTA: T[] = [
  { a: "PANELA DE PRESSÃO", size: 118, b: "dentro de cada grão", bcor: OURO },
  { a: "SOBRA", cor: VERMELHO, size: 220, b: "o grão que não estoura", bcor: "#f2ead8" },
  { a: "CASCA DURA", size: 170, b: "quase sem poros", bcor: OURO },
  { a: "14%", size: 240, b: "do peso é água", bcor: OURO },
  { a: "CALOR", size: 210, b: "a água vira vapor", bcor: "#f2ead8", passo: 1 },
  { a: "180 °C", size: 220, b: "a casca não aguenta", bcor: OURO, passo: 2 },
  { a: "50x", size: 240, b: "o amido cresce e endurece", bcor: "#f2ead8", passo: 3 },
  { a: "TRINCA", cor: VERMELHO, size: 210, b: "o vapor escapa por ali", bcor: "#f2ead8" },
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

// este roteiro não promete parte 2: a 1ª cartela do fim mostra o erro
const parte2 = (
  <>
    <div style={{ fontWeight: 500, fontSize: 34, letterSpacing: "0.12em", color: OURO }}>O GRÃO QUE SOBRA</div>
    <div style={{ fontWeight: 600, fontSize: 70, lineHeight: 1.08, marginTop: 10 }}>
      tem <span style={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontWeight: 400, color: "#F1DDB4" }}>trinca</span> ou pouca água
    </div>
    <div style={{ fontWeight: 500, fontSize: 42, marginTop: 14, opacity: 0.9 }}>o vapor escapa e a pressão não sobe</div>
  </>
);

const proximo = (
  <>
    <div style={{ fontWeight: 600, fontSize: 70, lineHeight: 1.12 }}>
      Comenta a <span style={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontWeight: 400, color: "#F1DDB4" }}>comida</span>
    </div>
    <div style={{ fontWeight: 500, fontSize: 42, marginTop: 16, opacity: 0.85 }}>a mais pedida vira o próximo</div>
  </>
);

export const pipoca: TemaCinema = {
  Cena: Pipoca3D,
  titulos,
  fim: { parte2, proximo },
  cortes: (c) => {
    const f = (k: string) => c[k] ?? 999;
    const fimT = janelas(f).map(([, ate]) => ate + 0.08);
    return [hookEnd(f), f("erro_promessa"), f("corte"), f("casca_acende"), f("amido_acende"), f("agua_acende"), f("passo_1"), f("vapor_forma"), f("passo_2"), f("casca_rompe"),
      f("passo_3"), f("pipoca_cresce"), f("pipoca_endurece"), f("erro_revela"), f("vapor_escapa"), fimP2(f), f("grao_seco"), f("end"), ...fimT]
      .filter((x) => x < 900).sort((a, b) => a - b);
  },
  alfinete: (c) => ({ de: c.erro_promessa ?? 999, ate: (c.erro_revela ?? 999) - 0.1, rotulo: "O GRÃO QUE SOBRA: ???" }),
};
