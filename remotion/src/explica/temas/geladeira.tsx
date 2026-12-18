// Tema "geladeira" (Reels #100, GUT #234): a geladeira não faz frio, ela tira o calor.
// Cena 3D (cenas/Geladeira3D.tsx) + títulos + cartelas do fim + cortes + alfinete do segredo.
import React from "react";
import { fimP2, Geladeira3D, hookEnd } from "../cenas/Geladeira3D";
import { centro, eo, Mascara, OURO, quando, slam, sombra, VERMELHO, type Bloco } from "../kit";
import type { ExplicaProps } from "../types";
import type { TemaCinema } from "./tipo";

const anton = (size: number, color = "#fff"): React.CSSProperties => ({ fontFamily: "Anton", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });
const serif = (size: number, color = OURO): React.CSSProperties => ({ fontFamily: "Instrument Serif", fontStyle: "italic", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });

// contador de progresso do circuito (aperta, solta, alivia, evapora)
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
  const L = p.lines;
  const fim = Math.min(c("parte2"), L[L.length - 2]?.start ?? fimP2(c));
  const tNunca = Math.min(quando(L, "nunca"), he);
  const tJoga = Math.min(quando(L, "joga"), c("compressor_aperta") - 1.5);
  const tAtrapalha = quando(L, "atrapalha");
  const tConta = quando(L, "conta");
  const B: Bloco[] = [
    // 1. gancho: não faz frio / nunca fez
    { de: 0.12, ate: c("corte") - 0.03, render: (k, t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ ...anton(150, OURO), transform: `scale(${slam(k)}) rotate(${(1 - eo(k / 0.3)) * -3}deg)` }}>NÃO FAZ FRIO</div>
        {t < tNunca - 0.05 ? <Mascara texto="sua geladeira" k={k - 0.2} estilo={serif(100, "#f2ead8")} /> : <Mascara texto="nunca fez." k={t - tNunca + 0.05} estilo={serif(110, "#f2ead8")} />}
      </div>
    ) },
    // 2. tira o calor
    { de: c("corte") - 0.03, ate: tJoga - 0.05, render: (k, _t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ ...anton(170, OURO), transform: `scale(${slam(k)})` }}>TIRA CALOR</div>
        <Mascara texto="da comida" k={k - 0.2} estilo={serif(100, "#f2ead8")} />
      </div>
    ) },
    // 3. joga pra fora (e quase todo mundo atrapalha: o laço que fica aberto)
    { de: tJoga - 0.03, ate: c("compressor_aperta") - 0.05, render: (k, t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ ...anton(170), transform: `scale(${slam(k)}) translateX(${Math.sin(t * 7) * 6 * Math.max(0, 1 - k / 1.2)}px)` }}>PRA FORA</div>
        {t >= tAtrapalha - 0.05 ? <Mascara texto="quase todo mundo atrapalha" k={t - tAtrapalha + 0.05} estilo={serif(78, "#f2ead8")} /> : <Mascara texto="pelas costas" k={k - 0.2} estilo={serif(96)} />}
      </div>
    ) },
    // 4. passo 1: o compressor aperta o gás
    { de: c("compressor_aperta") - 0.03, ate: c("grade_acende") - 0.05, render: (k, t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <Passo n={1} k={k} />
        <div style={{ ...anton(180), transform: `scale(${slam(k)}) scaleX(${1 - 0.06 * Math.max(0, Math.sin(t * 14)) * Math.max(0, 1 - k / 1.5)})` }}>APERTA</div>
        {t >= c("gas_esquenta") - 0.05 ? <Mascara texto="e ele esquenta" k={t - c("gas_esquenta") + 0.05} estilo={serif(96, "#ffb35c")} /> : <Mascara texto="o gás" k={k - 0.2} estilo={serif(100)} />}
      </div>
    ) },
    // 5. passo 2: a grade preta solta o calor
    { de: c("grade_acende") - 0.03, ate: c("capilar_alivia") - 0.05, render: (k, t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <Passo n={2} k={k} />
        <div style={{ ...anton(180, OURO), transform: `scale(${slam(k)})` }}>GRADE</div>
        {t >= c("calor_sai_grade") - 0.05 ? <Mascara texto="solta o calor na cozinha" k={t - c("calor_sai_grade") + 0.05} estilo={serif(84, "#f2ead8")} /> : <Mascara texto="preta, de trás" k={k - 0.2} estilo={serif(96, "#f2ead8")} />}
      </div>
    ) },
    // 6. passo 3: o tubo fininho alivia a pressão
    { de: c("capilar_alivia") - 0.03, ate: c("gas_evapora") - 0.05, render: (k, t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <Passo n={3} k={k} />
        <div style={{ ...anton(180), transform: `scale(${slam(k)})` }}>ALIVIA</div>
        {t >= c("gas_gela") - 0.05 ? <Mascara texto="e o gás fica gelado" k={t - c("gas_gela") + 0.05} estilo={serif(88, "#a9dcff")} /> : <Mascara texto="a pressão" k={k - 0.2} estilo={serif(100)} />}
      </div>
    ) },
    // 7. passo 4: evapora e puxa o calor da comida
    { de: c("gas_evapora") - 0.03, ate: c("parede_bloqueia") - 0.05, render: (k, t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <Passo n={4} k={k} />
        <div style={{ ...anton(170, "#a9dcff"), transform: `scale(${slam(k)})` }}>EVAPORA</div>
        {t >= c("calor_sai_comida") - 0.05 ? <Mascara texto="e puxa o calor" k={t - c("calor_sai_comida") + 0.05} estilo={serif(96)} /> : <Mascara texto="lá dentro" k={k - 0.2} estilo={serif(100, "#f2ead8")} />}
      </div>
    ) },
    // 8. o erro (revelação do segredo)
    { de: c("parede_bloqueia") - 0.03, ate: c("motor_sofre") - 0.05, render: (k, t, s) => {
      const tr = t - c("parede_bloqueia");
      return (
        <div style={{ ...centro, opacity: 1 - s }}>
          <div style={{ ...anton(190, VERMELHO), transform: `scale(${slam(k)}) translateX(${Math.sin(tr * 60) * 9 * Math.max(0, 1 - tr / 0.4)}px)` }}>O ERRO</div>
          {t >= c("roupa_cobre") - 0.05 ? <Mascara texto="ou roupa atrás" k={t - c("roupa_cobre") + 0.05} estilo={serif(100, "#f2ead8")} /> : <Mascara texto="colada na parede" k={k - 0.2} estilo={serif(96, "#f2ead8")} />}
        </div>
      );
    } },
    // 9. o motor trabalha mais / a conta sobe
    { de: c("motor_sofre") - 0.03, ate: fim - 0.15, render: (k, t, s) => {
      const conta = t >= tConta - 0.05;
      const tr = t - c("motor_sofre");
      return (
        <div style={{ ...centro, opacity: 1 - s }}>
          {conta ? (
            <div style={{ ...anton(170, VERMELHO), transform: `scale(${slam(t - tConta + 0.05)})` }}>CONTA SOBE</div>
          ) : (
            <div style={{ ...anton(180), transform: `scale(${slam(k)}) translate(${Math.sin(tr * 50) * 5}px, ${Math.cos(tr * 43) * 3}px)` }}>MOTOR</div>
          )}
          {conta ? <Mascara texto="na conta de luz" k={t - tConta + 0.05} estilo={serif(92, "#f2ead8")} /> : <Mascara texto="trabalha mais" k={k - 0.2} estilo={serif(100, "#f2ead8")} />}
        </div>
      );
    } },
  ];
  return B.map((b, i) => ({ ...b, ate: Math.min(b.ate, B[i + 1]?.de ?? b.ate) }));
};

// este roteiro não promete parte 2: a 1ª cartela do fim mostra a regra dos 15 cm
const parte2 = (
  <>
    <div style={{ fontWeight: 500, fontSize: 34, letterSpacing: "0.12em", color: "#E6D2AC" }}>O MANUAL PEDE</div>
    <div style={{ fontWeight: 600, fontSize: 72, lineHeight: 1.08, marginTop: 10 }}>
      <span style={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontWeight: 400, color: "#F1DDB4" }}>15 cm</span> de folga
    </div>
    <div style={{ fontWeight: 500, fontSize: 44, marginTop: 14, opacity: 0.9 }}>entre a grade e a parede</div>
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

export const geladeira: TemaCinema = {
  Cena: Geladeira3D,
  titulos,
  fim: { parte2, proximo },
  cortes: (c) => {
    const f = (k: string) => c[k] ?? 999;
    return [hookEnd(f), f("corte"), f("compressor_aperta"), f("grade_acende"), f("calor_sai_grade"), f("capilar_alivia"), f("gas_evapora"), f("parede_bloqueia"), f("motor_sofre"), fimP2(f)].filter((x) => x < 900);
  },
  alfinete: (c) => ({ de: c.corte ?? 999, ate: (c.parede_bloqueia ?? 999) - 0.1, rotulo: "O ERRO: ???" }),
};
