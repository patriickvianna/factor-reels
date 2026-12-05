// Teste (GUT #139): historinha da Personagem 01 a partir das imagens do Canva.
// Cada quadro vira 2 camadas (fundo + personagem recortada) com câmera, profundidade e respiração;
// a fala da Lu pode vir de um vídeo com a boca sincronizada (SadTalker). Não faz parte do robô.
import React from "react";
import {
  AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, interpolate, spring, staticFile,
  useCurrentFrame, useVideoConfig, Easing,
} from "remotion";
import { loadFont } from "@remotion/fonts";

loadFont({ family: "Anton", url: staticFile("fonts/anton-latin-400-normal.woff2") });
loadFont({ family: "InstrumentSerif", url: staticFile("fonts/instrument-serif-latin-400-italic.woff2"), style: "italic" });
loadFont({ family: "Inter", url: staticFile("fonts/inter-latin-900-normal.woff2"), weight: "900" });

export type Plano = {
  quadro: string;            // 1_aberto | 2_medio | 3_close | cupom
  de: number;                // segundo em que começa (relativo à fala)
  ate: number;
  zoomDe: number;
  zoomAte: number;
  foco: [number, number];    // ponto da imagem (0..1) que a câmera mira
  paralaxe?: number;         // deslocamento horizontal da personagem em relação ao fundo (px)
  video?: string;            // vídeo com a fala sincronizada (substitui as camadas)
  soco?: boolean;            // soco de zoom + tremida + flash na entrada
};
export type Fala = { id: string; audio?: string; dur: number; texto: string; planos: Plano[]; titulo?: [string, string] };
export type HistorinhaProps = { falas: Fala[]; respiro: number };

const W = 1080, H = 1920;

const Camera: React.FC<{ p: Plano; t: number }> = ({ p, t }) => {
  const k = interpolate(t, [p.de, p.ate], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) });
  let zoom = p.zoomDe + (p.zoomAte - p.zoomDe) * k;
  let dx = 0, dy = 0;
  if (p.soco) {
    const e = t - p.de;
    zoom *= 1 + 0.12 * Math.exp(-e * 9);
    const tremor = Math.exp(-e * 6);
    dx = Math.sin(e * 70) * 14 * tremor;
    dy = Math.cos(e * 55) * 10 * tremor;
  }
  // a câmera mira o ponto de foco, sem mostrar borda da imagem
  const fx = p.foco[0] * W, fy = p.foco[1] * H;
  const tx = Math.min(0, Math.max(W - W * zoom, W / 2 - fx * zoom));
  const ty = Math.min(0, Math.max(H - H * zoom, H / 2 - fy * zoom));
  const par = (p.paralaxe ?? 0) * (k - 0.5);
  const resp = 1 + 0.006 * Math.sin(t * 2 * Math.PI / 3.2);   // respiração (~3 s)
  const base: React.CSSProperties = { position: "absolute", width: W, height: H, left: 0, top: 0 };
  const cam = `translate(${tx + dx}px, ${ty + dy}px) scale(${zoom})`;
  if (p.video) {
    return (
      <div style={{ ...base, transformOrigin: "0 0", transform: cam }}>
        <OffthreadVideo src={staticFile(p.video)} muted style={{ width: W, height: H, objectFit: "cover" }} />
      </div>
    );
  }
  return (
    <>
      <div style={{ ...base, transformOrigin: "0 0", transform: `${cam} translateX(${-par * 0.35}px) scale(1.04)`, filter: `blur(${p.quadro === "1_aberto" ? 0 : 3}px)` }}>
        <Img src={staticFile(`historinha/${p.quadro}_fundo.jpg`)} style={{ width: W, height: H, objectFit: "cover" }} />
      </div>
      <div style={{ ...base, transformOrigin: "0 0", transform: `${cam} translateX(${par}px)` }}>
        <div style={{ ...base, transformOrigin: "50% 100%", transform: `scaleY(${resp})` }}>
          <Img src={staticFile(`historinha/${p.quadro}_lu.png`)} style={{ width: W, height: H, objectFit: "cover" }} />
        </div>
      </div>
    </>
  );
};

// legenda: uma palavra por vez, sempre no mesmo lugar; tamanho maior em palavras fortes
const Legenda: React.FC<{ texto: string; dur: number; t: number; topo?: number }> = ({ texto, dur, t, topo = 0.68 }) => {
  const palavras = texto.split(/\s+/);
  const pesos = palavras.map((w) => 0.6 + w.replace(/[^\p{L}\p{N}]/gu, "").length * 0.12 + (/[?!.,]$/.test(w) ? 0.35 : 0));
  const total = pesos.reduce((a, b) => a + b, 0);
  let acc = 0, i = 0;
  const u = Math.min(0.999, t / (dur * 0.97));
  for (; i < pesos.length; i++) { acc += pesos[i] / total; if (u < acc) break; }
  const w = palavras[Math.min(i, palavras.length - 1)];
  const forte = /[!?]/.test(w) || /\d/.test(w) || w.length >= 9;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: H * topo, textAlign: "center" }}>
      <span style={{ fontFamily: "Inter", fontWeight: 900, fontSize: forte ? 104 : 86, color: "#fff",
        WebkitTextStroke: "10px #000", paintOrder: "stroke fill", textTransform: "uppercase", letterSpacing: 1 }}>{w}</span>
    </div>
  );
};

const Titulo: React.FC<{ t: number; a: string; b: string }> = ({ t, a, b }) => {
  const { fps } = useVideoConfig();
  const s = spring({ frame: Math.round(t * fps), fps, config: { damping: 11, stiffness: 160 } });
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: H * 0.02, textAlign: "center", transform: `scale(${0.4 + 0.6 * s}) rotate(${-4 * (1 - s)}deg)`, opacity: s }}>
      <div style={{ fontFamily: "Anton", fontSize: 250, lineHeight: 1, color: "#fff", WebkitTextStroke: "14px #000", paintOrder: "stroke fill", textShadow: "0 12px 40px rgba(0,0,0,.55)" }}>{a}</div>
      <div style={{ fontFamily: "InstrumentSerif", fontStyle: "italic", fontSize: 120, color: "#E9B949", marginTop: -10, WebkitTextStroke: "6px #000", paintOrder: "stroke fill", textShadow: "0 8px 30px rgba(0,0,0,.6)" }}>{b}</div>
    </div>
  );
};

const Cupom: React.FC<{ t: number }> = ({ t }) => {
  const { fps } = useVideoConfig();
  const s = spring({ frame: Math.round(t * fps), fps, config: { damping: 13 } });
  return (
    <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
      <Img src={staticFile("historinha/3_close_fundo.jpg")} style={{ position: "absolute", width: W, height: H, objectFit: "cover", filter: "blur(18px) brightness(.55)" }} />
      <div style={{ transform: `translateY(${(1 - s) * 900}px) rotate(${(1 - s) * 8}deg)`, width: 600, height: 1220, borderRadius: 70, background: "#111", padding: 22, boxShadow: "0 40px 120px rgba(0,0,0,.6)" }}>
        <Img src={staticFile("historinha/cupom.png")} style={{ width: "100%", height: "100%", borderRadius: 50, objectFit: "cover" }} />
      </div>
      <div style={{ position: "absolute", top: H * 0.06, fontFamily: "Anton", fontSize: 120, color: "#fff", opacity: s, textShadow: "0 10px 30px rgba(0,0,0,.6)" }}>LINK NA BIO</div>
    </AbsoluteFill>
  );
};


// fechamento: pede o comentário (com recompensa: escolher a próxima história) e o follow
const Chamada: React.FC<{ t: number }> = ({ t }) => {
  const { fps } = useVideoConfig();
  const s = spring({ frame: Math.round(t * fps), fps, config: { damping: 12 } });
  const s2 = spring({ frame: Math.round((t - 0.6) * fps), fps, config: { damping: 10 } });
  const pulso = 1 + 0.05 * Math.sin(t * 7);
  return (
    <AbsoluteFill style={{ alignItems: "center" }}>
      <Img src={staticFile("historinha/2_medio_fundo.jpg")} style={{ position: "absolute", width: W, height: H, objectFit: "cover", filter: "blur(20px) brightness(.5)" }} />
      <Img src={staticFile("historinha/2_medio_lu.png")} style={{ position: "absolute", width: W, height: H, objectFit: "cover", transform: `translateY(${(1 - s) * 200 + 360}px) scale(1.0)`, opacity: 0.95 }} />
      <div style={{ marginTop: H * 0.07, transform: `scale(${s})`, textAlign: "center" }}>
        <div style={{ fontFamily: "Anton", fontSize: 190, lineHeight: 1, color: "#fff", WebkitTextStroke: "12px #000", paintOrder: "stroke fill" }}>COMENTA</div>
        <div style={{ fontFamily: "InstrumentSerif", fontStyle: "italic", fontSize: 92, color: "#E9B949", WebkitTextStroke: "5px #000", paintOrder: "stroke fill", lineHeight: 1.05, marginTop: 6 }}>o produto da<br />próxima história</div>
      </div>
      <div style={{ marginTop: 40, transform: `scale(${Math.max(0, s2) * pulso})`, background: "#E9B949", borderRadius: 999, padding: "26px 70px",
        fontFamily: "Inter", fontWeight: 900, fontSize: 70, color: "#111", boxShadow: "0 18px 50px rgba(0,0,0,.5)" }}>+ SEGUIR A FACTOR</div>
    </AbsoluteFill>
  );
};

export const Historinha: React.FC<HistorinhaProps> = ({ falas, respiro }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  let ini = 0;
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {falas.map((f) => {
        const len = f.dur + respiro;
        const de = Math.round(ini * fps);
        const dur = Math.round(len * fps);
        ini += len;
        const t = (frame - de) / fps;
        return (
          <Sequence key={f.id} from={de} durationInFrames={dur}>
            {f.planos.map((p, j) => (t >= p.de && t < (j === f.planos.length - 1 ? len : p.ate)) ?
              (p.quadro === "cupom" ? <Cupom key={j} t={t - p.de} /> : p.quadro === "cta" ? <Chamada key={j} t={t - p.de} /> : <Camera key={j} p={p} t={t} />) : null)}
            {f.planos.some((p) => p.soco && t - p.de < 0.12 && t >= p.de) ? <AbsoluteFill style={{ background: "#fff", opacity: 0.55 }} /> : null}
            {f.titulo && t > 0.35 ? <Titulo t={t - 0.35} a={f.titulo[0]} b={f.titulo[1]} /> : null}
            {t < f.dur ? <Legenda texto={f.texto} dur={f.dur} t={t} topo={f.planos.some((p) => p.quadro === "cupom" || p.quadro === "cta") ? 0.86 : 0.68} /> : null}
            {f.audio ? <Audio src={staticFile(f.audio)} /> : null}
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};

export const duracaoTotal = (p: HistorinhaProps, fps: number) =>
  Math.round(p.falas.reduce((a, f) => a + f.dur + p.respiro, 0) * fps);
