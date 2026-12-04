// Reels explicativo 3D (GUT #112): cena 3D em tela cheia + legenda embaixo + rótulo da peça em foco.
// Legenda: padrão de rede social e YouTube (decisão do PTK), embaixo, dentro da área segura;
// a palavra dita fica destacada no instante em que é falada.
import React from "react";
import { loadFont } from "@remotion/fonts";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { FONT, SAFE, SAFE_W, loadBrandFonts } from "../theme";
import type { Line, Word } from "../types";
import { AirFryer3D, ramp } from "./AirFryer3D";
import type { ExplicaProps } from "./types";

loadBrandFonts();

// tons naturais, sem a paleta da Factor
const N = { text: "#F2EDE4", dim: "rgba(242,237,228,.42)", hi: "#E6D2AC", hiText: "#1E1B17", chip: "rgba(24,22,19,.62)" };

const chunk = (words: Word[], max = 34): Word[][] => {
  const out: Word[][] = [];
  let cur: Word[] = [];
  let len = 0;
  for (const w of words) {
    if (cur.length && len + w.text.length + 1 > max) {
      out.push(cur);
      cur = [];
      len = 0;
    }
    cur.push(w);
    len += w.text.length + 1;
  }
  if (cur.length) out.push(cur);
  return out;
};

// Legenda v2 (aprovada pelo PTK em 04/12): Inter no texto e Instrument Serif itálico na palavra-chave
// (as duas com licença OFL, uso comercial livre). Cada palavra entra saindo de um desfoque no instante
// em que é falada; o bloco fica centralizado embaixo, dentro da área segura.
loadFont({ family: "Inter", url: staticFile("fonts/inter-latin-500-normal.woff2"), weight: "500" });
loadFont({ family: "Inter", url: staticFile("fonts/inter-latin-600-normal.woff2"), weight: "600" });
loadFont({ family: "Instrument Serif", url: staticFile("fonts/instrument-serif-latin-400-italic.woff2"), weight: "400", style: "italic" });

type CapWord = Word & { destaque?: boolean };

const Captions: React.FC<{ lines: Line[] }> = ({ lines }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const ln = lines.find((l) => t >= l.start - 0.05 && t < l.end + 0.35);
  if (!ln?.words?.length) return null;
  const blocks = chunk(ln.words, 26);
  const block = (blocks.find((b) => t < b[b.length - 1].end + 0.25) ?? blocks[blocks.length - 1]) as CapWord[];
  return (
    <div style={{ position: "absolute", left: 90, right: 150, top: 1335, textAlign: "center", fontFamily: "Inter", fontWeight: 600,
      fontSize: 64, lineHeight: 1.18, letterSpacing: "-0.015em", color: N.text, textShadow: "0 2px 16px rgba(0,0,0,.6)" }}>
      {block.map((w, i) => {
        const k = ramp(t, w.start - 0.06, 0.2); // entra com a fala
        const serif = Boolean(w.destaque);
        return (
          <span key={i} style={{ display: "inline-block", marginRight: "0.26em", opacity: k, filter: `blur(${(1 - k) * 10}px)`,
            transform: `translateY(${(1 - k) * 8}px)`,
            ...(serif ? { fontFamily: "Instrument Serif", fontStyle: "italic", fontWeight: 400, fontSize: "1.18em", color: "#E3D8C8",
              letterSpacing: "0" } : {}) }}>
            {w.text}
          </span>
        );
      })}
    </div>
  );
};

const LABELS: [string, string][] = [
  ["coil", "Resistência · até 200 °C"],
  ["fan", "Ventilador"],
  ["down", "Ar quente circulando"],
  ["holes", "Cesto furado"],
  ["brown", "Casca dourada"],
  ["crowd", "Cesto lotado"],
];

const Chip: React.FC<{ cues: Record<string, number> }> = ({ cues }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const active = [...LABELS].reverse().find(([k]) => t >= (cues[k] ?? 999) && t < (cues.end ?? 999));
  if (!active) return null;
  const k = ramp(t, cues[active[0]], 0.35);
  return (
    <div style={{ position: "absolute", left: SAFE.left, top: 270, fontFamily: FONT, fontWeight: 500, fontSize: 34, color: N.text,
      background: N.chip, padding: "10px 20px", borderRadius: 12, opacity: k, translate: `0 ${(1 - k) * 10}px` }}>
      {active[1]}
    </div>
  );
};

const Title: React.FC<{ titulo: string; cues: Record<string, number>; handle: string }> = ({ titulo, cues, handle }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const out = ramp(t, (cues.corte ?? 3) - 0.2, 0.5);
  const inn = ramp(t, 0.05, 0.5);
  const end = ramp(t, cues.end ?? 999, 0.6);
  return (
    <>
      <div style={{ position: "absolute", left: SAFE.left, top: 270, width: SAFE_W, fontFamily: FONT, fontWeight: 700, fontSize: 76,
        lineHeight: 1.05, color: N.text, opacity: inn * (1 - out), textShadow: "0 2px 18px rgba(0,0,0,.5)" }}>
        {titulo.split(" a ").length === 2 ? <>{titulo.split(" a ")[0]}<br />a {titulo.split(" a ")[1]}</> : titulo}
      </div>
      <div style={{ position: "absolute", left: SAFE.left, top: 280, fontFamily: FONT, fontWeight: 500, fontSize: 40, color: N.text, opacity: end }}>
        {handle}
      </div>
    </>
  );
};

export const Explica: React.FC<ExplicaProps> = (p) => {
  const { width, height } = useVideoConfig();
  return (
    <AbsoluteFill style={{ background: "#1d1b18" }}>
      <ThreeCanvas width={width} height={height} camera={{ fov: 34, near: 0.1, far: 60 }}
        gl={{ antialias: true }} onCreated={({ gl }) => { gl.localClippingEnabled = true; }}>
        {p.tema === "airfryer" ? <AirFryer3D cues={p.cues} /> : null}
      </ThreeCanvas>
      {/* escurece de leve o pé da tela, para a legenda ler bem sobre qualquer fundo */}
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,0) 60%, rgba(0,0,0,.62) 74%, rgba(0,0,0,.62) 100%)" }} />
      <Title titulo={p.titulo} cues={p.cues} handle={p.handle} />
      <Chip cues={p.cues} />
      <Captions lines={p.lines} />
      {p.audio ? <Audio src={staticFile(p.audio)} /> : null}
    </AbsoluteFill>
  );
};
