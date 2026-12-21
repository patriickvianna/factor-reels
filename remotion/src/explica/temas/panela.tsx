// Tema "panela" (Reels #103, GUT #234): a panela de pressão não cozinha com a pressão, cozinha com a água mais quente.
// Cena 3D (cenas/PanelaPressao3D.tsx) + títulos + cartelas do fim + cortes + alfinete do segredo.
import React from "react";
import { fimP2, hookEnd, PanelaPressao3D } from "../cenas/PanelaPressao3D";
import { centro, eo, Mascara, OURO, quando, slam, sombra, VERMELHO, type Bloco } from "../kit";
import type { ExplicaProps } from "../types";
import type { TemaCinema } from "./tipo";

const anton = (size: number, color = "#fff"): React.CSSProperties => ({ fontFamily: "Anton", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });
const serif = (size: number, color = OURO): React.CSSProperties => ({ fontFamily: "Instrument Serif", fontStyle: "italic", fontSize: size, lineHeight: 0.95, color, textShadow: sombra, whiteSpace: "nowrap" });

// contador de progresso do caminho (vedação, pressão, temperatura, chiado)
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
  const tCozinha = Math.min(quando(L, "cozinha"), he);
  const tQuente = quando(L, "quente");
  const tComete = quando(L, "comete");
  const tFerver = c("bolhas_seguram");
  const tAntes = quando(L, "antes");
  const tExcesso = quando(L, "excesso");
  const B: Bloco[] = [
    // 1. gancho: não é a pressão que cozinha
    { de: 0.12, ate: c("agua_quente") - 0.03, render: (k, t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ ...anton(170), transform: `scale(${slam(k)}) rotate(${(1 - eo(k / 0.3)) * -3}deg)` }}>NÃO É</div>
        {t < tCozinha - 0.05 ? <Mascara texto="a pressão" k={k - 0.2} estilo={serif(104)} /> : <Mascara texto="a pressão que cozinha" k={t - tCozinha + 0.05} estilo={serif(88)} />}
      </div>
    ) },
    // 2. é a água mais quente
    { de: c("agua_quente") - 0.03, ate: c("erro_promessa") - 0.05, render: (k, t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ ...anton(170, OURO), transform: `scale(${slam(k)})` }}>É A ÁGUA</div>
        {t >= tQuente - 0.25 ? <Mascara texto="mais quente" k={t - tQuente + 0.25} estilo={serif(100, "#f2ead8")} /> : null}
      </div>
    ) },
    // 3. a promessa do erro
    { de: c("erro_promessa") - 0.03, ate: c("corte") - 0.03, render: (k, t, s) => {
      const tr = t - c("erro_promessa");
      return (
        <div style={{ ...centro, opacity: 1 - s }}>
          <div style={{ ...anton(180, VERMELHO), transform: `scale(${slam(k)}) translateX(${Math.sin(tr * 60) * 8 * Math.max(0, 1 - tr / 0.4)}px)` }}>1 ERRO</div>
          {t >= tComete - 0.35 ? <Mascara texto="quase todo mundo comete" k={t - tComete + 0.35} estilo={serif(80, "#f2ead8")} /> : <Mascara texto="bem comum" k={k - 0.2} estilo={serif(96, "#f2ead8")} />}
        </div>
      );
    } },
    // 4. passo 1: a borracha veda e o vapor fica preso
    { de: c("corte") - 0.03, ate: c("pressao_sobe") - 0.05, render: (k, t, s) => {
      const preso = t >= c("vapor_preso") - 0.05;
      return (
        <div style={{ ...centro, opacity: 1 - s }}>
          <Passo n={1} k={k} />
          {preso ? (
            <div style={{ ...anton(170, OURO), transform: `scale(${slam(t - c("vapor_preso") + 0.05)})` }}>VAPOR PRESO</div>
          ) : (
            <div style={{ ...anton(170), transform: `scale(${slam(k)})` }}>VEDADA</div>
          )}
          {preso ? <Mascara texto="não tem por onde sair" k={t - c("vapor_preso") + 0.05} estilo={serif(84, "#f2ead8")} /> : <Mascara texto="pela borracha" k={k - 0.2} estilo={serif(96, "#f2ead8")} />}
        </div>
      );
    } },
    // 5. passo 2: a pressão sobe e a água demora a ferver
    { de: c("pressao_sobe") - 0.03, ate: c("termometro_100") - 0.05, render: (k, t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <Passo n={2} k={k} />
        <div style={{ ...anton(160), transform: `scale(${slam(k)}) translateY(${-Math.abs(Math.sin(t * 7)) * 6 * Math.max(0, 1 - k / 1.2)}px)` }}>PRESSÃO SOBE</div>
        {t >= tFerver - 0.05 ? <Mascara texto="e a água demora a ferver" k={t - tFerver + 0.05} estilo={serif(80)} /> : <Mascara texto="lá dentro" k={k - 0.2} estilo={serif(96, "#f2ead8")} />}
      </div>
    ) },
    // 6. passo 3: 100 graus na comum, 120 na pressão
    { de: c("termometro_100") - 0.03, ate: c("feijao_cozinha") - 0.05, render: (k, t, s) => {
      const vinte = t >= c("termometro_120") - 0.05;
      const k2 = t - c("termometro_120") + 0.05;
      return (
        <div style={{ ...centro, opacity: 1 - s }}>
          <Passo n={3} k={k} />
          {vinte ? (
            <div style={{ ...anton(220, OURO), transform: `scale(${slam(k2)})` }}>120°C</div>
          ) : (
            <div style={{ ...anton(200), transform: `scale(${slam(k)})` }}>100°C</div>
          )}
          {vinte ? <Mascara texto="na pressão" k={k2} estilo={serif(96, "#f2ead8")} /> : <Mascara texto="na panela comum" k={k - 0.2} estilo={serif(90, "#f2ead8")} />}
        </div>
      );
    } },
    // 7. feijão pronto bem antes
    { de: c("feijao_cozinha") - 0.03, ate: c("valvula_chia") - 0.05, render: (k, t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <div style={{ ...anton(180), transform: `scale(${slam(k)})` }}>FEIJÃO</div>
        {t >= tAntes - 0.3 ? <Mascara texto="pronto bem antes" k={t - tAntes + 0.3} estilo={serif(96)} /> : <Mascara texto="na água mais quente" k={k - 0.2} estilo={serif(86, "#f2ead8")} />}
      </div>
    ) },
    // 8. passo 4: o chiado solta o excesso
    { de: c("valvula_chia") - 0.03, ate: c("erro_revela") - 0.05, render: (k, t, s) => (
      <div style={{ ...centro, opacity: 1 - s }}>
        <Passo n={4} k={k} />
        <div style={{ ...anton(180), transform: `scale(${slam(k)}) translateX(${Math.sin(t * 40) * 4 * Math.max(0, 1 - k / 0.8)}px)` }}>CHIADO</div>
        {t >= tExcesso - 0.05 ? <Mascara texto="solta só o excesso" k={t - tExcesso + 0.05} estilo={serif(92)} /> : <Mascara texto="é a válvula com pino" k={k - 0.2} estilo={serif(84, "#f2ead8")} />}
      </div>
    ) },
    // 9. o erro (revelação do segredo)
    { de: c("erro_revela") - 0.03, ate: fim - 0.15, render: (k, t, s) => {
      const tr = t - c("erro_revela");
      const entope = t >= c("valvula_entope") - 0.05;
      return (
        <div style={{ ...centro, opacity: 1 - s }}>
          <div style={{ ...anton(190, VERMELHO), transform: `scale(${slam(k)}) translateX(${Math.sin(tr * 60) * 9 * Math.max(0, 1 - tr / 0.4)}px)` }}>O ERRO</div>
          {entope ? <Mascara texto="pode entupir a válvula" k={t - c("valvula_entope") + 0.05} estilo={serif(84, "#f2ead8")} /> : <Mascara texto="encher até a boca" k={k - 0.2} estilo={serif(92, "#f2ead8")} />}
        </div>
      );
    } },
  ];
  return B.map((b, i) => ({ ...b, ate: Math.min(b.ate, B[i + 1]?.de ?? b.ate) }));
};

// este roteiro não promete parte 2: a 1ª cartela do fim mostra o certo (até 2/3)
const parte2 = (
  <>
    <div style={{ fontWeight: 500, fontSize: 34, letterSpacing: "0.12em", color: "#E6D2AC" }}>O CERTO</div>
    <div style={{ fontWeight: 600, fontSize: 72, lineHeight: 1.08, marginTop: 10 }}>
      até <span style={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontWeight: 400, color: "#F1DDB4" }}>2/3</span> da panela
    </div>
    <div style={{ fontWeight: 500, fontSize: 44, marginTop: 14, opacity: 0.9 }}>a marca no corpo dela</div>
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

export const panela: TemaCinema = {
  Cena: PanelaPressao3D,
  titulos,
  fim: { parte2, proximo },
  cortes: (c) => {
    const f = (k: string) => c[k] ?? 999;
    return [hookEnd(f), f("erro_promessa"), f("corte"), f("borracha_veda"), f("vapor_preso"), f("pressao_sobe"), f("bolhas_seguram"), f("termometro_100"), f("termometro_120"), f("feijao_cozinha"), f("valvula_chia"), f("erro_revela"), f("valvula_entope"), fimP2(f)].filter((x) => x < 900);
  },
  alfinete: (c) => ({ de: c.corte ?? 999, ate: (c.erro_revela ?? 999) - 0.1, rotulo: "O ERRO: ???" }),
};
