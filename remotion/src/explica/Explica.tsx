// Reels explicativo 3D (GUT #112): cena 3D em tela cheia + legenda embaixo + rótulo da peça em foco.
// Legenda: padrão de rede social e YouTube (decisão do PTK), embaixo, dentro da área segura;
// a palavra dita fica destacada no instante em que é falada.
import React from "react";
import { loadFont } from "@remotion/fonts";
import { ThreeCanvas } from "@remotion/three";
import { AbsoluteFill, Audio, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { FONT, SAFE, SAFE_W, loadBrandFonts } from "../theme";
import type { Line, Word } from "../types";
import { hookEnd, ramp } from "./AirFryer3D";
import { Alfinete, Blocos, CartelaFim, centro, eo, FlashCorte, N, OURO, quando, spr, VERMELHO, type Bloco } from "./kit";
import { TEMAS } from "./temas";
import type { ExplicaProps } from "./types";

loadBrandFonts();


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


// fontes extras da edição (licença OFL): Inter pesada e Anton (condensada) para títulos; Silkscreen (pixel) no estilo jogo
loadFont({ family: "Inter", url: staticFile("fonts/inter-latin-800-normal.woff2"), weight: "800" });
loadFont({ family: "Inter", url: staticFile("fonts/inter-latin-900-normal.woff2"), weight: "900" });
loadFont({ family: "Anton", url: staticFile("fonts/anton-latin-400-normal.woff2"), weight: "400" });
loadFont({ family: "Silkscreen", url: staticFile("fonts/silkscreen-latin-400-normal.woff2"), weight: "400" });
loadFont({ family: "Silkscreen", url: staticFile("fonts/silkscreen-latin-700-normal.woff2"), weight: "700" });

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


// ================= EDIÇÃO (04/12): títulos animados e HUD de jogo =================
// ---- versão B: jogo (HUD de missão, barra de XP, espaços que destravam, LEVEL UP) ----
const PIX = "Silkscreen";
const Icone: React.FC<{ tipo: string; cor: string }> = ({ tipo, cor }) => {
  const st = { stroke: cor, strokeWidth: 6, fill: "none", strokeLinecap: "square" as const };
  if (tipo === "coil") return <svg viewBox="0 0 64 64" width="64" height="64"><path d="M32 32 m-4 0 a4 4 0 1 1 8 0 a10 10 0 1 1 -18 0 a16 16 0 1 1 30 0 a22 22 0 1 1 -40 0" {...st} /></svg>;
  if (tipo === "fan") return <svg viewBox="0 0 64 64" width="64" height="64"><circle cx="32" cy="32" r="5" fill={cor} />{[0, 120, 240].map((a) => <path key={a} d="M32 27 C 30 12, 44 8, 46 18 C 47 24, 38 28, 34 30" fill={cor} transform={`rotate(${a} 32 32)`} />)}</svg>;
  if (tipo === "swirl") return <svg viewBox="0 0 64 64" width="64" height="64"><path d="M12 40 C 12 18, 52 18, 50 34 C 48 46, 26 46, 28 34 C 30 26, 42 28, 40 34" {...st} /><path d="M10 50 L 54 50" {...st} /></svg>;
  if (tipo === "fries") return <svg viewBox="0 0 64 64" width="64" height="64">{[14, 24, 34, 44].map((x, i) => <rect key={x} x={x} y={10 + (i % 2) * 6} width="7" height="30" fill={cor} />)}<path d="M8 36 L56 36 L50 58 L14 58 Z" fill={cor} opacity=".55" /></svg>;
  return <svg viewBox="0 0 64 64" width="64" height="64"><text x="32" y="46" textAnchor="middle" fontFamily={PIX} fontWeight="700" fontSize="40" fill={cor}>?</text></svg>;
};

const HudJogo: React.FC<{ p: ExplicaProps }> = ({ p }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const c = (k: string) => p.cues[k] ?? 999;
  const slots = [
    { tipo: "coil", nome: "RESISTÊNCIA", at: c("coil") },
    { tipo: "fan", nome: "VENTILADOR", at: c("fan") },
    { tipo: "swirl", nome: "REDEMOINHO", at: c("down") },
    { tipo: "fries", nome: "CROCÂNCIA", at: c("brown") },
    { tipo: "erro", nome: "O ERRO", at: c("crowd") },
  ];
  const aparece = eo((t - hookEnd(c) + 0.1) / 0.4);
  if (aparece <= 0 || t > c("parte2")) return null;
  const feitos = slots.filter((s) => t >= s.at).length;
  const xp = slots.reduce((acc, s) => acc + 0.2 * eo((t - s.at) / 0.5), 0);
  const nivel = 1 + feitos;
  return (
    <div style={{ position: "absolute", left: 60, right: 60, top: 150, opacity: aparece * (1 - eo((t - c("parte2") + 0.3) / 0.3)),
      transform: `translateY(${(1 - aparece) * -40}px)`, fontFamily: PIX, color: "#fff" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 18, background: "rgba(14,12,10,.8)", border: "3px solid #3a342c",
        padding: "16px 20px", boxShadow: "0 6px 0 rgba(0,0,0,.45)" }}>
        <div style={{ background: OURO, color: "#1a1408", fontWeight: 700, fontSize: 30, padding: "8px 12px" }}>LV {nivel}</div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 26, letterSpacing: "0.04em", opacity: 0.85 }}>MISSÃO: BATATA CROCANTE</div>
          <div style={{ marginTop: 10, height: 18, background: "#2a251f", border: "2px solid #4a4238" }}>
            <div style={{ width: `${xp * 100}%`, height: "100%", background: `repeating-linear-gradient(90deg, ${OURO} 0 14px, #d9a748 14px 18px)` }} />
          </div>
        </div>
      </div>
      <div style={{ display: "flex", gap: 16, marginTop: 16, justifyContent: "space-between" }}>
        {slots.map((s, i) => {
          const on = eo((t - s.at) / 0.35);
          const erro = s.tipo === "erro";
          const cor = erro ? (on > 0 ? VERMELHO : "#7a7066") : on > 0 ? OURO : "#5c544a";
          const pop = 1 + 0.35 * Math.sin(Math.min(1, on) * Math.PI);
          const balanco = !erro || on > 0 ? 0 : Math.sin(t * 9) * 3 * (t > c("corte") + 1.5 ? 1 : 0); // o "?" treme: está trancado
          return (
            <div key={i} style={{ flex: 1, height: 128, display: "grid", placeItems: "center", background: on > 0 ? "rgba(40,32,20,.85)" : "rgba(14,12,10,.72)",
              border: `3px solid ${cor}`, transform: `scale(${pop}) rotate(${balanco}deg)`, boxShadow: on > 0 ? `0 0 26px ${erro ? "rgba(232,87,63,.6)" : "rgba(241,196,107,.5)"}` : "none" }}>
              <div style={{ opacity: on > 0 || erro ? 1 : 0.35 }}><Icone tipo={on > 0 || !erro ? s.tipo : "erro"} cor={cor} /></div>
            </div>
          );
        })}
      </div>
      {/* +1 voando ao destravar */}
      {slots.map((s, i) => {
        const d = t - s.at;
        if (d < 0 || d > 1.2) return null;
        const k = eo(d / 1.2);
        return (
          <div key={`x${i}`} style={{ position: "absolute", left: `${i * 20 + 2}%`, top: 300 + k * 40, opacity: 1 - eo((d - 0.7) / 0.5),
            fontWeight: 700, fontSize: 34, color: s.tipo === "erro" ? VERMELHO : OURO, textShadow: "3px 3px 0 #000", whiteSpace: "nowrap",
            transform: `translateY(${-k * 70}px)` }}>{s.tipo === "erro" ? "ARMADILHA!" : `+1 ${s.nome}`}</div>
        );
      })}
    </div>
  );
};

const pixTitulo = (cor: string, tam: number): React.CSSProperties => ({ fontFamily: PIX, fontWeight: 700, fontSize: tam, color: cor, lineHeight: 1,
  textShadow: "6px 6px 0 #000, -2px -2px 0 #000, 2px -2px 0 #000, -2px 2px 0 #000", letterSpacing: "0.02em" });

const titulosJogo = (p: ExplicaProps): Bloco[] => {
  const c = (k: string) => p.cues[k] ?? 999;
  const he = hookEnd(c);
  const tNao = quando(p.lines, "não");
  const pulo = (k: number) => 1 + 0.5 * (1 - spr(k / 0.24));
  const top = { ...centro, top: 560 };
  const B: Bloco[] = [
    { de: 0.12, ate: he + 0.7, render: (k, t, s) => (
      <div style={{ ...centro, top: 330, opacity: 1 - s }}>
        <div style={pixTitulo("#fff", 64)}>SUA AIR FRYER</div>
        {t >= tNao - 0.05 ? <div style={{ ...pixTitulo(OURO, 150), marginTop: 18, transform: `scale(${pulo(t - tNao + 0.05)})` }}>NÃO<br />FRITA</div> : null}
      </div>
    ) },
    { de: c("hot") - 0.03, ate: c("hot") + 1.5, render: (k, _t, s) => (
      <div style={{ ...top, opacity: 1 - s }}><div style={{ ...pixTitulo("#FFB15C", 170), transform: `scale(${pulo(k)})` }}>{Math.round(200 * eo(k / 0.6))}°C</div></div>
    ) },
    { de: c("oil") - 0.03, ate: c("oil") + 1.3, render: (k, _t, s) => (
      <div style={{ ...top, opacity: 1 - s }}><div style={{ ...pixTitulo("#fff", 110), transform: `scale(${pulo(k)})` }}>SEM ÓLEO</div></div>
    ) },
    { de: c("crowd") - 0.3, ate: c("block") + 0.3, render: (k, t, s) => (
      <div style={{ ...top, opacity: 1 - s, transform: `translateX(${Math.sin(t * 80) * 8 * (1 - eo(k / 0.5))}px)` }}>
        <div style={{ ...pixTitulo(VERMELHO, 96), transform: `scale(${pulo(k)})` }}>CHEFÃO:</div>
        <div style={{ ...pixTitulo("#fff", 104), marginTop: 14 }}>CESTO LOTADO</div>
      </div>
    ) },
    { de: c("soggy") + 0.6, ate: c("parte2") - 0.1, render: (k, t, s) => (
      <div style={{ ...centro, top: 420, opacity: 1 - s }}>
        <div style={{ ...pixTitulo(OURO, 120), transform: `scale(${pulo(k)})`, filter: `brightness(${1 + 0.3 * Math.max(0, Math.sin(t * 12))})` }}>LEVEL UP!</div>
        <div style={{ marginTop: 22, padding: "14px 26px", border: `4px solid ${OURO}`, background: "rgba(14,12,10,.85)", ...pixTitulo("#fff", 52), textShadow: "none" }}>MESTRE DA AIR FRYER</div>
      </div>
    ) },
  ];
  return B.map((b, i) => ({ ...b, ate: Math.min(b.ate, B[i + 1]?.de ?? b.ate) }));
};

const FimJogo: React.FC<{ cues: Record<string, number> }> = ({ cues }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const a = eo((t - (cues.parte2 ?? 999)) / 0.35);
  const b = eo((t - (cues.end ?? 999)) / 0.35);
  if (a <= 0) return null;
  const caixa: React.CSSProperties = { position: "absolute", left: 60, right: 60, top: 330, padding: "34px 28px", textAlign: "center",
    background: "rgba(14,12,10,.88)", border: `4px solid ${OURO}`, boxShadow: "0 8px 0 rgba(0,0,0,.5)", fontFamily: PIX, color: "#fff" };
  const digitado = "geladeira".slice(0, Math.max(0, Math.floor((t - (cues.end ?? 999) - 0.5) * 9)));
  return (
    <>
      <div style={{ ...caixa, opacity: a * (1 - b) }}>
        <div style={{ fontSize: 30, color: OURO }}>PRÓXIMA FASE</div>
        <div style={{ fontWeight: 700, fontSize: 66, marginTop: 14 }}>AIR FRYER x FORNO</div>
        <div style={{ fontSize: 38, marginTop: 14, opacity: 0.9 }}>quem gasta menos luz?</div>
      </div>
      <div style={{ ...caixa, opacity: b }}>
        <div style={{ fontSize: 30, color: OURO }}>ESCOLHA A PRÓXIMA MISSÃO</div>
        <div style={{ fontWeight: 700, fontSize: 92, marginTop: 14 }}>COMENTA</div>
        <div style={{ marginTop: 22, display: "flex", alignItems: "center", gap: 14, padding: "16px 20px", background: "#1f1b16",
          border: "2px solid #4a4238", fontSize: 34, textAlign: "left" }}>
          <span style={{ opacity: 0.55 }}>qual aparelho?</span>
          <span style={{ color: OURO }}>{digitado}{Math.floor(t * 2) % 2 ? "_" : " "}</span>
        </div>
      </div>
    </>
  );
};

export const Explica: React.FC<ExplicaProps> = (p) => {
  const { width, height } = useVideoConfig();
  const tema = TEMAS[p.tema];
  // cartelas do fim: usam os cues "parte2" e "end" do roteiro; sem eles, entram no começo da penúltima e da última linha
  const L = p.lines;
  const fimCues = { ...p.cues, parte2: p.cues.parte2 ?? L[L.length - 2]?.start ?? 999, end: p.cues.end ?? L[L.length - 1]?.start ?? 999 };
  return (
    <AbsoluteFill style={{ background: "#1d1b18" }}>
      <ThreeCanvas width={width} height={height} camera={{ fov: 34, near: 0.1, far: 60 }}
        gl={{ antialias: true }} onCreated={({ gl }) => { gl.localClippingEnabled = true; }}>
        {tema ? <tema.Cena cues={p.cues} modo={p.estilo} /> : null}
      </ThreeCanvas>
      {/* escurece de leve o pé da tela, para a legenda ler bem sobre qualquer fundo */}
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,0) 60%, rgba(0,0,0,.62) 74%, rgba(0,0,0,.62) 100%)" }} />
      {p.gancho && !p.estilo ? <Gancho src={p.gancho} ate={(p.cues.hook_air ?? 1.7) + 0.55} /> : null}
      {p.estilo === "cinema" || p.estilo === "jogo" ? (
        <>
          <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(10,8,6,.72) 0%, rgba(10,8,6,.45) 22%, rgba(10,8,6,0) 40%)" }} />
          <FlashCorte momentos={tema ? tema.cortes(p.cues) : []} />
          <Blocos blocos={p.estilo === "jogo" ? titulosJogo(p) : tema ? tema.titulos(p) : []} />
          {p.estilo === "jogo" ? <HudJogo p={p} /> : tema ? <Alfinete {...tema.alfinete(p.cues)} /> : null}
          {p.estilo === "jogo" ? <FimJogo cues={p.cues} /> : tema ? <CartelaFim cues={fimCues} {...tema.fim} /> : null}
        </>
      ) : (
        <>
          <Title titulo={p.titulo} cues={p.cues} handle={p.handle} />
          <Chip cues={p.cues} />
          {tema ? <CartelaFim cues={fimCues} {...tema.fim} /> : null}
        </>
      )}
      <Captions lines={p.lines} />
      {p.audio ? <Audio src={staticFile(p.audio)} /> : null}
    </AbsoluteFill>
  );
};
