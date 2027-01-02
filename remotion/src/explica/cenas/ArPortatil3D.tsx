// Cena 3D "Seu ar portátil esquenta ar pra esfriar o quarto" (Reels #115, GUT #234). Tudo desenhado em código:
// ar-condicionado portátil de uma mangueira em corte (a metade da frente some), no chão de um quarto, encostado na parede
// de trás, que tem uma janela (à direita) e uma porta (à esquerda). Por dentro: o compressor embaixo, o tubo de cobre
// com o gás correndo, a serpentina fria (evaporador, à esquerda) com a ventoinha do ar frio e a serpentina quente
// (condensador, à direita) com o ventilador que joga o calor pela mangueira até a janela.
// Fase 1: compressor aperta o gás, a serpentina fria puxa o calor do ar do quarto e o ar sai frio; o ventilador joga o
// calor pela mangueira. Fase 2 (o segredo): o ar que sai pela mangueira é ar do próprio quarto; o quarto puxa ar quente
// de fora pelas frestas da porta e da janela; no fim, a janela é vedada, a mangueira fica curta e reta e a porta fecha.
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
// fase integrada quadro a quadro (a velocidade muda sem a partícula saltar)
const integra = (t: number, v: (x: number) => number) => {
  const dt = 1 / 30;
  let p = 0;
  for (let x = 0; x < t; x += dt) p += v(x) * dt;
  return p;
};

// ---------- medidas (unidades do aparelho; o grupo é escalado por S; o corte tira a metade z > 0) ----------
const S = 0.7;
const AX0 = -0.9;
const AX1 = 0.9;
const AY0 = 0.18;
const AY1 = 2.45;
const AZ = 0.62; // meia profundidade do gabinete
const Y_DIV = 1.22; // divisória: embaixo o compressor, em cima as serpentinas
const ZW = -1.55; // parede de trás
const JAN = { x0: 1.25, x1: 2.45, y0: 0.95, y1: 2.05 }; // janela na parede de trás
const PORTA = { x0: -2.55, x1: -1.55, y1: 2.5 }; // porta na parede de trás
const COMP = { x: 0.4, y: 0.62, z: -0.3, r: 0.27, h: 0.62 };
const EVA = { x0: -0.78, x1: -0.12, y0: 1.38, y1: 2.28, z: -0.32 };
const CON = { x0: 0.12, x1: 0.78, y0: 1.38, y1: 2.28, z: -0.42 };
const FAN = { x: 0.45, y: 1.83, z: -0.12, r: 0.27 };
const SOPRO = { x: -0.45, y: 1.83, z: -0.1, r: 0.2 };
const SAIDA = new THREE.Vector3(0.45, AY1 + 0.02, -0.38); // boca da mangueira no aparelho
const BOCA = new THREE.Vector3(1.85, 1.5, ZW); // saída da mangueira na janela
const W = (x: number, y: number, z: number) => new THREE.Vector3(x * S, y * S, z * S);

type Cue = (k: string) => number;
// início das cartelas do fim: cue "parte2" ou, sem ele, o começo da penúltima linha ("Vede a saída...")
export const fimP2 = (cue: Cue) => Math.min(cue("parte2"), cue("janela_vedada") - 0.05);

// títulos: cada um entra no seu cue e fica TITULO_DUR s; com título na tela, a câmera deixa o terço de cima livre
export const TITULO_DUR = 1.9;
export const inicios = (cue: Cue) => [0.12, cue("erro_promessa"), cue("passo_1"), cue("passo_2"), cue("passo_3"), cue("erro_revela"), cue("frestas_puxam")];
export const janelas = (cue: Cue) => {
  const ini = inicios(cue);
  const f = fimP2(cue) - 0.15;
  return ini.map((de, i) => [de, Math.min(ini[i + 1] ?? 999, de + TITULO_DUR, f)] as [number, number]).filter(([de, ate]) => de < 900 && ate > de);
};
const comTitulo = (t: number, cue: Cue) => t >= fimP2(cue) - 0.1 || janelas(cue).some(([de, ate]) => t >= de - 0.08 && t < ate + 0.08);

// ---------- estado no instante t ----------
export function estado(t: number, cue: Cue) {
  const g = t < cue("passo_1") - 0.1; // gancho e promessa: o aparelho já funcionando inteiro
  const f = g ? 0 : t < cue("erro_revela") - 0.1 ? 1 : 2;
  const liga = (at: number, d = 0.6) => (g || f === 2 ? 1 : ramp(t, at, d));
  const gasQuente = liga(cue("compressor_aperta") + 0.2, 0.8);
  const frio = g || f === 2 ? 1 : ramp(t, cue("gas_puxa_calor") - 0.1, 0.8);
  const sopro = g || f === 2 ? 1 : ramp(t, cue("ar_frio_sai") - 0.2, 0.6);
  const exaust = g || f === 2 ? 1 : ramp(t, cue("ar_quente_mangueira") - 0.3, 0.6);
  const quarto = f === 2 ? ramp(t, cue("ar_quarto_sai") - 0.4, 0.7) : 0;
  const infil = f === 2 ? ramp(t, cue("frestas_puxam") - 0.3, 0.7) : 0;
  const veda = f === 2 ? ramp(t, cue("janela_vedada"), 0.9) : 0;
  const reta = f === 2 ? ramp(t, cue("mangueira_reta") - 0.1, 1.1) : 0;
  const portaFecha = f === 2 ? ramp(t, cue("mangueira_reta") + 0.9, 0.8) : 0;
  // destaques
  const bHook = pulso(t, cue("hook_portatil") - 0.1, 0.2, 2.0, 0.5);
  const bProm = pulso(t, cue("erro_promessa") - 0.1, 0.25, 2.6, 0.5);
  const bComp = g ? 0 : Math.max(pulso(t, cue("passo_1") - 0.1, 0.2, 0.6, 0.3), pulso(t, cue("compressor_aperta") - 0.1, 0.2, 2.2, 0.5));
  const bEva = g ? 0 : Math.max(pulso(t, cue("passo_2") - 0.1, 0.2, 1.4, 0.4), pulso(t, cue("gas_puxa_calor") - 0.1, 0.2, 1.0, 0.4));
  const bFrio = g ? 0 : pulso(t, cue("ar_frio_sai") - 0.1, 0.2, 0.9, 0.4);
  const bFan = g ? 0 : pulso(t, cue("passo_3") - 0.1, 0.2, 2.0, 0.4);
  const bHose = g ? 0 : pulso(t, cue("ar_quente_mangueira") - 0.1, 0.2, 1.0, 0.4);
  const bRevela = f === 2 ? pulso(t, cue("erro_revela") - 0.1, 0.2, 5.0, 0.6) : 0;
  const bQuarto = f === 2 ? pulso(t, cue("ar_quarto_sai") - 0.1, 0.2, 3.0, 0.5) : 0;
  const bFrestas = f === 2 ? pulso(t, cue("frestas_puxam") - 0.1, 0.2, 2.2, 0.5) : 0;
  const bVeda = f === 2 ? pulso(t, cue("janela_vedada") - 0.05, 0.25, 2.2, 0.6) : 0;
  const bReta = f === 2 ? pulso(t, cue("mangueira_reta") - 0.1, 0.25, 2.6, 0.6) : 0;
  return { g, f, gasQuente, frio, sopro, exaust, quarto, infil, veda, reta, portaFecha, bHook, bProm, bComp, bEva, bFrio, bFan, bHose, bRevela, bQuarto, bFrestas, bVeda, bReta };
}
// velocidades (voltas ou trechos por segundo)
const vGas = (x: number, cue: Cue) => (x < cue("passo_1") - 0.1 || x >= cue("erro_revela") - 0.1 ? 0.22 : x < cue("compressor_aperta") ? 0.05 : 0.05 + 0.2 * ramp(x, cue("compressor_aperta"), 0.8));
const vFan = (x: number, cue: Cue) => (x < cue("passo_1") - 0.1 || x >= cue("erro_revela") - 0.1 ? 1.6 : x < cue("passo_3") - 0.1 ? 0.25 : 0.25 + 1.5 * ramp(x, cue("passo_3") - 0.1, 0.9));
const vSopro = (x: number, cue: Cue) => (x < cue("passo_1") - 0.1 || x >= cue("erro_revela") - 0.1 ? 1.4 : 0.2 + 1.2 * ramp(x, cue("ar_frio_sai") - 0.3, 0.8));

// ---------- câmera ----------
type Cam = { az: number; el: number; dist: number; tx: number; ty: number; tz: number };
type Shot = { at: number; a: Cam; b: Cam; dur?: number };
const C = (az: number, el: number, dist: number, tx: number, ty: number, tz: number): Cam => ({ az, el: el + 0.16, dist: dist * 2.0, tx: tx * S, ty: ty * S, tz: tz * S });

function shots(cue: Cue): Shot[] {
  const fp = fimP2(cue);
  const list: Shot[] = [
    // gancho: já em corte, o aparelho ligado, o ar frio saindo e o calor indo pela mangueira
    { at: 0, a: C(0.3, 0.12, 5.0, 0.4, 1.3, -0.4), b: C(0.18, 0.12, 4.7, 0.4, 1.3, -0.4) },
    { at: cue("erro_promessa") - 0.08, a: C(-0.3, 0.16, 5.2, 0.6, 1.3, -0.5), b: C(-0.2, 0.15, 4.9, 0.6, 1.3, -0.5) },
    // compressor
    { at: cue("passo_1") - 0.08, a: C(0.35, 0.1, 4.4, 0.3, 0.9, -0.3), b: C(0.26, 0.1, 4.2, 0.3, 0.9, -0.3) },
    // serpentina fria e o ar frio
    { at: cue("passo_2") - 0.08, a: C(-0.35, 0.12, 4.4, -0.4, 1.4, -0.3), b: C(-0.26, 0.12, 4.2, -0.4, 1.4, -0.3) },
    // ventilador e mangueira
    { at: cue("passo_3") - 0.08, a: C(0.4, 0.14, 4.8, 0.8, 1.5, -0.5), b: C(0.3, 0.14, 4.5, 0.8, 1.5, -0.5) },
    // o segredo: o ar do quarto sai pela mangueira
    { at: cue("erro_revela") - 0.08, a: C(0.3, 0.16, 5.4, 0.7, 1.3, -0.6), b: C(0.2, 0.16, 5.1, 0.7, 1.3, -0.6) },
    // as frestas
    { at: cue("frestas_puxam") - 0.08, a: C(-0.25, 0.14, 6.0, 0.0, 1.2, -0.8), b: C(-0.16, 0.14, 5.7, 0.0, 1.2, -0.8) },
    // fim (cartelas em cima): o quarto inteiro, a janela vedada, a mangueira reta e a porta fechando
    { at: fp - 0.05, a: C(0.3, 0.16, 6.6, 0.3, 1.2, -0.8), b: C(0.2, 0.15, 6.2, 0.3, 1.2, -0.8) },
    { at: cue("mangueira_reta") - 0.05, a: C(-0.2, 0.16, 6.4, 0.2, 1.2, -0.8), b: C(-0.12, 0.16, 6.1, 0.2, 1.2, -0.8) },
    { at: cue("end") - 0.05, a: C(0.4, 0.18, 7.0, 0.2, 1.2, -0.8), b: C(0.0, 0.18, 7.0, 0.2, 1.2, -0.8), dur: 5 },
  ];
  // com título: alvo mais alto e mais longe (o quarto ocupa do meio da tela para baixo)
  const alto = (c: Cam): Cam => ({ ...c, el: Math.min(c.el, 0.26), ty: Math.max(c.ty + 0.15, 0.95), dist: Math.max(c.dist, 6.8) });
  return list.filter((s) => s.at < 900).map((s) => ({ ...s, a: alto(s.a), b: alto(s.b) })).sort((x, y) => x.at - y.at);
}

// closes: valem quando não há título na tela
function perto(cue: Cue): Shot[] {
  const list: Shot[] = [
    { at: 0, a: C(0.3, 0.12, 4.0, 0.5, 1.5, -0.4), b: C(0.2, 0.12, 3.8, 0.5, 1.5, -0.4) },
    // a janela com a mangueira (onde mora o detalhe)
    { at: cue("erro_promessa") + 0.5, a: C(0.2, 0.08, 3.4, 1.6, 1.5, -1.0), b: C(0.13, 0.08, 3.2, 1.6, 1.5, -1.0) },
    // o compressor apertando o gás
    { at: cue("passo_1") + 1.0, a: C(0.35, 0.04, 2.8, 0.4, 0.7, -0.3), b: C(0.27, 0.04, 2.6, 0.4, 0.7, -0.3) },
    // o gás correndo pelo tubo até as serpentinas
    { at: cue("compressor_aperta") + 1.6, a: C(0.3, 0.1, 3.4, 0.2, 1.4, -0.3), b: C(0.22, 0.1, 3.2, 0.2, 1.4, -0.3) },
    // a serpentina fria e o ar saindo frio
    { at: cue("passo_2") + 1.0, a: C(-0.35, 0.06, 2.9, -0.5, 1.8, -0.3), b: C(-0.27, 0.06, 2.7, -0.5, 1.8, -0.3) },
    { at: cue("ar_frio_sai") + 0.3, a: C(-0.45, 0.08, 3.4, -1.0, 1.8, -0.2), b: C(-0.36, 0.08, 3.2, -1.0, 1.8, -0.2) },
    // o ventilador e o calor na mangueira
    { at: cue("passo_3") + 1.0, a: C(0.35, 0.06, 2.9, 0.45, 1.8, -0.3), b: C(0.27, 0.06, 2.7, 0.45, 1.8, -0.3) },
    { at: cue("ar_quente_mangueira") + 0.3, a: C(0.3, 0.12, 3.8, 1.1, 1.9, -0.9), b: C(0.22, 0.12, 3.6, 1.1, 1.9, -0.9) },
    // o segredo: o ar do quarto entra pela lateral e sai pela mangueira
    { at: cue("erro_revela") + 1.0, a: C(0.4, 0.1, 3.8, 0.9, 1.8, -0.5), b: C(0.31, 0.1, 3.6, 0.9, 1.8, -0.5) },
    { at: cue("ar_quarto_sai") + 0.3, a: C(0.2, 0.12, 4.2, 1.3, 1.6, -1.0), b: C(0.13, 0.12, 4.0, 1.3, 1.6, -1.0) },
    // as frestas da porta
    { at: cue("frestas_puxam") + 1.0, a: C(-0.3, 0.06, 3.6, -1.8, 0.6, -1.2), b: C(-0.22, 0.06, 3.4, -1.8, 0.6, -1.2) },
  ];
  const longe = (c: Cam): Cam => ({ ...c, dist: c.dist * 0.9 });
  return list.filter((s) => s.at < 900).map((s, i) => (i <= 0 ? s : { ...s, a: longe(s.a), b: longe(s.b) })).sort((x, y) => x.at - y.at);
}

export const impactos = (cue: Cue) => [cue("compressor_aperta"), cue("ar_frio_sai"), cue("erro_revela"), cue("frestas_puxam"), cue("janela_vedada")];

function escolhe(L: Shot[], t: number): { c: Cam; t0: number } {
  let i = 0;
  for (let k = 0; k < L.length; k++) if (t >= L[k].at) i = k;
  const s = L[i];
  const next = L[i + 1]?.at ?? s.at + 6;
  const span = Math.max(0.1, next - s.at);
  // câmera contínua na tomada inteira (GUT #328)
  const t0 = s.at;
  const k = easeOut((t - t0) / (s.dur ?? span + 0.6));
  const c: Cam = { az: mix(s.a.az, s.b.az, k), el: mix(s.a.el, s.b.el, k), dist: mix(s.a.dist, s.b.dist, k), tx: mix(s.a.tx, s.b.tx, k), ty: mix(s.a.ty, s.b.ty, k), tz: mix(s.a.tz, s.b.tz, k) };
  return { c, t0 };
}

function camera(t: number, cue: Cue): { cam: Cam; livre: boolean } {
  const livre = comTitulo(t, cue);
  // troca de modo (título entra ou sai) = corte seco
  let tm = 0;
  for (const [de, ate] of janelas(cue)) for (const x of [de - 0.08, ate + 0.08]) if (x <= t) tm = Math.max(tm, x);
  const r = escolhe(livre ? shots(cue) : perto(cue), t);
  const c = r.c;
  const t0 = Math.max(r.t0, tm);
  const punch = 1 - easeOut((t - t0) / 0.5);
  c.dist *= 1 + 0.035 * punch;
  for (const at of impactos(cue)) {
    const d = t - at;
    if (d >= 0 && d < 0.45) {
      const amp = (1 - d / 0.45) * 0.03;
      c.az += Math.sin(d * 9) * amp; // empurrão único e amortecido
      c.el += Math.sin(d * 7) * amp * 0.5;
    }
  }
  c.az += Math.sin(t * 0.4) * 0.02;
  return { cam: c, livre };
}

// terço de cima livre (padrão do PTK, 13/12): se alguma peça alta subir acima de LIVRE px, a câmera sobe o alvo ou afasta
const LIVRE = 790;
const FOCO_MAX = 1370;
const CameraRig: React.FC<{ cam: Cam; baixo: number; altos: THREE.Vector3[]; foco: THREE.Vector3[]; ativo: boolean }> = ({ cam, baixo, altos, foco, ativo }) => {
  const { camera: cm, size } = useThree();
  const pc = cm as THREE.PerspectiveCamera;
  if (ativo && baixo > 0.5) pc.setViewOffset(size.width, size.height, 0, -baixo * (size.height / 1920), size.width, size.height);
  else pc.clearViewOffset();
  const w = new THREE.Vector3();
  let dist = cam.dist;
  let sobe = 0;
  for (let it = 0; it < (ativo ? 1200 : 1); it++) {
    const x = cam.tx + Math.sin(cam.az) * Math.cos(cam.el) * dist;
    const z = cam.tz + Math.cos(cam.az) * Math.cos(cam.el) * dist;
    const y = cam.ty + Math.sin(cam.el) * dist;
    cm.position.set(x, y, z);
    cm.lookAt(cam.tx, cam.ty + sobe, cam.tz);
    cm.updateProjectionMatrix();
    cm.updateMatrixWorld(true);
    let pior = 1920;
    for (const p of altos) {
      w.copy(p).project(cm);
      if (w.z > 1 || Math.abs(w.x) > 1.05) continue;
      const py = (1 - (w.y + 1) / 2) * 1920;
      if (py < 0) continue;
      pior = Math.min(pior, py);
    }
    let fundo = 0;
    for (const p of foco) {
      w.copy(p).project(cm);
      if (w.z > 1 || Math.abs(w.x) > 1.05) continue;
      fundo = Math.max(fundo, (1 - (w.y + 1) / 2) * 1920);
    }
    if (!ativo) break;
    const alto = pior < LIVRE;
    const baixo2 = fundo > FOCO_MAX;
    if (!alto && !baixo2) break;
    if (alto && (baixo2 || fundo > FOCO_MAX - 40)) dist *= 1.008;
    else if (alto) sobe += 0.002 * dist;
    else sobe -= 0.002 * dist;
  }
  return null;
};

// ---------- texturas ----------
function pisoTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  const r = rng(43);
  g.fillStyle = "#7d5d42";
  g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 8; i++) {
    g.fillStyle = `rgba(${40 + r() * 30},${28 + r() * 18},${18 + r() * 10},0.25)`;
    g.fillRect(0, i * 64, 512, 2);
  }
  for (let k = 0; k < 70; k++) {
    const y = r() * 512;
    g.strokeStyle = `rgba(${60 + r() * 40},${40 + r() * 25},${24 + r() * 16},${0.15 + r() * 0.2})`;
    g.lineWidth = 1 + r() * 2;
    g.beginPath();
    g.moveTo(0, y);
    g.bezierCurveTo(170, y + (r() - 0.5) * 14, 340, y + (r() - 0.5) * 14, 512, y + (r() - 0.5) * 8);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
function paredeTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const r = rng(17);
  g.fillStyle = "#cdbfae";
  g.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 900; k++) {
    const v = 180 + r() * 40;
    g.fillStyle = `rgba(${v},${v - 12},${v - 26},0.18)`;
    g.fillRect(r() * 256, r() * 256, 2, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const OURO = new THREE.Color("#F1C46B");
const VERM = new THREE.Color("#E8573F");
const AZUL = new THREE.Color("#7cc4ff");
const LARANJA = new THREE.Color("#ff7a2e");
const COBRE = new THREE.Color("#b87333");

// serpentina: tubo em zigue-zague (vai e volta na horizontal, subindo)
function serpentina(x0: number, x1: number, y0: number, y1: number, n: number) {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const y = mix(y0, y1, i / n);
    const a = i % 2 ? x1 : x0;
    const b = i % 2 ? x0 : x1;
    pts.push(new THREE.Vector3(a, y, 0), new THREE.Vector3(b, y, 0));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.05), n * 40, 0.028, 8, false);
}

// mangueira: curva do aparelho até a janela; k = 0 comprida e caída, 1 curta e reta
function curvaMangueira(k: number) {
  const A = SAIDA;
  const B = BOCA;
  const longa = [A, new THREE.Vector3(0.6, 2.8, -0.35), new THREE.Vector3(1.45, 2.65, -0.1), new THREE.Vector3(2.15, 0.75, -0.45), new THREE.Vector3(1.75, 0.95, -1.2), B];
  const curta = [A, new THREE.Vector3(0.6, 2.75, -0.55), new THREE.Vector3(0.95, 2.5, -0.85), new THREE.Vector3(1.35, 2.05, -1.15), new THREE.Vector3(1.7, 1.65, -1.42), B];
  return new THREE.CatmullRomCurve3(longa.map((p, i) => p.clone().lerp(curta[i], k)));
}
// anéis da mangueira sanfonada
function sanfona(curva: THREE.CatmullRomCurve3) {
  return Array.from({ length: 26 }, (_, i) => {
    const u = (i + 0.5) / 26;
    return { p: curva.getPointAt(u), d: curva.getTangentAt(u) };
  });
}

// ---------- cena ----------
export const ArPortatil3D: React.FC<{ cues: Record<string, number>; modo?: string }> = ({ cues }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const cue: Cue = (k) => cues[k] ?? 999;
  const e = estado(t, cue);

  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, -1), 0), []);
  const clip = useMemo(() => [plane], [plane]);
  const tex = useMemo(() => {
    const p = pisoTexture();
    p.repeat.set(3, 2);
    const w = paredeTexture();
    w.repeat.set(4, 2);
    return { p, w };
  }, []);

  const geo = useMemo(() => {
    const eva = serpentina(EVA.x0, EVA.x1, EVA.y0, EVA.y1, 9);
    const con = serpentina(CON.x0, CON.x1, CON.y0, CON.y1, 9);
    // circuito do gás: compressor → condensador (quente) → evaporador (frio) → compressor
    const laco = new THREE.CatmullRomCurve3([
      new THREE.Vector3(COMP.x, COMP.y + COMP.h / 2 + 0.05, COMP.z),
      new THREE.Vector3(0.75, 1.0, -0.42),
      new THREE.Vector3(0.82, 1.35, CON.z),
      new THREE.Vector3(0.82, 2.32, CON.z),
      new THREE.Vector3(0.0, 2.36, -0.38),
      new THREE.Vector3(-0.82, 2.32, EVA.z),
      new THREE.Vector3(-0.82, 1.35, EVA.z),
      new THREE.Vector3(-0.35, 0.9, -0.34),
      new THREE.Vector3(COMP.x - COMP.r - 0.05, COMP.y, COMP.z),
    ], true, "catmullrom", 0.3);
    const tubo = new THREE.TubeGeometry(laco, 260, 0.03, 8, true);
    return { eva, con, laco, tubo };
  }, []);

  const k = e.reta;
  const curva = useMemo(() => curvaMangueira(k), [k]);
  const mang = useMemo(() => ({ tubo: new THREE.TubeGeometry(curva, 120, 0.13, 14, false), aneis: sanfona(curva) }), [curva]);

  // fases integradas
  const pGas = integra(t, (x) => vGas(x, cue));
  const aFan = integra(t, (x) => vFan(x, cue)) * Math.PI * 2;
  const aSopro = integra(t, (x) => vSopro(x, cue)) * Math.PI * 2;

  // partículas
  const gasP = useMemo(() => Array.from({ length: 30 }, (_, i) => i / 30), []);
  const arIn = useMemo(() => {
    const r = rng(23);
    return Array.from({ length: 20 }, () => ({ ph: r(), y: mix(1.45, 2.2, r()), z: mix(-0.5, -0.05, r()), s: 0.03 + r() * 0.025 }));
  }, []);
  const arFrio = useMemo(() => {
    const r = rng(29);
    return Array.from({ length: 22 }, () => ({ ph: r(), y: mix(1.55, 2.25, r()), z: mix(-0.45, 0.35, r()), s: 0.025 + r() * 0.025 }));
  }, []);
  const quente = useMemo(() => {
    const r = rng(31);
    return Array.from({ length: 26 }, () => ({ ph: r(), o: (r() - 0.5) * 0.12, s: 0.035 + r() * 0.025 }));
  }, []);
  const doQuarto = useMemo(() => {
    const r = rng(37);
    return Array.from({ length: 18 }, () => ({ ph: r(), y: mix(1.45, 2.2, r()), z: mix(-0.5, -0.05, r()), s: 0.03 + r() * 0.02 }));
  }, []);
  const frestaJ = useMemo(() => {
    const r = rng(41);
    return Array.from({ length: 22 }, () => {
      const lado = Math.floor(r() * 4);
      return { ph: r(), lado, u: r(), s: 0.03 + r() * 0.02 };
    });
  }, []);
  const frestaP = useMemo(() => {
    const r = rng(47);
    return Array.from({ length: 20 }, () => ({ ph: r(), x: mix(PORTA.x0 + 0.08, PORTA.x1 - 0.08, r()), s: 0.03 + r() * 0.02 }));
  }, []);
  const poeiraAr = useMemo(() => {
    const r = rng(9);
    return Array.from({ length: 36 }, () => ({ p: [r() * 8 - 4, r() * 4, r() * 4 - 2.4], v: [(r() - 0.5) * 0.04, 0.015 + r() * 0.03, (r() - 0.5) * 0.03], s: 0.006 + r() * 0.01, ph: r() * 6 }));
  }, []);

  const { cam, livre } = camera(t, cue);
  const altos: THREE.Vector3[] = [W(AX0, AY1, 0), W(AX1, AY1, 0), W(1.45, 2.75, -0.1), W(0.6, 2.85, -0.35)];
  const foco = [W(0.2, 0.0, 0)];

  const anelK = (t * 0.8) % 1;
  const corGas = (u: number) => {
    // u: 0 sai do compressor (quente) → 0.45 fim do condensador → 0.55..1 evaporador (frio) e volta
    if (u < 0.45) return LARANJA.clone().lerp(VERM, 0.2).lerp(new THREE.Color("#8a8a8a"), 1 - e.gasQuente);
    if (u < 0.55) return LARANJA.clone().lerp(AZUL, (u - 0.45) / 0.1);
    return AZUL.clone();
  };
  const frioCor = AZUL.clone();
  const mornoCor = new THREE.Color("#ffb070");
  // quadro da janela: abertura livre em volta da boca da mangueira (fresta) até ser vedada
  const jc = { x: (JAN.x0 + JAN.x1) / 2, y: (JAN.y0 + JAN.y1) / 2, w: JAN.x1 - JAN.x0, h: JAN.y1 - JAN.y0 };
  const anelVermJ = Math.max(e.bProm, e.bFrestas) * (1 - e.veda);
  const portaGap = mix(0.07, 0.0, e.portaFecha);

  return (
    <>
      <CameraRig cam={cam} baixo={300} altos={altos} foco={foco} ativo={livre} />
      <color attach="background" args={["#1b1714"]} />
      <hemisphereLight args={["#f4efe6", "#2a2622", 0.85]} />
      <directionalLight position={[5, 9, 8]} intensity={1.1} color="#fff1dc" />
      <directionalLight position={[-7, 5, 6]} intensity={0.55} color="#c9d6e6" />
      <directionalLight position={[4, 3, -6]} intensity={0.35} color="#dfe6ee" />
      <pointLight position={[jc.x * S, jc.y * S, ZW * S + 0.4]} intensity={0.9} distance={3.0} decay={2} color="#ffb46a" />
      <pointLight position={[-0.4 * S, 1.9 * S, 0.6]} intensity={0.3 + 0.7 * e.frio} distance={2.4} decay={2} color="#9fd4ff" />
      <pointLight position={[0.5 * S, 1.9 * S, 0.6]} intensity={0.2 + 0.6 * e.gasQuente} distance={2.2} decay={2} color="#ff9a52" />

      <group scale={S}>
        {/* ===== quarto: piso de madeira, parede de trás com janela e porta ===== */}
        <mesh position={[0, 0, 1.5]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[14, 8]} />
          <meshStandardMaterial map={tex.p} roughness={0.75} />
        </mesh>
        {/* parede de trás em pedaços, deixando os vãos da janela e da porta */}
        {[
          [(-7 + PORTA.x0) / 2, 4.5, PORTA.x0 + 7, 9.0],
          [(PORTA.x0 + PORTA.x1) / 2, (PORTA.y1 + 9.0) / 2, PORTA.x1 - PORTA.x0, 9.0 - PORTA.y1],
          [(PORTA.x1 + JAN.x0) / 2, 4.5, JAN.x0 - PORTA.x1, 9.0],
          [jc.x, JAN.y0 / 2, jc.w, JAN.y0],
          [jc.x, (JAN.y1 + 9.0) / 2, jc.w, 9.0 - JAN.y1],
          [(JAN.x1 + 7) / 2, 4.5, 7 - JAN.x1, 9.0],
        ].map(([x, y, w, h], i) => (
          <mesh key={`pw${i}`} position={[x, y, ZW]}>
            <planeGeometry args={[w, h]} />
            <meshStandardMaterial map={tex.w} color="#d8cbb9" roughness={0.9} />
          </mesh>
        ))}
        {/* rodapé */}
        <mesh position={[0, 0.06, ZW + 0.015]}>
          <boxGeometry args={[14, 0.12, 0.03]} />
          <meshStandardMaterial color="#efe8dc" roughness={0.6} />
        </mesh>
        {/* lá fora: céu de verão quente atrás da janela e luz no corredor atrás da porta */}
        <mesh position={[jc.x, jc.y, ZW - 0.6]}>
          <planeGeometry args={[jc.w + 1.2, jc.h + 1.2]} />
          <meshBasicMaterial color="#ffcf8a" />
        </mesh>
        <mesh position={[(PORTA.x0 + PORTA.x1) / 2, 0.02, ZW - 0.3]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[PORTA.x1 - PORTA.x0 + 0.4, 0.6]} />
          <meshBasicMaterial color="#ffd9a0" />
        </mesh>
        {/* batente da janela */}
        {[
          [jc.x, JAN.y0, jc.w + 0.1, 0.08],
          [jc.x, JAN.y1, jc.w + 0.1, 0.08],
          [JAN.x0, jc.y, 0.08, jc.h],
          [JAN.x1, jc.y, 0.08, jc.h],
        ].map(([x, y, w, h], i) => (
          <mesh key={`bj${i}`} position={[x, y, ZW + 0.03]}>
            <boxGeometry args={[w, h, 0.1]} />
            <meshStandardMaterial color="#f4f1ea" roughness={0.5} />
          </mesh>
        ))}
        {/* vidro de correr aberto (metade da esquerda) */}
        <mesh position={[JAN.x0 + jc.w * 0.27, jc.y, ZW - 0.05]}>
          <planeGeometry args={[jc.w * 0.5, jc.h - 0.06]} />
          <meshStandardMaterial color="#cfe6f3" roughness={0.1} transparent opacity={0.28} depthWrite={false} />
        </mesh>
        {/* vedação da janela: placa clara que fecha a abertura em volta da mangueira */}
        {e.veda > 0.01 && (
          <group>
            {[
              [jc.x, mix(JAN.y0, (JAN.y0 + BOCA.y - 0.16) / 2, e.veda), jc.w - 0.04, (BOCA.y - 0.16 - JAN.y0) * e.veda],
              [jc.x, mix(JAN.y1, (JAN.y1 + BOCA.y + 0.16) / 2, e.veda), jc.w - 0.04, (JAN.y1 - BOCA.y - 0.16) * e.veda],
              [(JAN.x0 + BOCA.x - 0.16) / 2, BOCA.y, (BOCA.x - 0.16 - JAN.x0) * e.veda, 0.34],
              [(JAN.x1 + BOCA.x + 0.16) / 2, BOCA.y, (JAN.x1 - BOCA.x - 0.16) * e.veda, 0.34],
            ].map(([x, y, w, h], i) => (
              <mesh key={`vd${i}`} position={[x, y, ZW + 0.005]}>
                <planeGeometry args={[Math.max(0.001, w), Math.max(0.001, h)]} />
                <meshStandardMaterial color="#a9a196" roughness={0.7} emissive={OURO} emissiveIntensity={0.6 * e.bVeda} side={THREE.DoubleSide} />
              </mesh>
            ))}
          </group>
        )}
        {/* anel dourado da janela vedada */}
        {e.bVeda > 0.03 && (
          <mesh position={[jc.x, jc.y, ZW + 0.08]} scale={[1.55 * (0.95 + 0.1 * anelK), 1.0 * (0.95 + 0.1 * anelK), 1]}>
            <torusGeometry args={[0.5, 0.015, 8, 64]} />
            <meshBasicMaterial color="#F1C46B" transparent opacity={0.9 * e.bVeda * (1 - anelK * 0.6)} depthWrite={false} />
          </mesh>
        )}
        {/* anel vermelho da fresta em volta da mangueira (promessa e frestas) */}
        {anelVermJ > 0.03 && (
          <mesh position={[jc.x, jc.y, ZW + 0.08]} scale={[1.55 * (0.95 + 0.1 * anelK), 1.0 * (0.95 + 0.1 * anelK), 1]}>
            <torusGeometry args={[0.5, 0.015, 8, 64]} />
            <meshBasicMaterial color="#E8573F" transparent opacity={0.9 * anelVermJ * (1 - anelK * 0.6)} depthWrite={false} />
          </mesh>
        )}
        {/* porta: folha de madeira com fresta embaixo (fecha no fim) */}
        <mesh position={[(PORTA.x0 + PORTA.x1) / 2, (PORTA.y1 + portaGap) / 2, ZW + 0.03]}>
          <boxGeometry args={[PORTA.x1 - PORTA.x0 - 0.04, PORTA.y1 - portaGap, 0.05]} />
          <meshStandardMaterial color="#8a5d3b" roughness={0.6} emissive={OURO} emissiveIntensity={0.35 * e.portaFecha * (1 - ramp(t, cue("mangueira_reta") + 2.4, 0.6))} />
        </mesh>
        <mesh position={[PORTA.x1 - 0.18, 1.1, ZW + 0.08]}>
          <sphereGeometry args={[0.05, 12, 10]} />
          <meshStandardMaterial color="#d8c08a" metalness={0.8} roughness={0.3} />
        </mesh>
        {/* luz entrando pela fresta da porta */}
        {portaGap > 0.005 && (
          <mesh position={[(PORTA.x0 + PORTA.x1) / 2, portaGap / 2, ZW + 0.06]}>
            <planeGeometry args={[PORTA.x1 - PORTA.x0 - 0.06, portaGap]} />
            <meshBasicMaterial color={e.bFrestas > 0.2 ? "#ff8a5a" : "#ffd9a0"} />
          </mesh>
        )}
        {/* anel vermelho da fresta da porta */}
        {e.bFrestas * (1 - e.portaFecha) > 0.03 && (
          <mesh position={[(PORTA.x0 + PORTA.x1) / 2, 0.1, ZW + 0.1]} scale={[1.4 * (0.95 + 0.1 * anelK), 0.35 * (0.95 + 0.1 * anelK), 1]}>
            <torusGeometry args={[0.5, 0.02, 8, 64]} />
            <meshBasicMaterial color="#E8573F" transparent opacity={0.9 * e.bFrestas * (1 - anelK * 0.6)} depthWrite={false} />
          </mesh>
        )}

        {/* ===== gabinete branco em corte ===== */}
        {[
          [0, AY0 + 0.03, 0, AX1 - AX0, 0.06, 2 * AZ],
          [0, AY1 - 0.03, 0, AX1 - AX0, 0.06, 2 * AZ],
          [AX0 + 0.03, (AY0 + AY1) / 2, 0, 0.06, AY1 - AY0, 2 * AZ],
          [AX1 - 0.03, (AY0 + AY1) / 2, 0, 0.06, AY1 - AY0, 2 * AZ],
          [0, (AY0 + AY1) / 2, -AZ + 0.03, AX1 - AX0, AY1 - AY0, 0.06],
          [0, Y_DIV, 0, AX1 - AX0 - 0.1, 0.04, 2 * AZ - 0.1],
        ].map(([x, y, z, w, h, d], i) => (
          <mesh key={`gb${i}`} position={[x, y, z]}>
            <boxGeometry args={[w, h, d]} />
            <meshStandardMaterial color={i === 4 ? "#3a3d42" : "#eef0f2"} roughness={0.55} clippingPlanes={clip} side={THREE.DoubleSide}
              emissive={OURO} emissiveIntensity={i < 4 ? 0.25 * e.bHook : 0} />
          </mesh>
        ))}
        {/* grades: saída do ar frio (lateral esquerda, em cima) e entrada do ar do quarto (lateral direita) */}
        {Array.from({ length: 7 }, (_, i) => (
          <mesh key={`gr${i}`} position={[AX0 - 0.005, 1.5 + i * 0.11, -0.2]}>
            <boxGeometry args={[0.02, 0.03, 0.7]} />
            <meshStandardMaterial color="#9aa0a6" roughness={0.5} emissive={AZUL} emissiveIntensity={0.6 * e.bFrio} clippingPlanes={clip} />
          </mesh>
        ))}
        {Array.from({ length: 7 }, (_, i) => (
          <mesh key={`gd${i}`} position={[AX1 + 0.005, 1.5 + i * 0.11, -0.2]}>
            <boxGeometry args={[0.02, 0.03, 0.7]} />
            <meshStandardMaterial color="#9aa0a6" roughness={0.5} emissive={OURO} emissiveIntensity={0.7 * e.bQuarto} clippingPlanes={clip} />
          </mesh>
        ))}
        {/* rodinhas */}
        {[AX0 + 0.2, AX1 - 0.2].map((x, i) => (
          <mesh key={`rd${i}`} position={[x, 0.09, -0.35]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.09, 0.09, 0.08, 16]} />
            <meshStandardMaterial color="#1c1c1e" roughness={0.6} />
          </mesh>
        ))}
        {/* painel de cima com a tela */}
        <mesh position={[-0.4, AY1 + 0.005, -0.2]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.4, 0.16]} />
          <meshBasicMaterial color="#0e1a24" />
        </mesh>

        {/* ===== compressor (embaixo) ===== */}
        <mesh position={[COMP.x, COMP.y, COMP.z]}>
          <cylinderGeometry args={[COMP.r, COMP.r, COMP.h, 32]} />
          <meshStandardMaterial color="#26292e" roughness={0.45} metalness={0.6} emissive={OURO} emissiveIntensity={0.55 * e.bComp} clippingPlanes={clip} side={THREE.DoubleSide} />
        </mesh>
        {/* pistão (visível no corte): aperta o gás num vai e vem */}
        <mesh position={[COMP.x, COMP.y + 0.05 + 0.08 * Math.sin(pGas * Math.PI * 14) * (0.4 + 0.6 * e.gasQuente), COMP.z + 0.02]}>
          <cylinderGeometry args={[COMP.r * 0.6, COMP.r * 0.6, 0.12, 24]} />
          <meshStandardMaterial color="#d9b26a" metalness={0.85} roughness={0.3} emissive={OURO} emissiveIntensity={0.3 + 0.8 * e.bComp} />
        </mesh>
        <mesh position={[COMP.x, COMP.y + COMP.h / 2 + 0.02, COMP.z]}>
          <cylinderGeometry args={[COMP.r * 0.9, COMP.r, 0.06, 28]} />
          <meshStandardMaterial color="#3a3e44" roughness={0.4} metalness={0.6} clippingPlanes={clip} side={THREE.DoubleSide} />
        </mesh>
        {/* anel dourado do compressor */}
        {e.bComp > 0.03 && (
          <mesh position={[COMP.x, COMP.y, COMP.z + 0.35]} scale={0.95 + 0.15 * anelK}>
            <torusGeometry args={[0.42, 0.013, 8, 48]} />
            <meshBasicMaterial color="#F1C46B" transparent opacity={0.9 * e.bComp * (1 - anelK * 0.6)} depthWrite={false} />
          </mesh>
        )}
        {/* bandeja de água embaixo */}
        <mesh position={[-0.45, AY0 + 0.09, -0.3]}>
          <boxGeometry args={[0.6, 0.08, 0.5]} />
          <meshStandardMaterial color="#b8c4cc" roughness={0.4} clippingPlanes={clip} side={THREE.DoubleSide} />
        </mesh>

        {/* ===== tubo de cobre do gás e o gás correndo ===== */}
        <mesh geometry={geo.tubo}>
          <meshStandardMaterial color={COBRE} roughness={0.35} metalness={0.8} emissive={OURO} emissiveIntensity={0.35 * e.bComp} />
        </mesh>
        {gasP.map((u0, i) => {
          const u = (u0 + pGas) % 1;
          const p = geo.laco.getPointAt(u);
          return (
            <mesh key={`gs${i}`} position={[p.x, p.y, p.z + 0.03]}>
              <sphereGeometry args={[0.045, 8, 6]} />
              <meshBasicMaterial color={corGas(u)} transparent opacity={0.95} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          );
        })}

        {/* ===== serpentina fria (evaporador) ===== */}
        <mesh geometry={geo.eva} position={[0, 0, EVA.z]}>
          <meshStandardMaterial color={new THREE.Color("#9aa4ad").lerp(AZUL, 0.7 * e.frio)} roughness={0.35} metalness={0.7} emissive={AZUL} emissiveIntensity={0.25 * e.frio + 0.8 * e.bEva} />
        </mesh>
        {/* aletas finas do evaporador */}
        {Array.from({ length: 10 }, (_, i) => (
          <mesh key={`ae${i}`} position={[mix(EVA.x0, EVA.x1, i / 9), (EVA.y0 + EVA.y1) / 2, EVA.z - 0.05]}>
            <boxGeometry args={[0.008, EVA.y1 - EVA.y0 + 0.1, 0.12]} />
            <meshStandardMaterial color="#c3ccd4" roughness={0.4} metalness={0.6} />
          </mesh>
        ))}
        {/* ventoinha do ar frio (na frente da serpentina fria) */}
        <group position={[SOPRO.x, SOPRO.y, SOPRO.z]} rotation={[0, 0, aSopro]}>
          {Array.from({ length: 6 }, (_, i) => (
            <mesh key={`sb${i}`} rotation={[0, 0, (i / 6) * Math.PI * 2]}>
              <boxGeometry args={[0.05, SOPRO.r * 2, 0.02]} />
              <meshStandardMaterial color="#e8eef3" roughness={0.4} emissive={AZUL} emissiveIntensity={0.5 * e.bFrio} />
            </mesh>
          ))}
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.05, 0.05, 0.06, 16]} />
            <meshStandardMaterial color="#5a6068" />
          </mesh>
        </group>
        {/* ar do quarto (morno) entrando pela frente e ar frio saindo pela grade da esquerda */}
        {e.frio > 0.02 &&
          arIn.map((a, i) => {
            const kk = (t * 0.45 + a.ph) % 1;
            const x = mix(-0.25, EVA.x0 + 0.05, kk);
            const c = mornoCor.clone().lerp(frioCor, clamp01(kk * 1.4));
            return (
              <mesh key={`ai${i}`} position={[x, a.y, mix(0.9, EVA.z + 0.1, Math.min(1, kk * 1.6))]} scale={1 + 0.5 * e.bEva}>
                <sphereGeometry args={[a.s, 8, 6]} />
                <meshBasicMaterial color={c} transparent opacity={0.7 * e.frio * (1 - kk * 0.3)} blending={THREE.AdditiveBlending} depthWrite={false} />
              </mesh>
            );
          })}
        {e.sopro > 0.02 &&
          arFrio.map((a, i) => {
            const kk = (t * 0.55 + a.ph) % 1;
            return (
              <mesh key={`af${i}`} position={[mix(AX0 - 0.05, AX0 - 1.6, kk), a.y + Math.sin(kk * 4 + i) * 0.05, a.z]} scale={[2.4 + 1.5 * e.bFrio, 0.6, 0.6]}>
                <sphereGeometry args={[a.s, 8, 6]} />
                <meshBasicMaterial color="#9fd8ff" transparent opacity={0.75 * e.sopro * (1 - kk)} blending={THREE.AdditiveBlending} depthWrite={false} />
              </mesh>
            );
          })}

        {/* ===== serpentina quente (condensador) e ventilador ===== */}
        <mesh geometry={geo.con} position={[0, 0, CON.z]}>
          <meshStandardMaterial color={new THREE.Color("#9a8f86").lerp(LARANJA, 0.6 * e.gasQuente)} roughness={0.35} metalness={0.7} emissive={LARANJA} emissiveIntensity={0.3 * e.gasQuente + 0.3 * e.bComp} />
        </mesh>
        {Array.from({ length: 10 }, (_, i) => (
          <mesh key={`ac${i}`} position={[mix(CON.x0, CON.x1, i / 9), (CON.y0 + CON.y1) / 2, CON.z - 0.05]}>
            <boxGeometry args={[0.008, CON.y1 - CON.y0 + 0.1, 0.12]} />
            <meshStandardMaterial color="#c9bfb6" roughness={0.4} metalness={0.6} />
          </mesh>
        ))}
        <group position={[FAN.x, FAN.y, FAN.z]} rotation={[0, 0, -aFan]}>
          {Array.from({ length: 5 }, (_, i) => (
            <group key={`fb${i}`} rotation={[0, 0, (i / 5) * Math.PI * 2]}>
              <mesh position={[0, FAN.r / 2, 0]} rotation={[0, 0.5, 0]}>
                <boxGeometry args={[0.12, FAN.r, 0.015]} />
                <meshStandardMaterial color="#d9dde2" roughness={0.4} metalness={0.3} emissive={OURO} emissiveIntensity={0.7 * e.bFan} />
              </mesh>
            </group>
          ))}
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.06, 0.06, 0.08, 16]} />
            <meshStandardMaterial color="#5a6068" />
          </mesh>
        </group>
        <mesh position={[FAN.x, FAN.y, FAN.z - 0.01]}>
          <torusGeometry args={[FAN.r + 0.03, 0.015, 8, 40]} />
          <meshStandardMaterial color="#8d939a" roughness={0.5} emissive={OURO} emissiveIntensity={0.6 * e.bFan} />
        </mesh>
        {/* o ar do próprio quarto entrando pela lateral direita até o ventilador (o segredo) */}
        {e.quarto > 0.02 &&
          doQuarto.map((a, i) => {
            const kk = (t * 0.5 + a.ph) % 1;
            return (
              <mesh key={`dq${i}`} position={[mix(AX1 + 1.4, FAN.x + 0.1, kk), mix(a.y, FAN.y, kk * 0.6), a.z]} scale={1 + 0.6 * e.bQuarto}>
                <sphereGeometry args={[a.s, 8, 6]} />
                <meshBasicMaterial color={frioCor.clone().lerp(new THREE.Color("#ffffff"), 0.3)} transparent opacity={0.85 * e.quarto * (1 - kk * 0.2)} blending={THREE.AdditiveBlending} depthWrite={false} />
              </mesh>
            );
          })}
        {/* anel dourado do segredo em volta da grade da direita */}
        {Math.max(e.bRevela * 0.6, e.bQuarto) > 0.03 && (
          <mesh position={[AX1 + 0.05, 1.83, -0.2]} rotation={[0, Math.PI / 2, 0]} scale={0.95 + 0.1 * anelK}>
            <torusGeometry args={[0.45, 0.014, 8, 48]} />
            <meshBasicMaterial color="#F1C46B" transparent opacity={0.9 * Math.max(e.bRevela * 0.6, e.bQuarto) * (1 - anelK * 0.6)} depthWrite={false} />
          </mesh>
        )}

        {/* ===== mangueira sanfonada até a janela ===== */}
        <mesh geometry={mang.tubo}>
          <meshStandardMaterial color="#dcdfe3" roughness={0.55} metalness={0.15} transparent opacity={0.55} depthWrite={false}
            emissive={OURO} emissiveIntensity={0.35 * Math.max(e.bHook, e.bHose, e.bReta)} side={THREE.DoubleSide} />
        </mesh>
        {mang.aneis.map((a, i) => {
          const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), a.d);
          return (
            <mesh key={`sf${i}`} position={a.p} quaternion={q}>
              <torusGeometry args={[0.135, 0.016, 6, 24]} />
              <meshStandardMaterial color="#b9bec4" roughness={0.5} metalness={0.3} emissive={OURO} emissiveIntensity={0.4 * Math.max(e.bHose, e.bReta)} />
            </mesh>
          );
        })}
        {/* calor (e o ar do quarto) correndo pela mangueira até a janela */}
        {e.exaust > 0.02 &&
          quente.map((q, i) => {
            const kk = (t * 0.42 + q.ph) % 1;
            const p = curva.getPointAt(kk);
            const c = e.quarto > 0.3 && i % 2 === 0 ? frioCor.clone().lerp(LARANJA, kk) : LARANJA.clone().lerp(VERM, 0.3);
            return (
              <mesh key={`qt${i}`} position={[p.x + q.o, p.y + q.o * 0.5, p.z]}>
                <sphereGeometry args={[q.s, 8, 6]} />
                <meshBasicMaterial color={c} transparent opacity={0.9 * e.exaust} blending={THREE.AdditiveBlending} depthWrite={false} />
              </mesh>
            );
          })}
        {/* boca da mangueira presa na janela */}
        <mesh position={[BOCA.x, BOCA.y, ZW + 0.02]}>
          <torusGeometry args={[0.15, 0.03, 8, 28]} />
          <meshStandardMaterial color="#8d939a" roughness={0.4} metalness={0.5} />
        </mesh>

        {/* ===== ar quente de fora entrando pelas frestas ===== */}
        {e.infil * (1 - e.veda) > 0.02 &&
          frestaJ.map((a, i) => {
            const kk = (t * 0.5 + a.ph) % 1;
            // nasce na borda da abertura (em volta da boca) e entra no quarto
            const bx = a.lado <= 1 ? mix(JAN.x0 + 0.05, JAN.x1 - 0.05, a.u) : a.lado === 2 ? JAN.x0 + 0.1 : JAN.x1 - 0.1;
            const by = a.lado === 0 ? JAN.y0 + 0.1 : a.lado === 1 ? JAN.y1 - 0.1 : mix(JAN.y0 + 0.1, JAN.y1 - 0.1, a.u);
            return (
              <mesh key={`fj${i}`} position={[mix(bx, bx - 0.5, kk), mix(by, by - 0.35, kk), mix(ZW - 0.1, ZW + 1.4, kk)]} scale={1 + 0.5 * e.bFrestas}>
                <sphereGeometry args={[a.s, 8, 6]} />
                <meshBasicMaterial color="#ff7a3a" transparent opacity={0.85 * e.infil * (1 - e.veda) * (1 - kk * 0.6)} blending={THREE.AdditiveBlending} depthWrite={false} />
              </mesh>
            );
          })}
        {e.infil * (1 - e.portaFecha) > 0.02 &&
          frestaP.map((a, i) => {
            const kk = (t * 0.45 + a.ph) % 1;
            return (
              <mesh key={`fp${i}`} position={[a.x + Math.sin(kk * 3 + i) * 0.08, 0.04 + kk * 0.5, mix(ZW - 0.05, ZW + 1.5, kk)]} scale={1 + 0.5 * e.bFrestas}>
                <sphereGeometry args={[a.s, 8, 6]} />
                <meshBasicMaterial color="#ff7a3a" transparent opacity={0.85 * e.infil * (1 - e.portaFecha) * (1 - kk * 0.6)} blending={THREE.AdditiveBlending} depthWrite={false} />
              </mesh>
            );
          })}
      </group>

      {poeiraAr.map((p, i) => {
        const x = p.p[0] + p.v[0] * t;
        const y = (p.p[1] + p.v[1] * t) % 4.2;
        const z = p.p[2] + p.v[2] * t + Math.sin(t * 0.7 + p.ph) * 0.05;
        return (
          <mesh key={`pa${i}`} position={[x, y, z]}>
            <sphereGeometry args={[p.s, 6, 6]} />
            <meshBasicMaterial color="#f3dcb4" transparent opacity={0.18} depthWrite={false} />
          </mesh>
        );
      })}
    </>
  );
};
