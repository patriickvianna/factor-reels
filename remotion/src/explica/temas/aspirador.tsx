// Tema "aspirador" (Reels #106, GUT #234): seu aspirador não puxa a sujeira.
// Cena 3D (cenas/Aspirador3D.tsx) + títulos + cartelas do fim + cortes + alfinete do segredo.
import React from "react";
import { Aspirador3D, fimP2, hookEnd, janelas } from "../cenas/Aspirador3D";
import { centro, eo, Mascara, OURO, slam, sombra, VERMELHO, type Bloco } from "../kit";
import type { ExplicaProps } from "../types";
import type { TemaCinema } from "./tipo";

const anton = (size: number, color = "#fff"): React.CSSProperties => ({ fontFamily: "Anton", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });
const serif = (size: number, color = OURO): React.CSSProperties => ({ fontFamily: "Instrument Serif", fontStyle: "italic", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });
const AZUL = "#8fcaff";

// contador de progresso (motor, ar sai, pressão cai)
const Passo: React.FC<{ n: number; k: number }> = ({ n, k }) => (
  <div style={{ display: "flex", gap: 14, marginBottom: 18, opacity: eo(k / 0.3) }}>
    {[1, 2, 3].map((i) => (
      <div key={i} style={{ width: 72, height: 12, borderRadius: 6, background: i <= n ? OURO : "rgba(255,255,255,.25)", boxShadow: i === n ? "0 0 18px rgba(241,196,107,.8)" : "none" }} />
    ))}
  </div>
);

// 9 títulos, cada um na sua janela (as mesmas que a cena usa para liberar os closes)
type T = { a: string; cor?: string; size?: number; b: string; bcor?: string; passo?: number };
const LISTA: T[] = [
  { a: "NÃO PUXA", size: 190, b: "a sujeira", bcor: OURO },
  { a: "O AR DA CASA", cor: OURO, size: 150, b: "é quem empurra", bcor: "#f2ead8" },
  { a: "VENTOINHA", size: 175, b: "gira com o motor", bcor: OURO, passo: 1 },
  { a: "PRA FORA", cor: OURO, size: 180, b: "pela saída de trás", bcor: "#f2ead8", passo: 2 },
  { a: "PRESSÃO", cor: AZUL, size: 185, b: "fica menor aqui dentro", bcor: "#f2ead8", passo: 3 },
  { a: "EMPURRA", size: 185, b: "o ar da sala, pelo bocal", bcor: OURO },
  { a: "POROSO", cor: OURO, size: 185, b: "o ar passa, a sujeira fica", bcor: "#f2ead8" },
  { a: "SACO CHEIO", cor: VERMELHO, size: 170, b: "ou filtro entupido", bcor: "#f2ead8" },
  { a: "PERDE FORÇA", cor: VERMELHO, size: 160, b: "o fluxo cai", bcor: "#f2ead8" },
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
      esvazia antes de <span style={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontWeight: 400, color: "#F1DDB4" }}>lotar</span>
    </div>
    <div style={{ fontWeight: 500, fontSize: 42, marginTop: 14, opacity: 0.9 }}>e o ar volta a empurrar</div>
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

export const aspirador: TemaCinema = {
  Cena: Aspirador3D,
  titulos,
  fim: { parte2, proximo },
  cortes: (c) => {
    const f = (k: string) => c[k] ?? 999;
    const fimT = janelas(f).map(([, ate]) => ate + 0.08);
    return [hookEnd(f), f("corte"), f("erro_promessa"), f("motor_acende"), f("ventoinha_gira"), f("ar_sai_tras"), f("pressao_cai"), f("ar_entra_bocal"), f("poeira_entra"),
      f("saco_acende"), f("ar_passa_saco"), f("sujeira_fica"), f("erro_revela"), f("saco_cheio"), f("ar_trava"), f("forca_cai"), fimP2(f), f("end"), ...fimT].filter((x) => x < 900).sort((a, b) => a - b);
  },
  alfinete: (c) => ({ de: c.erro_promessa ?? 999, ate: (c.erro_revela ?? 999) - 0.1, rotulo: "O ERRO: ???" }),
};
