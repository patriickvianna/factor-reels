// Tema "chaveiro" (Reels #99, parte 2 do #98, GUT #234): como o chaveiro copia a sua chave.
// Cena 3D (cenas/Chaveiro3D.tsx) + títulos + cartelas do fim + cortes + alfinete do segredo.
import React from "react";
import { Chaveiro3D, cortados, fimP2, hookEnd } from "../cenas/Chaveiro3D";
import { centro, eo, Mascara, OURO, slam, sombra, VERMELHO, type Bloco } from "../kit";
import type { ExplicaProps } from "../types";
import type { TemaCinema } from "./tipo";

const anton = (size: number, color = "#fff"): React.CSSProperties => ({ fontFamily: "Anton", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });
const serif = (size: number, color = OURO): React.CSSProperties => ({ fontFamily: "Instrument Serif", fontStyle: "italic", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });

// contador de progresso do passo a passo (prende, guia, disco)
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
  const L = p.lines;
  const fim = Math.min(c("parte2"), L[L.length - 2]?.start ?? fimP2(c));
  const B: Bloco[] = [
    // 1. gancho: o chaveiro não mede
    { de: 0.12, ate: c("corte") - 0.03, render: (k, t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ ...anton(190, VERMELHO), transform: `scale(${slam(k)})` }}>NÃO MEDE</div>
        {t < he ? <Mascara texto="a sua chave" k={k - 0.2} estilo={serif(100, "#f2ead8")} /> : <Mascara texto="então quem copia?" k={t - he} estilo={serif(92, "#f2ead8")} />}
      </div>
    ) },
    // 2. uma pecinha de metal (laço aberto: o passo final)
    { de: c("corte") - 0.03, ate: c("tornos_fecham") - 0.05, render: (k, _t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ ...anton(180, OURO), transform: `scale(${slam(k)})` }}>1 PECINHA</div>
        <Mascara texto="de metal" k={k - 0.2} estilo={serif(100, "#f2ead8")} />
      </div>
    ) },
    // 3. passo 1: prende as duas
    { de: c("tornos_fecham") - 0.03, ate: c("carrinho_acende") - 0.05, render: (k, t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <Passo n={1} k={k} />
        <div style={{ ...anton(180), transform: `scale(${slam(k)})` }}>PRENDE</div>
        {t >= c("chave_virgem") - 0.05 ? <Mascara texto="e uma virgem" k={t - c("chave_virgem") + 0.05} estilo={serif(96)} /> : <Mascara texto="a sua chave" k={k - 0.2} estilo={serif(96)} />}
      </div>
    ) },
    // 4. o mesmo carrinho
    { de: c("carrinho_acende") - 0.03, ate: c("passo_2") - 0.05, render: (k, t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ ...anton(160), transform: `scale(${slam(k)}) translateX(${Math.sin(Math.max(0, t - c("carrinho_desliza")) * 5) * 16 * Math.max(0, 1 - (t - c("carrinho_desliza")) / 1.4)}px)` }}>1 CARRINHO</div>
        <Mascara texto="as duas juntas" k={k - 0.2} estilo={serif(96)} />
      </div>
    ) },
    // 5. passo 2: a guia
    { de: c("passo_2") - 0.03, ate: c("passo_3") - 0.05, render: (k, _t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <Passo n={2} k={k} />
        <div style={{ ...anton(190, OURO), transform: `scale(${slam(k)})` }}>GUIA</div>
        <Mascara texto="encosta na sua" k={k - 0.2} estilo={serif(96, "#f2ead8")} />
      </div>
    ) },
    // 6. passo 3: o disco
    { de: c("passo_3") - 0.03, ate: c("guia_desce") - 0.05, render: (k, t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <Passo n={3} k={k} />
        <div style={{ ...anton(190), transform: `scale(${slam(k)}) rotate(${Math.sin(t * 9) * 2}deg)` }}>DISCO</div>
        <Mascara texto="dentes afiados" k={k - 0.2} estilo={serif(96)} />
      </div>
    ) },
    // 7. o mesmo vale
    { de: c("guia_desce") - 0.03, ate: c("dentes_aparecem") - 0.05, render: (k, t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ ...anton(170), transform: `scale(${slam(k)})` }}>DESCE</div>
        {t >= c("disco_corta") - 0.05 ? <Mascara texto="e corta o mesmo vale" k={t - c("disco_corta") + 0.05} estilo={serif(88)} /> : <Mascara texto="num vale da sua" k={k - 0.2} estilo={serif(88)} />}
      </div>
    ) },
    // 8. contador: dente por dente
    { de: c("dentes_aparecem") - 0.03, ate: c("alturas_iguais") - 0.05, render: (k, t, s) => {
      const n = Math.max(1, cortados(t, c));
      return (
        <div style={{ ...centro, opacity: 1 - s }}>
          <div style={{ ...anton(170), transform: `scale(${slam(k)})` }}>DENTE <span style={{ color: OURO }}>{n}</span>/5</div>
          <Mascara texto="por dente" k={k - 0.2} estilo={serif(96, "#f2ead8")} />
        </div>
      );
    } },
    // 9. mesma altura
    { de: c("alturas_iguais") - 0.03, ate: c("rebarba") - 0.05, render: (k, _t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ ...anton(150, OURO), transform: `scale(${slam(k)})` }}>MESMA ALTURA</div>
        <Mascara texto="da sua chave" k={k - 0.2} estilo={serif(96, "#f2ead8")} />
      </div>
    ) },
    // 10. as farpinhas (a pista do segredo)
    { de: c("rebarba") - 0.03, ate: fim - 0.15, render: (k, t, s) => {
      const tr = t - c("rebarba");
      return (
        <div style={{ ...centro, opacity: 1 - s }}>
          <div style={{ ...anton(160, VERMELHO), transform: `scale(${slam(k)}) translateX(${Math.sin(tr * 22) * 9 * Math.max(0, 1 - tr / 0.4)}px)` }}>FARPINHAS</div>
          <Mascara texto="na beirada" k={k - 0.2} estilo={serif(96, "#f2ead8")} />
        </div>
      );
    } },
  ];
  return B.map((b, i) => ({ ...b, ate: Math.min(b.ate, B[i + 1]?.de ?? b.ate) }));
};

// este roteiro não promete parte 2: a 1ª cartela do fim revela o passo final (o segredo)
const parte2 = (
  <>
    <div style={{ fontWeight: 500, fontSize: 34, letterSpacing: "0.12em", color: "#E6D2AC" }}>O PASSO FINAL</div>
    <div style={{ fontWeight: 600, fontSize: 70, lineHeight: 1.08, marginTop: 10 }}>
      A <span style={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontWeight: 400, color: "#F1DDB4" }}>escova</span> na cópia
    </div>
    <div style={{ fontWeight: 500, fontSize: 44, marginTop: 14, opacity: 0.9 }}>tira as farpinhas do corte</div>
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

export const chaveiro: TemaCinema = {
  Cena: Chaveiro3D,
  titulos,
  fim: { parte2, proximo },
  cortes: (c) => {
    const f = (k: string) => c[k] ?? 999;
    return [hookEnd(f), f("corte"), f("tornos_fecham"), f("carrinho_acende"), f("passo_2"), f("passo_3"), f("guia_desce"), f("disco_corta"), f("dentes_aparecem"), f("rebarba"), fimP2(f)].filter((x) => x < 900);
  },
  alfinete: (c) => ({ de: c.corte ?? 999, ate: fimP2((k) => c[k] ?? 999) - 0.3, rotulo: "PASSO FINAL: ???" }),
};
