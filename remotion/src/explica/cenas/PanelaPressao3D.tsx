// Cena 3D "Sua panela de pressão não cozinha com a pressão" (Reels #103, GUT #234). Tudo desenhado em código:
// panela de pressão em corte sobre a boca acesa do fogão: corpo de alumínio com água e feijão até a marca de 2/3, tampa com
// a borracha de vedação, o cabo, a válvula com pino (o peso) no meio e a válvula de segurança ao lado; um termômetro de vidro
// ao lado mostra a água passando de 100 para perto de 120 graus. A borracha veda e o vapor fica preso no alto da panela; a
// pressão sobe (setas empurrando a tampa e as paredes), as bolhas demoram a subir, o feijão incha e escurece, e o pino chia
// soltando o excesso de vapor. No erro, a água sobe até a boca, o feijão sobe junto e a válvula entope (vermelho); no fim,
// a água volta para a marca dourada de dois terços.
// Cada movimento começa no instante da palavra que o dispara (props.cues).
import React, { useMemo } from "react";
import { useThree } from "@react-three/fiber";
import { useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";

// ---------- tempo ----------
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
const ease = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const ramp = (t: number, at: number, dur = 0.7) => ease(clamp01((t - at) / dur));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;
const easeOut = (x: number) => 1 - Math.pow(1 - clamp01(x), 3);
const rng = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const pulso = (t: number, at: number, sobe = 0.25, fica = 1.2, desce = 0.5) => ramp(t, at, sobe) * (1 - ramp(t, at + fica, desce));

// ---------- medidas (unidade ~ 10 cm; a panela tem ~20 cm de diâmetro) ----------
const FLOOR = 0; // tampo do fogão
const R = 1.0; // raio de fora do corpo
const RI = 0.94; // raio de dentro
const YB = 0.18; // fundo da panela (em cima da grade)
const H = 1.4; // altura do corpo
const YR = YB + H; // boca da panela
const NIVEL_OK = YB + 0.06 + (H - 0.06) * (2 / 3); // marca de 2/3
const NIVEL_CHEIO = YR - 0.05; // até a boca (o erro)
const YT = YR + 0.1; // topo da tampa
const PINO = new THREE.Vector3(0, YT + 0.02, 0); // base da válvula com pino
const SEG = new THREE.Vector3(0.46, YT, -0.18); // válvula de segurança
const TX = 1.62; // termômetro
const T_Y0 = 0.32;
const T_Y1 = 1.62;
const Y100 = 1.08; // marca dos 100 graus no termômetro
const Y120 = 1.42; // marca dos 120 graus

type Cue = (k: string) => number;
export const hookEnd = (cue: Cue) => Math.min(cue("hook_panela") + 2.2, 2.9);
// início das cartelas do fim: cue "parte2" ou, sem ele, o começo da penúltima linha ("O certo é até dois terços ...")
export const fimP2 = (cue: Cue) => Math.min(cue("parte2"), cue("marca_dois_tercos") - 1.15, cue("valvula_entope") + 2.2);

// ---------- estado no instante t ----------
export function estado(t: number, cue: Cue) {
  const he = hookEnd(cue);
  const g = t < he;
  const aquece = g ? 1 : ramp(t, cue("agua_quente") - 0.1, 0.6);
  const promessa = g ? 0 : pulso(t, cue("erro_promessa") - 0.05, 0.15, 1.1, 0.4);
  const veda = g ? 1 : ramp(t, cue("borracha_veda") - 0.05, 0.5);
  const bVeda = g ? 0 : pulso(t, cue("borracha_veda") - 0.05, 0.2, 1.6, 0.6);
  const preso = g ? 1 : ramp(t, cue("vapor_preso") - 0.1, 1.2);
  const pressao = g ? 1 : ramp(t, cue("pressao_sobe") - 0.1, 1.4);
  const bPressao = g ? 0.4 : pulso(t, cue("pressao_sobe") - 0.1, 0.25, 1.8, 0.6);
  const segura = g ? 0 : pulso(t, cue("bolhas_seguram") - 0.1, 0.3, 1.6, 0.6);
  // temperatura no termômetro: 0 = frio, 0.62 = 100 graus, 1 = 120 graus
  const t100 = g ? 0.62 : mix(0.25 * aquece, 0.62, ramp(t, cue("termometro_100") - 0.15, 0.6));
  const temp = g ? 1 : mix(t100, 1, ramp(t, cue("termometro_120") - 0.1, 0.9));
  const b100 = g ? 0 : pulso(t, cue("termometro_100") - 0.1, 0.2, Math.max(0.6, cue("termometro_120") - cue("termometro_100") - 0.2), 0.3);
  const b120 = g ? 0.5 : pulso(t, cue("termometro_120") - 0.1, 0.2, 2.0, 0.6);
  const feijao = g ? 1 : ramp(t, cue("feijao_cozinha") - 0.1, 1.4);
  const bFeijao = g ? 0 : pulso(t, cue("feijao_cozinha") - 0.1, 0.2, 1.8, 0.5);
  const erro = g ? 0 : ramp(t, cue("erro_revela") - 0.05, 0.9);
  const tercos = g ? 0 : ramp(t, cue("marca_dois_tercos") - 0.1, 1.0);
  const entope = g ? 0 : ramp(t, cue("valvula_entope") - 0.1, 0.5) * (1 - tercos);
  // o pino chia quando a pressão chega; para de chiar quando entope; volta depois da marca certa
  const chia = g ? 1 : Math.max(ramp(t, cue("valvula_chia") - 0.1, 0.3) * (1 - entope), 0.55 * tercos);
  const bChia = g ? 0 : pulso(t, cue("valvula_chia") - 0.1, 0.2, 1.8, 0.5);
  const cheio = erro * (1 - tercos); // água até a boca
  const nivel = mix(NIVEL_OK, NIVEL_CHEIO, cheio);
  return { g, aquece, promessa, veda, bVeda, preso, pressao, bPressao, segura, temp, b100, b120, feijao, bFeijao, erro, entope, tercos, chia, bChia, cheio, nivel };
}

// ---------- câmera ----------
type Cam = { az: number; el: number; dist: number; tx: number; ty: number; tz: number };
type Shot = { at: number; a: Cam; b: Cam; dur?: number };
const C = (az: number, el: number, dist: number, tx: number, ty: number, tz: number): Cam => ({ az, el, dist, tx, ty, tz });

function shots(cue: Cue): Shot[] {
  const he = hookEnd(cue);
  const fp = fimP2(cue);
  const co = cue("corte");
  const list: Shot[] = [
    // gancho: já em corte, vapor preso, pino chiando e o termômetro nos 120
    { at: 0, a: C(0.36, 0.3, 5.2, 0.1, 1.5, 0), b: C(0.2, 0.28, 4.8, 0.1, 1.5, 0), dur: he },
    // a água quente (ainda fechada, de frente, no fogo)
    { at: he, a: C(-0.45, 0.22, 7.0, 0, 1.0, 0), b: C(-0.32, 0.22, 6.6, 0, 1.0, 0) },
    // a promessa do erro: de cima, a tampa e as válvulas
    { at: cue("erro_promessa") - 0.05, a: C(0.55, 0.62, 5.6, 0, 1.3, 0), b: C(0.7, 0.58, 5.2, 0, 1.3, 0) },
    // o corte: a metade da frente some
    { at: co - 0.08, a: C(0.1, 0.26, 7.0, 0, 1.0, 0), b: C(0.0, 0.25, 6.5, 0, 1.0, 0) },
    // a borracha veda (beirada da tampa, de perto)
    { at: cue("borracha_veda") - 0.08, a: C(0.05, 0.38, 3.4, -0.45, 1.5, -0.25), b: C(0.12, 0.36, 3.1, -0.45, 1.5, -0.25) },
    // o vapor fica preso
    { at: cue("vapor_preso") - 0.08, a: C(0.2, 0.2, 3.9, 0, 1.4, -0.2), b: C(0.1, 0.18, 3.6, 0, 1.4, -0.2) },
    // a pressão sobe
    { at: cue("pressao_sobe") - 0.08, a: C(-0.18, 0.4, 5.2, 0, 1.15, 0), b: C(-0.06, 0.38, 4.8, 0, 1.15, 0) },
    // as bolhas seguram
    { at: cue("bolhas_seguram") - 0.08, a: C(0.24, 0.24, 3.8, 0.1, 1.3, -0.2), b: C(0.14, 0.22, 3.5, 0.1, 1.3, -0.2) },
    // termômetro: 100 graus
    { at: cue("termometro_100") - 0.08, a: C(0.22, 0.12, 3.4, TX + 0.12, Y100, 0.1), b: C(0.14, 0.12, 3.1, TX + 0.12, Y100, 0.1) },
    // termômetro: 120 graus
    { at: cue("termometro_120") - 0.08, a: C(0.06, 0.16, 3.8, TX + 0.05, Y120 - 0.1, 0.1), b: C(-0.02, 0.16, 3.5, TX + 0.05, Y120 - 0.1, 0.1) },
    // o feijão cozinha (bem de perto, dentro da água)
    { at: cue("feijao_cozinha") - 0.08, a: C(-0.16, 0.24, 3.6, -0.2, 1.25, -0.2), b: C(-0.08, 0.22, 3.3, -0.2, 1.25, -0.2) },
    // o chiado da válvula com pino
    { at: cue("valvula_chia") - 0.08, a: C(0.32, 0.22, 4.0, 0, YT + 0.2, 0), b: C(0.2, 0.2, 3.7, 0, YT + 0.2, 0) },
    // o erro: encher até a boca
    { at: cue("erro_revela") - 0.08, a: C(-0.2, 0.3, 4.6, 0, 1.45, 0), b: C(-0.1, 0.28, 4.2, 0, 1.45, 0) },
    // a válvula entope
    { at: cue("valvula_entope") - 0.08, a: C(0.4, 0.3, 3.3, 0, YT + 0.1, 0), b: C(0.3, 0.28, 3.0, 0, YT + 0.1, 0) },
    // fim: plano aberto, panela no meio-baixo (as cartelas ficam em cima); a água volta para os 2/3
    { at: fp - 0.05, a: C(-0.14, 0.3, 7.4, 0, 1.25, 0), b: C(-0.06, 0.3, 7.1, 0, 1.25, 0), dur: 3.2 },
    { at: cue("end") - 0.05, a: C(0.04, 0.32, 7.6, 0, 1.25, 0), b: C(-0.36, 0.32, 7.6, 0, 1.25, 0), dur: 5 },
  ];
  return list.filter((s) => s.at < 900).sort((x, y) => x.at - y.at);
}

export const impactos = (cue: Cue) => [cue("hook_panela"), cue("erro_promessa"), cue("corte"), cue("pressao_sobe"), cue("termometro_120"), cue("valvula_chia"), cue("erro_revela"), cue("valvula_entope")];

function camera(t: number, cue: Cue): Cam {
  const L = shots(cue);
  let i = 0;
  for (let k = 0; k < L.length; k++) if (t >= L[k].at) i = k;
  const s = L[i];
  const next = L[i + 1]?.at ?? s.at + 6;
  const fim = t >= fimP2(cue) - 0.05;
  const span = next - s.at;
  const partes = 1; // câmera contínua na tomada inteira (GUT #328: o recomeço a cada 2,8 s fazia a câmera pular)
  const sub = Math.min(partes - 1, Math.floor(((t - s.at) / span) * partes));
  const t0 = s.at + (span / partes) * sub;
  const k = easeOut((t - t0) / (s.dur ?? span + 0.6));
  let c: Cam = { az: mix(s.a.az, s.b.az, k), el: mix(s.a.el, s.b.el, k), dist: mix(s.a.dist, s.b.dist, k), tx: mix(s.a.tx, s.b.tx, k), ty: mix(s.a.ty, s.b.ty, k), tz: mix(s.a.tz, s.b.tz, k) };
  const punch = 1 - easeOut((t - t0) / 0.5);
  c.dist *= 1 + 0.035 * punch;
  for (const at of impactos(cue)) {
    const d = t - at;
    if (d >= 0 && d < 0.45) {
      const amp = (1 - d / 0.45) * 0.03;
      c.az += Math.sin(d * 9) * amp; // empurrão único e amortecido (antes seno de 91/s: chacoalho)
      c.el += Math.sin(d * 7) * amp * 0.5;
    }
  }
  c.az += Math.sin(t * 0.4) * 0.02;
  return c;
}

// terço de cima livre (padrão do PTK, 13/12): se alguma peça alta subir acima de LIVRE px, a câmera inclina ou afasta
const LIVRE = 790;
const FOCO_MAX = 1250; // o alvo do plano fica acima da legenda
const CameraRig: React.FC<{ cam: Cam; baixo: number; altos: THREE.Vector3[]; foco: THREE.Vector3[] }> = ({ cam, baixo, altos, foco }) => {
  const { camera: cm, size } = useThree();
  const pc = cm as THREE.PerspectiveCamera;
  if (baixo > 0.5) pc.setViewOffset(size.width, size.height, 0, -baixo * (size.height / 1920), size.width, size.height);
  else pc.clearViewOffset();
  const w = new THREE.Vector3();
  let dist = cam.dist;
  let sobe = 0;
  for (let it = 0; it < 1200; it++) {
    const x = cam.tx + Math.sin(cam.az) * Math.cos(cam.el) * dist;
    const z = cam.tz + Math.cos(cam.az) * Math.cos(cam.el) * dist;
    const y = cam.ty + Math.sin(cam.el) * dist;
    cm.position.set(x, Math.max(FLOOR + 0.25, y), z);
    cm.lookAt(cam.tx, cam.ty + sobe, cam.tz);
    cm.updateProjectionMatrix();
    cm.updateMatrixWorld(true);
    let pior = 1920;
    for (const p of altos) {
      w.copy(p).project(cm);
      if (w.z > 1 || Math.abs(w.x) > 1.05 || w.y > 1.02) continue; // fora do quadro (acima) não atrapalha título
      pior = Math.min(pior, (1 - (w.y + 1) / 2) * 1920);
    }
    let fundo = 0;
    for (const p of foco) {
      w.copy(p).project(cm);
      if (w.z > 1 || Math.abs(w.x) > 1.05) continue;
      fundo = Math.max(fundo, (1 - (w.y + 1) / 2) * 1920);
    }
    const alto = pior < LIVRE;
    const baixo2 = fundo > FOCO_MAX;
    if (!alto && !baixo2) break;
    if (alto && baixo2) dist *= 1.008;
    else if (alto) sobe += 0.002 * dist;
    else sobe -= 0.002 * dist;
  }
  return null;
};

const metal = (cor: string, rough = 0.3, met = 0.75) => ({ color: cor, roughness: rough, metalness: met });
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function shadowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  grd.addColorStop(0, "rgba(0,0,0,0.7)");
  grd.addColorStop(0.6, "rgba(0,0,0,0.25)");
  grd.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}
// tampo de inox escovado do fogão
function fogaoTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = "#3b3c3e";
  g.fillRect(0, 0, 512, 512);
  const r = rng(13);
  for (let i = 0; i < 900; i++) {
    const l = 60 + r() * 50;
    g.strokeStyle = `rgba(${l},${l},${l + 4},${0.18 + r() * 0.2})`;
    g.lineWidth = 1;
    const y = r() * 512;
    g.beginPath(); g.moveTo(0, y); g.lineTo(512, y + (r() - 0.5) * 6); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(2, 2);
  return t;
}
// escala do termômetro (traços e os rótulos 100 e 120)
function escalaTexture() {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 512;
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, 128, 512);
  const yPx = (y: number) => 512 - ((y - T_Y0) / (T_Y1 - T_Y0)) * 512;
  g.strokeStyle = "rgba(255,255,255,0.7)";
  for (let k = 0; k <= 26; k++) {
    const y = 512 - (k / 26) * 512;
    g.lineWidth = k % 5 === 0 ? 4 : 2;
    g.beginPath(); g.moveTo(0, y); g.lineTo(k % 5 === 0 ? 46 : 26, y); g.stroke();
  }
  g.font = "bold 44px Inter, sans-serif";
  g.textBaseline = "middle";
  g.fillStyle = "#ffffff";
  g.fillText("100", 52, yPx(Y100));
  g.fillStyle = "#F1C46B";
  g.fillText("120", 52, yPx(Y120));
  g.lineWidth = 5;
  g.strokeStyle = "#ffffff";
  g.beginPath(); g.moveTo(0, yPx(Y100)); g.lineTo(50, yPx(Y100)); g.stroke();
  g.strokeStyle = "#F1C46B";
  g.beginPath(); g.moveTo(0, yPx(Y120)); g.lineTo(50, yPx(Y120)); g.stroke();
  return new THREE.CanvasTexture(c);
}

const AGUA_FRIA = new THREE.Color("#4f86c6");
const AGUA_QUENTE = new THREE.Color("#c9773e");
const VERM = new THREE.Color("#E8573F");
const OURO_C = new THREE.Color("#F1C46B");
const FEIJAO_CRU = new THREE.Color("#b98b62");
const FEIJAO_PRONTO = new THREE.Color("#5a2e1c");

// ---------- cena ----------
export const PanelaPressao3D: React.FC<{ cues: Record<string, number>; modo?: string }> = ({ cues }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const cue: Cue = (k) => cues[k] ?? 999;
  const e = estado(t, cue);

  // ---- corte: a metade da frente some (corpo, tampa, água, feijão) ----
  const cut = e.g ? 1 : ramp(t, cue("corte"), 1.2);
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, -1), 3), []);
  plane.constant = mix(3, 0.0, cut);
  const clip = useMemo(() => [plane], [plane]);
  const zc = plane.constant;
  const aberto = zc < R - 0.02;

  const tex = useMemo(() => ({ shadow: shadowTexture(), fogao: fogaoTexture(), escala: escalaTexture() }), []);

  // ---- feijões, bolhas, vapor e chama ----
  const feijoes = useMemo(() => {
    const r = rng(31);
    return Array.from({ length: 70 }, () => {
      const a = r() * Math.PI * 2;
      const rr = Math.sqrt(r()) * (RI - 0.1);
      return { x: Math.cos(a) * rr, z: -Math.abs(Math.sin(a) * rr) * 0.95, h: r(), ph: r() * 6, rot: r() * 6, s: 0.85 + r() * 0.3 };
    });
  }, []);
  const bolhas = useMemo(() => {
    const r = rng(47);
    return Array.from({ length: 40 }, () => ({ x: (r() - 0.5) * 1.6 * RI, z: -r() * 0.8 * RI, ph: r(), v: 0.5 + r() * 0.6, s: 0.025 + r() * 0.03 }));
  }, []);
  const vapor = useMemo(() => {
    const r = rng(59);
    return Array.from({ length: 64 }, () => ({ a: r() * Math.PI, rr: Math.sqrt(r()), y: r(), ph: r() * 6, w: 0.6 + r() * 1.2, s: 0.045 + r() * 0.05 }));
  }, []);
  const jato = useMemo(() => {
    const r = rng(71);
    return Array.from({ length: 28 }, () => ({ ph: r(), dx: (r() - 0.5) * 0.3, dz: (r() - 0.5) * 0.3, s: 0.05 + r() * 0.05 }));
  }, []);
  const chamas = useMemo(() => Array.from({ length: 18 }, (_, i) => ({ a: (i / 18) * Math.PI * 2, ph: i * 1.7 })), []);
  const poeira = useMemo(() => {
    const r = rng(7);
    return Array.from({ length: 50 }, () => ({ p: [r() * 9 - 4.5, r() * 4.5 - 0.2, r() * 5 - 2.5], v: [(r() - 0.5) * 0.05, 0.025 + r() * 0.04, (r() - 0.5) * 0.04], s: 0.008 + r() * 0.012, ph: r() * 6 }));
  }, []);
  // setas da pressão: empurram a tampa e as paredes por dentro
  const setas = useMemo(() => {
    const out: { p: THREE.Vector3; d: THREE.Vector3 }[] = [];
    for (let i = 0; i < 5; i++) out.push({ p: v(-0.6 + i * 0.3, YR - 0.15, -0.25), d: v(0, 1, 0) });
    for (const x of [-1, 1]) for (const y of [0.25, 0.55]) out.push({ p: v(x * (RI - 0.22), YB + H * 0.5 + y * 0.6, -0.25), d: v(x, 0, 0) });
    return out;
  }, []);

  const cam = camera(t, cue);
  const baixoPx = 300;
  // pontos mais altos: topo do peso da válvula, do cabo e do termômetro (a câmera inclina ou afasta se entrarem no terço de cima)
  const altos: THREE.Vector3[] = [v(0, YT + 0.42 + (e.chia > 0.02 ? 0.3 : 0), 0), v(-1.6, YR + 0.12, 0), v(-0.6, YT + 0.14, 0), v(0.6, YT + 0.14, 0), v(TX, T_Y1 + 0.1, 0.1), v(R, YR + 0.1, 0), v(-R, YR + 0.1, 0), v(0, YR, -0.7), v(-0.7, YR, -0.5), v(0.7, YR, -0.5)];
  const foco = [v(cam.tx, cam.ty, cam.tz)];

  // água: cor pela temperatura; brilho vermelho no erro
  const corAgua = AGUA_FRIA.clone().lerp(AGUA_QUENTE, 0.55 * clamp01(e.temp));
  const corFeijao = FEIJAO_CRU.clone().lerp(FEIJAO_PRONTO, e.feijao);
  const ferve = e.g ? 0.8 : clamp01((e.temp - 0.35) / 0.5) * (1 - 0.75 * e.segura);
  const hAgua = e.nivel - (YB + 0.06);
  const yAgua = YB + 0.06 + hAgua / 2;
  const pinoBalanca = e.chia * Math.sin(t * 19) * 0.06;
  const corPino = OURO_C.clone().multiplyScalar(0.9 * e.bChia);
  const tampaInfla = 0.03 * e.pressao + 0.04 * e.entope * (0.5 + 0.5 * Math.sin(t * 14));
  const tempY = mix(T_Y0 + 0.05, Y120, clamp01(e.temp));
  const espaco = YR - e.nivel; // altura livre para o vapor

  return (
    <>
      <CameraRig cam={cam} baixo={baixoPx} altos={altos} foco={foco} />
      <color attach="background" args={["#1c1a18"]} />
      <hemisphereLight args={["#f4efe6", "#2a2622", 0.85]} />
      <directionalLight position={[5, 9, 8]} intensity={1.5} color="#fff1dc" />
      <directionalLight position={[-7, 5, 6]} intensity={0.6} color="#c9d6e6" />
      <directionalLight position={[6, 6, -6]} intensity={0.7} color="#dfe6ee" />
      {/* chama azul por baixo, calor laranja dentro e vermelho no erro */}
      <pointLight position={[0, 0.12, 0.3]} intensity={2.2} distance={2.6} decay={2} color="#7fb0ff" />
      <pointLight position={[0, 0.9, 0.6]} intensity={(0.4 + 1.0 * clamp01(e.temp)) * cut} distance={2.6} decay={2} color="#ff9a4a" />
      <pointLight position={[0, YR, 0.7]} intensity={2.4 * e.entope + 1.4 * e.promessa} distance={3.2} decay={2} color="#ff3020" />
      <pointLight position={[0, YT + 0.5, 0.6]} intensity={1.6 * e.bChia} distance={2.4} decay={2} color="#ffd27a" />

      {/* ---- fogão: tampo, sombra, queimador, grade e chama ---- */}
      <mesh position={[0, FLOOR - 0.1, 0]}>
        <boxGeometry args={[9, 0.2, 6]} />
        <meshStandardMaterial map={tex.fogao} roughness={0.35} metalness={0.6} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, FLOOR + 0.004, 0]}>
        <planeGeometry args={[3.6, 3.6]} />
        <meshBasicMaterial map={tex.shadow} transparent opacity={0.8} depthWrite={false} />
      </mesh>
      <mesh position={[0, 0.03, 0]}>
        <cylinderGeometry args={[0.5, 0.55, 0.06, 32]} />
        <meshStandardMaterial {...metal("#1b1b1c", 0.5, 0.5)} />
      </mesh>
      {[0, Math.PI / 2, Math.PI / 4, -Math.PI / 4].map((a, i) => (
        <mesh key={`gr${i}`} position={[0, 0.15, 0]} rotation={[0, a, 0]}>
          <boxGeometry args={[2.3, 0.06, 0.07]} />
          <meshStandardMaterial color="#141414" roughness={0.6} metalness={0.4} />
        </mesh>
      ))}
      {chamas.map((c, i) => {
        const fl = 0.8 + 0.25 * Math.sin(t * 17 + c.ph);
        return (
          <mesh key={`ch${i}`} position={[Math.cos(c.a) * 0.44, 0.1 + 0.05 * fl, Math.sin(c.a) * 0.44]}>
            <coneGeometry args={[0.045, 0.14 * fl, 8]} />
            <meshBasicMaterial color={i % 2 ? "#5aa0ff" : "#8cc4ff"} transparent opacity={0.85} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        );
      })}

      {/* ---- corpo da panela (alumínio, em corte) ---- */}
      <mesh position={[0, YB + H / 2, 0]}>
        <cylinderGeometry args={[R, R * 0.97, H, 64, 1, true]} />
        <meshStandardMaterial {...metal("#c7cacd", 0.28, 0.8)} clippingPlanes={clip} side={THREE.DoubleSide}
          emissive={VERM} emissiveIntensity={0.25 * e.promessa} />
      </mesh>
      <mesh position={[0, YB + H / 2 + 0.02, 0]}>
        <cylinderGeometry args={[RI, RI * 0.97, H - 0.04, 64, 1, true]} />
        <meshStandardMaterial {...metal("#9ea3a8", 0.4, 0.6)} clippingPlanes={clip} side={THREE.BackSide} />
      </mesh>
      <mesh position={[0, YB + 0.03, 0]}>
        <cylinderGeometry args={[R * 0.97, R * 0.97, 0.06, 64]} />
        <meshStandardMaterial {...metal("#8f9398", 0.35, 0.7)} clippingPlanes={clip} />
      </mesh>
      {/* borda da parede no corte (espessura do alumínio) */}
      {aberto && [-1, 1].map((s) => {
        const xx = Math.sqrt(Math.max(0, R * R - zc * zc));
        const xi = Math.sqrt(Math.max(0, RI * RI - zc * zc));
        return (
          <mesh key={`bd${s}`} position={[s * (xx + xi) / 2, YB + H / 2, zc + 0.004]}>
            <boxGeometry args={[Math.max(0.02, xx - xi), H, 0.02]} />
            <meshStandardMaterial color="#e2e5e8" roughness={0.3} metalness={0.7} />
          </mesh>
        );
      })}
      {/* marca de 2/3 na parede de dentro (brilha dourada no fim) */}
      <mesh position={[0, NIVEL_OK, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[RI - 0.005, 0.012 + 0.014 * e.tercos, 8, 64]} />
        <meshStandardMaterial color="#cfd2d6" emissive={OURO_C} emissiveIntensity={0.15 + 1.6 * e.tercos} clippingPlanes={clip} />
      </mesh>
      {/* cabo do corpo e o da tampa (à esquerda) */}
      <mesh position={[-R - 0.42, YR - 0.18, 0]}>
        <boxGeometry args={[0.9, 0.12, 0.2]} />
        <meshStandardMaterial color="#151515" roughness={0.6} />
      </mesh>
      <mesh position={[-R - 0.42, YR + 0.02, 0]}>
        <boxGeometry args={[0.9, 0.1, 0.18]} />
        <meshStandardMaterial color="#1d1d1d" roughness={0.6} />
      </mesh>
      {/* alça curtinha do outro lado */}
      <mesh position={[R + 0.15, YR - 0.2, 0]}>
        <boxGeometry args={[0.3, 0.1, 0.32]} />
        <meshStandardMaterial color="#151515" roughness={0.6} clippingPlanes={clip} />
      </mesh>

      {/* ---- água (cor pela temperatura) ---- */}
      <mesh position={[0, yAgua, 0]}>
        <cylinderGeometry args={[RI - 0.01, RI * 0.97 - 0.01, hAgua, 64]} />
        <meshStandardMaterial color={corAgua} roughness={0.1} metalness={0.05} transparent opacity={0.5} clippingPlanes={clip} depthWrite={false}
          emissive={e.cheio > 0.05 ? VERM : corAgua} emissiveIntensity={0.12 + 0.3 * e.cheio * (0.6 + 0.4 * Math.sin(t * 10))} />
      </mesh>
      {aberto && (
        <mesh position={[0, yAgua, zc + 0.006]}>
          <planeGeometry args={[2 * Math.sqrt(Math.max(0, RI * RI - zc * zc)) * 0.99, hAgua]} />
          <meshStandardMaterial color={corAgua} roughness={0.2} transparent opacity={0.42} depthWrite={false}
            emissive={corAgua} emissiveIntensity={0.25 + 0.2 * clamp01(e.temp)} />
        </mesh>
      )}
      {/* superfície da água balançando */}
      <mesh position={[0, e.nivel + 0.005 * Math.sin(t * 9), 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[RI - 0.01, 64]} />
        <meshStandardMaterial color={corAgua.clone().multiplyScalar(1.3)} roughness={0.05} transparent opacity={0.55} clippingPlanes={clip} depthWrite={false}
          emissive={OURO_C} emissiveIntensity={0.6 * e.segura} />
      </mesh>

      {/* ---- feijões (incham e escurecem; no erro sobem até a boca) ---- */}
      {feijoes.map((f, i) => {
        if (aberto && f.z > zc - 0.02) return null;
        const topo = mix(YB + 0.55, e.nivel - 0.12, 0.5 * e.cheio);
        const y = YB + 0.12 + f.h * (topo - YB - 0.12) + Math.sin(t * 5 + f.ph) * 0.03 * ferve + e.cheio * f.h * 0.55;
        const s = f.s * (1 + 0.35 * e.feijao) * (1 + 0.12 * e.bFeijao * Math.sin(t * 8 + f.ph));
        return (
          <mesh key={`fj${i}`} position={[f.x, Math.min(y, e.nivel - 0.06), f.z]} rotation={[f.rot, f.rot * 0.5 + t * 0.4 * ferve, 0]} scale={[0.09 * s, 0.055 * s, 0.06 * s]}>
            <sphereGeometry args={[1, 12, 10]} />
            <meshStandardMaterial color={corFeijao} roughness={0.45} emissive={OURO_C} emissiveIntensity={0.35 * e.bFeijao} />
          </mesh>
        );
      })}

      {/* ---- bolhas subindo do fundo (seguram quando a pressão sobe) ---- */}
      {ferve > 0.02 && bolhas.map((b, i) => {
        if (aberto && b.z > zc - 0.02) return null;
        const k = (t * b.v * (0.4 + 0.6 * ferve) + b.ph) % 1;
        const y = YB + 0.1 + k * (e.nivel - YB - 0.12);
        return (
          <mesh key={`bo${i}`} position={[b.x + Math.sin(t * 3 + i) * 0.02, y, b.z]}>
            <sphereGeometry args={[b.s * (0.6 + k * 0.8), 10, 8]} />
            <meshStandardMaterial color="#eaf6ff" transparent opacity={0.6 * ferve * Math.sin(k * Math.PI)} roughness={0.05} depthWrite={false} />
          </mesh>
        );
      })}

      {/* ---- vapor: antes de vedar escapa pela beirada; depois fica preso e se acumula no alto ---- */}
      {espaco > 0.08 && vapor.map((p, i) => {
        const dens = clamp01(0.25 + 0.75 * e.preso) * (1 - 0.8 * e.cheio);
        if (i / vapor.length > 0.25 + 0.75 * dens) return null;
        const r = p.rr * (RI - 0.12);
        const x = Math.cos(p.a) * r + Math.sin(t * p.w + p.ph) * 0.08;
        const z = -Math.sin(p.a) * r * 0.9;
        if (aberto && z > zc - 0.03) return null;
        const y = e.nivel + 0.06 + ((p.y + t * 0.12 * p.w) % 1) * (espaco - 0.14);
        const vibra = 1 + 0.25 * e.pressao * Math.sin(t * 20 + p.ph);
        return (
          <mesh key={`vp${i}`} position={[x, y, z]} scale={vibra}>
            <sphereGeometry args={[p.s, 8, 8]} />
            <meshBasicMaterial color={e.entope > 0.3 ? "#ffb0a0" : "#f4eee4"} transparent opacity={0.4 * dens * (0.6 + 0.4 * e.pressao)} depthWrite={false} />
          </mesh>
        );
      })}
      {/* vapor escapando pela beirada antes de a borracha vedar */}
      {!e.g && e.veda < 0.99 && cut < 0.5 && Array.from({ length: 16 }, (_, i) => {
        const k = (t * 0.8 + i / 16) % 1;
        const a = (i / 16) * Math.PI * 2;
        return (
          <mesh key={`vz${i}`} position={[Math.cos(a) * (R + 0.05 + k * 0.4), YR + 0.04 + k * 0.5, Math.sin(a) * (R + 0.05 + k * 0.4)]}>
            <sphereGeometry args={[0.05 + k * 0.08, 8, 8]} />
            <meshBasicMaterial color="#f2ece2" transparent opacity={0.45 * (1 - e.veda) * Math.sin(k * Math.PI)} depthWrite={false} />
          </mesh>
        );
      })}
      {/* brilho da pressão dentro do espaço do vapor */}
      {aberto && espaco > 0.08 && (
        <mesh position={[0, e.nivel + espaco / 2, -0.15]}>
          <boxGeometry args={[1.6, espaco * 0.9, 0.3]} />
          <meshBasicMaterial color={e.entope > 0.3 ? "#ff4a2a" : "#ffd27a"} transparent opacity={0.07 * e.pressao + 0.18 * e.bPressao + 0.2 * e.entope * (0.5 + 0.5 * Math.sin(t * 12))} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      )}
      {/* setas da pressão empurrando a tampa e as paredes */}
      {aberto && (e.bPressao > 0.02 || e.entope > 0.02) && setas.map((s, i) => {
        const k = (t * 1.6 + i * 0.13) % 1;
        const op = Math.max(e.bPressao, e.entope) * Math.sin(k * Math.PI);
        const p = s.p.clone().addScaledVector(s.d, k * 0.12);
        const rot: [number, number, number] = s.d.y > 0 ? [0, 0, 0] : [0, 0, -s.d.x * Math.PI / 2];
        return (
          <mesh key={`st${i}`} position={p} rotation={rot}>
            <coneGeometry args={[0.07, 0.18, 10]} />
            <meshBasicMaterial color={e.entope > 0.3 ? "#ff4a2a" : "#ffd27a"} transparent opacity={0.9 * op} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        );
      })}

      {/* ---- tampa com a borracha de vedação ---- */}
      <group position={[0, tampaInfla, 0]}>
        <mesh position={[0, YR + 0.04, 0]}>
          <cylinderGeometry args={[R + 0.02, R + 0.04, 0.08, 64]} />
          <meshStandardMaterial {...metal("#d3d6d9", 0.25, 0.85)} clippingPlanes={clip} />
        </mesh>
        <mesh position={[0, YT - 0.02, 0]} scale={[1, 0.16, 1]}>
          <sphereGeometry args={[R * 0.92, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial {...metal("#c9ccd0", 0.25, 0.85)} clippingPlanes={clip} side={THREE.DoubleSide} />
        </mesh>
        {/* borracha (anel escuro na beirada; acende dourada quando veda) */}
        <mesh position={[0, YR + 0.005, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[RI + 0.02, 0.035 + 0.02 * e.bVeda, 10, 72]} />
          <meshStandardMaterial color="#2a1d1a" roughness={0.8} emissive={OURO_C} emissiveIntensity={2.4 * e.bVeda + 0.15 * e.veda} clippingPlanes={clip} />
        </mesh>
        {/* brilho da vedação: anel dourado em volta da beirada quando a borracha fecha */}
        {e.bVeda > 0.02 && (
          <mesh position={[0, YR + 0.01, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[R + 0.05, 0.05, 10, 72]} />
            <meshBasicMaterial color="#ffd27a" transparent opacity={0.85 * e.bVeda * (0.75 + 0.25 * Math.sin(t * 9))} blending={THREE.AdditiveBlending} depthWrite={false} depthTest={false} clippingPlanes={clip} />
          </mesh>
        )}
        {/* barra de cima da tampa */}
        <mesh position={[-0.1, YT + 0.08, 0]}>
          <boxGeometry args={[1.3, 0.08, 0.16]} />
          <meshStandardMaterial color="#1f1f1f" roughness={0.6} clippingPlanes={clip} />
        </mesh>
        {/* válvula com pino: haste + peso que balança */}
        <mesh position={[PINO.x, PINO.y + 0.12, PINO.z]}>
          <cylinderGeometry args={[0.035, 0.035, 0.24, 14]} />
          <meshStandardMaterial {...metal("#bfc3c7", 0.3, 0.8)} emissive={e.entope > 0.3 ? VERM : OURO_C} emissiveIntensity={0.6 * e.bChia + 1.2 * e.entope} />
        </mesh>
        <group position={[PINO.x, PINO.y + 0.26, PINO.z]} rotation={[pinoBalanca, 0, pinoBalanca * 0.7]}>
          <mesh>
            <cylinderGeometry args={[0.13, 0.15, 0.14, 20]} />
            <meshStandardMaterial {...metal("#8e9296", 0.3, 0.8)} emissive={e.entope > 0.3 ? VERM : OURO_C} emissiveIntensity={corPino.r + 1.4 * e.entope * (0.6 + 0.4 * Math.sin(t * 12))} />
          </mesh>
          <mesh position={[0, 0.1, 0]}>
            <sphereGeometry args={[0.06, 12, 10]} />
            <meshStandardMaterial {...metal("#a5a9ad", 0.3, 0.8)} />
          </mesh>
        </group>
        {/* feijão preso na válvula (o entupimento) */}
        {e.entope > 0.02 && (
          <mesh position={[PINO.x + 0.02, PINO.y + 0.03, PINO.z + 0.05]} scale={[0.07 * e.entope, 0.045 * e.entope, 0.05 * e.entope]}>
            <sphereGeometry args={[1, 12, 10]} />
            <meshStandardMaterial color="#5a2e1c" roughness={0.5} emissive={VERM} emissiveIntensity={0.8} />
          </mesh>
        )}
        {/* válvula de segurança (botãozinho) */}
        <mesh position={[SEG.x, SEG.y + 0.03, SEG.z]}>
          <cylinderGeometry args={[0.07, 0.08, 0.07, 16]} />
          <meshStandardMaterial color="#8a1f17" roughness={0.5} emissive={VERM} emissiveIntensity={0.2 + 0.6 * e.promessa} />
        </mesh>
      </group>

      {/* ---- jato de vapor do pino (chiado) ---- */}
      {e.chia > 0.02 && jato.map((j, i) => {
        const k = (t * 1.5 + j.ph) % 1;
        return (
          <mesh key={`ja${i}`} position={[PINO.x + j.dx * k + Math.sin(t * 22 + i) * 0.015, PINO.y + 0.36 + k * 0.32, PINO.z + j.dz * k * 1.6]}>
            <sphereGeometry args={[j.s * (0.5 + k * 0.8), 8, 8]} />
            <meshBasicMaterial color="#f7f2ea" transparent opacity={0.55 * e.chia * (1 - k)} depthWrite={false} />
          </mesh>
        );
      })}
      {/* anéis do chiado */}
      {e.bChia > 0.02 && [0, 0.33, 0.66].map((d, i) => {
        const k = ((t - cue("valvula_chia")) * 1.4 + d) % 1;
        return (
          <mesh key={`an${i}`} position={[PINO.x, PINO.y + 0.3, PINO.z]} rotation={[Math.PI / 2, 0, 0]} scale={0.2 + k * 0.7}>
            <torusGeometry args={[1, 0.02, 8, 40]} />
            <meshBasicMaterial color="#ffd27a" transparent opacity={(1 - k) * 0.8 * e.bChia} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        );
      })}
      {/* entupida: X vermelho piscando em cima da válvula */}
      {e.entope > 0.05 && [1, -1].map((s) => (
        <mesh key={`x${s}`} position={[PINO.x, PINO.y + 0.55, PINO.z + 0.05]} rotation={[0, 0, s * Math.PI / 4]}>
          <boxGeometry args={[0.36, 0.05, 0.02]} />
          <meshBasicMaterial color="#ff3b2a" transparent opacity={e.entope * (0.65 + 0.35 * Math.sin(t * 14))} />
        </mesh>
      ))}
      {/* promessa do erro: anel vermelho saindo da panela */}
      {e.promessa > 0.01 && [0, 0.2].map((d, i) => {
        const k = clamp01((t - cue("erro_promessa") - d) / 0.8);
        return (
          <mesh key={`pr${i}`} position={[0, YR - 0.2, 0]} rotation={[Math.PI / 2, 0, 0]} scale={1.05 + k * 1.3}>
            <torusGeometry args={[1, 0.02, 8, 64]} />
            <meshBasicMaterial color="#ff4a2a" transparent opacity={(1 - k) * 0.8} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        );
      })}

      {/* ---- termômetro de vidro ao lado ---- */}
      <group position={[TX, 0, 0.1]}>
        <mesh position={[0, (T_Y0 + T_Y1) / 2, 0]}>
          <cylinderGeometry args={[0.07, 0.07, T_Y1 - T_Y0, 20, 1, true]} />
          <meshStandardMaterial color="#e8f2f6" roughness={0.05} transparent opacity={0.3} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
        <mesh position={[0, T_Y0 - 0.06, 0]}>
          <sphereGeometry args={[0.13, 20, 16]} />
          <meshStandardMaterial color="#e2402c" roughness={0.3} emissive={new THREE.Color("#ff3a20")} emissiveIntensity={0.5} />
        </mesh>
        <mesh position={[0, (T_Y0 + tempY) / 2, 0]}>
          <cylinderGeometry args={[0.035, 0.035, Math.max(0.01, tempY - T_Y0), 12]} />
          <meshStandardMaterial color="#e2402c" roughness={0.3} emissive={new THREE.Color("#ff5a2a")} emissiveIntensity={0.6 + 0.8 * e.b120} />
        </mesh>
        <mesh position={[0.2, (T_Y0 + T_Y1) / 2, 0]}>
          <planeGeometry args={[0.32, T_Y1 - T_Y0]} />
          <meshBasicMaterial map={tex.escala} transparent depthWrite={false} />
        </mesh>
        {/* marcas que acendem: 100 (branca) e 120 (dourada) */}
        {[{ y: Y100, b: e.b100, c: "#ffffff" }, { y: Y120, b: e.b120, c: "#F1C46B" }].map((m, i) => (
          <mesh key={`tm${i}`} position={[0, m.y, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.12 + 0.04 * m.b, 0.015, 8, 32]} />
            <meshBasicMaterial color={m.c} transparent opacity={0.25 + 0.75 * m.b} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        ))}
      </group>

      {poeira.map((p, i) => {
        const x = p.p[0] + p.v[0] * t;
        const y = ((p.p[1] + p.v[1] * t + 0.2) % 4.5) - 0.2;
        const z = p.p[2] + p.v[2] * t + Math.sin(t * 0.7 + p.ph) * 0.05;
        return (
          <mesh key={`p${i}`} position={[x, y, z]}>
            <sphereGeometry args={[p.s, 6, 6]} />
            <meshBasicMaterial color="#f3dcb4" transparent opacity={0.2} depthWrite={false} />
          </mesh>
        );
      })}
    </>
  );
};
