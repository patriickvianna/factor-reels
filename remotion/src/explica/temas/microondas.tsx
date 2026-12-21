// Tema "microondas" (Reels #101, GUT #234): o micro-ondas não esquenta de dentro pra fora.
// Cena 3D (cenas/Microondas3D.tsx) + títulos + cartelas do fim + cortes + alfinete do segredo.
import React from "react";
import { fimP2, hookEnd, Microondas3D } from "../cenas/Microondas3D";
import { centro, eo, Mascara, OURO, quando, slam, sombra, VERMELHO, type Bloco } from "../kit";
import type { ExplicaProps } from "../types";
import type { TemaCinema } from "./tipo";

const anton = (size: number, color = "#fff"): React.CSSProperties => ({ fontFamily: "Anton", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });
const serif = (size: number, color = OURO): React.CSSProperties => ({ fontFamily: "Instrument Serif", fontStyle: "italic", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });
const AZUL = "#9cc8ff";

// contador de progresso do caminho da onda (magnetron, ricochete, água, calor)
const Passo: React.FC<{ n: number; k: number }> = ({ n, k }) => (
  <div style={{ display: "flex", gap: 14, marginBottom: 18, opacity: eo(k / 0.3) }}>
    {[1, 2, 3, 4].map((i) => (
      <div key={i} style={{ width: 62, height: 12, borderRadius: 6, background: i <= n ? OURO : "rgba(255,255,255,.25)", boxShadow: i === n ? "0 0 18px rgba(241,196,107,.8)" : "none" }} />
    ))}
  </div>
);

const titulos = (p: ExplicaProps): Bloco[] => {
  const c = (k: string) => p.cues[k] ?? 999;
  const he = hookEnd(c);
  const fim = fimP2(c);
  const L = p.lines;
  const tGelada = Math.min(quando(L, "gelada"), he);
  const tSegundo = Math.min(quando(L, "segundo"), c("calor_borda") - 0.4);
  const tDepois = quando(L, "depois");
  const tSozinho = quando(L, "sozinho");
  const tApita = quando(L, "apita");
  const B: Bloco[] = [
    // 1. gancho: pelando na borda, gelada no meio
    { de: 0.12, ate: c("corte") - 0.03, render: (k, t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ ...anton(160, OURO), transform: `scale(${slam(k)}) rotate(${(1 - eo(k / 0.3)) * -3}deg)` }}>PELANDO</div>
        {t < tGelada - 0.05 ? <Mascara texto="na borda" k={k - 0.2} estilo={serif(100, "#f2ead8")} /> : <Mascara texto="e gelada no meio" k={t - tGelada + 0.05} estilo={serif(96, AZUL)} />}
      </div>
    ) },
    // 2. de fora pra dentro
    { de: c("corte") - 0.03, ate: c("magnetron_acende") - 0.05, render: (k, _t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ ...anton(170), transform: `scale(${slam(k)})` }}>DE FORA</div>
        <Mascara texto="pra dentro" k={k - 0.2} estilo={serif(104)} />
      </div>
    ) },
    // 3. passo 1: o magnetron dispara as ondas
    { de: c("magnetron_acende") - 0.03, ate: c("ondas_refletem") - 0.05, render: (k, t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <Passo n={1} k={k} />
        <div style={{ ...anton(160, OURO), transform: `scale(${slam(k)})` }}>MAGNETRON</div>
        {t >= c("ondas_saem") - 0.05 ? <Mascara texto="dispara as ondas" k={t - c("ondas_saem") + 0.05} estilo={serif(92, "#f2ead8")} /> : <Mascara texto="lá atrás" k={k - 0.2} estilo={serif(100, "#f2ead8")} />}
      </div>
    ) },
    // 4. passo 2: ricocheteiam nas paredes de metal
    { de: c("ondas_refletem") - 0.03, ate: c("agua_vibra") - 0.05, render: (k, t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <Passo n={2} k={k} />
        <div style={{ ...anton(160), transform: `scale(${slam(k)}) translateX(${Math.sin(t * 9) * 8 * Math.max(0, 1 - k / 1.0)}px)` }}>RICOCHETE</div>
        <Mascara texto="nas paredes de metal" k={k - 0.2} estilo={serif(88)} />
      </div>
    ) },
    // 5. passo 3: a água balança 2,5 bilhões de vezes por segundo
    { de: c("agua_vibra") - 0.03, ate: c("calor_borda") - 0.05, render: (k, t, s) => {
      const tr = t - c("agua_vibra");
      return (
        <div style={{ ...centro, opacity: 1 - s }}>
          <Passo n={3} k={k} />
          <div style={{ ...anton(150, OURO), transform: `scale(${slam(k)}) translate(${Math.sin(tr * 22) * 4}px, ${Math.cos(tr * 22) * 3}px)` }}>2,5 BILHÕES</div>
          {t >= tSegundo - 0.05 ? <Mascara texto="de vezes por segundo" k={t - tSegundo + 0.05} estilo={serif(86, "#f2ead8")} /> : <Mascara texto="a água balança" k={k - 0.2} estilo={serif(92, "#f2ead8")} />}
        </div>
      );
    } },
    // 6. passo 4: vira calor, mas só 3 cm
    { de: c("calor_borda") - 0.03, ate: c("calor_conduz") - 0.05, render: (k, t, s) => {
      const so = t >= c("profundidade_3cm") - 0.05;
      return (
        <div style={{ ...centro, opacity: 1 - s }}>
          <Passo n={4} k={k} />
          {so ? (
            <div style={{ ...anton(190, OURO), transform: `scale(${slam(t - c("profundidade_3cm") + 0.05)})` }}>SÓ 3 CM</div>
          ) : (
            <div style={{ ...anton(160, "#ffb35c"), transform: `scale(${slam(k)})` }}>VIRA CALOR</div>
          )}
          {so ? <Mascara texto="pra dentro da comida" k={t - c("profundidade_3cm") + 0.05} estilo={serif(86, "#f2ead8")} /> : <Mascara texto="na borda" k={k - 0.2} estilo={serif(100, "#f2ead8")} />}
        </div>
      );
    } },
    // 7. o meio esquenta depois
    { de: c("calor_conduz") - 0.03, ate: c("prato_gira") - 0.05, render: (k, t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ ...anton(180, AZUL), transform: `scale(${slam(k)})` }}>O MEIO</div>
        {t >= tDepois - 0.05 ? <Mascara texto="esquenta depois" k={t - tDepois + 0.05} estilo={serif(96)} /> : <Mascara texto="espera a borda" k={k - 0.2} estilo={serif(96, "#f2ead8")} />}
      </div>
    ) },
    // 8. nem o prato girando resolve
    { de: c("prato_gira") - 0.03, ate: c("erro_revela") - 0.05, render: (k, t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ ...anton(160), transform: `scale(${slam(k)}) rotate(${Math.sin(t * 3) * 2}deg)` }}>NEM GIRANDO</div>
        {t >= tSozinho - 0.05 ? <Mascara texto="resolve sozinho" k={t - tSozinho + 0.05} estilo={serif(96, "#f2ead8")} /> : <Mascara texto="o prato" k={k - 0.2} estilo={serif(100, "#f2ead8")} />}
      </div>
    ) },
    // 9. o erro (revelação do segredo)
    { de: c("erro_revela") - 0.03, ate: fim - 0.15, render: (k, t, s) => {
      const tr = t - c("erro_revela");
      return (
        <div style={{ ...centro, opacity: 1 - s }}>
          <div style={{ ...anton(190, VERMELHO), transform: `scale(${slam(k)}) translateX(${Math.sin(tr * 22) * 9 * Math.max(0, 1 - tr / 0.4)}px)` }}>O ERRO</div>
          {t >= tApita - 0.05 ? <Mascara texto="comer quando apita" k={t - tApita + 0.05} estilo={serif(92, "#f2ead8")} /> : <Mascara texto="é na hora" k={k - 0.2} estilo={serif(100, "#f2ead8")} />}
        </div>
      );
    } },
  ];
  return B.map((b, i) => ({ ...b, ate: Math.min(b.ate, B[i + 1]?.de ?? b.ate) }));
};

// este roteiro não promete parte 2: a 1ª cartela do fim mostra o segredo (mexer e esperar)
const parte2 = (
  <>
    <div style={{ fontWeight: 500, fontSize: 34, letterSpacing: "0.12em", color: "#E6D2AC" }}>O SEGREDO</div>
    <div style={{ fontWeight: 600, fontSize: 72, lineHeight: 1.08, marginTop: 10 }}>
      <span style={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontWeight: 400, color: "#F1DDB4" }}>mexe</span> na metade
    </div>
    <div style={{ fontWeight: 500, fontSize: 44, marginTop: 14, opacity: 0.9 }}>e espera um pouquinho</div>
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

export const microondas: TemaCinema = {
  Cena: Microondas3D,
  titulos,
  fim: { parte2, proximo },
  cortes: (c) => {
    const f = (k: string) => c[k] ?? 999;
    return [hookEnd(f), f("corte"), f("magnetron_acende"), f("ondas_saem"), f("ondas_refletem"), f("agua_vibra"), f("calor_borda"), f("profundidade_3cm"), f("calor_conduz"), f("prato_gira"), f("erro_revela"), fimP2(f)].filter((x) => x < 900);
  },
  alfinete: (c) => ({ de: c.corte ?? 999, ate: (c.erro_revela ?? 999) - 0.1, rotulo: "O ERRO: ???" }),
};
