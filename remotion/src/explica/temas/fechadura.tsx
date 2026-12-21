// Tema "fechadura" (Reels #95, GUT #234): por que a chave errada entra e não gira.
// Cena 3D (cenas/Fechadura3D.tsx) + títulos + cartelas do fim + cortes + alfinete do segredo.
import React from "react";
import { Fechadura3D, hookEnd } from "../cenas/Fechadura3D";
import { centro, eo, Mascara, OURO, quando, slam, sombra, VERMELHO, type Bloco } from "../kit";
import type { ExplicaProps } from "../types";
import type { TemaCinema } from "./tipo";

const anton = (size: number, color = "#fff"): React.CSSProperties => ({ fontFamily: "Anton", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });
const serif = (size: number, color = OURO): React.CSSProperties => ({ fontFamily: "Instrument Serif", fontStyle: "italic", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });

const titulos = (p: ExplicaProps): Bloco[] => {
  const c = (k: string) => p.cues[k] ?? 999;
  const he = hookEnd(c);
  const tErrada = Math.min(quando(p.lines, "errada"), c("corte") - 1.2);
  const tNao = quando(p.lines, "não");
  const B: Bloco[] = [
    // 1. gancho: contador até 5
    { de: 0.12, ate: Math.max(he, tErrada) - 0.02, render: (k, t, s) => {
      const n = Math.max(1, Math.round(5 * eo((t - c("hook_pinos") + 0.1) / 0.55)));
      return (
        <div style={{ ...centro, opacity: 1 - s }}>
          <div style={{ ...anton(230, OURO), transform: `scale(${slam(k)})`, fontVariantNumeric: "tabular-nums" }}>{n}</div>
          <Mascara texto="PININHOS" k={k - 0.15} estilo={anton(120)} />
        </div>
      );
    } },
    // 2. a chave errada entra e não gira
    { de: tErrada - 0.03, ate: c("corte") - 0.03, render: (k, t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <Mascara texto="CHAVE ERRADA" k={k} estilo={anton(130)} />
        {t >= tNao - 0.05 ? <Mascara texto="entra e não gira" k={t - tNao + 0.05} estilo={serif(96)} /> : null}
      </div>
    ) },
    // 3. o detalhe (laço aberto)
    { de: c("corte") - 0.03, ate: c("corte_miolo") - 0.05, render: (k, _t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ ...anton(180, VERMELHO), transform: `scale(${slam(k)})` }}>1 DETALHE</div>
        <Mascara texto="já te mostro" k={k - 0.12} estilo={serif(84, "#f2ead8")} />
      </div>
    ) },
    // 4. o miolo
    { de: c("corte_miolo") - 0.03, ate: c("pinos_aparecem") - 0.05, render: (k, _t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <Mascara texto="o miolo" k={k} estilo={serif(176)} />
        <Mascara texto="PRECISA GIRAR" k={k - 0.25} atraso={0.015} estilo={anton(84)} />
      </div>
    ) },
    // 5. dois pinos + uma mola
    { de: c("pinos_aparecem") - 0.03, ate: c("pinos_tamanhos") - 0.05, render: (k, t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ ...anton(170), transform: `scale(${slam(k)})` }}>2 PINOS</div>
        {t >= c("molas_empurram") - 0.05 ? <Mascara texto="+ 1 mola" k={t - c("molas_empurram") + 0.05} estilo={serif(120)} /> : null}
      </div>
    ) },
    // 6. tamanhos diferentes
    { de: c("pinos_tamanhos") - 0.03, ate: c("linha_corte") - 0.05, render: (k, _t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <Mascara texto="TAMANHOS" k={k} estilo={anton(150)} />
        <Mascara texto="diferentes" k={k - 0.18} estilo={serif(120)} />
      </div>
    ) },
    // 7. linha de corte, com risco dourado
    { de: c("linha_corte") - 0.03, ate: c("alinhado") - 0.05, render: (k, _t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ ...anton(124), transform: `scale(${slam(k)})` }}>LINHA DE CORTE</div>
        <div style={{ height: 12, width: 720 * eo((k - 0.2) / 0.6), background: OURO, borderRadius: 6, marginTop: 14, boxShadow: "0 0 24px rgba(241,196,107,.7)" }} />
      </div>
    ) },
    // 8. livre: gira
    { de: c("alinhado") - 0.03, ate: c("chave_errada") - 0.05, render: (k, t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ ...serif(190), transform: `scale(${slam(k)})` }}>livre.</div>
        {t >= c("cilindro_gira") - 0.05 ? <Mascara texto="E GIRA" k={t - c("cilindro_gira") + 0.05} estilo={anton(110)} /> : null}
      </div>
    ) },
    // 9. a errada entra inteira
    { de: c("chave_errada") - 0.03, ate: c("pino_atravessado") - 0.05, render: (k, _t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <Mascara texto="CHAVE ERRADA" k={k} estilo={anton(130)} />
        <Mascara texto="entra inteira" k={k - 0.18} estilo={serif(112)} />
      </div>
    ) },
    // 10. a revelação: o pino atravessado trava o cilindro
    { de: c("pino_atravessado") - 0.03, ate: c("parte2") - 0.2, render: (k, t, s) => {
      const tr = t - c("cilindro_trava");
      return (
        <div style={{ ...centro, opacity: 1 - s }}>
          <div style={{ ...anton(110, VERMELHO), transform: `scale(${slam(k)})` }}>O DETALHE:</div>
          {tr < 0 ? (
            <Mascara texto="PINO ATRAVESSADO" k={k - 0.18} atraso={0.015} estilo={anton(92)} />
          ) : (
            <div style={{ ...anton(150, VERMELHO), marginTop: 18, transform: `scale(${slam(tr)}) translateX(${Math.sin(tr * 22) * 10 * Math.max(0, 1 - tr / 0.4)}px)` }}>TRAVOU</div>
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
      Como o chaveiro <span style={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontWeight: 400, color: "#F1DDB4" }}>copia</span>
    </div>
    <div style={{ fontWeight: 500, fontSize: 44, marginTop: 14, opacity: 0.9 }}>a sua chave?</div>
  </>
);

const proximo = (
  <>
    <div style={{ fontWeight: 600, fontSize: 64, lineHeight: 1.12 }}>
      Qual objeto eu abro <span style={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontWeight: 400, color: "#F1DDB4" }}>no próximo?</span>
    </div>
    <div style={{ fontWeight: 500, fontSize: 40, marginTop: 16, opacity: 0.85 }}>Comenta aqui embaixo</div>
  </>
);

export const fechadura: TemaCinema = {
  Cena: Fechadura3D,
  titulos,
  fim: { parte2, proximo },
  cortes: (c) => [hookEnd((k) => c[k] ?? 999), c.corte, c.chave_certa, c.pino_atravessado, c.cilindro_trava].filter((x) => x !== undefined) as number[],
  alfinete: (c) => ({ de: c.corte ?? 999, ate: (c.pino_atravessado ?? 999) - 0.4, rotulo: "O DETALHE: ???" }),
};
