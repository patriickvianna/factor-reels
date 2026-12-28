// Tema "ventilador" (Reels #110, GUT #234): o ventilador não esfria o ar; quem esfria é você (o suor evapora).
// Cena 3D (cenas/Ventilador3D.tsx) + títulos + cartelas do fim + cortes + alfinete do segredo.
import React from "react";
import { fimP2, hookEnd, janelas, Ventilador3D } from "../cenas/Ventilador3D";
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

// 8 títulos, cada um na sua janela (as mesmas que a cena usa para liberar o terço de cima)
type T = { a: string; cor?: string; size?: number; b: string; bcor?: string; passo?: number };
const LISTA: T[] = [
  { a: "NÃO ESFRIA", size: 170, b: "o ar do quarto", bcor: OURO },
  { a: "À TOA", cor: VERMELHO, size: 210, b: "o hábito que gasta energia", bcor: "#f2ead8" },
  { a: "3 PASSOS", size: 190, b: "o motor gira a hélice", bcor: OURO, passo: 1 },
  { a: "INCLINADAS", size: 160, b: "as pás empurram o ar", bcor: OURO, passo: 1 },
  { a: "O VENTO", size: 200, b: "leva o ar quente da pele", bcor: "#f2ead8", passo: 2 },
  { a: "SUOR", cor: OURO, size: 220, b: "evapora mais rápido", bcor: "#f2ead8", passo: 3 },
  { a: "É VOCÊ", size: 200, b: "quem esfria, não o quarto", bcor: OURO, passo: 3 },
  { a: "QUARTO VAZIO", cor: VERMELHO, size: 150, b: "não refresca ninguém", bcor: "#f2ead8" },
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
    <div style={{ fontWeight: 500, fontSize: 34, letterSpacing: "0.12em", color: OURO }}>O ERRO</div>
    <div style={{ fontWeight: 600, fontSize: 70, lineHeight: 1.08, marginTop: 10 }}>
      ligado no <span style={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontWeight: 400, color: "#F1DDB4" }}>quarto vazio</span>
    </div>
    <div style={{ fontWeight: 500, fontSize: 42, marginTop: 14, opacity: 0.9 }}>não refresca e só gasta energia</div>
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

export const ventilador: TemaCinema = {
  Cena: Ventilador3D,
  titulos,
  fim: { parte2, proximo },
  cortes: (c) => {
    const f = (k: string) => c[k] ?? 999;
    const fimT = janelas(f).map(([, ate]) => ate + 0.08);
    return [hookEnd(f), f("erro_promessa"), f("passo_1"), f("motor_gira"), f("pas_inclinadas"), f("ar_empurrado"), f("passo_2"), f("camada_sai"), f("passo_3"), f("suor_evapora"),
      f("pele_esfria"), f("erro_revela"), fimP2(f), f("energia_gasta"), f("motor_esquenta"), f("end"), ...fimT]
      .filter((x) => x < 900).sort((a, b) => a - b);
  },
  alfinete: (c) => ({ de: c.erro_promessa ?? 999, ate: (c.erro_revela ?? 999) - 0.1, rotulo: "O HÁBITO: ???" }),
};
