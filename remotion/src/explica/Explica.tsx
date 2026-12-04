// Reels explicativo 3D (GUT #112): cena 3D em tela cheia + legenda embaixo + rótulo da peça em foco.
// Legenda: padrão de rede social e YouTube (decisão do PTK), embaixo, dentro da área segura;
// a palavra dita fica destacada no instante em que é falada.
import React from "react";
import { loadFont } from "@remotion/fonts";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { FONT, SAFE, SAFE_W, loadBrandFonts } from "../theme";
import type { Line, Word } from "../types";
import { AirFryer3D, ramp } from "./AirFryer3D";
import type { ExplicaProps } from "./types";

loadBrandFonts();

// tons naturais, sem a paleta da Factor
const N = { text: "#F2EDE4", dim: "rgba(242,237,228,.42)", hi: "#E6D2AC", hiText: "#1E1B17", chip: "rgba(24,22,19,.62)" };

const _chunk = (words: Word[], max = 34): Word[][] => {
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

// Fontes da legenda: Inter no texto e Instrument Serif itálico na palavra-chave (licença OFL, uso comercial livre).
loadFont({ family: "Inter", url: staticFile("fonts/inter-latin-500-normal.woff2"), weight: "500" });
loadFont({ family: "Inter", url: staticFile("fonts/inter-latin-600-normal.woff2"), weight: "600" });
loadFont({ family: "Instrument Serif", url: staticFile("fonts/instrument-serif-latin-400-italic.woff2"), weight: "400", style: "italic" });

type CapWord = Word & { destaque?: boolean; forca?: number };

// Legenda v3 (pedido do PTK em 04/12, no estilo do vídeo de referência):
// - uma palavra por vez, numa linha só, sempre no mesmo lugar: a próxima só aparece quando é falada e substitui a anterior,
//   nada acumula nem sobe para o meio da tela;
// - palavras curtas sem pontuação (até 2 letras: "e", "um", "a") grudam na seguinte, para não piscar;
// - respeita a pontuação: vírgula e ponto somem da tela, mas o ponto segura a palavra durante a pausa da frase;
//   "?" e "!" ficam visíveis e mudam a entrada (pergunta inclina, exclamação dá um soco);
// - intensidade: o tamanho acompanha o volume da voz naquela palavra (forca, medida no áudio).
type Unit = { text: string; start: number; end: number; forca: number; destaque: boolean; pont: string };

const units = (lines: Line[]): Unit[] => {
  const out: Unit[] = [];
  let carry: CapWord[] = [];
  for (const ln of lines) {
    for (const w of (ln.words ?? []) as CapWord[]) {
      const pont = (w.text.match(/[.,:;!?…]+$/) ?? [""])[0];
      const limpa = w.text.replace(/[.,:;…]+$/, "");
      // nomes compostos ficam juntos ("air fryer")
      const composto = /^air$/i.test(limpa);
      if (!pont && (composto || (limpa.replace(/[^\p{L}\p{N}]/gu, "").length <= 2 && !/\d/.test(limpa)))) {
        carry.push({ ...w, text: limpa });
        continue;
      }
      const grupo = [...carry, { ...w, text: limpa }];
      carry = [];
      out.push({ text: grupo.map((g) => g.text).join(" "), start: grupo[0].start, end: w.end,
        forca: Math.max(...grupo.map((g) => g.forca ?? 0.5)), destaque: Boolean(w.destaque), pont });
    }
  }
  if (carry.length) out.push({ text: carry.map((g) => g.text).join(" "), start: carry[0].start, end: carry[carry.length - 1].end,
    forca: 0.5, destaque: false, pont: "" });
  return out;
};

const Captions: React.FC<{ lines: Line[] }> = ({ lines }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const us = React.useMemo(() => units(lines), [lines]);
  const idx = us.findIndex((u, i) => t >= u.start - 0.03 && t < (us[i + 1]?.start ?? Infinity) - 0.03);
  if (idx < 0) return null;
  const u = us[idx];
  const nxt = us[idx + 1];
  // fim de frase com pausa longa: segura a palavra um pouco e limpa a tela até a próxima frase
  const fimFrase = /[.!?]/.test(u.pont) && nxt && nxt.start - u.end > 0.35;
  if (t > u.end + (fimFrase ? 0.3 : 0.6) && (!nxt || fimFrase)) return null;
  const k = ramp(t, u.start - 0.03, 0.12); // entrada curta, sem atrapalhar
  const exc = u.pont.includes("!");
  const perg = u.pont.includes("?");
  const base = 0.95 + 0.14 * u.forca + (exc ? 0.1 : 0);
  const pop = 1 + (exc ? 0.22 : 0.08) * Math.sin(Math.PI * Math.min(1, k)) ; // pequeno "soco" na entrada
  const escala = base * (0.86 + 0.14 * k) * pop;
  const texto = u.text + (exc ? "!" : perg ? "?" : "");
  const serif = u.destaque;
  const tamanho = Math.min(96, Math.max(60, 900 / Math.max(6, texto.length) * 1.45));
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 1360, height: 140, display: "flex", alignItems: "center",
      justifyContent: "center", pointerEvents: "none" }}>
      <span style={{ display: "inline-block", whiteSpace: "nowrap", fontFamily: serif ? "Instrument Serif" : "Inter",
        fontStyle: serif ? "italic" : "normal", fontWeight: serif ? 400 : 600, fontSize: serif ? tamanho * 1.15 : tamanho,
        letterSpacing: serif ? "0" : "-0.015em", color: serif || exc || perg ? "#F1DDB4" : N.text,
        textShadow: "0 3px 18px rgba(0,0,0,.7), 0 1px 3px rgba(0,0,0,.6)", opacity: Math.min(1, k * 1.6),
        transform: `scale(${escala.toFixed(3)}) rotate(${perg ? (1 - k) * -4 : 0}deg)`, transformOrigin: "50% 60%" }}>
        {texto}
      </span>
    </div>
  );
};

// Só a legenda sobre fundo escuro, com a voz: para conferir sincronia e estilo sem render 3D.
export const LegendaTeste: React.FC<ExplicaProps> = (p) => (
  <AbsoluteFill style={{ background: "#16140f" }}>
    <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,0) 60%, rgba(0,0,0,.62) 74%, rgba(0,0,0,.62) 100%)" }} />
    <Captions lines={p.lines} />
    {p.audio ? <Audio src={staticFile(p.audio)} /> : null}
  </AbsoluteFill>
);

const LABELS: [string, string][] = [
  ["coil", "Resistência · até 200 °C"],
  ["fan", "Ventilador"],
  ["down", "Ar quente circulando"],
  ["holes", "Cesto furado"],
  ["brown", "Casca dourada"],
  ["crowd", "O erro: cesto lotado"],
];

const Chip: React.FC<{ cues: Record<string, number> }> = ({ cues }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const active = [...LABELS].reverse().find(([k]) => t >= (cues[k] ?? 999) && t < (cues.parte2 ?? cues.end ?? 999));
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
      <div style={{ position: "absolute", left: SAFE.left, top: 270, fontFamily: FONT, fontWeight: 500, fontSize: 36, color: N.text, opacity: end * 0.9 }}>
        {handle}
      </div>
    </>
  );
};

// Fim do vídeo: pergunta da parte 2 e pedido de tema (o que puxa comentário). Fica no alto, longe da legenda.
const Fim: React.FC<{ cues: Record<string, number> }> = ({ cues }) => {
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
      <div style={{ ...card, top: 360, opacity: a * (1 - b), translate: `0 ${(1 - a) * 16}px` }}>
        <div style={{ fontWeight: 500, fontSize: 34, letterSpacing: "0.12em", color: "#E6D2AC" }}>PARTE 2</div>
        <div style={{ fontWeight: 600, fontSize: 74, lineHeight: 1.08, marginTop: 10 }}>
          Air fryer <span style={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontWeight: 400 }}>x</span> forno
        </div>
        <div style={{ fontWeight: 500, fontSize: 44, marginTop: 14, opacity: 0.9 }}>quem gasta menos luz?</div>
      </div>
      <div style={{ ...card, top: 360, opacity: b, translate: `0 ${(1 - b) * 16}px` }}>
        <div style={{ fontWeight: 600, fontSize: 64, lineHeight: 1.12 }}>
          Qual aparelho eu abro <span style={{ fontFamily: "Instrument Serif", fontStyle: "italic", fontWeight: 400, color: "#F1DDB4" }}>no próximo?</span>
        </div>
        <div style={{ fontWeight: 500, fontSize: 40, marginTop: 16, opacity: 0.85 }}>Comenta aqui embaixo</div>
      </div>
    </>
  );
};

// Gancho real: clipe vertical nos primeiros segundos, corte seco para o 3D logo depois de "não frita".
const Gancho: React.FC<{ src: string; ate: number }> = ({ src, ate }) => {
  const { fps } = useVideoConfig();
  return (
    <Sequence durationInFrames={Math.max(1, Math.round(ate * fps))}>
      <AbsoluteFill>
        <OffthreadVideo src={staticFile(src)} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
        <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,.45) 0%, rgba(0,0,0,0) 30%, rgba(0,0,0,0) 60%, rgba(0,0,0,.55) 78%)" }} />
      </AbsoluteFill>
    </Sequence>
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
      {p.gancho ? <Gancho src={p.gancho} ate={(p.cues.hook_air ?? 1.7) + 0.55} /> : null}
      <Title titulo={p.titulo} cues={p.cues} handle={p.handle} />
      <Chip cues={p.cues} />
      <Fim cues={p.cues} />
      <Captions lines={p.lines} />
      {p.audio ? <Audio src={staticFile(p.audio)} /> : null}
    </AbsoluteFill>
  );
};
