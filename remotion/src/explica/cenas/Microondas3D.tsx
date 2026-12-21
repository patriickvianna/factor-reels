// Cena 3D "Seu micro-ondas não esquenta de dentro pra fora" (Reels #101, GUT #234). Tudo desenhado em código:
// micro-ondas em corte sobre a bancada: à esquerda a caixa de metal (cavidade) com o prato giratório, os roletes e um pote de
// comida cortado ao meio; à direita o compartimento técnico com o magnetron (corpo de cobre, aletas e ímãs), o transformador,
// o ventilador e a guia de ondas que leva as ondas até a cavidade. As ondas saem do magnetron, correm pela guia e ricocheteiam
// nas paredes de metal até acertar a comida. No corte da comida, o mapa de calor: a borda (uns 3 cm) esquenta primeiro, com
// as moléculas de água balançando; o meio fica azul e só esquenta depois, devagar, pelo calor que vem da borda. O prato gira
// e o meio continua frio; no erro (comer quando apita) o meio pisca vermelho; a colher mexe e, no descanso, o meio esquenta.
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

// ---------- medidas (unidade ~ 12 cm; o micro-ondas tem ~48 cm de largura) ----------
const FLOOR = 0; // tampo da bancada
const X0 = -2.0; // lateral esquerda
const X1 = 2.0; // lateral direita
const Y0 = 0.0;
const Y1 = 2.3;
const ZB = -1.5; // fundo
const ZF = 1.5; // frente (porta)
const CX0 = -1.85; // cavidade
const CX1 = 0.75;
const CY0 = 0.16;
const CY1 = 2.16;
const CZB = -1.36;
const PART = 0.85; // divisória cavidade | compartimento
const PX = -0.55; // centro do prato
const PRATO_Y = 0.26;
const POTE_R = 0.9;
const COMIDA_R = 0.84;
const COMIDA_Y0 = 0.44;
const COMIDA_H = 0.92;
const BANDA = 0.2; // a faixa que as ondas alcançam (~3 cm)
const MAG = new THREE.Vector3(1.38, 1.12, -0.55); // magnetron
const PORTA_ONDA = new THREE.Vector3(0.72, 1.92, -0.55); // saída da guia dentro da cavidade

type Cue = (k: string) => number;
export const hookEnd = (cue: Cue) => Math.min(cue("hook_microondas") + 2.2, 3.0);
// início das cartelas do fim: cue "parte2" ou, sem ele, o começo da penúltima linha ("Mexe na metade ...")
export const fimP2 = (cue: Cue) => Math.min(cue("parte2"), cue("comida_mexe"), cue("erro_revela") + 2.0);

// ---------- caminhos das ondas ----------
type V3 = THREE.Vector3;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const GUIA: V3[] = [v(MAG.x, MAG.y + 0.42, MAG.z), v(MAG.x, 2.02, MAG.z), v(1.12, 2.02, MAG.z), v(PORTA_ONDA.x + 0.08, PORTA_ONDA.y, MAG.z)];
// raios dentro da caixa: cada um ricocheteia nas paredes de metal até a comida (só a metade de trás, z <= 0)
const RAIOS: V3[][] = [
  [v(-0.6, CY1, -0.95), v(CX0, 1.35, -0.6), v(-1.36, 1.0, -0.25)],
  [v(-1.25, CY1, -0.3), v(-0.75, 1.36, -0.2)],
  [v(-0.25, 0.95, CZB), v(CX0, 1.65, -0.85), v(-0.6, CY1, -0.5), v(-0.3, 1.36, -0.3)],
  [v(0.1, CY0, -0.95), v(CX0, 0.85, -1.05), v(-1.36, 0.72, -0.3)],
  [v(CX0, 2.0, -1.1), v(0.4, 1.1, CZB), v(0.27, 0.92, -0.22)],
  [v(-0.95, CY1, -1.2), v(CX1, 1.05, -0.9), v(0.25, 1.15, -0.3)],
];
const BATIDAS: V3[] = RAIOS.flatMap((r) => r.slice(0, -1));
function polilinha(pts: V3[]) {
  const L = [0];
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + pts[i].distanceTo(pts[i - 1]));
  const total = L[L.length - 1];
  const at = (s: number, out: V3) => {
    const d = clamp01(s) * total;
    let i = 1;
    while (i < L.length - 1 && L[i] < d) i++;
    const k = (d - L[i - 1]) / Math.max(1e-6, L[i] - L[i - 1]);
    return out.copy(pts[i - 1]).lerp(pts[i], k);
  };
  return { at, total, L };
}

// ---------- estado no instante t ----------
export function estado(t: number, cue: Cue) {
  const he = hookEnd(cue);
  const g = t < he;
  const liga = g ? 1 : ramp(t, cue("magnetron_acende") - 0.1, 0.4);
  // alcance das ondas: 0 = no magnetron, 0.35 = fim da guia, 1 = dentro da caixa até a comida
  const alcance = g ? 1 : mix(0.35 * ramp(t, cue("ondas_saem") - 0.05, 0.9), 1, ramp(t, cue("ondas_refletem") - 0.1, 1.1));
  const agua = g ? 0 : ramp(t, cue("agua_vibra") - 0.1, 0.4);
  const borda = g ? 1 : Math.max(0.25 * ramp(t, cue("agua_vibra") + 0.6, 1.4), ramp(t, cue("calor_borda") - 0.1, 0.7));
  const faixa = g ? 0 : pulso(t, cue("profundidade_3cm") - 0.1, 0.3, Math.max(0.8, cue("calor_conduz") - cue("profundidade_3cm") + 0.8), 0.5);
  const conduz = g ? 0.15 : ramp(t, cue("calor_conduz") - 0.05, 2.6);
  const gira = g ? 0 : pulso(t, cue("prato_gira") - 0.1, 0.3, 1.6, 0.5);
  const erro = g ? 0 : pulso(t, cue("erro_revela") - 0.05, 0.15, 1.7, 0.4);
  const mexe = g ? 0 : ramp(t, cue("comida_mexe") - 0.05, 1.0);
  const colher = g ? 0 : pulso(t, cue("comida_mexe") - 0.35, 0.35, Math.max(1.4, cue("meio_esquenta") - cue("comida_mexe") + 0.6), 0.5);
  const final = g ? 0 : ramp(t, cue("meio_esquenta") + 0.1, 1.8);
  const moleculas = g ? 0 : ramp(t, cue("agua_vibra") - 0.25, 0.35) * (1 - ramp(t, cue("calor_conduz") + 0.8, 0.6));
  return { g, liga, alcance, agua, borda, faixa, conduz, gira, erro, mexe, colher, final, moleculas };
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
    // gancho: já em corte, as ondas batendo e a comida pelando na borda e azul no meio
    { at: 0, a: C(0.34, 0.36, 6.4, -0.45, 1.0, 0), b: C(0.2, 0.34, 6.0, -0.45, 1.0, 0), dur: he },
    // fechado, de frente, com a luz acesa lá dentro
    { at: he, a: C(-0.5, 0.26, 8.2, 0, 1.1, 0), b: C(-0.38, 0.25, 7.8, 0, 1.1, 0) },
    // o corte: a metade da frente some
    { at: co - 0.08, a: C(0.12, 0.3, 7.6, -0.1, 1.1, 0), b: C(0.02, 0.29, 7.0, -0.1, 1.1, 0) },
    // a comida (e o erro tá em você)
    { at: co + 1.5, a: C(-0.22, 0.42, 5.2, -0.55, 0.9, 0), b: C(-0.12, 0.4, 4.8, -0.55, 0.9, 0) },
    // o magnetron acende
    { at: cue("magnetron_acende") - 0.08, a: C(0.34, 0.26, 4.0, MAG.x, MAG.y, MAG.z), b: C(0.22, 0.24, 3.6, MAG.x, MAG.y, MAG.z) },
    // as ondas saem pela guia
    { at: cue("ondas_saem") - 0.05, a: C(0.42, 0.5, 5.4, 1.0, 1.65, -0.55), b: C(0.3, 0.46, 5.0, 0.8, 1.6, -0.55) },
    // ricocheteiam nas paredes
    { at: cue("ondas_refletem") - 0.08, a: C(0.05, 0.42, 6.4, -0.55, 1.2, -0.5), b: C(-0.1, 0.4, 6.0, -0.55, 1.2, -0.5) },
    // a água balança (bem de perto, na borda da comida)
    { at: cue("agua_vibra") - 0.08, a: C(-0.12, 0.16, 2.7, -1.15, 0.92, 0), b: C(-0.05, 0.15, 2.4, -1.15, 0.92, 0) },
    // vira calor
    { at: cue("calor_borda") - 0.05, a: C(0.18, 0.24, 3.6, -0.6, 0.92, 0), b: C(0.1, 0.22, 3.3, -0.6, 0.92, 0) },
    // só 3 cm
    { at: cue("profundidade_3cm") - 0.05, a: C(-0.06, 0.12, 2.5, -1.2, 0.9, 0), b: C(0.0, 0.12, 2.3, -1.2, 0.9, 0) },
    // o meio esquenta depois, devagar
    { at: cue("calor_conduz") - 0.08, a: C(0.02, 0.28, 3.8, -0.55, 0.92, 0), b: C(-0.04, 0.26, 3.4, -0.55, 0.92, 0) },
    // nem o prato girando resolve
    { at: cue("prato_gira") - 0.08, a: C(0.5, 0.78, 4.6, -0.55, 0.6, -0.2), b: C(0.78, 0.74, 4.3, -0.55, 0.6, -0.2) },
    // o erro: comer quando apita
    { at: cue("erro_revela") - 0.08, a: C(-0.22, 0.32, 4.2, -0.55, 0.9, 0), b: C(-0.14, 0.3, 3.9, -0.55, 0.9, 0) },
    // fim: plano aberto, micro-ondas no meio-baixo (as cartelas ficam em cima); a colher mexe
    { at: fp - 0.05, a: C(-0.16, 0.42, 6.6, -0.45, 1.0, 0), b: C(-0.08, 0.42, 6.3, -0.45, 1.0, 0), dur: 3.2 },
    { at: cue("meio_esquenta") - 0.05, a: C(0.04, 0.38, 5.8, -0.5, 0.95, 0), b: C(0.1, 0.38, 5.6, -0.5, 0.95, 0) },
    { at: cue("end") - 0.05, a: C(-0.06, 0.4, 7.0, -0.2, 1.1, 0), b: C(-0.42, 0.4, 7.0, -0.2, 1.1, 0), dur: 5 },
  ];
  return list.filter((s) => s.at < 900).sort((x, y) => x.at - y.at);
}

export const impactos = (cue: Cue) => [cue("hook_microondas"), cue("corte"), cue("magnetron_acende"), cue("ondas_refletem"), cue("agua_vibra"), cue("profundidade_3cm"), cue("erro_revela"), cue("comida_mexe")];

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
      if (w.z > 1 || Math.abs(w.x) > 1.05) continue;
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

function shadowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  grd.addColorStop(0, "rgba(0,0,0,0.65)");
  grd.addColorStop(0.6, "rgba(0,0,0,0.25)");
  grd.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}
// tampo de pedra da bancada
function bancadaTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = "#4a443d";
  g.fillRect(0, 0, 512, 512);
  const r = rng(11);
  for (let i = 0; i < 2600; i++) {
    const l = 60 + r() * 70;
    g.fillStyle = `rgba(${l + 20},${l + 12},${l},${0.25 + r() * 0.3})`;
    g.fillRect(r() * 512, r() * 512, 1 + r() * 3, 1 + r() * 3);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(4, 3);
  return t;
}
// vidro da porta com a tela de furinhos
function portaTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#14130f";
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = "rgba(255,210,140,0.5)";
  for (let x = 4; x < 256; x += 9) for (let y = 4; y < 256; y += 9) { g.beginPath(); g.arc(x, y, 2.6, 0, Math.PI * 2); g.fill(); }
  return new THREE.CanvasTexture(c);
}
// visor do painel
function visorTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 96;
  const g = c.getContext("2d")!;
  g.fillStyle = "#0b0d0b";
  g.fillRect(0, 0, 256, 96);
  g.fillStyle = "#7dffa8";
  g.font = "bold 66px monospace";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("1:30", 128, 52);
  return new THREE.CanvasTexture(c);
}
// borda do prato de vidro (desenho que mostra que ele gira)
function pratoTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.clearRect(0, 0, 256, 256);
  g.strokeStyle = "rgba(255,255,255,0.55)";
  g.lineWidth = 6;
  g.beginPath(); g.arc(128, 128, 118, 0, Math.PI * 2); g.stroke();
  g.fillStyle = "rgba(241,196,107,0.85)";
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    g.beginPath(); g.arc(128 + Math.cos(a) * 104, 128 + Math.sin(a) * 104, 6, 0, Math.PI * 2); g.fill();
  }
  return new THREE.CanvasTexture(c);
}

// ---------- mapa de calor no corte da comida ----------
const calorVert = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const calorFrag = `
varying vec2 vUv;
uniform float uBorda, uConduz, uMix, uFinal, uTime, uErro, uFaixa, uGira;
uniform float uW, uH, uBanda;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
vec3 rampa(float T){
  vec3 c0 = vec3(0.16,0.42,0.86); vec3 c1 = vec3(0.62,0.78,0.92); vec3 c2 = vec3(1.0,0.62,0.24); vec3 c3 = vec3(1.0,0.24,0.1);
  if (T < 0.3) return mix(c0, c1, T / 0.3);
  if (T < 0.62) return mix(c1, c2, (T - 0.3) / 0.32);
  return mix(c2, c3, (T - 0.62) / 0.38);
}
void main(){
  float dx = min(vUv.x, 1.0 - vUv.x) * uW;
  float dt = (1.0 - vUv.y) * uH;
  float db = vUv.y * uH * 1.5;
  float d = min(dx, min(dt, db));
  float T = uBorda * (1.0 - smoothstep(uBanda * 0.55, uBanda, d));
  float frente = uBanda + uConduz * 0.17;
  T = max(T, uConduz * 0.78 * (1.0 - smoothstep(frente - 0.12, frente, d)));
  float n = sin(vUv.x * 13.0 + uTime * 3.2) * sin(vUv.y * 9.0 - uTime * 2.4) * 0.09;
  T = mix(T, 0.56 + n, uMix);
  T = mix(T, 0.86 + n * 0.4, uFinal);
  T = clamp(T, 0.0, 1.0);
  vec3 col = rampa(T);
  // grãos da comida
  float gr = hash(floor(vUv * vec2(110.0, 60.0)));
  col *= 0.86 + 0.22 * gr;
  // brilho de calor tremendo na borda
  col += vec3(1.0,0.45,0.15) * 0.18 * T * (0.5 + 0.5 * sin(uTime * 9.0 + vUv.y * 30.0));
  // meio frio: brilho azul quando o prato gira, vermelho no erro
  float frio = 1.0 - smoothstep(0.12, 0.3, T);
  col += vec3(0.25,0.55,1.0) * frio * uGira * (0.35 + 0.25 * sin(uTime * 8.0));
  col = mix(col, vec3(0.95,0.2,0.14), frio * uErro * (0.45 + 0.25 * sin(uTime * 14.0)));
  // linha dourada da faixa que as ondas alcançam
  col = mix(col, vec3(0.95,0.77,0.42), uFaixa * (1.0 - smoothstep(0.0, 0.012, abs(d - uBanda))));
  gl_FragColor = vec4(col, 1.0);
}`;

const QUENTE = new THREE.Color("#ff4a1c");
const FRIA = new THREE.Color("#2f6fd0");

// ---------- cena ----------
export const Microondas3D: React.FC<{ cues: Record<string, number>; modo?: string }> = ({ cues }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const cue: Cue = (k) => cues[k] ?? 999;
  const e = estado(t, cue);

  // ---- corte: a metade da frente some (casca, porta, painel, prato e comida) ----
  const cut = e.g ? 1 : ramp(t, cue("corte"), 1.2);
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, -1), 3), []);
  plane.constant = mix(3, 0.0, cut);
  const clip = useMemo(() => [plane], [plane]);
  const zc = plane.constant; // posição do corte

  const tex = useMemo(() => ({ shadow: shadowTexture(), bancada: bancadaTexture(), porta: portaTexture(), visor: visorTexture(), prato: pratoTexture() }), []);
  const calorMat = useMemo(() => new THREE.ShaderMaterial({
    vertexShader: calorVert,
    fragmentShader: calorFrag,
    uniforms: { uBorda: { value: 0 }, uConduz: { value: 0 }, uMix: { value: 0 }, uFinal: { value: 0 }, uTime: { value: 0 }, uErro: { value: 0 }, uFaixa: { value: 0 }, uGira: { value: 0 },
      uW: { value: COMIDA_R * 2 }, uH: { value: COMIDA_H }, uBanda: { value: BANDA } },
  }), []);
  calorMat.uniforms.uBorda.value = e.borda;
  calorMat.uniforms.uConduz.value = e.conduz;
  calorMat.uniforms.uMix.value = e.mexe * (1 - e.final);
  calorMat.uniforms.uFinal.value = e.final;
  calorMat.uniforms.uTime.value = t;
  calorMat.uniforms.uErro.value = e.erro;
  calorMat.uniforms.uFaixa.value = e.faixa;
  calorMat.uniforms.uGira.value = e.gira;

  const ouro = new THREE.Color("#F1C46B");
  const verm = new THREE.Color("#E8573F");
  const bMag = Math.max(pulso(t, cue("magnetron_acende"), 0.2, 2.2, 0.6), 0.35 * e.liga);
  const bGuia = pulso(t, cue("ondas_saem"), 0.2, 2.0, 0.6);
  const bParede = Math.max(pulso(t, cue("ondas_refletem"), 0.15, 2.6, 0.6), e.g ? 0.4 : 0);
  const bPrato = e.gira;
  const apita = pulso(t, cue("erro_revela") - 0.05, 0.08, 0.5, 0.3);

  // prato girando (ângulo integrado: mais rápido quando a fala cita o prato)
  const chave = JSON.stringify(cues);
  const angPrato = useMemo(() => {
    const arr: number[] = [];
    let a = 0;
    const dt = 1 / 30;
    const cc: Cue = (k) => cues[k] ?? 999;
    for (let x = 0; x < 80; x += dt) {
      arr.push(a);
      const s = estado(x, cc);
      a += (0.5 + 1.6 * s.gira) * dt;
    }
    return arr;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);
  const giro = angPrato[Math.min(angPrato.length - 1, Math.floor(t * 30))] ?? 0;

  // ---- ondas ----
  const guia = useMemo(() => polilinha(GUIA), []);
  const caminhos = useMemo(() => RAIOS.map((r) => polilinha([...GUIA, PORTA_ONDA, ...r])), []);
  const tubosRaio = useMemo(() => RAIOS.map((r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3([PORTA_ONDA, ...r], false, "catmullrom", 0.0), 80, 0.012, 6, false)), []);
  const pTmp = useMemo(() => new THREE.Vector3(), []);

  // ---- partículas ----
  const vapor = useMemo(() => {
    const r = rng(41);
    return Array.from({ length: 46 }, () => ({ a: -Math.PI * r(), rr: r(), ph: r(), v: 0.25 + r() * 0.25, s: 0.04 + r() * 0.05 }));
  }, []);
  const moleculas = useMemo(() => {
    const r = rng(23);
    const out: { u: number; vv: number; ph: number; ang: number; d: number }[] = [];
    for (let i = 0; i < 9; i++)
      for (let j = 0; j < 5; j++) {
        const u = (i + 0.5 + (r() - 0.5) * 0.5) / 9;
        const vv = (j + 0.5 + (r() - 0.5) * 0.5) / 5;
        const dx = Math.min(u, 1 - u) * COMIDA_R * 2;
        const d = Math.min(dx, (1 - vv) * COMIDA_H, vv * COMIDA_H * 1.5);
        out.push({ u, vv, ph: r() * 6, ang: r() * 6, d });
      }
    return out;
  }, []);
  const calorSeta = useMemo(() => {
    const r = rng(61);
    return Array.from({ length: 26 }, () => ({ lado: r() < 0.5 ? -1 : 1, y: 0.2 + r() * 0.6, ph: r(), s: 0.022 + r() * 0.015 }));
  }, []);
  const poeira = useMemo(() => {
    const r = rng(7);
    return Array.from({ length: 60 }, () => ({ p: [r() * 10 - 5, r() * 5 - 0.2, r() * 5 - 2.5], v: [(r() - 0.5) * 0.05, 0.025 + r() * 0.04, (r() - 0.5) * 0.04], s: 0.008 + r() * 0.012, ph: r() * 6 }));
  }, []);

  const cam = camera(t, cue);
  const baixoPx = 300;
  // pontos mais altos (topo da casca que sobrou depois do corte): a câmera inclina ou afasta se algum entrar no terço de cima
  const altos: THREE.Vector3[] = [];
  const zMax = Math.min(ZF, zc);
  for (let x = X0; x <= X1 + 0.01; x += 0.4) for (const z of [ZB, (ZB + zMax) / 2, zMax]) altos.push(v(x, Y1 + 0.03, z));
  const foco = [v(cam.tx, cam.ty, cam.tz)];

  const comidaTopo = COMIDA_Y0 + COMIDA_H;
  const corBorda = QUENTE.clone().multiplyScalar(0.55 * e.borda + 0.3 * e.final);
  const luzDentro = 0.6 + 0.6 * e.liga;
  const corFace = Math.min(ZF, Math.max(zc, -0.02));
  const mostraFace = zc < COMIDA_R - 0.02;

  return (
    <>
      <CameraRig cam={cam} baixo={baixoPx} altos={altos} foco={foco} />
      <color attach="background" args={["#1d1b19"]} />
      <hemisphereLight args={["#f4efe6", "#2a2622", 0.85]} />
      <directionalLight position={[5, 9, 8]} intensity={1.5} color="#fff1dc" />
      <directionalLight position={[-7, 5, 6]} intensity={0.6} color="#c9d6e6" />
      <directionalLight position={[6, 6, -6]} intensity={0.7} color="#dfe6ee" />
      {/* lâmpada amarela de dentro e o brilho do magnetron */}
      <pointLight position={[PX, 1.9, -0.2]} intensity={1.4 * luzDentro} distance={4} decay={2} color="#ffd89a" />
      <pointLight position={[MAG.x, MAG.y + 0.2, MAG.z + 0.6]} intensity={2.6 * bMag} distance={2.6} decay={2} color="#ffb85c" />
      <pointLight position={[PX, 1.0, 0.6]} intensity={(1.2 * e.borda * (1 - e.final) + 1.4 * e.final) * cut} distance={2.4} decay={2} color="#ff8a3a" />
      <pointLight position={[PX, 1.0, 0.8]} intensity={2.4 * e.erro} distance={3} decay={2} color="#ff3020" />

      {/* bancada e sombra */}
      <mesh position={[0, FLOOR - 0.15, 0]}>
        <boxGeometry args={[11, 0.3, 6]} />
        <meshStandardMaterial map={tex.bancada} roughness={0.45} metalness={0.05} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, FLOOR + 0.005, 0]}>
        <planeGeometry args={[6, 4.6]} />
        <meshBasicMaterial map={tex.shadow} transparent opacity={0.85} depthWrite={false} />
      </mesh>

      {/* ---- casca (em corte) ---- */}
      <mesh position={[(X0 + X1) / 2, (Y0 + Y1) / 2 + 0.06, (ZB + ZF) / 2]}>
        <boxGeometry args={[X1 - X0, Y1 - Y0, ZF - ZB]} />
        <meshStandardMaterial {...metal("#2b2c2f", 0.38, 0.55)} clippingPlanes={clip} side={THREE.FrontSide} />
      </mesh>
      {/* pés */}
      {[X0 + 0.25, X1 - 0.25].flatMap((x) => [ZB + 0.25, ZF - 0.25].map((z) => (
        <mesh key={`pe${x}${z}`} position={[x, 0.03, z]}>
          <cylinderGeometry args={[0.1, 0.12, 0.06, 12]} />
          <meshStandardMaterial color="#111" roughness={0.7} clippingPlanes={clip} />
        </mesh>
      )))}
      {/* cavidade (metal claro por dentro, com a lâmpada) */}
      <mesh position={[(CX0 + CX1) / 2, (CY0 + CY1) / 2 + 0.06, (CZB + ZF) / 2]}>
        <boxGeometry args={[CX1 - CX0, CY1 - CY0, ZF - CZB]} />
        <meshStandardMaterial {...metal("#b9bcbf", 0.42, 0.55)} clippingPlanes={clip} side={THREE.BackSide}
          emissive={ouro} emissiveIntensity={0.18 * bParede} />
      </mesh>
      {/* compartimento técnico (escuro por dentro) */}
      <mesh position={[(PART + X1 - 0.08) / 2, (Y0 + Y1) / 2 + 0.06, (ZB + ZF) / 2]}>
        <boxGeometry args={[X1 - 0.08 - PART, Y1 - 0.12, ZF - ZB - 0.12]} />
        <meshStandardMaterial color="#3a3a3c" roughness={0.7} metalness={0.3} clippingPlanes={clip} side={THREE.BackSide} />
      </mesh>
      {/* borda cinza na linha do corte (espessura das paredes) */}
      {cut > 0.5 && (
        <>
          {[
            [(X0 + X1) / 2, Y1 + 0.04, X1 - X0, 0.12],
            [(X0 + X1) / 2, 0.1, X1 - X0, 0.12],
            [(X0 + CX0) / 2, (Y0 + Y1) / 2 + 0.06, CX0 - X0, Y1],
            [(CX1 + PART) / 2, (Y0 + Y1) / 2 + 0.06, PART - CX1 + 0.04, Y1],
            [X1 - 0.04, (Y0 + Y1) / 2 + 0.06, 0.08, Y1],
          ].map(([x, y, w, h], i) => (
            <mesh key={`bd${i}`} position={[x, y, zc + 0.005]}>
              <boxGeometry args={[w, h, 0.02]} />
              <meshStandardMaterial color="#8c9096" roughness={0.5} metalness={0.6} />
            </mesh>
          ))}
        </>
      )}
      {/* porta: vidro escuro com a tela de furinhos (a luz de dentro aparece) */}
      <mesh position={[(CX0 + CX1) / 2, (CY0 + CY1) / 2 + 0.06, ZF + 0.04]}>
        <boxGeometry args={[CX1 - CX0 + 0.12, CY1 - CY0 + 0.12, 0.08]} />
        <meshStandardMaterial map={tex.porta} roughness={0.2} metalness={0.2} emissive={new THREE.Color("#ffcf80")} emissiveIntensity={0.12 * luzDentro} clippingPlanes={clip} />
      </mesh>
      {/* painel: visor e botões */}
      <mesh position={[(PART + X1) / 2, 1.75, ZF + 0.03]}>
        <boxGeometry args={[0.8, 0.3, 0.04]} />
        <meshBasicMaterial map={tex.visor} clippingPlanes={clip} />
      </mesh>
      {[1.25, 0.95, 0.65].map((y, i) => (
        <mesh key={`bt${i}`} position={[(PART + X1) / 2, y, ZF + 0.04]}>
          <boxGeometry args={[0.6, 0.16, 0.05]} />
          <meshStandardMaterial color="#47484b" roughness={0.5} clippingPlanes={clip} />
        </mesh>
      ))}

      {/* ---- prato giratório: roletes, vidro e o pote de comida ---- */}
      <group position={[PX, 0, 0]}>
        {/* anel dos roletes */}
        <group position={[0, 0.2, 0]} rotation={[0, giro * 0.5, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.6, 0.025, 8, 48]} />
            <meshStandardMaterial {...metal("#9aa0a6", 0.3, 0.7)} emissive={ouro} emissiveIntensity={0.6 * bPrato} clippingPlanes={clip} />
          </mesh>
          {[0, 1, 2].map((k) => {
            const a = (k / 3) * Math.PI * 2;
            return (
              <mesh key={`ro${k}`} position={[Math.cos(a) * 0.6, 0, Math.sin(a) * 0.6]} rotation={[0, -a, giro * 3]}>
                <cylinderGeometry args={[0.07, 0.07, 0.06, 16]} />
                <meshStandardMaterial color="#26272a" roughness={0.6} emissive={ouro} emissiveIntensity={0.5 * bPrato} clippingPlanes={clip} />
              </mesh>
            );
          })}
          <mesh>
            <cylinderGeometry args={[0.12, 0.12, 0.08, 6]} />
            <meshStandardMaterial color="#555" roughness={0.5} />
          </mesh>
        </group>
        {/* vidro */}
        <group position={[0, PRATO_Y, 0]} rotation={[0, giro, 0]}>
          <mesh>
            <cylinderGeometry args={[1.15, 1.12, 0.04, 64]} />
            <meshStandardMaterial color="#d8eef5" roughness={0.08} metalness={0.1} transparent opacity={0.55} clippingPlanes={clip} />
          </mesh>
          <mesh position={[0, 0.025, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[1.15, 64]} />
            <meshBasicMaterial map={tex.prato} transparent opacity={0.6 + 0.4 * bPrato} depthWrite={false} clippingPlanes={clip} />
          </mesh>
        </group>
        {/* pote de vidro */}
        <mesh position={[0, COMIDA_Y0 - 0.12 + (COMIDA_H + 0.2) / 2, 0]}>
          <cylinderGeometry args={[POTE_R, POTE_R * 0.92, COMIDA_H + 0.2, 48, 1, true]} />
          <meshStandardMaterial color="#e9f4f8" roughness={0.05} metalness={0.05} transparent opacity={0.28} side={THREE.DoubleSide} clippingPlanes={clip} depthWrite={false} />
        </mesh>
        <mesh position={[0, COMIDA_Y0 - 0.12, 0]}>
          <cylinderGeometry args={[POTE_R * 0.92, POTE_R * 0.92, 0.04, 48]} />
          <meshStandardMaterial color="#e9f4f8" roughness={0.05} transparent opacity={0.4} clippingPlanes={clip} />
        </mesh>
        {/* comida (casca externa; brilha quente na borda) */}
        <mesh position={[0, COMIDA_Y0 + COMIDA_H / 2, 0]}>
          <cylinderGeometry args={[COMIDA_R, COMIDA_R * 0.94, COMIDA_H, 48]} />
          <meshStandardMaterial color="#b5652f" roughness={0.75} emissive={corBorda} clippingPlanes={clip} />
        </mesh>
        {/* o corte da comida: mapa de calor */}
        {mostraFace && (
          <mesh position={[0, COMIDA_Y0 + COMIDA_H / 2, corFace + 0.004]} material={calorMat}>
            <planeGeometry args={[COMIDA_R * 2 * 0.985, COMIDA_H]} />
          </mesh>
        )}
      </group>

      {/* ---- moléculas de água no corte (as da borda balançam, as do meio ficam paradas) ---- */}
      {e.moleculas > 0.01 && mostraFace &&
        moleculas.map((m, i) => {
          const borda = m.d < BANDA;
          const vib = borda ? e.agua : 0.04;
          const ang = m.ang + Math.sin(t * 17 + m.ph) * 1.1 * vib;
          const jx = Math.sin(t * 21 + m.ph * 3) * 0.012 * vib;
          const x = PX - COMIDA_R + m.u * COMIDA_R * 2 + jx;
          const y = COMIDA_Y0 + m.vv * COMIDA_H;
          const s = 0.85 * e.moleculas;
          const hA = 0.91; // metade do ângulo da água (104,5°)
          return (
            <group key={`mo${i}`} position={[x, y, corFace + 0.04]} rotation={[0, 0, ang]} scale={s}>
              <mesh>
                <sphereGeometry args={[0.042, 14, 12]} />
                <meshStandardMaterial color="#e0402c" roughness={0.35} emissive={borda ? new THREE.Color("#ff5a2a") : new THREE.Color("#000")} emissiveIntensity={0.5 * vib} />
              </mesh>
              {[-hA, hA].map((a, j) => (
                <mesh key={`h${j}`} position={[Math.sin(a) * 0.055, Math.cos(a) * 0.055, 0]}>
                  <sphereGeometry args={[0.027, 12, 10]} />
                  <meshStandardMaterial color="#f4f4f4" roughness={0.35} />
                </mesh>
              ))}
              {borda && vib > 0.3 && (
                <mesh>
                  <sphereGeometry args={[0.085, 10, 8]} />
                  <meshBasicMaterial color="#ffb05a" transparent opacity={0.25 * vib} blending={THREE.AdditiveBlending} depthWrite={false} />
                </mesh>
              )}
            </group>
          );
        })}

      {/* ---- régua dourada dos 3 cm na borda do corte ---- */}
      {e.faixa > 0.01 && mostraFace && (
        <group position={[PX - COMIDA_R, COMIDA_Y0 + COMIDA_H * 0.5, corFace + 0.06]}>
          <mesh position={[(BANDA * e.faixa) / 2, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.012, 0.012, BANDA * e.faixa, 8]} />
            <meshBasicMaterial color="#F1C46B" transparent opacity={e.faixa} />
          </mesh>
          {[0, BANDA].map((x, j) => (
            <mesh key={`rg${j}`} position={[x, 0, 0]}>
              <boxGeometry args={[0.012, 0.14, 0.012]} />
              <meshBasicMaterial color="#F1C46B" transparent opacity={e.faixa} />
            </mesh>
          ))}
          <mesh position={[BANDA / 2, 0, 0]}>
            <sphereGeometry args={[0.05 + 0.012 * Math.sin(t * 6), 12, 10]} />
            <meshBasicMaterial color="#ffd27a" transparent opacity={0.35 * e.faixa} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        </group>
      )}

      {/* ---- calor andando da borda para o meio (setinhas de brilho) ---- */}
      {e.conduz > 0.01 && e.conduz < 0.999 && mostraFace && !e.g &&
        calorSeta.map((c, i) => {
          const k = (t * 0.35 + c.ph) % 1;
          const x = PX + c.lado * (COMIDA_R - 0.05 - k * 0.5);
          const y = COMIDA_Y0 + c.y * COMIDA_H;
          return (
            <mesh key={`cs${i}`} position={[x, y, corFace + 0.03]}>
              <sphereGeometry args={[c.s, 8, 8]} />
              <meshBasicMaterial color={k < 0.5 ? "#ff8a3a" : "#ffc07a"} transparent opacity={0.85 * Math.sin(k * Math.PI) * (1 - e.mexe)} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          );
        })}

      {/* ---- vapor (só da borda; no fim, da comida toda) ---- */}
      {vapor.map((p, i) => {
        const k = (t * p.v + p.ph) % 1;
        const r = mix(COMIDA_R * 0.85 + p.rr * 0.1, p.rr * COMIDA_R, e.final);
        const op = (e.borda * 0.45 * (1 - e.final) + 0.6 * e.final) * Math.sin(k * Math.PI) * (e.g ? 1 : clamp01(cut * 2));
        if (op < 0.01) return null;
        return (
          <mesh key={`vp${i}`} position={[PX + Math.cos(p.a) * r + Math.sin(t + i) * 0.04, comidaTopo + 0.05 + k * 0.9, Math.sin(p.a) * r * 0.9]}>
            <sphereGeometry args={[p.s * (1 + k * 1.6), 8, 8]} />
            <meshBasicMaterial color="#f2ece2" transparent opacity={op * 0.5} depthWrite={false} />
          </mesh>
        );
      })}

      {/* ---- colher que mexe a comida ---- */}
      {e.colher > 0.01 && (() => {
        const w = (t - cue("comida_mexe")) * 3.4;
        const x = PX + 0.42 * Math.cos(w);
        const z = -0.32 + 0.16 * Math.sin(w);
        const desce = (1 - e.colher) * 1.2;
        return (
          <group position={[x, comidaTopo + 0.02 + desce, z]} rotation={[0.25, w * 0.3, -0.35]}>
            <mesh position={[0.32, 0.55, 0]} rotation={[0, 0, -0.5]}>
              <cylinderGeometry args={[0.03, 0.04, 1.3, 12]} />
              <meshStandardMaterial {...metal("#d6dbe0", 0.18, 0.9)} />
            </mesh>
            <mesh scale={[1, 0.35, 0.7]}>
              <sphereGeometry args={[0.16, 18, 14]} />
              <meshStandardMaterial {...metal("#dfe3e7", 0.15, 0.9)} />
            </mesh>
          </group>
        );
      })()}

      {/* ---- compartimento: magnetron, transformador, ventilador e guia de ondas ---- */}
      <group position={MAG}>
        {/* corpo de cobre */}
        <mesh>
          <cylinderGeometry args={[0.22, 0.22, 0.62, 28]} />
          <meshStandardMaterial {...metal("#b87333", 0.3, 0.85)} emissive={ouro} emissiveIntensity={0.55 * bMag} />
        </mesh>
        {/* aletas de resfriamento */}
        {Array.from({ length: 7 }, (_, i) => (
          <mesh key={`al${i}`} position={[0, -0.2 + i * 0.065, 0]}>
            <boxGeometry args={[0.72, 0.018, 0.72]} />
            <meshStandardMaterial {...metal("#c9ccd0", 0.3, 0.8)} emissive={ouro} emissiveIntensity={0.25 * bMag} />
          </mesh>
        ))}
        {/* ímãs em cima e embaixo */}
        {[-0.34, 0.34].map((y) => (
          <mesh key={`im${y}`} position={[0, y, 0]}>
            <cylinderGeometry args={[0.3, 0.3, 0.08, 28]} />
            <meshStandardMaterial color="#2d2f33" roughness={0.5} metalness={0.4} />
          </mesh>
        ))}
        {/* antena */}
        <mesh position={[0, 0.44, 0]}>
          <sphereGeometry args={[0.09, 16, 12]} />
          <meshStandardMaterial {...metal("#e0d2b0", 0.25, 0.8)} emissive={new THREE.Color("#ffd27a")} emissiveIntensity={1.4 * bMag} />
        </mesh>
        {/* brilho interno do magnetron */}
        {bMag > 0.05 && (
          <mesh>
            <sphereGeometry args={[0.42, 18, 14]} />
            <meshBasicMaterial color="#ffb05a" transparent opacity={0.16 * bMag} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        )}
      </group>
      {/* transformador (bobinas de cobre) */}
      <group position={[1.38, 0.38, 0.0]}>
        <mesh>
          <boxGeometry args={[0.62, 0.5, 0.5]} />
          <meshStandardMaterial color="#3b3d41" roughness={0.5} metalness={0.5} clippingPlanes={clip} />
        </mesh>
        {[-0.14, 0.14].map((x) => (
          <mesh key={`bo${x}`} position={[x, 0, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.13, 0.13, 0.56, 20]} />
            <meshStandardMaterial {...metal("#c0702e", 0.35, 0.8)} emissive={verm} emissiveIntensity={0.25 * bMag} clippingPlanes={clip} />
          </mesh>
        ))}
      </group>
      {/* ventilador girando (esfria o magnetron) */}
      <group position={[1.4, 1.1, -1.25]} rotation={[0, 0, t * (2 + 10 * e.liga)]}>
        {Array.from({ length: 5 }, (_, i) => (
          <mesh key={`pa${i}`} rotation={[0, 0, (i / 5) * Math.PI * 2]} position={[0, 0, 0]}>
            <boxGeometry args={[0.08, 0.5, 0.02]} />
            <meshStandardMaterial color="#606368" roughness={0.5} />
          </mesh>
        ))}
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.07, 0.07, 0.06, 14]} />
          <meshStandardMaterial color="#222" />
        </mesh>
      </group>
      {/* guia de ondas (duto de metal, aberto no corte) */}
      {[
        [MAG.x, (MAG.y + 0.45 + 2.12) / 2, 0.34, 2.12 - MAG.y - 0.45],
        [(PORTA_ONDA.x + MAG.x + 0.17) / 2, 2.02, MAG.x + 0.17 - PORTA_ONDA.x, 0.2],
      ].map(([x, y, w, h], i) => (
        <mesh key={`gu${i}`} position={[x, y, MAG.z]}>
          <boxGeometry args={[w, h, 0.34]} />
          <meshStandardMaterial {...metal("#a3a8ae", 0.35, 0.7)} transparent opacity={0.4} emissive={ouro} emissiveIntensity={0.5 * bGuia} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      ))}
      {/* boca da guia dentro da caixa */}
      <mesh position={[CX1 - 0.01, PORTA_ONDA.y, MAG.z]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[0.34, 0.22]} />
        <meshStandardMaterial color="#6b6f74" roughness={0.5} metalness={0.6} emissive={ouro} emissiveIntensity={0.8 * bGuia + 0.3 * e.liga} />
      </mesh>

      {/* ---- caminhos das ondas (aparecem quando ricocheteiam) ---- */}
      {e.alcance > 0.36 &&
        tubosRaio.map((g, i) => (
          <mesh key={`tr${i}`} geometry={g}>
            <meshBasicMaterial color="#ffe3a0" transparent opacity={0.12 * clamp01((e.alcance - 0.36) / 0.64) * (1 - 0.6 * e.final)} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        ))}
      {/* pacotes de onda correndo: do magnetron, pela guia, batendo nas paredes até a comida */}
      {e.liga > 0.01 &&
        caminhos.flatMap((cmh, r) =>
          Array.from({ length: 9 }, (_, i) => {
            const s = ((t * 0.32 + i / 9 + r * 0.137) % 1);
            if (s > e.alcance) return null;
            const p = cmh.at(s, pTmp).clone();
            const onda = Math.sin(s * 90 - t * 12) * 0.035;
            p.y += onda;
            const naGuia = s < 0.35;
            const op = e.liga * (naGuia ? 0.95 : 0.85) * (1 - 0.6 * e.final);
            return (
              <mesh key={`on${r}_${i}`} position={p}>
                <sphereGeometry args={[naGuia ? 0.05 : 0.045, 10, 8]} />
                <meshBasicMaterial color={naGuia ? "#ffd27a" : "#fff0c2"} transparent opacity={op} blending={THREE.AdditiveBlending} depthWrite={false} />
              </mesh>
            );
          }),
        )}
      {/* clarões onde as ondas batem nas paredes de metal */}
      {e.alcance > 0.4 &&
        BATIDAS.map((b, i) => {
          const fl = (0.4 + 0.6 * Math.max(0, Math.sin(t * 7 + i * 1.9))) * bParede;
          if (fl < 0.02) return null;
          return (
            <mesh key={`bt${i}`} position={b}>
              <sphereGeometry args={[0.1 + 0.06 * fl, 12, 10]} />
              <meshBasicMaterial color="#ffd27a" transparent opacity={0.6 * fl} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          );
        })}
      {/* guia: brilho correndo dentro do duto quando as ondas saem */}
      {bGuia > 0.01 &&
        Array.from({ length: 8 }, (_, i) => {
          const s = (t * 0.9 + i / 8) % 1;
          const p = guia.at(s, pTmp).clone();
          return (
            <mesh key={`gb${i}`} position={p}>
              <sphereGeometry args={[0.08, 10, 8]} />
              <meshBasicMaterial color="#ffc864" transparent opacity={0.5 * bGuia} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          );
        })}

      {/* ---- apito: anel vermelho saindo da comida ---- */}
      {apita > 0.01 &&
        [0, 0.18].map((d, i) => {
          const k = clamp01((t - cue("erro_revela") - d) / 0.7);
          return (
            <mesh key={`ap${i}`} position={[PX, 1.0, 0.05]} scale={0.6 + k * 2.2}>
              <torusGeometry args={[1, 0.02, 8, 48]} />
              <meshBasicMaterial color="#ff4a2a" transparent opacity={(1 - k) * 0.8} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          );
        })}

      {poeira.map((p, i) => {
        const x = p.p[0] + p.v[0] * t;
        const y = ((p.p[1] + p.v[1] * t + 0.2) % 5) - 0.2;
        const z = p.p[2] + p.v[2] * t + Math.sin(t * 0.7 + p.ph) * 0.05;
        return (
          <mesh key={`p${i}`} position={[x, y, z]}>
            <sphereGeometry args={[p.s, 6, 6]} />
            <meshBasicMaterial color="#f3dcb4" transparent opacity={0.22} depthWrite={false} />
          </mesh>
        );
      })}
      {/* luz fria no meio da comida (o meio gelado) */}
      <pointLight position={[PX, 0.9, 0.5]} intensity={0.8 * (1 - e.conduz) * (1 - e.final) * cut} distance={1.4} decay={2} color={FRIA} />
    </>
  );
};
