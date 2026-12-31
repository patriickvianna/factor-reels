// Tema "cafeteira" (Reels #113, GUT #234): sua cafeteira não tem bomba.
// Cena 3D (cenas/Cafeteira3D.tsx) + títulos + cartelas do fim + cortes + alfinete do segredo.
import React from "react";
import { Cafeteira3D, fimP2, janelas } from "../cenas/Cafeteira3D";
import { centro, eo, Mascara, OURO, slam, sombra, VERMELHO, type Bloco } from "../kit";
import type { ExplicaProps } from "../types";
import type { TemaCinema } from "./tipo";

const anton = (size: number, color = "#fff"): React.CSSProperties => ({ fontFamily: "Anton", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });
const serif = (size: number, color = OURO): React.CSSProperties => ({ fontFamily: "Instrument Serif", fontStyle: "italic", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });

// contador das 3 partes (tanque, resistência, chuveirinho)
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
  { a: "SEM BOMBA", size: 190, b: "e a água sobe", bcor: OURO },
  { a: "O TANQUE", size: 195, b: "a água desce", bcor: "#f2ead8", passo: 1 },
  { a: "A VÁLVULA", size: 180, b: "entra e não volta", bcor: OURO },
  { a: "FERVE", size: 215, b: "colada na resistência", bcor: "#f2ead8", passo: 2 },
  { a: "BOLHAS", size: 210, b: "levam a água pra cima", bcor: OURO },
  { a: "CHUVEIRINHO", size: 150, b: "molha o pó", bcor: "#f2ead8", passo: 3 },
  { a: "CALCÁRIO", cor: VERMELHO, size: 185, b: "pode entupir o tubo", bcor: "#f2ead8" },
  { a: "CAFÉ RALO", cor: VERMELHO, size: 185, b: "a água esquenta menos", bcor: "#f2ead8" },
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

// este roteiro não promete parte 2: a 1ª cartela do fim mostra o jeito certo
const parte2 = (
  <>
    <div style={{ fontWeight: 500, fontSize: 34, letterSpacing: "0.12em", color: OURO }}>O CERTO</div>
    <div style={{ fontWeight: 600, fontSize: 70, lineHeight: 1.08, marginTop: 10 }}>
      vinagre <span style={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontWeight: 400, color: "#F1DDB4" }}>todo mês</span>
    </div>
    <div style={{ fontWeight: 500, fontSize: 42, marginTop: 14, opacity: 0.9 }}>depois dois ciclos só de água</div>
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

export const cafeteira: TemaCinema = {
  Cena: Cafeteira3D,
  titulos,
  fim: { parte2, proximo },
  cortes: (c) => {
    const f = (k: string) => c[k] ?? 999;
    const fimT = janelas(f).map(([, ate]) => ate + 0.08);
    return [f("corte"), f("erro_promessa"), f("passo_1"), f("valvula_abre"), f("agua_entra"), f("valvula_fecha"), f("passo_2"), f("resistencia_acende"),
      f("agua_ferve"), f("bolhas_sobem"), f("passo_3"), f("chuveiro_molha"), f("cafe_pinga"), f("erro_revela"), f("tubo_entope"), f("resistencia_coberta"),
      f("cafe_ralo"), fimP2(f), f("end"), ...fimT].filter((x) => x < 900).sort((a, b) => a - b);
  },
  alfinete: (c) => ({ de: c.erro_promessa ?? 999, ate: (c.erro_revela ?? 999) - 0.1, rotulo: "O ERRO: ???" }),
};
