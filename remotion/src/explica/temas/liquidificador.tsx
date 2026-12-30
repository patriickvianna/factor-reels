// Tema "liquidificador" (Reels #112, GUT #234): a ordem que deixa a vitamina lisa.
// Cena 3D (cenas/Liquidificador3D.tsx) + títulos + cartelas do fim + cortes + alfinete do segredo.
import React from "react";
import { Liquidificador3D, fimP2, hookEnd, janelas } from "../cenas/Liquidificador3D";
import { centro, eo, Mascara, OURO, slam, sombra, VERMELHO, type Bloco } from "../kit";
import type { ExplicaProps } from "../types";
import type { TemaCinema } from "./tipo";

const anton = (size: number, color = "#fff"): React.CSSProperties => ({ fontFamily: "Anton", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });
const serif = (size: number, color = OURO): React.CSSProperties => ({ fontFamily: "Instrument Serif", fontStyle: "italic", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });
const AZUL = "#8fcaff";

// contador das 3 partes (motor, lâmina, copo)
const Passo: React.FC<{ n: number; k: number }> = ({ n, k }) => (
  <div style={{ display: "flex", gap: 14, marginBottom: 18, opacity: eo(k / 0.3) }}>
    {[1, 2, 3].map((i) => (
      <div key={i} style={{ width: 72, height: 12, borderRadius: 6, background: i <= n ? OURO : "rgba(255,255,255,.25)", boxShadow: i === n ? "0 0 18px rgba(241,196,107,.8)" : "none" }} />
    ))}
  </div>
);

// 8 títulos, cada um na sua janela (as mesmas que a cena usa para liberar os closes)
type T = { a: string; cor?: string; size?: number; b: string; bcor?: string; passo?: number };
const LISTA: T[] = [
  { a: "A ORDEM", size: 200, b: "deixa a vitamina lisa", bcor: OURO },
  { a: "POR DENTRO", size: 175, b: "motor, lâmina e copo", bcor: "#f2ead8" },
  { a: "O MOTOR", size: 195, b: "gira a lâmina", bcor: OURO, passo: 1 },
  { a: "ESMAGA", size: 205, b: "a lâmina não fatia", bcor: "#f2ead8", passo: 2 },
  { a: "REDEMOINHO", size: 160, b: "puxa tudo pra lâmina", bcor: OURO, passo: 3 },
  { a: "O ERRO", cor: VERMELHO, size: 200, b: "gelo no fundo", bcor: "#f2ead8" },
  { a: "BOLSÃO DE AR", cor: AZUL, size: 150, b: "em volta da lâmina", bcor: "#f2ead8" },
  { a: "EMPACA", cor: VERMELHO, size: 205, b: "a mistura para", bcor: "#f2ead8" },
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
      líquido <span style={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontWeight: 400, color: "#F1DDB4" }}>primeiro</span>
    </div>
    <div style={{ fontWeight: 500, fontSize: 42, marginTop: 14, opacity: 0.9 }}>depois o macio, gelo por último</div>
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

export const liquidificador: TemaCinema = {
  Cena: Liquidificador3D,
  titulos,
  fim: { parte2, proximo },
  cortes: (c) => {
    const f = (k: string) => c[k] ?? 999;
    const fimT = janelas(f).map(([, ate]) => ate + 0.08);
    return [hookEnd(f), f("erro_promessa"), f("corte"), f("motor_gira"), f("passo_1"), f("passo_2"), f("lamina_esmaga"), f("passo_3"), f("redemoinho_forma"),
      f("comida_desce"), f("erro_revela"), f("gelo_fundo"), f("bolsao_ar"), f("mistura_trava"), fimP2(f), f("end"), ...fimT].filter((x) => x < 900).sort((a, b) => a - b);
  },
  alfinete: (c) => ({ de: c.erro_promessa ?? 999, ate: (c.erro_revela ?? 999) - 0.1, rotulo: "A ORDEM: ???" }),
};
