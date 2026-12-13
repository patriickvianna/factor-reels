// Kit do modelo cinema (GUT #234): peças que TODO tema usa (títulos animados, legenda, cartelas, alfinete, flash).
// Cada tema (pasta temas/) traz só o que é dele: a cena 3D, os títulos, as cartelas do fim e os cortes.
import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { SAFE, SAFE_W } from "../theme";
import type { Line } from "../types";
import { ramp } from "./AirFryer3D";

// tons naturais, sem a paleta da Factor
export const N = { text: "#F2EDE4", dim: "rgba(242,237,228,.42)", hi: "#E6D2AC", hiText: "#1E1B17", chip: "rgba(24,22,19,.62)" };
export { ramp };

export const norm = (w: string) => w.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");
// instante em que a palavra é falada (n-ésima ocorrência)
export const quando = (lines: Line[], palavra: string, n = 1): number => {
  let c = 0;
  for (const ln of lines) for (const w of ln.words ?? []) if (norm(w.text) === norm(palavra) && ++c === n) return w.start;
  return 999;
};
export const eo = (x: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, x)), 4);
export const spr = (x: number) => { // entrada com leve passagem do ponto (back-out)
  const k = Math.max(0, Math.min(1, x)); const c = 1.9;
  return 1 + (c + 1) * Math.pow(k - 1, 3) + c * Math.pow(k - 1, 2);
};

export type Bloco = { de: number; ate: number; render: (k: number, t: number, saida: number) => React.ReactNode };

export const Blocos: React.FC<{ blocos: Bloco[] }> = ({ blocos }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  return (
    <>
      {blocos.map((b, i) => {
        if (t < b.de || t >= b.ate) return null;
        const k = (t - b.de);
        const saida = Math.max(0, Math.min(1, (t - (b.ate - 0.16)) / 0.16));
        return <React.Fragment key={i}>{b.render(k, t, saida)}</React.Fragment>;
      })}
    </>
  );
};

// palavra que entra letra a letra subindo por trás de uma máscara (reveal clássico de título)
export const Mascara: React.FC<{ texto: string; k: number; atraso?: number; estilo: React.CSSProperties }> = ({ texto, k, atraso = 0.022, estilo }) => (
  <span aria-label={texto} style={{ display: "inline-flex", overflow: "hidden", paddingBottom: "0.06em", ...estilo }}>
    {texto.split("").map((ch, i) => {
      const p = eo((k - i * atraso) / 0.38);
      return (
        <span key={i} aria-hidden style={{ display: "inline-block", transform: `translateY(${(1 - p) * 105}%)`, whiteSpace: "pre" }}>{ch}</span>
      );
    })}
  </span>
);

export const TOPO = 300; // os títulos moram no terço de cima: a air fryer fica no meio e a legenda embaixo
export const centro: React.CSSProperties = { position: "absolute", left: 0, right: 0, top: TOPO, display: "flex", flexDirection: "column",
  alignItems: "center", textAlign: "center", pointerEvents: "none" };
export const sombra = "0 6px 30px rgba(0,0,0,.55), 0 2px 4px rgba(0,0,0,.5)";
export const OURO = "#F1C46B";
export const VERMELHO = "#E8573F";


// alfinete do "erro": fica no canto desde que a promessa é feita até ser revelado (laço aberto visível)
export const Alfinete: React.FC<{ de: number; ate: number; jogo?: boolean; rotulo?: string }> = ({ de, ate, jogo, rotulo = "O ERRO: ???" }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  if (t < de + 1.5 || t > ate) return null;
  const k = eo((t - de - 1.5) / 0.4);
  const pulso = 1 + 0.04 * Math.sin(t * 6);
  return (
    <div style={{ position: "absolute", right: 60, top: 200, transform: `scale(${k * pulso})`, transformOrigin: "100% 0",
      display: "flex", alignItems: "center", gap: 14, padding: "14px 22px", borderRadius: jogo ? 4 : 999,
      background: "rgba(20,17,14,.78)", border: `2px solid ${VERMELHO}`, color: "#fff",
      fontFamily: jogo ? "Silkscreen" : "Inter", fontWeight: jogo ? 700 : 800, fontSize: jogo ? 28 : 30 }}>
      <span style={{ width: 34, height: 34, borderRadius: jogo ? 2 : 17, background: VERMELHO, display: "grid", placeItems: "center", fontSize: 24 }}>!</span>
      {rotulo}
    </div>
  );
};


// Fim do vídeo (todo tema): cartela da parte 2 e cartela do próximo tema. O conteúdo vem do tema.
export const CartelaFim: React.FC<{ cues: Record<string, number>; parte2: React.ReactNode; proximo: React.ReactNode }> = ({ cues, parte2, proximo }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const a = ramp(t, cues.parte2 ?? 999, 0.4);
  const b = ramp(t, cues.end ?? 999, 0.4);
  if (a <= 0) return null;
  // cartela com fundo escuro translúcido: lê bem sobre a cena 3D sem esconder tudo
  const card: React.CSSProperties = { position: "absolute", left: SAFE.left, width: SAFE_W, textAlign: "center", fontFamily: "Inter",
    color: N.text, background: "rgba(18,16,13,.78)", borderRadius: 28, padding: "34px 30px 38px", boxSizing: "border-box",
    boxShadow: "0 18px 60px rgba(0,0,0,.45)", backdropFilter: "blur(6px)" };
  return (
    <>
      <div style={{ ...card, top: 360, opacity: a * (1 - b), translate: `0 ${(1 - a) * 16}px` }}>{parte2}</div>
      <div style={{ ...card, top: 360, opacity: b, translate: `0 ${(1 - b) * 16}px` }}>{proximo}</div>
    </>
  );
};

// flash curtinho em cada corte de plano (sensação de montagem)
export const FlashCorte: React.FC<{ momentos: number[] }> = ({ momentos }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  let o = 0;
  for (const m of momentos) { const d = t - m; if (d >= 0 && d < 0.12) o = Math.max(o, (1 - d / 0.12) * 0.22); }
  return o > 0 ? <AbsoluteFill style={{ background: "#fff8ea", opacity: o, mixBlendMode: "screen" }} /> : null;
};


// entra grande e "bate" (padrão dos títulos de impacto)
export const slam = (k: number) => 1 + 0.55 * (1 - spr(k / 0.26));
