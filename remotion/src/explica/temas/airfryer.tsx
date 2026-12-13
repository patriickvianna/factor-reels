// Tema "airfryer" (aprovado pelo PTK em 04/12, GUT #129): é o modelo de qualidade de todo tema novo.
// Um tema = a cena 3D (AirFryer3D.tsx) + os títulos + as cartelas do fim + os momentos de corte + o alfinete.
import React from "react";
import { AirFryer3D, hookEnd } from "../AirFryer3D";
import { centro, eo, Mascara, OURO, quando, slam, sombra, VERMELHO, type Bloco } from "../kit";
import type { ExplicaProps } from "../types";
import type { TemaCinema } from "./tipo";

// ---- versão A: cinema (tipografia de cozinha: Anton condensada + Instrument Serif itálico dourado) ----
const titulos = (p: ExplicaProps): Bloco[] => {
  const c = (k: string) => p.cues[k] ?? 999;
  const he = hookEnd(c);
  const tNao = quando(p.lines, "não");
  const tNunca = quando(p.lines, "nunca");
  const tErro = c("corte");
  const B: Bloco[] = [
    { de: 0.12, ate: tNunca, render: (k, t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <Mascara texto="Sua air fryer" k={k} estilo={{ fontFamily: "Inter", fontWeight: 800, fontSize: 66, color: "#fff", textShadow: sombra, letterSpacing: "-0.02em" }} />
        {t >= tNao - 0.05 ? (
          <div style={{ fontFamily: "Anton", fontSize: 210, lineHeight: 0.95, color: OURO, textShadow: sombra, letterSpacing: "0.005em",
            transform: `scale(${slam(t - tNao + 0.05)}) rotate(${(1 - eo((t - tNao) / 0.3)) * -3}deg)` }}>NÃO FRITA</div>
        ) : null}
      </div>
    ) },
    { de: tNunca - 0.03, ate: Math.max(he + 0.9, tNunca + 1.1), render: (k, _t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ fontFamily: "Anton", fontSize: 170, lineHeight: 0.95, color: "#fff", textShadow: sombra, transform: `scale(${slam(k)})` }}>NUNCA</div>
        <Mascara texto="fritou." k={k - 0.12} estilo={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontSize: 150, color: OURO, textShadow: sombra, lineHeight: 0.95 }} />
      </div>
    ) },
    { de: tErro - 0.03, ate: tErro + 1.5, render: (k, _t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ fontFamily: "Anton", fontSize: 180, color: VERMELHO, textShadow: sombra, transform: `scale(${slam(k)})` }}>1 ERRO</div>
        <Mascara texto="que quase todo mundo comete" k={k - 0.1} atraso={0.012} estilo={{ fontFamily: "Inter", fontWeight: 800, fontSize: 46, color: "#fff", textShadow: sombra }} />
      </div>
    ) },
    { de: c("hot") - 0.03, ate: c("hot") + 1.7, render: (k, _t, s) => {
      const n = Math.round(200 * eo(k / 0.7));
      return (
        <div style={{ ...centro, opacity: 1 - s }}>
          <div style={{ fontFamily: "Anton", fontSize: 260, lineHeight: 0.9, color: "#FFB15C", textShadow: `0 0 40px rgba(255,120,40,.65), ${sombra}`,
            transform: `scale(${slam(k)})`, fontVariantNumeric: "tabular-nums" }}>{n}°C</div>
        </div>
      );
    } },
    { de: c("fan") - 0.03, ate: c("fan") + 1.3, render: (k, _t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <Mascara texto="VENTILADOR" k={k} estilo={{ fontFamily: "Anton", fontSize: 150, color: "#fff", textShadow: sombra }} />
      </div>
    ) },
    { de: c("down") - 0.03, ate: c("down") + 1.4, render: (k, _t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <Mascara texto="redemoinho" k={k} estilo={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontSize: 160, color: OURO, textShadow: sombra }} />
        <Mascara texto="DE AR QUENTE" k={k - 0.15} estilo={{ fontFamily: "Anton", fontSize: 90, color: "#fff", textShadow: sombra }} />
      </div>
    ) },
    { de: c("brown") - 0.03, ate: c("brown") + 1.3, render: (k, _t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontSize: 190, color: OURO, textShadow: sombra, transform: `scale(${slam(k)})` }}>crocante</div>
      </div>
    ) },
    { de: c("oil") - 0.03, ate: c("oil") + 1.3, render: (k, _t, s) => {
      const risco = eo((k - 0.25) / 0.3);
      return (
        <div style={{ ...centro, opacity: 1 - s }}>
          <div style={{ position: "relative", fontFamily: "Anton", fontSize: 128, color: "#fff", whiteSpace: "nowrap", textShadow: sombra, transform: `scale(${slam(k)})` }}>
            QUASE SEM ÓLEO
            <div style={{ position: "absolute", left: "-2%", top: "52%", height: 14, width: `${risco * 104}%`, background: OURO, borderRadius: 7, opacity: 0 }} />
          </div>
        </div>
      );
    } },
    { de: c("crowd") - 0.35, ate: c("block") + 0.2, render: (k, _t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ fontFamily: "Anton", fontSize: 120, color: VERMELHO, textShadow: sombra, transform: `scale(${slam(k)})` }}>O ERRO:</div>
        <Mascara texto="CESTO LOTADO" k={k - 0.2} estilo={{ fontFamily: "Anton", fontSize: 150, color: "#fff", textShadow: sombra }} />
      </div>
    ) },
    { de: c("soggy") - 0.05, ate: c("parte2") - 0.2, render: (k, _t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontSize: 180, color: "#d8cfa8", textShadow: sombra,
          transform: `translateY(${eo(k / 0.9) * 26}px) scaleY(${1 - 0.12 * eo(k / 0.9)})` }}>murcha.</div>
      </div>
    ) },
  ];
  return B.map((b, i) => ({ ...b, ate: Math.min(b.ate, B[i + 1]?.de ?? b.ate) }));
};


const parte2 = (
  <>
        <div style={{ fontWeight: 500, fontSize: 34, letterSpacing: "0.12em", color: "#E6D2AC" }}>PARTE 2</div>
        <div style={{ fontWeight: 600, fontSize: 74, lineHeight: 1.08, marginTop: 10 }}>
          Air fryer <span style={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontWeight: 400 }}>x</span> forno
        </div>
        <div style={{ fontWeight: 500, fontSize: 44, marginTop: 14, opacity: 0.9 }}>quem gasta menos luz?</div>
  </>
);

const proximo = (
  <>
        <div style={{ fontWeight: 600, fontSize: 64, lineHeight: 1.12 }}>
          Qual aparelho eu abro <span style={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontWeight: 400, color: "#F1DDB4" }}>no próximo?</span>
        </div>
        <div style={{ fontWeight: 500, fontSize: 40, marginTop: 16, opacity: 0.85 }}>Comenta aqui embaixo</div>
  </>
);

export const airfryer: TemaCinema = {
  Cena: AirFryer3D,
  titulos,
  fim: { parte2, proximo },
  cortes: (c) => [hookEnd((k) => c[k] ?? 999), c.corte, c.hot, c.crowd].filter((x) => x !== undefined) as number[],
  alfinete: (c) => ({ de: c.corte ?? 999, ate: (c.crowd ?? 999) - 0.4, rotulo: "O ERRO: ???" }),
};
