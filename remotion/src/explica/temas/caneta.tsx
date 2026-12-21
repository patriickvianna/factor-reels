// Tema "caneta" (Reels #96, GUT #234): sua caneta não solta tinta; o jeito de fazer ela falhar.
// Cena 3D (cenas/Caneta3D.tsx) + títulos + cartelas do fim + cortes + alfinete do segredo.
import React from "react";
import { Caneta3D, hookEnd } from "../cenas/Caneta3D";
import { centro, eo, Mascara, OURO, quando, slam, sombra, VERMELHO, type Bloco } from "../kit";
import type { ExplicaProps } from "../types";
import type { TemaCinema } from "./tipo";

const anton = (size: number, color = "#fff"): React.CSSProperties => ({ fontFamily: "Anton", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });
const serif = (size: number, color = OURO): React.CSSProperties => ({ fontFamily: "Instrument Serif", fontStyle: "italic", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });

// contador de progresso do passo a passo (gira, tampa, furinho)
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
  const tBola = Math.min(quando(p.lines, "bolinha"), c("corte") - 1.2);
  const B: Bloco[] = [
    // 1. gancho: não solta tinta
    { de: 0.12, ate: Math.max(he, tBola) - 0.02, render: (k, _t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ ...anton(150), transform: `scale(${slam(k)})` }}>NÃO SOLTA</div>
        <Mascara texto="tinta" k={k - 0.2} estilo={serif(150)} />
      </div>
    ) },
    // 2. uma bolinha pinta
    { de: Math.max(he, tBola) - 0.02, ate: c("corte") - 0.03, render: (k, _t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ ...anton(200, OURO), transform: `scale(${slam(k)})` }}>1 BOLINHA</div>
        <Mascara texto="pinta tudo" k={k - 0.18} estilo={serif(96, "#f2ead8")} />
      </div>
    ) },
    // 3. o jeito de falhar (laço aberto)
    { de: c("corte") - 0.03, ate: c("tubo_tinta") - 0.05, render: (k, _t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ ...anton(180, VERMELHO), transform: `scale(${slam(k)})` }}>1 JEITO</div>
        <Mascara texto="de fazer falhar" k={k - 0.15} estilo={serif(92, "#f2ead8")} />
      </div>
    ) },
    // 4. tinta grossa
    { de: c("tubo_tinta") - 0.03, ate: c("tinta_desce") - 0.05, render: (k, _t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <Mascara texto="TINTA GROSSA" k={k} estilo={anton(130)} />
        <Mascara texto="quase uma pasta" k={k - 0.22} estilo={serif(100)} />
      </div>
    ) },
    // 5. gravidade
    { de: c("tinta_desce") - 0.03, ate: c("esfera_aparece") - 0.05, render: (k, _t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ ...anton(170), transform: `scale(${slam(k)})` }}>GRAVIDADE</div>
        <Mascara texto="puxa pra baixo" k={k - 0.2} estilo={serif(100)} />
      </div>
    ) },
    // 6. bolinha de metal do tamanho do traço
    { de: c("esfera_aparece") - 0.03, ate: c("esfera_gira") - 0.05, render: (k, _t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <Mascara texto="BOLINHA DE METAL" k={k} atraso={0.015} estilo={anton(110)} />
        <Mascara texto="do tamanho do traço" k={k - 0.3} estilo={serif(88)} />
      </div>
    ) },
    // 7. passo 1: gira e molha
    { de: c("esfera_gira") - 0.03, ate: c("esfera_veda") - 0.05, render: (k, t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <Passo n={1} k={k} />
        <div style={{ ...anton(190, OURO), transform: `scale(${slam(k)}) rotate(${Math.sin(t * 9) * 2}deg)` }}>GIRA</div>
        {t >= c("tinta_papel") - 0.05 ? <Mascara texto="e passa pro papel" k={t - c("tinta_papel") + 0.05} estilo={serif(92, "#f2ead8")} /> : <Mascara texto="e molha na tinta" k={k - 0.2} estilo={serif(92, "#f2ead8")} />}
      </div>
    ) },
    // 8. passo 2: tampa
    { de: c("esfera_veda") - 0.03, ate: c("furo_ar") - 0.05, render: (k, _t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <Passo n={2} k={k} />
        <div style={{ ...anton(180), transform: `scale(${slam(k)})` }}>TAMPA</div>
        <Mascara texto="e a tinta não seca" k={k - 0.2} estilo={serif(92)} />
      </div>
    ) },
    // 9. passo 3: furinho
    { de: c("furo_ar") - 0.03, ate: c("caneta_vira") - 0.05, render: (k, _t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <Passo n={3} k={k} />
        <div style={{ ...anton(170), transform: `scale(${slam(k)})` }}>FURINHO</div>
        <Mascara texto="o ar entra" k={k - 0.2} estilo={serif(100)} />
      </div>
    ) },
    // 10. a revelação: de cabeça pra baixo → falha
    { de: c("caneta_vira") - 0.03, ate: c("parte2") - 0.2, render: (k, t, s) => {
      const tr = t - c("falha");
      return (
        <div style={{ ...centro, opacity: 1 - s }}>
          <div style={{ ...anton(104, VERMELHO), transform: `scale(${slam(k)})` }}>O JEITO:</div>
          {tr < 0 ? (
            <Mascara texto="DE CABEÇA PRA BAIXO" k={k - 0.18} atraso={0.015} estilo={anton(96)} />
          ) : (
            <div style={{ ...anton(160, VERMELHO), marginTop: 18, transform: `scale(${slam(tr)}) translateX(${Math.sin(tr * 22) * 10 * Math.max(0, 1 - tr / 0.4)}px)` }}>FALHA</div>
          )}
        </div>
      );
    } },
  ];
  return B.map((b, i) => ({ ...b, ate: Math.min(b.ate, B[i + 1]?.de ?? b.ate) }));
};

const parte2 = (
  <>
    <div style={{ fontWeight: 500, fontSize: 34, letterSpacing: "0.12em", color: "#E6D2AC" }}>PARTE 2</div>
    <div style={{ fontWeight: 600, fontSize: 70, lineHeight: 1.08, marginTop: 10 }}>
      O que acontece no <span style={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontWeight: 400, color: "#F1DDB4" }}>clique</span>
    </div>
    <div style={{ fontWeight: 500, fontSize: 44, marginTop: 14, opacity: 0.9 }}>da caneta?</div>
  </>
);

const proximo = (
  <>
    <div style={{ fontWeight: 600, fontSize: 70, lineHeight: 1.12 }}>
      Comenta <span style={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontWeight: 400, color: "#F1DDB4" }}>CLIQUE</span>
    </div>
    <div style={{ fontWeight: 500, fontSize: 42, marginTop: 16, opacity: 0.85 }}>que eu te mostro a mola por dentro</div>
  </>
);

export const caneta: TemaCinema = {
  Cena: Caneta3D,
  titulos,
  fim: { parte2, proximo },
  cortes: (c) => [hookEnd((k) => c[k] ?? 999), c.corte, c.esfera_aparece, c.tinta_papel, c.caneta_vira, c.falha].filter((x) => x !== undefined) as number[],
  alfinete: (c) => ({ de: c.corte ?? 999, ate: (c.caneta_vira ?? 999) - 0.4, rotulo: "O JEITO DE FALHAR: ???" }),
};
