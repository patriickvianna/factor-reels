// Tema "caneta_clique" (Reels #97, parte 2 do #96, GUT #234): o mesmo clique faz a ponta sair e entrar.
// Cena 3D (cenas/CanetaClique3D.tsx) + títulos + cartelas do fim + cortes + alfinete do segredo.
import React from "react";
import { CanetaClique3D, fimP2, hookEnd } from "../cenas/CanetaClique3D";
import { centro, eo, Mascara, OURO, slam, sombra, VERMELHO, type Bloco } from "../kit";
import type { ExplicaProps } from "../types";
import type { TemaCinema } from "./tipo";

const anton = (size: number, color = "#fff"): React.CSSProperties => ({ fontFamily: "Anton", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });
const serif = (size: number, color = OURO): React.CSSProperties => ({ fontFamily: "Instrument Serif", fontStyle: "italic", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });

// contador de progresso do passo a passo (empurra, gira, 2º clique)
const Passo: React.FC<{ n: number; k: number }> = ({ n, k }) => (
  <div style={{ display: "flex", gap: 14, marginBottom: 18, opacity: eo(k / 0.3) }}>
    {[1, 2, 3].map((i) => (
      <div key={i} style={{ width: 70, height: 12, borderRadius: 6, background: i <= n ? OURO : "rgba(255,255,255,.25)", boxShadow: i === n ? "0 0 18px rgba(241,196,107,.8)" : "none" }} />
    ))}
  </div>
);

const titulos = (p: ExplicaProps): Bloco[] => {
  const c = (k: string) => p.cues[k] ?? 999;
  const he = hookEnd(c);
  const B: Bloco[] = [
    // 1. gancho: um clique
    { de: 0.12, ate: he - 0.02, render: (k, _t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ ...anton(200, OURO), transform: `scale(${slam(k)})` }}>1 CLIQUE</div>
        <Mascara texto="sai ou entra?" k={k - 0.2} estilo={serif(100, "#f2ead8")} />
      </div>
    ) },
    // 2. duas coisas opostas
    { de: he - 0.02, ate: c("corte") - 0.03, render: (k, _t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ ...anton(170), transform: `scale(${slam(k)})` }}>2 COISAS</div>
        <Mascara texto="opostas" k={k - 0.18} estilo={serif(110)} />
      </div>
    ) },
    // 3. o detalhe escondido (laço aberto)
    { de: c("corte") - 0.03, ate: c("passo_1") - 0.05, render: (k, _t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ ...anton(170, VERMELHO), transform: `scale(${slam(k)})` }}>1 DETALHE</div>
        <Mascara texto="escondido" k={k - 0.15} estilo={serif(100, "#f2ead8")} />
      </div>
    ) },
    // 4. passo 1: empurra
    { de: c("passo_1") - 0.03, ate: c("mola_aperta") - 0.05, render: (k, t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <Passo n={1} k={k} />
        <div style={{ ...anton(180), transform: `scale(${slam(k)})` }}>EMPURRA</div>
        {t >= c("carga_desce") - 0.05 ? <Mascara texto="e a carga desce" k={t - c("carga_desce") + 0.05} estilo={serif(92)} /> : <Mascara texto="o tubinho" k={k - 0.2} estilo={serif(92)} />}
      </div>
    ) },
    // 5. a mola aperta
    { de: c("mola_aperta") - 0.03, ate: c("passo_2") - 0.05, render: (k, t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ ...anton(190), transform: `scale(${slam(k) * (1 - 0.06 * Math.max(0, Math.sin((t - c("mola_aperta")) * 7)))}, ${slam(k)})` }}>MOLA</div>
        <Mascara texto="mais apertada" k={k - 0.2} estilo={serif(100)} />
      </div>
    ) },
    // 6. passo 2: trilhos e dentes
    { de: c("passo_2") - 0.03, ate: c("peca_gira") - 0.05, render: (k, t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <Passo n={2} k={k} />
        <div style={{ ...anton(170), transform: `scale(${slam(k)})` }}>TRILHOS</div>
        {t >= c("peca_dentes") - 0.05 ? <Mascara texto="e uma peça com dentes" k={t - c("peca_dentes") + 0.05} estilo={serif(84)} /> : <Mascara texto="inclinados" k={k - 0.2} estilo={serif(92)} />}
      </div>
    ) },
    // 7. a peça gira
    { de: c("peca_gira") - 0.03, ate: c("trava_fora") - 0.05, render: (k, t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ ...anton(200, OURO), transform: `scale(${slam(k)}) rotate(${Math.sin(t * 8) * 3}deg)` }}>GIRA</div>
        <Mascara texto="um pouquinho" k={k - 0.2} estilo={serif(96, "#f2ead8")} />
      </div>
    ) },
    // 8. trava no degrau alto
    { de: c("trava_fora") - 0.03, ate: c("passo_3") - 0.05, render: (k, _t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ ...anton(140), transform: `scale(${slam(k)})` }}>DEGRAU ALTO</div>
        <Mascara texto="ponta pra fora" k={k - 0.2} estilo={serif(96)} />
      </div>
    ) },
    // 9. passo 3: o clique seguinte
    { de: c("passo_3") - 0.03, ate: c("degrau_fundo") - 0.05, render: (k, _t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <Passo n={3} k={k} />
        <div style={{ ...anton(170), transform: `scale(${slam(k)})` }}>2º CLIQUE</div>
        <Mascara texto="gira de novo" k={k - 0.2} estilo={serif(96)} />
      </div>
    ) },
    // 10. a revelação: o degrau mais fundo
    { de: c("degrau_fundo") - 0.03, ate: fimP2(c) - 0.15, render: (k, t, s) => {
      const tr = t - c("degrau_fundo");
      return (
        <div style={{ ...centro, opacity: 1 - s }}>
          <div style={{ ...anton(100, VERMELHO), transform: `scale(${slam(k)})` }}>O DETALHE:</div>
          <div style={{ ...anton(160, VERMELHO), marginTop: 14, transform: `scale(${slam(tr - 0.25)}) translateX(${Math.sin(tr * 60) * 10 * Math.max(0, 1 - (tr - 0.25) / 0.4)}px)`, opacity: eo((tr - 0.2) / 0.1) }}>MAIS FUNDO</div>
        </div>
      );
    } },
  ];
  return B.map((b, i) => ({ ...b, ate: Math.min(b.ate, B[i + 1]?.de ?? b.ate) }));
};

// este roteiro não promete parte 2: a 1ª cartela do fim fecha o laço (o segredo revelado)
const parte2 = (
  <>
    <div style={{ fontWeight: 500, fontSize: 34, letterSpacing: "0.12em", color: "#E6D2AC" }}>O SEGREDO</div>
    <div style={{ fontWeight: 600, fontSize: 70, lineHeight: 1.08, marginTop: 10 }}>
      O degrau mais <span style={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontWeight: 400, color: "#F1DDB4" }}>fundo</span>
    </div>
    <div style={{ fontWeight: 500, fontSize: 44, marginTop: 14, opacity: 0.9 }}>deixa a mola levar a ponta</div>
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

export const caneta_clique: TemaCinema = {
  Cena: CanetaClique3D,
  titulos,
  fim: { parte2, proximo },
  cortes: (c) => [hookEnd((k) => c[k] ?? 999), c.corte, c.passo_1, c.trava_fora, c.degrau_fundo, fimP2((k) => c[k] ?? 999)].filter((x) => x !== undefined && x < 900) as number[],
  alfinete: (c) => ({ de: c.corte ?? 999, ate: (c.degrau_fundo ?? 999) - 0.4, rotulo: "O DETALHE: ???" }),
};
