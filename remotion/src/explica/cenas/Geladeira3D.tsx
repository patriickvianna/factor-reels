// Cena 3D "Sua geladeira NÃO faz frio" (Reels #100, GUT #234). Tudo desenhado em código:
// geladeira em corte lateral na cozinha: gabinete com freezer em cima, prateleiras e comida; atrás, embaixo, o compressor
// (cúpula em corte com o pistão); o tubo do gás faz o circuito inteiro: sai quente do compressor, sobe pela grade preta
// das costas (condensador) soltando ondas de calor na cozinha, passa pelo tubo capilar fininho (espiral) e entra gelado
// no evaporador do freezer, onde evapora e puxa o calor da comida, voltando pela linha de sucção até o compressor.
// O erro: a parede encosta atrás e uma toalha cobre a grade; o calor fica preso, o motor treme e trabalha mais.
// No fim, a parede volta para 15 cm e uma régua dourada mostra a folga.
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

// ---------- medidas (unidade ~ 27 cm; a geladeira tem ~1,75 m) ----------
const FLOOR = -2.22;
const XF = -1.4; // frente (porta)
const XB = 1.2; // costas do gabinete
const Y0 = -1.0; // fundo do gabinete
const Y1 = 4.4; // topo
const ZW = 1.3; // meia largura
const DIV = 2.8; // divisória do freezer
const XC = 1.5; // plano da grade (condensador)
const GRID_Y0 = -0.6;
const GRID_Y1 = 3.95;
const COMP = new THREE.Vector3(0.72, -1.5, 0); // compressor
const WALL_LONGE = 4.6;
const WALL_COLADA = 1.74; // "colada": a grade quase encosta
const WALL_FOLGA = 2.06; // 15 cm (~0,56 u) de folga
const TOALHA_X = 1.62;

type Cue = (k: string) => number;
export const hookEnd = (cue: Cue) => Math.min(cue("hook_geladeira") + 2.2, 3.0);
// início das cartelas do fim: cue "parte2" ou, sem ele, o começo da penúltima linha ("O manual pede uns 15 ...")
export const fimP2 = (cue: Cue) => Math.min(cue("parte2"), Math.max(cue("motor_sofre") + 2.4, cue("folga_15") - 1.05));

// ---------- circuito do gás ----------
type V3 = THREE.Vector3;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
// serpentina: n passadas ao longo de "a" (a0 → a1 e volta), empilhadas em "b" (b0 → b1), curvas em meia-volta
function serp(n: number, a0: number, a1: number, b0: number, b1: number, P: (a: number, b: number) => V3): V3[] {
  const pts: V3[] = [];
  const db = (b1 - b0) / (n - 1);
  const r = Math.abs(db) / 2;
  const sb = Math.sign(db);
  for (let i = 0; i < n; i++) {
    const ida = i % 2 === 0;
    const s = ida ? a0 : a1;
    const e = ida ? a1 : a0;
    const b = b0 + i * db;
    for (let k = 0; k <= 10; k++) pts.push(P(mix(s, e, k / 10), b));
    if (i < n - 1) {
      const dir = Math.sign(e - s);
      for (let k = 1; k < 12; k++) {
        const th = (k / 12) * Math.PI;
        pts.push(P(e + dir * r * Math.sin(th), b + sb * (r - r * Math.cos(th))));
      }
    }
  }
  return pts;
}
type Trecho = { nome: "descarga" | "grade" | "capilar" | "evaporador" | "succao"; pts: V3[]; raio: number };
function circuito(): Trecho[] {
  const descarga = [v(COMP.x, COMP.y + 0.4, 0.15), v(COMP.x + 0.2, COMP.y + 0.62, 0.35), v(1.12, -1.0, 0.7), v(1.38, -0.82, 0.95), v(XC, -0.7, 1.0), v(XC, GRID_Y0, 1.0)];
  const grade = serp(9, 1.0, -1.0, GRID_Y0, GRID_Y1, (a, b) => v(XC, b, a));
  const cap: V3[] = [];
  for (let k = 0; k <= 160; k++) {
    const ph = (k / 160) * Math.PI * 10;
    cap.push(v(XC + 0.12 * Math.sin(ph), mix(GRID_Y1 + 0.02, 4.3, k / 160), -0.88 - 0.12 * Math.cos(ph)));
  }
  cap.push(v(1.36, 4.31, -1.0), v(1.12, 4.26, -1.02), v(0.86, 4.18, -1.02));
  const evap = serp(6, 0.82, -0.9, 4.15, 3.05, (a, b) => v(a, b, -1.02));
  const succao = [v(0.82, 3.05, -1.02), v(1.05, 3.0, -1.1), v(1.32, 2.9, -1.15), v(1.32, -0.6, -1.15), v(1.2, -1.05, -0.95), v(0.95, -1.38, -0.55), v(COMP.x + 0.18, COMP.y + 0.2, -0.3)];
  return [
    { nome: "descarga", pts: descarga, raio: 0.055 },
    { nome: "grade", pts: grade, raio: 0.05 },
    { nome: "capilar", pts: cap, raio: 0.022 },
    { nome: "evaporador", pts: evap, raio: 0.05 },
    { nome: "succao", pts: succao, raio: 0.06 },
  ];
}
// amostrador por comprimento (polilinha do circuito inteiro)
function amostrador(tr: Trecho[]) {
  const pts: V3[] = [];
  const sec: number[] = [];
  tr.forEach((s, i) => s.pts.forEach((p) => { pts.push(p); sec.push(i); }));
  const L = [0];
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + pts[i].distanceTo(pts[i - 1]));
  L.push(L[L.length - 1] + pts[0].distanceTo(pts[pts.length - 1]));
  const total = L[L.length - 1];
  // limites de cada trecho em s (0..1)
  const lim = tr.map((_, i) => L[sec.indexOf(i)] / total);
  lim.push(1);
  const at = (s: number) => {
    const d = (((s % 1) + 1) % 1) * total;
    let lo = 0;
    let hi = L.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (L[m] <= d) lo = m;
      else hi = m;
    }
    const a = pts[lo];
    const b = pts[(lo + 1) % pts.length];
    const k = (d - L[lo]) / Math.max(1e-6, L[lo + 1] - L[lo]);
    return { p: a.clone().lerp(b, k), sec: sec[lo], u: (d / total - lim[sec[lo]]) / (lim[sec[lo] + 1] - lim[sec[lo]]) };
  };
  return { at, total };
}

// velocidade do gás (voltas por segundo) e a fase integrada até t
function velGas(t: number, cue: Cue) {
  if (t < hookEnd(cue)) return 0.11;
  let s = 0.035 + 0.075 * ramp(t, cue("compressor_aperta"), 0.6);
  s *= 1 + 0.9 * ramp(t, cue("motor_sofre"), 0.4) * (1 - ramp(t, cue("folga_15") + 0.4, 0.8));
  return s;
}
function faseGas(t: number, cue: Cue) {
  let f = 0;
  const dt = 1 / 30;
  for (let x = 0; x < t; x += dt) f += velGas(x, cue) * dt;
  return f;
}

// ---------- estado no instante t ----------
export function estado(t: number, cue: Cue) {
  const he = hookEnd(cue);
  const g = t < he;
  const quente = g ? 1 : ramp(t, cue("gas_esquenta") - 0.1, 0.6);
  const gelado = g ? 1 : ramp(t, cue("gas_gela") - 0.1, 0.7);
  const calorGrade = g ? 1 : ramp(t, cue("calor_sai_grade") - 0.05, 0.6);
  const evapora = g ? 1 : ramp(t, cue("gas_evapora"), 0.6);
  const calorComida = g ? 1 : ramp(t, cue("calor_sai_comida") - 0.1, 0.5);
  const wallIn = ramp(t, cue("parede_bloqueia") - 0.2, 0.45);
  const wallBack = ramp(t, cue("folga_15") + 0.1, 0.9);
  const wallX = g || wallIn < 0.001 ? 99 : mix(mix(WALL_LONGE + 3, WALL_COLADA, wallIn), WALL_FOLGA, wallBack);
  const toalha = g ? 0 : ramp(t, cue("roupa_cobre"), 0.5) * (1 - ramp(t, cue("folga_15") + 0.1, 0.6));
  const bloqueio = clamp01(Math.max(wallIn * (1 - wallBack), toalha));
  const sofre = pulso(t, cue("motor_sofre"), 0.2, Math.max(1, cue("folga_15") - cue("motor_sofre")), 0.5);
  return { g, quente, gelado, calorGrade, evapora, calorComida, wallX, wallIn, toalha, bloqueio, sofre };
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
    // gancho: geladeira já aberta em corte, de cima, o gás correndo e o calor saindo pelas costas
    { at: 0, a: C(0.55, 0.48, 7, 0.3, 1.2, 0), b: C(0.42, 0.44, 7, 0.3, 1.2, 0), dur: he },
    // fechada, de frente
    { at: he, a: C(-0.6, 0.36, 7, 0, 1.2, 0), b: C(-0.5, 0.34, 7, 0, 1.2, 0) },
    // o corte: a lateral some
    { at: co - 0.08, a: C(0.15, 0.42, 7, 0, 1.2, 0), b: C(0.05, 0.4, 7, 0, 1.2, 0) },
    // o calor da comida
    { at: co + 1.9, a: C(-0.25, 0.56, 7, -0.2, 1.2, 0.3), b: C(-0.15, 0.52, 8.8, -0.2, 1.2, 0.3) },
    // ... e joga pra fora (as costas)
    { at: co + 3.6, a: C(1.0, 0.46, 7, 0.9, 1.2, 0), b: C(0.9, 0.42, 7, 0.9, 1.2, 0) },
    // o compressor aperta o gás
    { at: cue("compressor_aperta") - 0.08, a: C(0.24, 0.4, 7, 0.6, 1.3, 0.2), b: C(0.15, 0.38, 8.2, 0.6, 1.3, 0.2) },
    { at: cue("gas_esquenta") - 0.05, a: C(0.36, 0.46, 7, 0.9, 1.3, 0.4), b: C(0.28, 0.44, 8.4, 0.9, 1.3, 0.4) },
    // a grade preta de trás
    { at: cue("grade_acende") - 0.08, a: C(1.25, 0.42, 7, XC, 1.6, 0), b: C(1.15, 0.4, 7, XC, 1.6, 0) },
    // o calor sai na cozinha (de lado, o calor indo para a direita)
    { at: cue("calor_sai_grade") - 0.05, a: C(0.22, 0.36, 7, 2.0, 1.6, 0), b: C(0.32, 0.34, 7, 2.0, 1.6, 0) },
    // o tubo fininho (capilar) lá no alto
    { at: cue("capilar_alivia") - 0.08, a: C(0.75, 0.5, 7.5, 1.4, 3.9, -0.9), b: C(0.66, 0.48, 7, 1.4, 3.9, -0.9) },
    // o gás gelado entra no freezer
    { at: cue("gas_gela") - 0.05, a: C(0.3, 0.62, 8.5, 0.3, 3.6, -0.6), b: C(0.2, 0.6, 8, 0.3, 3.6, -0.6) },
    // evapora no freezer
    { at: cue("gas_evapora") - 0.08, a: C(-0.22, 0.62, 9, 0, 3.4, -0.5), b: C(-0.12, 0.6, 8.4, 0, 3.4, -0.5) },
    // e puxa o calor da comida
    { at: cue("calor_sai_comida") - 0.05, a: C(0.14, 0.52, 7, 0, 1.6, 0), b: C(0.05, 0.5, 7, 0, 1.6, 0) },
    // o erro: a parede encosta (de lado, a parede à direita)
    { at: cue("parede_bloqueia") - 0.08, a: C(-0.26, 0.42, 7, 1.0, 1.2, 0), b: C(-0.18, 0.4, 7, 1.0, 1.2, 0) },
    // a roupa cobre a grade
    { at: cue("roupa_cobre") - 0.05, a: C(0.85, 0.5, 11, 1.5, 2.4, 0), b: C(0.75, 0.48, 10, 1.5, 2.4, 0) },
    // o motor sofre
    { at: cue("motor_sofre") - 0.08, a: C(0.2, 0.42, 7, 0.7, 1.3, 0.3), b: C(0.12, 0.4, 8.4, 0.7, 1.3, 0.3) },
    // fim: plano aberto, geladeira no meio-baixo (as cartelas ficam em cima)
    { at: fp - 0.05, a: C(-0.22, 0.4, 7, 0.9, 1.2, 0), b: C(-0.16, 0.4, 7, 0.9, 1.2, 0), dur: 3.2 },
    { at: cue("folga_15") - 0.05, a: C(-0.12, 0.44, 7, 1.4, 1.2, 0), b: C(-0.06, 0.44, 7, 1.4, 1.2, 0) },
    { at: cue("end") - 0.05, a: C(-0.08, 0.4, 7, 0.8, 1.2, 0), b: C(-0.42, 0.4, 7, 0.8, 1.2, 0), dur: 5 },
  ];
  return list.filter((s) => s.at < 900).sort((x, y) => x.at - y.at);
}

export const impactos = (cue: Cue) => [cue("hook_geladeira"), cue("corte"), cue("compressor_aperta"), cue("parede_bloqueia"), cue("roupa_cobre"), cue("motor_sofre"), cue("folga_15")];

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
    cm.position.set(x, Math.max(FLOOR + 0.4, y), z);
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
const tinta = (cor: string, rough = 0.5) => ({ color: cor, roughness: rough, metalness: 0.15 });

function shadowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  grd.addColorStop(0, "rgba(0,0,0,0.6)");
  grd.addColorStop(0.6, "rgba(0,0,0,0.22)");
  grd.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}
// piso de cerâmica da cozinha
function pisoTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  const r = rng(9);
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 4; j++) {
      const l = 52 + r() * 8;
      g.fillStyle = `rgb(${l + 18},${l + 10},${l})`;
      g.fillRect(i * 128, j * 128, 128, 128);
    }
  g.strokeStyle = "rgba(20,16,12,0.8)";
  g.lineWidth = 4;
  for (let i = 0; i <= 4; i++) {
    g.beginPath(); g.moveTo(i * 128, 0); g.lineTo(i * 128, 512); g.stroke();
    g.beginPath(); g.moveTo(0, i * 128); g.lineTo(512, i * 128); g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(10, 10);
  return t;
}
// azulejo da parede, com o topo sumindo no escuro (nada pesado no terço de cima)
function paredeTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 1024;
  const g = c.getContext("2d")!;
  g.fillStyle = "#cfc6b6";
  g.fillRect(0, 0, 512, 1024);
  g.strokeStyle = "rgba(120,108,92,0.9)";
  g.lineWidth = 5;
  for (let i = 0; i <= 512; i += 85) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 1024); g.stroke(); }
  for (let j = 0; j <= 1024; j += 85) { g.beginPath(); g.moveTo(0, j); g.lineTo(512, j); g.stroke(); }
  const fade = g.createLinearGradient(0, 0, 0, 1024);
  fade.addColorStop(0, "rgba(0,0,0,1)");
  fade.addColorStop(0.22, "rgba(0,0,0,0)");
  g.globalCompositeOperation = "destination-out";
  g.fillStyle = fade;
  g.fillRect(0, 0, 512, 1024);
  return new THREE.CanvasTexture(c);
}
// toalha listrada
function toalhaTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  g.fillStyle = "#3f6f9e";
  g.fillRect(0, 0, 256, 256);
  g.fillStyle = "#e9e2d2";
  for (let y = 20; y < 256; y += 64) g.fillRect(0, y, 256, 14);
  return new THREE.CanvasTexture(c);
}

// cor do gás em cada ponto do circuito
const QUENTE = new THREE.Color("#ff4a1c");
const MORNO = new THREE.Color("#ffb35c");
const NEUTRO = new THREE.Color("#d9dde2");
const FRIO = new THREE.Color("#4fb4ff");
const FRIO2 = new THREE.Color("#a9dcff");
function corGas(sec: number, u: number, e: ReturnType<typeof estado>, out: THREE.Color) {
  if (sec === 0) return out.copy(NEUTRO).lerp(QUENTE, e.quente);
  if (sec === 1) return out.copy(NEUTRO).lerp(QUENTE.clone().lerp(MORNO, u).lerp(NEUTRO, Math.max(0, u - 0.6) * 1.6 * e.calorGrade), e.quente);
  if (sec === 2) return out.copy(NEUTRO).lerp(FRIO, u * e.gelado);
  if (sec === 3) return out.copy(NEUTRO).lerp(FRIO.clone().lerp(FRIO2, u), e.gelado);
  return out.copy(NEUTRO).lerp(FRIO2, e.gelado * (1 - u * 0.7));
}

// ---------- cena ----------
export const Geladeira3D: React.FC<{ cues: Record<string, number>; modo?: string }> = ({ cues }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const cue: Cue = (k) => cues[k] ?? 999;
  const e = estado(t, cue);

  // ---- corte: a lateral da frente some (gabinete, porta, prateleiras e a cúpula do compressor) ----
  const cut = e.g ? 1 : ramp(t, cue("corte"), 1.2);
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, -1), 3), []);
  plane.constant = mix(3, 0.0, cut);
  const clip = useMemo(() => [plane], [plane]);

  // ---- brilhos ----
  const ouro = new THREE.Color("#F1C46B");
  const verm = new THREE.Color("#E8573F");
  const azul = new THREE.Color("#5fbaff");
  const bComp = Math.max(pulso(t, cue("compressor_aperta"), 0.2, 1.6, 0.5), e.g ? 0.4 : 0);
  const bGrade = Math.max(pulso(t, cue("grade_acende"), 0.25, 2.2, 0.6), e.g ? 0.3 : 0);
  const bCap = pulso(t, cue("capilar_alivia"), 0.2, 2.4, 0.6);
  const bEvap = Math.max(pulso(t, cue("gas_evapora"), 0.25, 2.2, 0.6), 0.35 * e.gelado);
  const comidaQuente = e.g ? 0.8 : Math.max(pulso(t, cue("corte") + 1.0, 0.4, 3.2, 0.6), pulso(t, cue("calor_sai_comida") - 0.3, 0.3, 0.8, 1.6));
  const comidaFria = e.g ? 0.2 : ramp(t, cue("calor_sai_comida") + 0.6, 1.8);
  const bRegua = ramp(t, cue("folga_15") + 0.55, 0.5);
  const tremor = e.sofre * 0.06;
  const shake = new THREE.Vector3(Math.sin(t * 19) * tremor, Math.abs(Math.sin(t * 15)) * tremor * 0.6, Math.cos(t * 17) * tremor);

  const tr = useMemo(() => circuito(), []);
  const amo = useMemo(() => amostrador(tr), [tr]);
  const tubos = useMemo(() => tr.map((s) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(s.pts, false, "catmullrom", 0.2), Math.max(60, s.pts.length * 3), s.raio, 10, false)), [tr]);
  const tex = useMemo(() => ({ shadow: shadowTexture(), piso: pisoTexture(), parede: paredeTexture(), toalha: toalhaTexture() }), []);
  const fase = faseGas(t, cue);

  // ---- partículas ----
  const NGAS = 120;
  const calorG = useMemo(() => {
    const r = rng(31);
    return Array.from({ length: 70 }, () => ({ y: GRID_Y0 + r() * (GRID_Y1 - GRID_Y0), z: (r() - 0.5) * 2.0, ph: r(), v: 0.35 + r() * 0.3, s: 0.05 + r() * 0.06 }));
  }, []);
  const calorC = useMemo(() => {
    const r = rng(53);
    return Array.from({ length: 48 }, (_, i) => ({ f: i % 4, ph: r(), off: v((r() - 0.5) * 0.3, r() * 0.25, (r() - 0.5) * 0.3), s: 0.035 + r() * 0.03 }));
  }, []);
  const poeira = useMemo(() => {
    const r = rng(7);
    return Array.from({ length: 70 }, () => ({ p: [r() * 12 - 6, r() * 7 - 1.8, r() * 6 - 3], v: [(r() - 0.5) * 0.06, 0.03 + r() * 0.05, (r() - 0.5) * 0.05], s: 0.01 + r() * 0.014, ph: r() * 6 }));
  }, []);
  const faiscas = useMemo(() => {
    const r = rng(19);
    return Array.from({ length: 30 }, () => ({ a: r() * Math.PI * 2, v: 0.5 + r() * 0.8, ph: r(), s: 0.015 + r() * 0.015 }));
  }, []);

  // comidas nas prateleiras
  const comidas: { p: V3; tipo: "panela" | "bolo" | "garrafa" | "frutas" }[] = [
    { p: v(-0.45, 0.45, 0.25), tipo: "panela" },
    { p: v(0.35, 1.65, 0.1), tipo: "bolo" },
    { p: v(-0.75, 1.65, -0.35), tipo: "garrafa" },
    { p: v(0.2, -0.55, 0.15), tipo: "frutas" },
  ];
  const emComida = verm.clone().lerp(new THREE.Color("#ff8a3a"), 0.4).multiplyScalar(0.9 * comidaQuente * (1 - comidaFria * 0.8)).add(azul.clone().multiplyScalar(0.35 * comidaFria));

  const cam = camera(t, cue);
  const baixoPx = 300;
  // pontos mais altos (topo do gabinete, capilar, parede e toalha): a câmera inclina ou afasta se algum entrar no terço de cima
  const altos: THREE.Vector3[] = [];
  for (let x = XF - 0.2; x <= XC + 0.2; x += 0.3) for (let z = -ZW; z <= ZW + 0.01; z += 0.325) altos.push(v(x, Y1 + 0.05, z));
  if (e.wallX < 20) for (const z of [-2.6, -1.3, 0, 1.3, 2.6]) altos.push(v(e.wallX, 4.0, z));
  if (e.toalha > 0.01) altos.push(v(TOALHA_X, 4.15 + (1 - e.toalha) * 1.2, 0));
  const foco = [v(cam.tx, cam.ty, cam.tz)];

  const gasCor = new THREE.Color();
  const brilhoTubo = (i: number) => {
    if (i === 0) return QUENTE.clone().multiplyScalar(0.55 * e.quente + 0.5 * bComp);
    if (i === 1) return ouro.clone().multiplyScalar(0.55 * bGrade).add(QUENTE.clone().multiplyScalar(0.25 * e.quente));
    if (i === 2) return ouro.clone().multiplyScalar(0.9 * bCap).add(FRIO.clone().multiplyScalar(0.2 * e.gelado));
    if (i === 3) return FRIO.clone().multiplyScalar(0.55 * bEvap);
    return FRIO2.clone().multiplyScalar(0.2 * e.gelado);
  };
  const corTubo = ["#8a3b2a", "#1d1d1f", "#b07a3a", "#9aa6b2", "#6f7c88"];

  const pistao = Math.sin(t * (14 + 22 * e.sofre)) * 0.09 * Math.max(0.3, Math.min(1, velGas(t, cue) * 9));
  const ondaCalor = e.calorGrade;
  const corPistao = new THREE.Color().copy(NEUTRO).lerp(QUENTE, e.quente);

  return (
    <>
      <CameraRig cam={cam} baixo={baixoPx} altos={altos} foco={foco} />
      <color attach="background" args={["#1d1b19"]} />
      <hemisphereLight args={["#f4efe6", "#2a2622", 0.85]} />
      <directionalLight position={[5, 9, 8]} intensity={1.6} color="#fff1dc" />
      <directionalLight position={[-7, 5, 6]} intensity={0.6} color="#c9d6e6" />
      <directionalLight position={[6, 6, -6]} intensity={0.9} color="#dfe6ee" />
      {/* luz fria de dentro (aparece com o corte) e a luz quente do calor nas costas */}
      <pointLight position={[-0.2, 2.0, 0.6]} intensity={1.6 * cut} distance={5} decay={2} color="#dff1ff" />
      <pointLight position={[0, 3.6, -0.2]} intensity={2.2 * bEvap * cut} distance={3} decay={2} color="#7cc6ff" />
      <pointLight position={[XC + 0.4, 1.6, 0.4]} intensity={(1.6 * ondaCalor + 2.2 * e.bloqueio) * (e.g ? 0.7 : 1)} distance={4} decay={2} color="#ff7a3a" />
      <pointLight position={[COMP.x + 0.3, COMP.y + 0.6, 0.8]} intensity={2.4 * bComp + 3 * e.sofre} distance={2.6} decay={2} color={e.sofre > 0.2 ? "#ff4a2a" : "#ffc66b"} />

      {/* piso e sombra */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, FLOOR, 0]}>
        <circleGeometry args={[24, 64]} />
        <meshStandardMaterial map={tex.piso} roughness={0.6} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.1, FLOOR + 0.01, 0]}>
        <planeGeometry args={[5.5, 4.5]} />
        <meshBasicMaterial map={tex.shadow} transparent opacity={0.85} depthWrite={false} />
      </mesh>

      {/* ---- gabinete (casca em corte) ---- */}
      <mesh position={[(XF + XB) / 2, (Y0 + Y1) / 2, 0]}>
        <boxGeometry args={[XB - XF, Y1 - Y0, 2 * ZW]} />
        <meshStandardMaterial {...metal("#e7eaee", 0.32, 0.35)} clippingPlanes={clip} side={THREE.FrontSide} />
      </mesh>
      {/* interior (revestimento claro) */}
      <mesh position={[-0.11, 1.7, 0]}>
        <boxGeometry args={[2.22, 5.1, 2.24]} />
        <meshStandardMaterial color="#dfe8ef" roughness={0.7} clippingPlanes={clip} side={THREE.BackSide} />
      </mesh>
      {/* borda amarela do isolamento na linha do corte */}
      {cut > 0.5 && (
        <>
          <mesh position={[(XF + XB) / 2, Y1 - 0.075, 0]}>
            <boxGeometry args={[XB - XF - 0.02, 0.15, 0.02]} />
            <meshStandardMaterial color="#e8c35a" roughness={0.9} />
          </mesh>
          <mesh position={[XB - 0.1, 1.7, 0]}>
            <boxGeometry args={[0.2, 5.1, 0.02]} />
            <meshStandardMaterial color="#e8c35a" roughness={0.9} />
          </mesh>
          <mesh position={[(XF + XB) / 2, Y0 + 0.075, 0]}>
            <boxGeometry args={[XB - XF - 0.02, 0.15, 0.02]} />
            <meshStandardMaterial color="#e8c35a" roughness={0.9} />
          </mesh>
          <mesh position={[(XF + XB) / 2, DIV, 0]}>
            <boxGeometry args={[XB - XF - 0.3, 0.14, 0.02]} />
            <meshStandardMaterial color="#e8c35a" roughness={0.9} />
          </mesh>
        </>
      )}
      {/* divisória do freezer e prateleiras de vidro */}
      <mesh position={[-0.11, DIV, 0]}>
        <boxGeometry args={[2.2, 0.12, 2.22]} />
        <meshStandardMaterial color="#cfd9e2" roughness={0.6} clippingPlanes={clip} />
      </mesh>
      {[0.45 - 0.08, 1.65 - 0.08].map((y) => (
        <mesh key={`pr${y}`} position={[-0.11, y, 0]}>
          <boxGeometry args={[2.18, 0.04, 2.2]} />
          <meshStandardMaterial color="#cfe6f3" roughness={0.15} metalness={0.1} transparent opacity={0.55} clippingPlanes={clip} />
        </mesh>
      ))}
      {/* gaveta de baixo */}
      <mesh position={[-0.2, -0.55, 0]}>
        <boxGeometry args={[1.9, 0.55, 2.1]} />
        <meshStandardMaterial color="#cfe6f3" roughness={0.2} transparent opacity={0.35} clippingPlanes={clip} side={THREE.DoubleSide} />
      </mesh>
      {/* porta (frente) com puxador */}
      <mesh position={[XF - 0.1, (Y0 + 0.05 + Y1) / 2, 0]}>
        <boxGeometry args={[0.2, Y1 - Y0 - 0.05, 2 * ZW]} />
        <meshStandardMaterial {...metal("#edf0f3", 0.28, 0.35)} clippingPlanes={clip} />
      </mesh>
      <mesh position={[XF - 0.1, DIV + 0.04, 0]}>
        <boxGeometry args={[0.22, 0.05, 2 * ZW + 0.01]} />
        <meshStandardMaterial color="#9aa3ab" roughness={0.5} clippingPlanes={clip} />
      </mesh>
      <mesh position={[XF - 0.28, 2.0, -0.95]}>
        <boxGeometry args={[0.08, 1.4, 0.1]} />
        <meshStandardMaterial {...metal("#b9bfc6", 0.25, 0.85)} />
      </mesh>
      {/* base (rodapé) e pés */}
      <mesh position={[(XF + 0.25) / 2, -1.52, 0]}>
        <boxGeometry args={[0.25 - XF, 1.0, 2 * ZW]} />
        <meshStandardMaterial color="#3a3d41" roughness={0.6} clippingPlanes={clip} />
      </mesh>
      {[XF + 0.15, XB - 0.12].flatMap((x) => [-ZW + 0.15, ZW - 0.15].map((z) => (
        <mesh key={`pe${x}${z}`} position={[x, (FLOOR + Y0) / 2 - 0.1, z]}>
          <cylinderGeometry args={[0.08, 0.1, Y0 - FLOOR - 0.2, 12]} />
          <meshStandardMaterial color="#2b2d30" roughness={0.6} />
        </mesh>
      )))}
      {/* placa que segura o compressor */}
      <mesh position={[COMP.x, -2.0, 0]}>
        <boxGeometry args={[1.0, 0.06, 1.3]} />
        <meshStandardMaterial {...metal("#5b6168", 0.4, 0.7)} />
      </mesh>

      {/* ---- comida (esquenta e depois esfria) ---- */}
      {comidas.map((c, i) => (
        <group key={`c${i}`} position={c.p}>
          {c.tipo === "panela" && (
            <>
              <mesh position={[0, 0.25, 0]}>
                <cylinderGeometry args={[0.42, 0.38, 0.5, 32]} />
                <meshStandardMaterial {...metal("#b8bec4", 0.3, 0.8)} emissive={emComida} />
              </mesh>
              <mesh position={[0, 0.52, 0]}>
                <cylinderGeometry args={[0.44, 0.44, 0.05, 32]} />
                <meshStandardMaterial {...metal("#cfd4d9", 0.25, 0.8)} emissive={emComida} />
              </mesh>
            </>
          )}
          {c.tipo === "bolo" && (
            <>
              <mesh position={[0, 0.2, 0]}>
                <cylinderGeometry args={[0.38, 0.38, 0.4, 32]} />
                <meshStandardMaterial {...tinta("#c98a4b", 0.7)} emissive={emComida} />
              </mesh>
              <mesh position={[0, 0.42, 0]}>
                <cylinderGeometry args={[0.39, 0.39, 0.06, 32]} />
                <meshStandardMaterial {...tinta("#f3e7d3", 0.6)} emissive={emComida} />
              </mesh>
            </>
          )}
          {c.tipo === "garrafa" && (
            <>
              <mesh position={[0, 0.4, 0]}>
                <cylinderGeometry args={[0.16, 0.16, 0.8, 24]} />
                <meshStandardMaterial color="#3d8f5a" roughness={0.15} transparent opacity={0.85} emissive={emComida} />
              </mesh>
              <mesh position={[0, 0.92, 0]}>
                <cylinderGeometry args={[0.06, 0.14, 0.25, 16]} />
                <meshStandardMaterial color="#3d8f5a" roughness={0.15} emissive={emComida} />
              </mesh>
            </>
          )}
          {c.tipo === "frutas" &&
            ([[-0.35, 0, 0.1, "#d9472e"], [0, 0.02, -0.15, "#e9a12a"], [0.32, 0, 0.12, "#7bb547"], [0.05, 0.18, 0.15, "#d9472e"]] as [number, number, number, string][]).map(([x, y, z, cor], j) => (
              <mesh key={`f${j}`} position={[x, y + 0.14, z]}>
                <sphereGeometry args={[0.15, 20, 16]} />
                <meshStandardMaterial {...tinta(cor, 0.5)} emissive={emComida} />
              </mesh>
            ))}
          {/* geada fininha quando esfria */}
          {comidaFria > 0.05 && (
            <mesh position={[0, 0.5, 0]}>
              <sphereGeometry args={[0.55, 16, 12]} />
              <meshBasicMaterial color="#bfe6ff" transparent opacity={0.1 * comidaFria} depthWrite={false} />
            </mesh>
          )}
        </group>
      ))}

      {/* ---- circuito do gás (tubos) ---- */}
      {tubos.map((g, i) => (
        <mesh key={`tb${i}`} geometry={g}>
          <meshStandardMaterial {...metal(corTubo[i], i === 1 ? 0.55 : 0.32, i === 1 ? 0.3 : 0.8)} emissive={brilhoTubo(i)} />
        </mesh>
      ))}
      {/* arames da grade preta */}
      {Array.from({ length: 13 }, (_, i) => (
        <mesh key={`ar${i}`} position={[XC + 0.06, (GRID_Y0 + GRID_Y1) / 2, -1.08 + i * 0.18]}>
          <cylinderGeometry args={[0.014, 0.014, GRID_Y1 - GRID_Y0 + 0.3, 6]} />
          <meshStandardMaterial color="#141416" roughness={0.6} emissive={ouro.clone().multiplyScalar(0.45 * bGrade)} />
        </mesh>
      ))}
      {/* suportes da grade nas costas */}
      {[GRID_Y0 - 0.05, GRID_Y1 + 0.05].map((y) => (
        <mesh key={`sg${y}`} position={[(XB + XC) / 2, y, 0]}>
          <boxGeometry args={[XC - XB, 0.05, 2.2]} />
          <meshStandardMaterial color="#202124" roughness={0.6} />
        </mesh>
      ))}

      {/* ---- gás correndo no circuito ---- */}
      {Array.from({ length: NGAS }, (_, i) => {
        const a = amo.at(i / NGAS + fase);
        corGas(a.sec, a.u, e, gasCor);
        const s = a.sec === 2 ? 0.028 : a.sec === 3 ? 0.06 + 0.035 * e.evapora * Math.sin(a.u * 40 + t * 6) ** 2 : 0.05;
        return (
          <mesh key={`g${i}`} position={a.p}>
            <sphereGeometry args={[s, 8, 8]} />
            <meshBasicMaterial color={gasCor.clone()} transparent opacity={0.95} depthWrite={false} />
          </mesh>
        );
      })}
      {/* pulsos dourados descendo o capilar quando ele alivia a pressão */}
      {bCap > 0.01 &&
        Array.from({ length: 6 }, (_, i) => {
          const k = (t * 0.6 + i / 6) % 1;
          const p = tr[2].pts[Math.floor(k * (tr[2].pts.length - 1))];
          return (
            <mesh key={`cp${i}`} position={p}>
              <sphereGeometry args={[0.07, 12, 12]} />
              <meshBasicMaterial color="#ffd27a" transparent opacity={bCap * 0.9} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          );
        })}

      {/* ---- compressor (cúpula em corte, pistão dentro) ---- */}
      <group position={[COMP.x + shake.x, COMP.y + shake.y, COMP.z + shake.z]} scale={1.25}>
        <mesh scale={[1.15, 0.92, 1.0]}>
          <sphereGeometry args={[0.45, 40, 28]} />
          <meshStandardMaterial {...metal("#2a2c30", 0.4, 0.6)} emissive={ouro.clone().multiplyScalar(0.3 * bComp).add(verm.clone().multiplyScalar(0.8 * e.sofre))} clippingPlanes={clip} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0, -0.36, 0]}>
          <cylinderGeometry args={[0.5, 0.55, 0.12, 32]} />
          <meshStandardMaterial {...metal("#3a3d42", 0.4, 0.6)} />
        </mesh>
        {/* cilindro e pistão (aperta o gás) */}
        <mesh position={[0, 0.1, 0]}>
          <cylinderGeometry args={[0.17, 0.17, 0.42, 24, 1, true]} />
          <meshStandardMaterial {...metal("#9aa2ab", 0.3, 0.8)} side={THREE.DoubleSide} emissive={ouro.clone().multiplyScalar(0.4 * bComp)} />
        </mesh>
        <mesh position={[0, 0.02 + pistao, 0]}>
          <cylinderGeometry args={[0.155, 0.155, 0.12, 24]} />
          <meshStandardMaterial {...metal("#e3e6ea", 0.2, 0.9)} emissive={ouro.clone().multiplyScalar(0.8 * bComp)} />
        </mesh>
        <mesh position={[0, 0.27, 0]}>
          <cylinderGeometry args={[0.15, 0.15, 0.1, 24]} />
          <meshBasicMaterial color={corPistao} transparent opacity={0.6 + 0.4 * Math.max(0, -pistao * 10)} />
        </mesh>
        {/* biela e motor elétrico embaixo */}
        <mesh position={[0, -0.12 + pistao / 2, 0]} rotation={[0, 0, Math.sin(t * 14) * 0.25]}>
          <boxGeometry args={[0.05, 0.25, 0.05]} />
          <meshStandardMaterial {...metal("#c7ccd2", 0.3, 0.85)} />
        </mesh>
        <mesh position={[0, -0.22, 0]} rotation={[Math.PI / 2, 0, t * 14]}>
          <cylinderGeometry args={[0.24, 0.24, 0.16, 20]} />
          <meshStandardMaterial {...metal("#b87333", 0.35, 0.8)} emissive={verm.clone().multiplyScalar(0.9 * e.sofre)} />
        </mesh>
      </group>
      {/* faíscas de esforço no motor */}
      {e.sofre > 0.05 &&
        faiscas.map((f, i) => {
          const k = (t * 1.8 + f.ph) % 1;
          return (
            <mesh key={`fs${i}`} position={[COMP.x + Math.cos(f.a) * (0.5 + k * f.v), COMP.y + 0.1 + k * 0.6, Math.sin(f.a) * (0.5 + k * f.v)]}>
              <sphereGeometry args={[f.s, 6, 6]} />
              <meshBasicMaterial color={k < 0.3 ? "#fff1c2" : "#ff5a2a"} transparent opacity={e.sofre * (1 - k)} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          );
        })}

      {/* ---- ondas de calor saindo da grade (presas quando a parede encosta ou a toalha cobre) ---- */}
      {ondaCalor > 0.01 &&
        calorG.map((c, i) => {
          const k = (t * c.v + c.ph) % 1;
          const coberto = e.toalha > 0.5 && c.y > 1.9 && Math.abs(c.z) < 0.95;
          const livre = 1 - e.bloqueio * (coberto ? 1 : 0.85);
          const limite = Math.min(e.wallX - 0.12, 8);
          const x = Math.min(XC + 0.1 + k * 2.6 * livre + (1 - livre) * 0.12 * Math.sin(t * 3 + i), limite);
          const y = c.y + k * (1.3 * livre + 0.35) + (1 - livre) * 0.15 * Math.sin(t * 2 + i * 1.7);
          const preso = 1 - livre;
          const op = ondaCalor * (preso > 0.5 ? 0.55 : (1 - k) * 0.7);
          return (
            <mesh key={`h${i}`} position={[x, Math.min(y, Y1 - 0.1), c.z]}>
              <sphereGeometry args={[c.s * (1 + k * 1.5 * livre + preso * 0.6), 10, 8]} />
              <meshBasicMaterial color={preso > 0.5 ? "#ff3d1c" : k < 0.4 ? "#ffb05a" : "#ff7038"} transparent opacity={op} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          );
        })}
      {/* névoa vermelha do calor preso atrás */}
      {e.bloqueio > 0.01 && (
        <mesh position={[(XC + Math.min(e.wallX, 3)) / 2, 1.6, 0]}>
          <boxGeometry args={[Math.max(0.1, Math.min(e.wallX, 3) - XC), 4.8, 2.4]} />
          <meshBasicMaterial color="#ff4a20" transparent opacity={0.22 * e.bloqueio * ondaCalor} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      )}

      {/* ---- calor da comida indo para o evaporador ---- */}
      {e.calorComida > 0.01 &&
        calorC.map((c, i) => {
          const k = (t * 0.45 + c.ph) % 1;
          const de = comidas[c.f].p.clone().add(c.off).add(v(0, 0.5, 0));
          const para = v(mix(0.6, -0.7, c.ph), 3.4 + c.off.y, -0.95);
          const p = de.lerp(para, easeOut(k));
          const cor = new THREE.Color("#ff8a3a").lerp(FRIO, k);
          return (
            <mesh key={`cc${i}`} position={p}>
              <sphereGeometry args={[c.s, 8, 8]} />
              <meshBasicMaterial color={cor} transparent opacity={e.calorComida * (1 - comidaFria * 0.6) * Math.sin(k * Math.PI)} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          );
        })}
      {/* ar frio do freezer */}
      {e.gelado * cut > 0.05 && (
        <mesh position={[-0.11, 3.55, -0.2]}>
          <boxGeometry args={[2.1, 1.35, 1.7]} />
          <meshBasicMaterial color="#7cc6ff" transparent opacity={0.07 * e.gelado * cut + 0.08 * bEvap} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      )}

      {/* ---- a parede da cozinha (vem no erro e volta para 15 cm) ---- */}
      {e.wallX < 20 && (
        <mesh position={[e.wallX + 0.12, (FLOOR + 4.8) / 2, 0]} rotation={[0, -Math.PI / 2, 0]}>
          <planeGeometry args={[6.4, 4.8 - FLOOR]} />
          <meshStandardMaterial map={tex.parede} transparent roughness={0.7} side={THREE.FrontSide} emissive={verm} emissiveIntensity={0.25 * pulso(t, cue("parede_bloqueia"), 0.15, 0.6, 0.4)} />
        </mesh>
      )}
      {/* ---- toalha pendurada na grade ---- */}
      {e.toalha > 0.01 && (
        <group position={[TOALHA_X, 3.0 + (1 - e.toalha) * 1.2, 0]} rotation={[Math.sin(t * 2.2) * 0.04 * (1 - e.toalha * 0.5), 0, 0]}>
          <mesh rotation={[0, Math.PI / 2, 0]}>
            <planeGeometry args={[1.9, 2.1, 1, 1]} />
            <meshStandardMaterial map={tex.toalha} roughness={0.9} side={THREE.DoubleSide} emissive={verm} emissiveIntensity={0.3 * pulso(t, cue("roupa_cobre"), 0.15, 0.7, 0.4)} />
          </mesh>
          <mesh position={[-0.06, 1.06, 0]} rotation={[0, Math.PI / 2, 0]}>
            <boxGeometry args={[1.9, 0.06, 0.14]} />
            <meshStandardMaterial map={tex.toalha} roughness={0.9} />
          </mesh>
        </group>
      )}
      {/* ---- régua dourada dos 15 cm ---- */}
      {bRegua > 0.01 &&
        [0.4, 2.6].map((y) => {
          const x0 = XC + 0.06;
          const x1 = e.wallX + 0.1;
          const len = Math.max(0.05, x1 - x0);
          return (
            <group key={`rg${y}`} position={[0, y, 1.35]}>
              <mesh position={[x0 + (len * bRegua) / 2, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
                <cylinderGeometry args={[0.03, 0.03, len * bRegua, 10]} />
                <meshBasicMaterial color="#F1C46B" transparent opacity={bRegua} />
              </mesh>
              {[x0, x1].map((x, j) => (
                <group key={`ex${j}`}>
                  <mesh position={[x, 0, 0]}>
                    <boxGeometry args={[0.03, 0.36, 0.03]} />
                    <meshBasicMaterial color="#F1C46B" transparent opacity={bRegua} />
                  </mesh>
                  <mesh position={[j === 0 ? x + 0.09 : x - 0.09, 0, 0]} rotation={[0, 0, j === 0 ? Math.PI / 2 : -Math.PI / 2]}>
                    <coneGeometry args={[0.07, 0.16, 12]} />
                    <meshBasicMaterial color="#F1C46B" transparent opacity={bRegua} />
                  </mesh>
                </group>
              ))}
              <mesh position={[x0 + len / 2, 0, 0]}>
                <sphereGeometry args={[0.12 + 0.03 * Math.sin(t * 6), 16, 12]} />
                <meshBasicMaterial color="#ffd27a" transparent opacity={0.35 * bRegua} blending={THREE.AdditiveBlending} depthWrite={false} />
              </mesh>
            </group>
          );
        })}

      {poeira.map((p, i) => {
        const x = p.p[0] + p.v[0] * t;
        const y = ((p.p[1] + p.v[1] * t + 1.8) % 7) - 1.8;
        const z = p.p[2] + p.v[2] * t + Math.sin(t * 0.7 + p.ph) * 0.05;
        return (
          <mesh key={`p${i}`} position={[x, y, z]}>
            <sphereGeometry args={[p.s, 6, 6]} />
            <meshBasicMaterial color="#f3dcb4" transparent opacity={0.25} depthWrite={false} />
          </mesh>
        );
      })}
    </>
  );
};
