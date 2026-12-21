// Tema "descarga" (Reels #102, GUT #234): o ronco da descarga não é defeito.
// Cena 3D (cenas/Descarga3D.tsx) + títulos + cartelas do fim + cortes + alfinete do segredo.
import React from "react";
import { Descarga3D, fimP2, hookEnd, janelas } from "../cenas/Descarga3D";
import { centro, eo, Mascara, OURO, slam, sombra, VERMELHO, type Bloco } from "../kit";
import type { ExplicaProps } from "../types";
import type { TemaCinema } from "./tipo";

const anton = (size: number, color = "#fff"): React.CSSProperties => ({ fontFamily: "Anton", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });
const serif = (size: number, color = OURO): React.CSSProperties => ({ fontFamily: "Instrument Serif", fontStyle: "italic", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });
const AZUL = "#9cc8ff";

// contador de progresso do caminho da água (botão, caixa, canudo, boia)
const Passo: React.FC<{ n: number; k: number }> = ({ n, k }) => (
  <div style={{ display: "flex", gap: 14, marginBottom: 18, opacity: eo(k / 0.3) }}>
    {[1, 2, 3, 4].map((i) => (
      <div key={i} style={{ width: 62, height: 12, borderRadius: 6, background: i <= n ? OURO : "rgba(255,255,255,.25)", boxShadow: i === n ? "0 0 18px rgba(241,196,107,.8)" : "none" }} />
    ))}
  </div>
);

// 10 títulos, cada um na sua janela (as mesmas que a cena usa para liberar os closes)
type T = { a: string; cor?: string; size?: number; b: string; bcor?: string; passo?: number; erro?: boolean };
const LISTA: T[] = [
  { a: "RONCO", cor: OURO, size: 180, b: "não é defeito", bcor: OURO },
  { a: "É UM AVISO", size: 170, b: "eu conto no final", bcor: OURO },
  { a: "BOTÃO", cor: OURO, size: 170, b: "levanta a tampinha", passo: 1 },
  { a: "ATÉ 6 LITROS", cor: AZUL, size: 165, b: "de uma vez", passo: 2 },
  { a: "FEITO CANUDO", cor: OURO, size: 160, b: "o cano curvo puxa", passo: 3 },
  { a: "BOIA", cor: OURO, size: 180, b: "desce e abre a água", passo: 4 },
  { a: "FECHA SOZINHA", size: 145, b: "quando a caixa enche", bcor: OURO },
  { a: "RESTO DE ÁGUA", cor: AZUL, size: 150, b: "segura o cheiro" },
  { a: "E O RONCO?", size: 180, b: "é um aviso" },
  { a: "A PUXADA ACABOU", cor: OURO, size: 132, b: "é isso que ronca" },
];

const titulos = (p: ExplicaProps): Bloco[] => {
  const c = (k: string) => p.cues[k] ?? 999;
  const J = janelas(c);
  return J.map(([de, ate], i) => {
    const x = LISTA[i];
    return {
      de,
      ate,
      render: (k: number, t: number, s: number) => {
        const conta = x.a.startsWith("ATÉ") ? `ATÉ ${Math.min(6, Math.round(eo(k / 0.9) * 6))} LITROS` : x.a;
        const treme = i === 0 || i === 8 ? Math.sin(t * 22) * 6 * Math.max(0, 1 - k / 0.7) : 0;
        return (
          <div style={{ ...centro, opacity: 1 - s }}>
            {x.passo ? <Passo n={x.passo} k={k} /> : null}
            <div style={{ ...anton(x.size ?? 160, x.cor ?? "#fff"), transform: `scale(${slam(k)}) translateX(${treme}px)` }}>{conta}</div>
            <Mascara texto={x.b} k={k - 0.22} estilo={serif(96, x.bcor ?? "#f2ead8")} />
          </div>
        );
      },
    } as Bloco;
  });
};

// este roteiro não promete parte 2: a 1ª cartela do fim mostra o erro (linha do erro)
const parte2 = (
  <>
    <div style={{ fontWeight: 500, fontSize: 34, letterSpacing: "0.12em", color: VERMELHO }}>O ERRO</div>
    <div style={{ fontWeight: 600, fontSize: 70, lineHeight: 1.08, marginTop: 10 }}>
      apertar <span style={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontWeight: 400, color: "#F1DDB4" }}>de novo</span>
    </div>
    <div style={{ fontWeight: 500, fontSize: 42, marginTop: 14, opacity: 0.9 }}>com a caixa enchendo: sai fraca</div>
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

export const descarga: TemaCinema = {
  Cena: Descarga3D,
  titulos,
  fim: { parte2, proximo },
  cortes: (c) => {
    const f = (k: string) => c[k] ?? 999;
    const fimT = janelas(f).map(([, ate]) => ate + 0.08);
    return [hookEnd(f), f("corte"), f("botao_aperta"), f("agua_desce"), f("canal_enche"), f("succao"), f("boia_desce"), f("boia_sobe"), f("entrada_fecha"), f("fecho_hidrico"), f("ronco"), f("succao_para"), fimP2(f), ...fimT].filter((x) => x < 900).sort((a, b) => a - b);
  },
  alfinete: (c) => ({ de: c.corte ?? 999, ate: (c.ronco ?? 999) - 0.1, rotulo: "O RONCO: ???" }),
};
