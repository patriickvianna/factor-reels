// Tema "torradeira" (Reels #114, GUT #234): por que girar o botão deixa o pão mais escuro?
// Cena 3D (cenas/Torradeira3D.tsx) + títulos + cartelas do fim + cortes + alfinete do segredo.
import React from "react";
import { fimP2, janelas, Torradeira3D } from "../cenas/Torradeira3D";
import { centro, eo, Mascara, OURO, slam, sombra, VERMELHO, type Bloco } from "../kit";
import type { ExplicaProps } from "../types";
import type { TemaCinema } from "./tipo";

const anton = (size: number, color = "#fff"): React.CSSProperties => ({ fontFamily: "Anton", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });
const serif = (size: number, color = OURO): React.CSSProperties => ({ fontFamily: "Instrument Serif", fontStyle: "italic", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });

// contador das 3 partes (alavanca, eletroímã, capacitor)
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
  { a: "MAIS ESCURO", size: 180, b: "por que o botão faz isso?", bcor: OURO },
  { a: "A ALAVANCA", size: 180, b: "desce e fecha os contatos", bcor: "#f2ead8", passo: 1 },
  { a: "FIOS VERMELHOS", size: 140, b: "o calor que tosta o pão", bcor: OURO },
  { a: "ELETROÍMÃ", size: 190, b: "segura tudo lá embaixo", bcor: "#f2ead8", passo: 2 },
  { a: "CAPACITOR", size: 190, b: "enchendo de carga", bcor: OURO, passo: 3 },
  { a: "SOLTOU", size: 215, b: "a mola joga o pão pra cima", bcor: "#f2ead8" },
  { a: "MAIS QUENTE? NÃO", cor: VERMELHO, size: 130, b: "o calor dos fios é o mesmo", bcor: "#f2ead8" },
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

// este roteiro não promete parte 2: a 1ª cartela do fim mostra a resposta
const parte2 = (
  <>
    <div style={{ fontWeight: 500, fontSize: 34, letterSpacing: "0.12em", color: OURO }}>A RESPOSTA</div>
    <div style={{ fontWeight: 600, fontSize: 72, lineHeight: 1.08, marginTop: 10 }}>
      só <span style={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontWeight: 400, color: "#F1DDB4" }}>tempo</span>
    </div>
    <div style={{ fontWeight: 500, fontSize: 42, marginTop: 14, opacity: 0.9 }}>o botão só muda a velocidade</div>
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

export const torradeira: TemaCinema = {
  Cena: Torradeira3D,
  titulos,
  fim: { parte2, proximo },
  cortes: (c) => {
    const f = (k: string) => c[k] ?? 999;
    const fimT = janelas(f).map(([, ate]) => ate + 0.08);
    return [f("corte"), f("erro_promessa"), f("passo_1"), f("contatos_fecham"), f("resistencia_acende"), f("passo_2"), f("pao_doura"), f("passo_3"),
      f("capacitor_enche"), f("ima_solta"), f("pao_sobe"), f("erro_revela"), fimP2(f), f("pao_escurece"), f("end"), ...fimT].filter((x) => x < 900).sort((a, b) => a - b);
  },
  alfinete: (c) => ({ de: c.erro_promessa ?? 999, ate: (c.erro_revela ?? 999) - 0.1, rotulo: "A RESPOSTA: ???" }),
};
