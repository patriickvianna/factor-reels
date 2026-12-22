// Tema "chuveiro" (Reels #104, GUT #234): por que o chuveiro só esquenta com a água caindo.
// Cena 3D (cenas/Chuveiro3D.tsx) + títulos + cartelas do fim + cortes + alfinete do segredo.
import React from "react";
import { Chuveiro3D, fimP2, hookEnd, janelas } from "../cenas/Chuveiro3D";
import { centro, eo, Mascara, OURO, slam, sombra, VERMELHO, type Bloco } from "../kit";
import type { ExplicaProps } from "../types";
import type { TemaCinema } from "./tipo";

const anton = (size: number, color = "#fff"): React.CSSProperties => ({ fontFamily: "Anton", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });
const serif = (size: number, color = OURO): React.CSSProperties => ({ fontFamily: "Instrument Serif", fontStyle: "italic", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });
const LARANJA = "#ff9a4a";

// contador de progresso do caminho (registro, contatos, resistência)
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
  { a: "SÓ COM ÁGUA", cor: OURO, size: 170, b: "por quê?", bcor: "#f2ead8" },
  { a: "BORRACHINHA", size: 165, b: "e um erro no final", bcor: OURO },
  { a: "DIAFRAGMA", cor: OURO, size: 175, b: "a água empurra", passo: 1 },
  { a: "CONTATOS", size: 175, b: "fecham o circuito", bcor: OURO, passo: 2 },
  { a: "RESISTÊNCIA", cor: LARANJA, size: 160, b: "níquel e cromo", passo: 3 },
  { a: "INVERNO", cor: LARANJA, size: 185, b: "fio mais curto", bcor: OURO },
  { a: "O ERRO", cor: VERMELHO, size: 190, b: "registro aberto demais", bcor: "#f2ead8" },
  { a: "MENOS ÁGUA", cor: OURO, size: 165, b: "banho mais quente", bcor: LARANJA },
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
          <Mascara texto={x.b} k={k - 0.22} estilo={serif(96, x.bcor ?? "#f2ead8")} />
        </div>
      ),
    } as Bloco;
  });
};

// este roteiro não promete parte 2: a 1ª cartela do fim mostra o outro lado do erro (fechar demais)
const parte2 = (
  <>
    <div style={{ fontWeight: 500, fontSize: 34, letterSpacing: "0.12em", color: VERMELHO }}>CUIDADO</div>
    <div style={{ fontWeight: 600, fontSize: 70, lineHeight: 1.08, marginTop: 10 }}>
      fechou <span style={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontWeight: 400, color: "#F1DDB4" }}>demais?</span>
    </div>
    <div style={{ fontWeight: 500, fontSize: 42, marginTop: 14, opacity: 0.9 }}>sem pressão, pode nem ligar</div>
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

export const chuveiro: TemaCinema = {
  Cena: Chuveiro3D,
  titulos,
  fim: { parte2, proximo },
  cortes: (c) => {
    const f = (k: string) => c[k] ?? 999;
    const fimT = janelas(f).map(([, ate]) => ate + 0.08);
    return [hookEnd(f), f("corte"), f("passo_1"), f("diafragma_sobe"), f("passo_2"), f("contatos_fecham"), f("passo_3"), f("resistencia_acende"), f("agua_esquenta"),
      f("chave_inverno"), f("fio_curto"), f("erro_revela"), f("agua_rapida"), f("registro_fecha"), f("agua_quente"), fimP2(f), f("end"), ...fimT].filter((x) => x < 900).sort((a, b) => a - b);
  },
  alfinete: (c) => ({ de: c.erro_promessa ?? 999, ate: (c.erro_revela ?? 999) - 0.1, rotulo: "O ERRO: ???" }),
};
