// Cena 3D "Por que o chuveiro só esquenta com a água caindo" (Reels #104, GUT #234). Tudo desenhado em código:
// chuveiro elétrico preso no cano da parede de um banheiro de azulejo, em corte (a metade da frente some). Por dentro:
// o cano de entrada que vem do registro, a câmara de pressão com a borrachinha (diafragma) que estufa com a água, o pino
// que empurra a lâmina de contato contra os dois contatos fixos (faísca dourada), os fios que trazem a corrente, as três
// hastes (bornes) até a resistência em espiral de níquel e cromo, a câmara de aquecimento com a água mudando de azul para
// laranja, o espalhador com os furinhos e os pingos caindo (rápidos e mornos, ou poucos e quentes), a chave verão/inverno
// na lateral com o cursor dourado que encurta o trecho do fio, e o registro na parede que abre e fecha.
// Cada movimento começa no instante da palavra que o dispara (props.cues).
import React, { useMemo, useRef } from "react";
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

// ---------- medidas (unidade ~ 4 cm; eixo do chuveiro em y; o corte tira a metade z > 0) ----------
const PAREDE_Z = -2.3;
const Y_BOCA = 1.45; // espalhador (fundo)
const Y_TOPO = 4.2;
const R_CORPO = 1.42;
const Y_PRESS0 = 3.05; // câmara de pressão (embaixo da borrachinha)
const Y_DIAF = 3.36; // borrachinha
const Y_LAMINA = 3.58; // lâmina de contato (sobe com o pino)
const Y_FIXO = 3.86; // contatos fixos
const X_CONT = 0.78;
const Y_SEP = 3.0; // placa que separa a parte elétrica da câmara de aquecimento
const Y_ESP0 = 2.82; // espiral: topo
const Y_ESP1 = 1.78; // espiral: fundo
const R_ESP = 0.76;
const VOLTAS = 5.5;
const Y_CANO = 3.22; // cano de entrada (vem da parede)
const REG = new THREE.Vector3(-2.25, 1.75, PAREDE_Z + 0.08); // registro na parede
const CHAVE = new THREE.Vector3(R_CORPO + 0.02, 2.55, 0.25); // chave verão/inverno
const F_INVERNO = 0.52; // na chave inverno a corrente usa só este pedaço do fio

type Cue = (k: string) => number;
export const hookEnd = (cue: Cue) => Math.min(cue("hook_chuveiro") + 2.2, 3.0);
// início das cartelas do fim: cue "parte2" ou, sem ele, o começo da penúltima linha ("Fechou demais?")
export const fimP2 = (cue: Cue) => Math.min(cue("parte2"), cue("diafragma_desce") - 0.36);

// títulos: cada um entra no seu cue e fica TITULO_DUR s; com título na tela, a câmera deixa o terço de cima livre;
// sem título, ela chega perto (closes da borrachinha, dos contatos, da espiral e dos pingos)
export const TITULO_DUR = 1.9;
export const inicios = (cue: Cue) => [0.12, cue("corte"), cue("passo_1"), cue("passo_2"), cue("passo_3"), cue("chave_inverno"), cue("erro_revela"), cue("registro_fecha")];
export const janelas = (cue: Cue) => {
  const ini = inicios(cue);
  const f = fimP2(cue) - 0.15;
  return ini.map((de, i) => [de, Math.min(ini[i + 1] ?? 999, de + TITULO_DUR, f)] as [number, number]).filter(([de, ate]) => de < 900 && ate > de);
};
const comTitulo = (t: number, cue: Cue) => t >= fimP2(cue) - 0.1 || janelas(cue).some(([de, ate]) => t >= de - 0.08 && t < ate + 0.08);

// ---------- espiral (resistência) ----------
const espiral = (s: number) => {
  const a = s * VOLTAS * Math.PI * 2 + 0.4;
  return new THREE.Vector3(Math.cos(a) * R_ESP, mix(Y_ESP0, Y_ESP1, s), Math.sin(a) * R_ESP);
};
class Helice extends THREE.Curve<THREE.Vector3> {
  s0: number;
  s1: number;
  constructor(s0: number, s1: number) {
    super();
    this.s0 = s0;
    this.s1 = s1;
  }
  getPoint(u: number, alvo = new THREE.Vector3()) {
    return alvo.copy(espiral(mix(this.s0, this.s1, u)));
  }
}
const P_TOPO = espiral(0);
const P_MEIO = espiral(F_INVERNO);
const P_FUNDO = espiral(1);

// ---------- estado no instante t ----------
export function estado(t: number, cue: Cue) {
  const he = hookEnd(cue);
  const g = t < he;
  const dd = cue("diafragma_desce");
  // abertura do registro (0 fechado, 1 normal, 1.6 aberto demais)
  let reg = 0;
  reg = mix(reg, 1, ramp(t, cue("passo_1") + 0.2, 0.9));
  reg = mix(reg, 1.6, ramp(t, cue("erro_revela") + 0.25, 0.7));
  reg = mix(reg, 0.7, ramp(t, cue("registro_fecha"), 0.8));
  reg = mix(reg, 0.12, ramp(t, dd - 0.1, 0.8));
  if (g) reg = 1;
  // vazão (água correndo)
  const fluxo = g ? 1 : reg * ramp(t, cue("passo_1") + 0.5, 0.6);
  // a borrachinha estufa com a pressão e desce quando ela falta
  const estufa = g ? 1 : ramp(t, cue("diafragma_sobe") - 0.1, 0.6) * (1 - ramp(t, dd + 0.25, 0.7));
  // contatos fechados (circuito)
  const fecha = g ? 1 : ramp(t, cue("contatos_fecham") - 0.1, 0.3) * (1 - ramp(t, dd + 0.55, 0.25));
  const lamina = g ? 1 : Math.max(0.55 * estufa, fecha);
  // corrente e calor da resistência
  const corrente = fecha * (g ? 1 : ramp(t, cue("contatos_fecham"), 0.4));
  const inverno = g ? 1 : ramp(t, cue("chave_inverno") - 0.1, 0.7);
  const curto = g ? 1 : ramp(t, cue("fio_curto") - 0.1, 0.9);
  const fAtivo = mix(1, F_INVERNO, curto * inverno);
  const brasa = corrente * (g ? 1 : ramp(t, cue("resistencia_acende") - 0.1, 0.7)) * (0.75 + 0.35 * inverno);
  // temperatura da água (0 fria, 1 quente)
  let temp = 0.62 * ramp(t, cue("agua_esquenta") - 0.2, 1.4);
  temp = mix(temp, 0.82, ramp(t, cue("fio_curto"), 1.2));
  temp = mix(temp, 0.36, ramp(t, cue("agua_rapida") - 0.4, 1.0));
  temp = mix(temp, 1.0, ramp(t, cue("registro_fecha") + 0.3, 1.6));
  temp = mix(temp, 0.0, ramp(t, dd + 0.7, 1.6));
  if (g) temp = 0.85;
  // erro: registro aberto demais (morna) e, no fim, fechado demais (nem liga)
  const erro = g ? 0 : ramp(t, cue("erro_revela") - 0.1, 0.3) * (1 - ramp(t, cue("registro_fecha") - 0.1, 0.5));
  const erro2 = g ? 0 : ramp(t, dd, 0.4);
  // destaques
  const bReg = g ? 0 : Math.max(pulso(t, cue("passo_1") - 0.1, 0.2, 1.8, 0.5), pulso(t, cue("agua_rapida") - 0.4, 0.2, 1.4, 0.5), pulso(t, cue("registro_fecha") - 0.1, 0.2, 1.6, 0.5), pulso(t, dd - 0.1, 0.2, 1.4, 0.5));
  const bDiaf = g ? 0.4 : Math.max(pulso(t, cue("corte") + 0.9, 0.3, 1.4, 0.5), pulso(t, cue("diafragma_sobe") - 0.1, 0.2, 1.8, 0.5), pulso(t, dd, 0.2, 1.6, 0.5));
  const bCont = g ? 0 : Math.max(pulso(t, cue("passo_2") - 0.1, 0.2, 2.2, 0.5), pulso(t, dd + 0.4, 0.2, 1.4, 0.5));
  const faisca = g ? 0 : pulso(t, cue("contatos_fecham") - 0.05, 0.05, 0.35, 0.5);
  const bRes = g ? 0 : Math.max(pulso(t, cue("passo_3") - 0.1, 0.2, 1.8, 0.5), pulso(t, cue("resistencia_acende") - 0.1, 0.2, 1.6, 0.5));
  const bChave = g ? 0 : pulso(t, cue("chave_inverno") - 0.1, 0.2, 2.2, 0.5);
  const bAgua = g ? 0 : Math.max(pulso(t, cue("agua_esquenta") - 0.1, 0.3, 1.6, 0.5), pulso(t, cue("agua_quente") - 0.1, 0.3, 1.4, 0.5));
  return { g, reg, fluxo, estufa, fecha, lamina, corrente, inverno, curto, fAtivo, brasa, temp, erro, erro2, bReg, bDiaf, bCont, faisca, bRes, bChave, bAgua };
}

// ---------- câmera ----------
type Cam = { az: number; el: number; dist: number; tx: number; ty: number; tz: number };
type Shot = { at: number; a: Cam; b: Cam; dur?: number };
const C = (az: number, el: number, dist: number, tx: number, ty: number, tz: number): Cam => ({ az, el, dist, tx, ty, tz });

function shots(cue: Cue): Shot[] {
  const he = hookEnd(cue);
  const fp = fimP2(cue);
  const list: Shot[] = [
    // gancho: já em corte, a espiral em brasa e os pingos caindo
    { at: 0, a: C(0.5, 0.14, 5.4, 0, 2.6, 0), b: C(0.36, 0.12, 4.9, 0, 2.6, 0), dur: he },
    // o chuveiro inteiro, fechado, no cano da parede
    { at: he, a: C(-0.62, 0.2, 9.4, -0.7, 2.6, -0.8), b: C(-0.48, 0.19, 8.8, -0.7, 2.6, -0.8) },
    // o corte: a metade da frente some
    { at: cue("corte") - 0.08, a: C(0.16, 0.16, 7.6, 0, 2.8, 0), b: C(0.06, 0.15, 7.0, 0, 2.8, 0) },
    // passo 1: o registro abre
    { at: cue("passo_1") - 0.08, a: C(0.55, 0.16, 7.2, -1.3, 2.4, -1.1), b: C(0.45, 0.15, 6.7, -1.3, 2.4, -1.1) },
    // a borrachinha estufa
    { at: cue("diafragma_sobe") - 0.08, a: C(-0.3, 0.14, 4.6, 0, 3.4, 0), b: C(-0.2, 0.13, 4.2, 0, 3.4, 0) },
    // passo 2: os contatos
    { at: cue("passo_2") - 0.08, a: C(0.34, 0.12, 4.6, 0, 3.55, 0), b: C(0.24, 0.11, 4.2, 0, 3.55, 0) },
    { at: cue("contatos_fecham") - 0.08, a: C(-0.24, 0.12, 4.2, 0.1, 3.6, 0), b: C(-0.16, 0.11, 3.9, 0.1, 3.6, 0) },
    // passo 3: a resistência
    { at: cue("passo_3") - 0.08, a: C(0.4, 0.12, 5.6, 0, 2.7, 0), b: C(0.3, 0.11, 5.2, 0, 2.7, 0) },
    { at: cue("resistencia_acende") - 0.08, a: C(-0.36, 0.1, 4.8, 0, 2.35, 0), b: C(-0.26, 0.09, 4.4, 0, 2.35, 0) },
    // a água esquenta e cai
    { at: cue("agua_esquenta") - 0.08, a: C(0.3, 0.06, 6.0, 0, 2.0, 0), b: C(0.2, 0.05, 5.6, 0, 2.0, 0) },
    // a chave inverno
    { at: cue("chave_inverno") - 0.08, a: C(0.95, 0.12, 5.0, 0.55, 2.5, 0), b: C(0.85, 0.11, 4.6, 0.55, 2.5, 0) },
    // o pedaço menor do fio
    { at: cue("fio_curto") - 0.08, a: C(0.2, 0.1, 4.6, 0, 2.35, 0), b: C(0.1, 0.09, 4.3, 0, 2.35, 0) },
    // o erro: registro aberto demais
    { at: cue("erro_revela") - 0.08, a: C(-0.22, 0.16, 9.0, -0.9, 2.4, -0.8), b: C(-0.14, 0.15, 8.4, -0.9, 2.4, -0.8) },
    // a água passa rápido e sai morna
    { at: cue("agua_rapida") - 0.08, a: C(0.36, 0.04, 6.4, 0, 1.6, 0), b: C(0.26, 0.03, 6.0, 0, 1.6, 0) },
    // fecha um pouco
    { at: cue("registro_fecha") - 0.08, a: C(0.5, 0.16, 7.2, -1.3, 2.4, -1.1), b: C(0.4, 0.15, 6.7, -1.3, 2.4, -1.1) },
    // banho mais quente
    { at: cue("agua_quente") - 0.08, a: C(-0.32, 0.06, 6.0, 0, 1.9, 0), b: C(-0.22, 0.05, 5.6, 0, 1.9, 0) },
    // fim (cartelas em cima): o chuveiro no meio-baixo; a borrachinha desce e o chuveiro nem liga
    { at: fp - 0.05, a: C(-0.16, 0.16, 8.6, -0.4, 2.7, -0.3), b: C(-0.08, 0.15, 8.2, -0.4, 2.7, -0.3) },
    { at: cue("end") - 0.05, a: C(0.1, 0.16, 9.0, -0.4, 2.7, -0.3), b: C(-0.35, 0.16, 9.0, -0.4, 2.7, -0.3), dur: 5 },
  ];
  // com título, o alvo fica perto do alto do chuveiro: o corpo ocupa do meio da tela para baixo (terço de cima livre)
  const alto = (c: Cam): Cam => ({ ...c, ty: Math.max(c.ty + 0.2, 2.8), dist: Math.max(c.dist * 1.1, 7.4) });
  return list.filter((s) => s.at < 900).map((s) => ({ ...s, a: alto(s.a), b: alto(s.b) })).sort((x, y) => x.at - y.at);
}

// closes: valem quando não há título na tela (o alvo fica no meio do quadro)
function perto(cue: Cue): Shot[] {
  const he = hookEnd(cue);
  const list: Shot[] = [
    { at: 0, a: C(0.4, 0.12, 4.6, 0, 2.7, 0), b: C(0.3, 0.11, 4.2, 0, 2.7, 0) },
    { at: he, a: C(-0.6, 0.18, 10.5, -0.8, 2.7, -0.9), b: C(-0.5, 0.17, 10.0, -0.8, 2.7, -0.9) },
    // em corte: a borrachinha lá em cima
    { at: cue("corte") + 1.0, a: C(0.2, 0.12, 4.2, 0, 3.3, 0), b: C(0.1, 0.11, 3.8, 0, 3.3, 0) },
    // a água entrando na câmara e a borrachinha estufando
    { at: cue("passo_1") + 1.0, a: C(-0.3, 0.1, 3.8, -0.2, 3.25, 0), b: C(-0.2, 0.09, 3.4, -0.2, 3.25, 0) },
    // os contatos fechando
    { at: cue("passo_2") + 1.0, a: C(0.3, 0.08, 3.3, 0.3, 3.7, 0), b: C(0.2, 0.07, 3.0, 0.3, 3.7, 0) },
    // a espiral acesa
    { at: cue("passo_3") + 1.0, a: C(-0.35, 0.08, 4.0, 0, 2.3, 0), b: C(-0.25, 0.07, 3.6, 0, 2.3, 0) },
    // os pingos quentes saindo do espalhador
    { at: cue("agua_esquenta") + 0.6, a: C(0.3, -0.05, 4.6, 0, 1.3, 0), b: C(0.2, -0.06, 4.2, 0, 1.3, 0) },
    // o cursor da chave e o pedaço menor do fio
    { at: cue("chave_inverno") + 1.0, a: C(0.55, 0.1, 4.0, 0.3, 2.4, 0), b: C(0.45, 0.09, 3.6, 0.3, 2.4, 0) },
    // o registro aberto demais
    { at: cue("erro_revela") + 1.0, a: C(0.5, 0.12, 4.0, -2.0, 1.9, -1.8), b: C(0.4, 0.11, 3.6, -2.0, 1.9, -1.8) },
    // pingos rápidos e mornos
    { at: cue("agua_rapida") - 0.05, a: C(-0.3, -0.04, 4.8, 0, 1.2, 0), b: C(-0.2, -0.05, 4.4, 0, 1.2, 0) },
    // pingos quentes, com vapor
    { at: cue("registro_fecha") + 1.0, a: C(0.32, -0.02, 4.8, 0, 1.4, 0), b: C(0.22, -0.03, 4.4, 0, 1.4, 0) },
  ];
  // os closes ficam a um passo de distância (a peça inteira legível, sem encher a tela)
  const longe = (c: Cam): Cam => ({ ...c, dist: c.dist * 2.1 });
  return list.filter((s) => s.at < 900).map((s, i) => (i === 1 ? s : { ...s, a: longe(s.a), b: longe(s.b) })).sort((x, y) => x.at - y.at);
}

export const impactos = (cue: Cue) => [cue("hook_chuveiro"), cue("corte"), cue("diafragma_sobe"), cue("contatos_fecham"), cue("resistencia_acende"), cue("chave_inverno"), cue("erro_revela"), cue("diafragma_desce")];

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

// terço de cima livre (padrão do PTK, 13/12): se alguma peça alta subir acima de LIVRE px, a câmera inclina ou afasta
const LIVRE = 790;
const FOCO_MAX = 1250;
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
function azulejoTexture(cor: string, junta: string, n: number) {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = junta;
  g.fillRect(0, 0, 512, 512);
  const r = rng(11);
  const s = 512 / n;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const l = 0.94 + r() * 0.08;
      const base = new THREE.Color(cor).multiplyScalar(l);
      g.fillStyle = `#${base.getHexString()}`;
      g.fillRect(i * s + 3, j * s + 3, s - 6, s - 6);
    }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const v2 = (x: number, y: number) => new THREE.Vector2(x, y);
// perfil do corpo (raio, altura) para o torno
const PERFIL: THREE.Vector2[] = [v2(0.001, Y_TOPO), v2(0.4, Y_TOPO - 0.02), v2(0.85, Y_TOPO - 0.1), v2(1.17, Y_TOPO - 0.26), v2(1.36, Y_TOPO - 0.48), v2(R_CORPO, Y_TOPO - 0.72),
  v2(R_CORPO, 2.1), v2(1.52, 1.86), v2(1.72, 1.64), v2(1.8, 1.54), v2(1.76, Y_BOCA + 0.02), v2(1.68, Y_BOCA), v2(0.001, Y_BOCA)];
// seção da parede do corpo no plano do corte (lado direito; o esquerdo é espelhado)
const SECAO_D = (() => {
  const fora = PERFIL.slice(1, PERFIL.length - 1);
  const dentro = fora.map((p) => v2(Math.max(0.02, p.x - 0.08), p.y + (p.y < 1.7 ? 0.08 : p.y > 4.0 ? -0.08 : 0))).reverse();
  return [...fora, ...dentro];
})();
const shapeGeo = (pts: THREE.Vector2[]) => new THREE.ShapeGeometry(new THREE.Shape(pts));

const AZUL = new THREE.Color("#5aa6e6");
const QUENTE = new THREE.Color("#ff9a4a");
const MORNA = new THREE.Color("#e7c98f");
const OURO = new THREE.Color("#F1C46B");
const VERM = new THREE.Color("#E8573F");
const SECAO = "#d6d0c4";

function useCache() {
  const ref = useRef(new Map<string, THREE.BufferGeometry>());
  return (key: string, make: () => THREE.BufferGeometry) => {
    const m = ref.current;
    if (!m.has(key)) m.set(key, make());
    return m.get(key)!;
  };
}

// cor da água pela temperatura (no erro, fica morna: amarelada)
const corAgua = (temp: number, erro: number) => AZUL.clone().lerp(QUENTE, clamp01(temp)).lerp(MORNA, 0.55 * erro);

// ---------- cena ----------
export const Chuveiro3D: React.FC<{ cues: Record<string, number>; modo?: string }> = ({ cues }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const cue: Cue = (k) => cues[k] ?? 999;
  const e = estado(t, cue);
  const cache = useCache();

  // ---- corte: a metade da frente some ----
  const cut = e.g ? 1 : ramp(t, cue("corte"), 1.2);
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, -1), 3), []);
  plane.constant = mix(3, 0.0, cut);
  const clip = useMemo(() => [plane], [plane]);
  const zc = plane.constant;
  const cortado = zc < 1.2;
  const zs = Math.min(zc, 1.2);

  const tex = useMemo(() => {
    const parede = azulejoTexture("#dcd6ca", "#bdb5a6", 6);
    parede.repeat.set(6, 4);
    return { parede };
  }, []);

  const corpoGeo = useMemo(() => new THREE.LatheGeometry(PERFIL, 72), []);
  const secaoD = useMemo(() => shapeGeo(SECAO_D), []);
  const secaoE = useMemo(() => {
    const g = shapeGeo(SECAO_D);
    g.scale(-1, 1, 1);
    return g;
  }, []);
  const espTudo = useMemo(() => new THREE.TubeGeometry(new Helice(0, 1), 260, 0.05, 10, false), []);
  const fq = Math.round(e.fAtivo * 50) / 50;
  const espAtivo = cache(`a${fq}`, () => new THREE.TubeGeometry(new Helice(0, fq), Math.max(20, Math.round(260 * fq)), 0.056, 10, false));

  // furos do espalhador
  const furos = useMemo(() => {
    const out: { x: number; z: number }[] = [];
    [[0.3, 7], [0.65, 14], [1.0, 20], [1.38, 26]].forEach(([r, n]) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + r;
        out.push({ x: Math.cos(a) * r, z: Math.sin(a) * r });
      }
    });
    return out;
  }, []);
  const pingos = useMemo(() => {
    const r = rng(23);
    return Array.from({ length: 90 }, () => ({ f: Math.floor(r() * 67), ph: r(), s: 0.03 + r() * 0.025, v: 0.85 + r() * 0.3 }));
  }, []);
  const redemoinho = useMemo(() => {
    const r = rng(31);
    return Array.from({ length: 40 }, () => ({ ph: r(), a: r() * Math.PI * 2, rr: 0.25 + r() * 1.0, s: 0.022 + r() * 0.02 }));
  }, []);
  const entrada = useMemo(() => {
    const r = rng(41);
    return Array.from({ length: 26 }, () => ({ ph: r(), off: (r() - 0.5) * 0.06, s: 0.02 + r() * 0.015 }));
  }, []);
  const vapor = useMemo(() => {
    const r = rng(53);
    return Array.from({ length: 18 }, () => ({ ph: r(), x: (r() - 0.5) * 3.2, z: (r() - 0.5) * 1.6, s: 0.12 + r() * 0.14 }));
  }, []);
  const poeira = useMemo(() => {
    const r = rng(7);
    return Array.from({ length: 46 }, () => ({ p: [r() * 10 - 5, r() * 6 - 0.5, r() * 4 - 1.8], v: [(r() - 0.5) * 0.05, 0.025 + r() * 0.04, (r() - 0.5) * 0.04], s: 0.008 + r() * 0.012, ph: r() * 6 }));
  }, []);

  // caminho da água: registro -> cano da parede -> câmara de pressão
  const canoCurva = useMemo(() => new THREE.CatmullRomCurve3([REG.clone().add(new THREE.Vector3(0, 0, 0.05)), new THREE.Vector3(REG.x, Y_CANO, PAREDE_Z + 0.12), new THREE.Vector3(-0.9, Y_CANO, PAREDE_Z + 0.12),
    new THREE.Vector3(-0.2, Y_CANO, -1.4), new THREE.Vector3(0, Y_CANO, -0.85), new THREE.Vector3(0, Y_CANO, -0.2)], false, "catmullrom", 0.2), []);
  // caminhos da corrente: parede -> fio -> contato fixo
  const fioE = useMemo(() => new THREE.CatmullRomCurve3([new THREE.Vector3(-0.6, Y_TOPO - 0.1, PAREDE_Z + 0.05), new THREE.Vector3(-0.35, Y_TOPO + 0.05, -1.4), new THREE.Vector3(-0.1, Y_TOPO + 0.04, -0.3),
    new THREE.Vector3(-0.15, Y_TOPO - 0.2, 0), new THREE.Vector3(-X_CONT, Y_FIXO + 0.22, 0), new THREE.Vector3(-X_CONT, Y_FIXO + 0.06, 0)]), []);
  const fioD = useMemo(() => new THREE.CatmullRomCurve3([new THREE.Vector3(-0.35, Y_TOPO - 0.1, PAREDE_Z + 0.05), new THREE.Vector3(-0.15, Y_TOPO + 0.05, -1.4), new THREE.Vector3(0.1, Y_TOPO + 0.04, -0.3),
    new THREE.Vector3(0.15, Y_TOPO - 0.2, 0), new THREE.Vector3(X_CONT, Y_FIXO + 0.22, 0), new THREE.Vector3(X_CONT, Y_FIXO + 0.06, 0)]), []);

  const { cam, livre } = camera(t, cue);
  const altos: THREE.Vector3[] = [];
  for (let y = Y_BOCA; y <= Y_TOPO + 0.01; y += 0.25) { const r = y > Y_TOPO - 0.7 ? 0.9 : 1.5; for (const a of [0, 1.57, 3.14, 4.71]) altos.push(new THREE.Vector3(Math.cos(a) * r, y, Math.min(Math.sin(a) * r, zc))); }
  for (let z = PAREDE_Z; z <= 0; z += 0.4) altos.push(new THREE.Vector3(0, Y_CANO + 0.1, z), new THREE.Vector3(-0.4, Y_TOPO + 0.05, z));
  altos.push(REG.clone().add(new THREE.Vector3(0, 0.35, 0)));
  const foco = [new THREE.Vector3(cam.tx, cam.ty, cam.tz)];

  // ---- partes móveis ----
  const estufa = e.estufa;
  const yPino = Y_DIAF + 0.04 + 0.12 * estufa;
  const yLam = Y_LAMINA + 0.2 * e.lamina;
  const corErro2 = e.erro2 > 0.5;
  const corAguaAgora = corAgua(e.temp, e.erro);
  const nivelPress = clamp01(e.fluxo * 3) * (e.g ? 1 : ramp(t, cue("passo_1") + 0.3, 0.6));
  const angReg = -e.reg * 1.9;
  const angChave = mix(-0.7, 0.7, e.inverno);
  const pCursor = espiral(e.fAtivo);
  const velPingo = 0.9 + 1.3 * Math.max(0, e.reg - 0.6);
  const nPingos = Math.round(90 * clamp01(e.fluxo / 1.2));

  return (
    <>
      <CameraRig cam={cam} baixo={300} altos={altos} foco={foco} ativo={livre} />
      <color attach="background" args={["#1b1a19"]} />
      <hemisphereLight args={["#f4efe6", "#2a2622", 0.8]} />
      <directionalLight position={[5, 9, 8]} intensity={1.3} color="#fff1dc" />
      <directionalLight position={[-7, 5, 6]} intensity={0.55} color="#c9d6e6" />
      <directionalLight position={[6, 4, -6]} intensity={0.5} color="#dfe6ee" />
      <pointLight position={[0, 2.3, 0.9]} intensity={(2.2 * e.brasa) * cut} distance={3.4} decay={2} color="#ff7a3a" />
      <pointLight position={[0, 3.75, 0.8]} intensity={(1.6 * e.faisca + 0.5 * e.bCont) * cut} distance={2.2} decay={2} color="#ffd27a" />
      <pointLight position={[0, 1.0, 1.0]} intensity={0.6 * e.bAgua} distance={3} decay={2} color="#ffb36b" />
      <pointLight position={[0, 2.6, 1.2]} intensity={1.8 * Math.max(e.erro, e.erro2)} distance={4} decay={2} color="#ff4a2a" />

      {/* parede de azulejo */}
      <mesh position={[0, 3, PAREDE_Z]}>
        <planeGeometry args={[40, 20]} />
        <meshStandardMaterial map={tex.parede} roughness={0.35} metalness={0.05} />
      </mesh>

      {/* registro na parede: canopla, castelo e cruzeta que gira */}
      <mesh position={[REG.x, REG.y, PAREDE_Z + 0.02]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.34, 0.34, 0.04, 36]} />
        <meshStandardMaterial color="#d8dce0" roughness={0.15} metalness={0.9} />
      </mesh>
      <mesh position={[REG.x, REG.y, PAREDE_Z + 0.16]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.1, 0.13, 0.26, 24]} />
        <meshStandardMaterial color="#cfd4d9" roughness={0.15} metalness={0.9} emissive={e.erro > 0.3 ? VERM : OURO} emissiveIntensity={0.6 * Math.max(e.bReg, e.erro)} />
      </mesh>
      <group position={[REG.x, REG.y, PAREDE_Z + 0.32]} rotation={[0, 0, angReg]}>
        {[0, Math.PI / 2].map((a, i) => (
          <mesh key={`cz${i}`} rotation={[0, 0, a]}>
            <boxGeometry args={[0.62, 0.08, 0.08]} />
            <meshStandardMaterial color="#e3e6e9" roughness={0.12} metalness={0.95} emissive={e.erro > 0.3 || corErro2 ? VERM : OURO} emissiveIntensity={0.9 * Math.max(e.bReg, e.erro)} />
          </mesh>
        ))}
        <mesh position={[0, 0, 0.05]}>
          <sphereGeometry args={[0.07, 16, 12]} />
          <meshStandardMaterial color="#e3e6e9" roughness={0.12} metalness={0.95} />
        </mesh>
      </group>
      {/* seta do giro do registro */}
      {e.bReg > 0.05 && (
        <mesh position={[REG.x, REG.y, PAREDE_Z + 0.36]} rotation={[0, 0, angReg + 0.6]}>
          <torusGeometry args={[0.46, 0.018, 8, 40, 2.2]} />
          <meshBasicMaterial color={e.erro > 0.3 ? "#ff6a4a" : "#F1C46B"} transparent opacity={0.85 * e.bReg} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      )}

      {/* cano: do registro até o braço do chuveiro */}
      <mesh>
        <tubeGeometry args={[canoCurva, 80, 0.11, 14, false]} />
        <meshStandardMaterial color="#d8dce0" roughness={0.2} metalness={0.85} clippingPlanes={clip} />
      </mesh>
      {/* água correndo no cano (bolinhas claras) */}
      {e.fluxo > 0.02 &&
        entrada.map((p, i) => {
          const k = (t * (0.35 + 0.25 * e.fluxo) + p.ph) % 1;
          const q = canoCurva.getPointAt(k);
          if (q.z > zc - 0.02) return null;
          return (
            <mesh key={`en${i}`} position={[q.x + p.off, q.y + p.off, q.z]}>
              <sphereGeometry args={[p.s * 2.2, 8, 6]} />
              <meshBasicMaterial color="#cfeaff" transparent opacity={0.55 * Math.min(1, e.fluxo)} />
            </mesh>
          );
        })}

      {/* fios da corrente, da parede até o topo */}
      {[fioE, fioD].map((c, i) => (
        <mesh key={`fio${i}`}>
          <tubeGeometry args={[c, 70, 0.035, 8, false]} />
          <meshStandardMaterial color={i ? "#2a2a2a" : "#8a2a22"} roughness={0.5} emissive={OURO} emissiveIntensity={0.5 * e.corrente * (0.5 + 0.5 * e.bCont)} />
        </mesh>
      ))}

      {/* ---- corpo do chuveiro (torno), por fora e por dentro ---- */}
      <mesh geometry={corpoGeo}>
        <meshStandardMaterial color="#f4f3f0" roughness={0.22} metalness={0.04} clippingPlanes={clip} side={THREE.FrontSide} />
      </mesh>
      <mesh geometry={corpoGeo} scale={[0.94, 1, 0.94]}>
        <meshStandardMaterial color="#dfe3e6" roughness={0.4} clippingPlanes={clip} side={THREE.BackSide} />
      </mesh>
      {/* seção da parede do corpo no plano do corte */}
      {cortado && (
        <group position={[0, 0, zs + 0.002]}>
          <mesh geometry={secaoD}>
            <meshStandardMaterial color={SECAO} roughness={0.8} side={THREE.DoubleSide} />
          </mesh>
          <mesh geometry={secaoE}>
            <meshStandardMaterial color={SECAO} roughness={0.8} side={THREE.DoubleSide} />
          </mesh>
        </group>
      )}

      {/* chave verão/inverno na lateral */}
      <group position={[CHAVE.x, CHAVE.y, CHAVE.z]} rotation={[0, 0, -Math.PI / 2]}>
        <mesh>
          <cylinderGeometry args={[0.24, 0.26, 0.14, 32]} />
          <meshStandardMaterial color="#e8e6e1" roughness={0.3} emissive={OURO} emissiveIntensity={0.7 * e.bChave} />
        </mesh>
        <group rotation={[0, angChave, 0]}>
          <mesh position={[0, 0.1, 0]}>
            <boxGeometry args={[0.1, 0.1, 0.4]} />
            <meshStandardMaterial color="#c9c4ba" roughness={0.35} emissive={OURO} emissiveIntensity={1.0 * e.bChave} />
          </mesh>
        </group>
      </group>
      {/* marcas da chave: verão (azul) e inverno (laranja) */}
      {([[-0.7, "#7fb6ff"], [0.7, "#ff9a4a"]] as [number, string][]).map(([a, cor], i) => (
        <mesh key={`mk${i}`} position={[CHAVE.x + 0.08, CHAVE.y + Math.sin(a) * 0.36, CHAVE.z + Math.cos(a) * 0.36]} rotation={[0, Math.PI / 2, 0]}>
          <circleGeometry args={[0.05, 16]} />
          <meshBasicMaterial color={cor} transparent opacity={0.4 + 0.6 * (i === 1 ? e.inverno : 1 - e.inverno)} />
        </mesh>
      ))}

      {/* ---- parte elétrica (em cima) ---- */}
      {/* câmara de pressão: água que entra e empurra a borrachinha */}
      {nivelPress > 0.01 && (
        <mesh position={[0, Y_PRESS0 + 0.15 * nivelPress, 0]}>
          <cylinderGeometry args={[1.2, 1.2, 0.3 * nivelPress, 48]} />
          <meshStandardMaterial color={AZUL} roughness={0.1} transparent opacity={0.6} emissive={AZUL} emissiveIntensity={0.3} clippingPlanes={clip} side={THREE.DoubleSide} />
        </mesh>
      )}
      {/* borrachinha (diafragma): disco que estufa */}
      <group position={[0, Y_DIAF, 0]}>
        <mesh scale={[1, 0.05 + 0.2 * estufa, 1]}>
          <sphereGeometry args={[1.18, 48, 16, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#2f3236" roughness={0.6} emissive={corErro2 ? VERM : OURO} emissiveIntensity={0.9 * e.bDiaf} side={THREE.DoubleSide} />
        </mesh>
        <mesh>
          <cylinderGeometry args={[1.22, 1.22, 0.04, 48]} />
          <meshStandardMaterial color="#26292c" roughness={0.6} />
        </mesh>
      </group>
      {/* setas da pressão empurrando a borrachinha */}
      {cortado && e.bDiaf > 0.05 && e.fluxo > 0.05 &&
        [-0.65, 0, 0.65].map((x, i) => {
          const k = (t * 1.4 + i / 3) % 1;
          return (
            <mesh key={`sp${i}`} position={[x, Y_PRESS0 + 0.05 + 0.25 * k, 0.3]}>
              <coneGeometry args={[0.07, 0.16, 3]} />
              <meshBasicMaterial color="#F1C46B" transparent opacity={0.9 * e.bDiaf * Math.sin(k * Math.PI)} />
            </mesh>
          );
        })}
      {/* pino que sobe com a borrachinha */}
      <mesh position={[0, (yPino + yLam) / 2, 0]}>
        <cylinderGeometry args={[0.05, 0.05, Math.max(0.05, yLam - yPino), 12]} />
        <meshStandardMaterial color="#b8bec4" roughness={0.3} metalness={0.7} emissive={OURO} emissiveIntensity={0.6 * e.bDiaf} />
      </mesh>
      {/* lâmina de contato (sobe e encosta nos contatos fixos) */}
      <mesh position={[0, yLam, 0]}>
        <boxGeometry args={[1.9, 0.05, 0.3]} />
        <meshStandardMaterial color="#c98a4a" roughness={0.3} metalness={0.8} emissive={corErro2 ? VERM : OURO} emissiveIntensity={0.8 * Math.max(e.bCont, 0.5 * e.corrente)} />
      </mesh>
      {[-X_CONT, X_CONT].map((x, i) => (
        <group key={`cf${i}`}>
          <mesh position={[x, Y_FIXO, 0]}>
            <boxGeometry args={[0.22, 0.12, 0.26]} />
            <meshStandardMaterial color="#d49a58" roughness={0.25} metalness={0.85} emissive={corErro2 ? VERM : OURO} emissiveIntensity={0.8 * e.bCont} />
          </mesh>
          {/* faísca quando fecha */}
          {e.faisca > 0.01 && (
            <mesh position={[x, Y_FIXO - 0.08, 0.05]} scale={0.3 + 0.8 * e.faisca}>
              <sphereGeometry args={[0.08, 16, 12]} />
              <meshBasicMaterial color="#ffe39a" transparent opacity={0.85 * e.faisca} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          )}
          {/* contatos abertos no fim: anel vermelho */}
          {e.erro2 > 0.05 && (
            <mesh position={[x, (Y_FIXO + yLam) / 2, 0.15]} scale={0.4 + 0.6 * ((t * 1.3) % 1)}>
              <torusGeometry args={[0.22, 0.015, 8, 32]} />
              <meshBasicMaterial color="#ff4a2a" transparent opacity={0.8 * e.erro2 * (1 - ((t * 1.3) % 1))} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          )}
        </group>
      ))}
      {/* placa que separa a parte elétrica */}
      <mesh position={[0, Y_SEP, 0]}>
        <cylinderGeometry args={[1.36, 1.36, 0.06, 48]} />
        <meshStandardMaterial color="#c6c1b7" roughness={0.6} clippingPlanes={clip} side={THREE.DoubleSide} />
      </mesh>
      {/* hastes (bornes): do alto até a espiral */}
      {[P_TOPO, P_MEIO, P_FUNDO].map((p, i) => {
        const aceso = i === 0 ? 1 : i === 1 ? e.inverno * e.curto : 1 - e.inverno * e.curto;
        return (
          <mesh key={`hs${i}`} position={[p.x, (Y_LAMINA + p.y) / 2, p.z]}>
            <cylinderGeometry args={[0.035, 0.035, Y_LAMINA - p.y, 10]} />
            <meshStandardMaterial color="#c99a5b" roughness={0.3} metalness={0.8} emissive={OURO} emissiveIntensity={0.7 * e.corrente * aceso * (0.4 + 0.6 * Math.max(e.bRes, e.bChave))} />
          </mesh>
        );
      })}

      {/* corrente: pontinhos dourados correndo pelos fios e pela espiral */}
      {e.corrente > 0.02 &&
        Array.from({ length: 18 }, (_, i) => {
          const k = (t * 0.6 + i / 18) % 1;
          const q = (i % 2 ? fioD : fioE).getPointAt(k);
          return (
            <mesh key={`cr${i}`} position={q}>
              <sphereGeometry args={[0.04, 8, 6]} />
              <meshBasicMaterial color="#ffe08a" transparent opacity={0.95 * e.corrente} />
            </mesh>
          );
        })}
      {e.corrente > 0.02 &&
        Array.from({ length: 22 }, (_, i) => {
          const k = (t * 0.22 + i / 22) % 1;
          const q = espiral(k * e.fAtivo);
          return (
            <mesh key={`ce${i}`} position={q}>
              <sphereGeometry args={[0.05, 8, 6]} />
              <meshBasicMaterial color="#fff0b0" transparent opacity={0.9 * e.corrente} />
            </mesh>
          );
        })}

      {/* ---- câmara de aquecimento ---- */}
      <mesh position={[0, (Y_SEP + Y_BOCA) / 2, 0]}>
        <cylinderGeometry args={[1.33, 1.5, Y_SEP - Y_BOCA - 0.06, 48]} />
        <meshStandardMaterial color={corAguaAgora} roughness={0.1} transparent opacity={0.2 + 0.3 * clamp01(e.fluxo)} emissive={corAguaAgora} emissiveIntensity={0.25 + 0.3 * e.bAgua} depthWrite={false} clippingPlanes={clip} side={THREE.DoubleSide} />
      </mesh>
      {/* espiral inteira (apagada) e o trecho por onde a corrente passa (em brasa) */}
      <mesh geometry={espTudo}>
        <meshStandardMaterial color="#8f8a84" roughness={0.35} metalness={0.8} />
      </mesh>
      <mesh geometry={espAtivo}>
        <meshStandardMaterial color="#b0472a" roughness={0.4} metalness={0.4} emissive={new THREE.Color("#ff5a1f").lerp(OURO, 0.25 * e.bRes)} emissiveIntensity={0.15 + 1.6 * e.brasa} />
      </mesh>
      {e.brasa > 0.05 && (
        <mesh position={[0, (Y_ESP0 + Y_ESP1) / 2 + (1 - e.fAtivo) * 0.5, 0]} scale={[1, 0.6 * e.fAtivo + 0.2, 1]}>
          <sphereGeometry args={[1.2, 24, 16]} />
          <meshBasicMaterial color="#ff7a3a" transparent opacity={0.12 * e.brasa} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      )}
      {/* cursor da chave: até onde a corrente vai no fio */}
      {e.corrente > 0.02 && (
        <mesh position={pCursor} scale={1 + 0.4 * e.bChave}>
          <sphereGeometry args={[0.1, 16, 12]} />
          <meshBasicMaterial color="#F1C46B" transparent opacity={0.6 + 0.4 * e.bChave} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      )}
      {/* água rodando em volta da espiral */}
      {cortado && e.fluxo > 0.02 &&
        redemoinho.map((p, i) => {
          const k = (t * (0.3 + 0.35 * e.fluxo) + p.ph) % 1;
          const a = p.a + k * 5;
          const y = mix(Y_SEP - 0.08, Y_BOCA + 0.08, k);
          const c = corAgua(e.temp * clamp01(k * 1.5), e.erro);
          return (
            <mesh key={`rd${i}`} position={[Math.cos(a) * p.rr, y, Math.sin(a) * p.rr * 0.5 + 0.2]}>
              <sphereGeometry args={[p.s, 8, 6]} />
              <meshBasicMaterial color={c} transparent opacity={0.85 * Math.min(1, e.fluxo) * Math.sin(k * Math.PI)} />
            </mesh>
          );
        })}

      {/* espalhador com os furinhos */}
      <mesh position={[0, Y_BOCA + 0.04, 0]}>
        <cylinderGeometry args={[1.69, 1.69, 0.08, 64]} />
        <meshStandardMaterial color="#e9e7e2" roughness={0.3} clippingPlanes={clip} side={THREE.DoubleSide} />
      </mesh>
      {furos.map((f, i) => (
        <mesh key={`fu${i}`} position={[f.x, Y_BOCA - 0.002, f.z]} rotation={[Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.035, 10]} />
          <meshBasicMaterial color="#4b4f54" side={THREE.DoubleSide} />
        </mesh>
      ))}
      {/* pingos caindo */}
      {pingos.slice(0, nPingos).map((p, i) => {
        const f = furos[p.f];
        const k = (t * 0.55 * velPingo * p.v + p.ph) % 1;
        const y = Y_BOCA - 0.05 - k * k * 3.6;
        const c = corAgua(e.temp, e.erro);
        return (
          <mesh key={`pg${i}`} position={[f.x * (1 + k * 0.25), y, f.z * (1 + k * 0.25)]} scale={[1, 1.8 + 1.4 * Math.max(0, e.reg - 0.8), 1]}>
            <sphereGeometry args={[p.s, 8, 6]} />
            <meshStandardMaterial color={c} emissive={c} emissiveIntensity={0.55} roughness={0.1} transparent opacity={0.9 * (1 - k * 0.6)} />
          </mesh>
        );
      })}
      {/* vapor quando a água tá quente */}
      {e.temp > 0.55 &&
        vapor.map((p, i) => {
          const k = (t * 0.18 + p.ph) % 1;
          return (
            <mesh key={`va${i}`} position={[p.x * (1 + k), Y_BOCA - 1.6 + k * 1.4, p.z * (1 + k) + 0.4]} scale={1 + k * 1.5}>
              <sphereGeometry args={[p.s, 10, 8]} />
              <meshBasicMaterial color="#ffffff" transparent opacity={0.14 * clamp01((e.temp - 0.55) * 3) * Math.sin(k * Math.PI)} depthWrite={false} />
            </mesh>
          );
        })}
      {/* água morna (erro): anel vermelho na câmara */}
      {cortado && e.erro > 0.05 && (
        <mesh position={[0, 2.25, 0.4]} scale={0.5 + 0.6 * ((t * 1.1) % 1)}>
          <torusGeometry args={[1.35, 0.02, 8, 48]} />
          <meshBasicMaterial color="#ff4a2a" transparent opacity={0.8 * e.erro * (1 - ((t * 1.1) % 1))} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      )}

      {poeira.map((p, i) => {
        const x = p.p[0] + p.v[0] * t;
        const y = ((p.p[1] + p.v[1] * t + 0.5) % 6.2) - 0.5;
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
