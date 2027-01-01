// Cena 3D "Por que girar o botão deixa o pão mais escuro?" (Reels #114, GUT #234). Tudo desenhado em código:
// torradeira pop-up em corte (a metade da frente some). À esquerda, a fenda com o pão em cima do suporte, a placa de mica
// e os fios de nicromo em zigue-zague; à direita, a câmara do mecanismo: o braço da alavanca que sai pela lateral, a mola
// que puxa o suporte pra cima, a chapinha de metal que encosta no eletroímã, os contatos e a placa de circuito com o
// capacitor (que enche de carga) e o resistor variável ligado ao botão de tostar.
// Fase 1: a alavanca desce, os contatos fecham, os fios ficam vermelhos, o eletroímã segura, o pão doura, o capacitor
// enche; cheio, o ímã solta e a mola joga o pão pra cima. Fase 2 (a resposta): o calor dos fios é o mesmo; o botão gira,
// o capacitor enche mais devagar e o pão fica mais escuro.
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
// subida da mola: passa um pouco do ponto e assenta (amortecido, uma vez só)
const salto = (x: number) => {
  const k = clamp01(x);
  return 1 - Math.pow(1 - k, 3) + Math.sin(k * Math.PI) * 0.12 * (1 - k);
};
const rng = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};
const pulso = (t: number, at: number, sobe = 0.25, fica = 1.2, desce = 0.5) => ramp(t, at, sobe) * (1 - ramp(t, at + fica, desce));

// ---------- medidas (unidades da torradeira; o grupo é escalado por S; o corte tira a metade z > 0) ----------
const S = 0.7;
const XE = -1.65; // parede da esquerda
const XD = 1.95; // parede da direita
const Y0 = 0.15; // fundo
const Y1 = 2.25; // tampa
const ZB = -0.8; // parede de trás
const X_DIV = 0.62; // divisória entre a fenda e o mecanismo
const FENDA = { x0: -1.35, x1: 0.42, z0: -0.56, z1: -0.18 };
const X_PAO = -0.47;
const Z_PAO = -0.45; // o pão vai de Z_PAO a Z_PAO + 0.18
const Z_FIO = -0.17; // fios de nicromo na frente do pão
const Z_MEC = -0.35; // braço, mola e ímã
const CY_CIMA = 1.18; // suporte em cima (pão pra fora)
const CY_BAIXO = 0.5; // suporte embaixo (alavanca abaixada)
const X_MOLA = 0.72;
const X_IMA = 1.02;
const X_ROD = 0.84;
const PLACA = { x0: 1.1, x1: 1.88, y0: 0.26, y1: 2.02, z: -0.7 };
const X_CAP = 1.52;
const Y_CAP = 1.42;
const H_CAP = 0.46;
const X_POT = 1.52;
const Y_POT = 0.4;
const X_CONT = 1.3;
const Y_CONT = 0.78;
const W = (x: number, y: number, z: number) => new THREE.Vector3(x * S, y * S, z * S);

type Cue = (k: string) => number;
// início das cartelas do fim: cue "parte2" ou, sem ele, o começo da penúltima linha ("Ele só muda a velocidade...")
export const fimP2 = (cue: Cue) => Math.min(cue("parte2"), cue("botao_gira") - 0.9);

// títulos: cada um entra no seu cue e fica TITULO_DUR s; com título na tela, a câmera deixa o terço de cima livre
export const TITULO_DUR = 1.9;
export const inicios = (cue: Cue) => [0.12, cue("passo_1"), cue("resistencia_acende"), cue("passo_2"), cue("passo_3"), cue("pao_sobe"), cue("erro_revela")];
export const janelas = (cue: Cue) => {
  const ini = inicios(cue);
  const f = fimP2(cue) - 0.15;
  return ini.map((de, i) => [de, Math.min(ini[i + 1] ?? 999, de + TITULO_DUR, f)] as [number, number]).filter(([de, ate]) => de < 900 && ate > de);
};
const comTitulo = (t: number, cue: Cue) => t >= fimP2(cue) - 0.1 || janelas(cue).some(([de, ate]) => t >= de - 0.08 && t < ate + 0.08);

// ---------- carga do capacitor (0 vazio, 1 cheio), integrada quadro a quadro ----------
function taxa(t: number, cue: Cue) {
  if (t < cue("passo_1") - 0.1) return 0.32; // gancho
  if (t < cue("erro_revela") - 0.1) return t >= cue("capacitor_enche") - 0.2 && t < cue("ima_solta") ? 1 / Math.max(1, cue("ima_solta") - cue("capacitor_enche") + 0.2) : 0;
  // fase 2: mesma velocidade até o botão girar; depois, bem mais devagar
  return mix(0.2, 0.065, ramp(t, cue("botao_gira"), 1.0));
}
function carga(t: number, cue: Cue) {
  const dt = 1 / 30;
  let q = 0;
  let x = 0;
  if (t >= cue("erro_revela") - 0.1) {
    x = cue("erro_revela") - 0.1;
    q = 0.1;
  } else if (t >= cue("passo_1") - 0.1) {
    x = cue("passo_1") - 0.1;
    q = 0;
    if (t >= cue("ima_solta")) return Math.max(0, 1 - (t - cue("ima_solta")) / 0.6); // descarrega ao soltar
  } else q = 0.2;
  for (; x < t; x += dt) q = Math.min(1, q + taxa(x, cue) * dt);
  return q;
}

// ---------- estado no instante t ----------
export function estado(t: number, cue: Cue) {
  const g = t < cue("passo_1") - 0.1; // gancho e promessa: já funcionando, o botão girando e o pão escurecendo
  const f = g ? 0 : t < cue("erro_revela") - 0.1 ? 1 : 2;
  const q = carga(t, cue);
  const v = taxa(t, cue); // velocidade das cargas no fio da placa
  // suporte do pão (y do braço)
  let cy = CY_BAIXO;
  if (f === 1) {
    const desce = ramp(t, cue("passo_1") + 0.15, 0.9);
    const sobe = salto((t - (cue("pao_sobe") - 0.08)) / 0.55);
    cy = t < cue("pao_sobe") - 0.08 ? mix(CY_CIMA, CY_BAIXO, desce) : mix(CY_BAIXO, CY_CIMA, sobe);
  }
  const abaixada = clamp01((CY_CIMA - cy) / (CY_CIMA - CY_BAIXO));
  // contatos fechados e corrente nos fios
  const fecha = g || f === 2 ? 1 : ramp(t, cue("contatos_fecham") - 0.1, 0.25) * (1 - ramp(t, cue("pao_sobe") - 0.1, 0.2));
  const brasa = g || f === 2 ? 1 : fecha * ramp(t, cue("contatos_fecham") + 0.2, Math.max(0.6, cue("resistencia_acende") - cue("contatos_fecham")));
  // eletroímã ligado (segura a chapinha)
  const ima = g || f === 2 ? 1 : ramp(t, cue("passo_2") - 0.3, 0.4) * (1 - ramp(t, cue("ima_solta"), 0.15)) * (abaixada > 0.95 ? 1 : 0.3);
  // botão de tostar (ângulo do ponteiro)
  const giro = g ? mix(-0.9, 0.9, ramp(t, 0.3, 3.4)) : f === 1 ? -0.2 : mix(-0.2, 1.5, ramp(t, cue("botao_gira"), 1.3));
  // cor do pão: 0 branco, 0.5 dourado, 1 escuro
  const tosta = g
    ? mix(0.25, 0.78, ramp(t, 0.3, 3.4))
    : f === 1
      ? 0.5 * ramp(t, cue("resistencia_acende") + 0.3, Math.max(1, cue("pao_sobe") - cue("resistencia_acende") - 0.6))
      : mix(0.3, 0.55, ramp(t, cue("erro_revela"), 3.5)) + 0.42 * ramp(t, cue("botao_gira") + 0.4, Math.max(1.5, cue("pao_escurece") - cue("botao_gira") + 0.8));
  // destaques
  const bCorte = pulso(t, cue("corte") - 0.1, 0.25, 1.4, 0.5);
  const bHook = pulso(t, cue("hook_torradeira") - 0.1, 0.2, 2.2, 0.5);
  const bProm = pulso(t, cue("erro_promessa") - 0.1, 0.25, 1.6, 0.5);
  const bAlav = g ? 0 : pulso(t, cue("passo_1") - 0.1, 0.2, 1.8, 0.5);
  const bCont = g ? 0 : pulso(t, cue("contatos_fecham") - 0.1, 0.15, 1.2, 0.5);
  const bRes = g ? 0 : pulso(t, cue("resistencia_acende") - 0.1, 0.2, 1.4, 0.5);
  const bIma = g ? 0 : pulso(t, cue("passo_2") - 0.1, 0.2, 2.2, 0.5);
  const bDoura = g ? 0 : pulso(t, cue("pao_doura") - 0.1, 0.25, 1.4, 0.5);
  const bCap = g ? 0 : Math.max(pulso(t, cue("passo_3") - 0.1, 0.2, 1.0, 0.4), pulso(t, cue("capacitor_enche") - 0.1, 0.2, 2.6, 0.5));
  const bSolta = f === 1 ? pulso(t, cue("ima_solta") - 0.05, 0.12, 0.9, 0.5) : 0;
  const bMola = f === 1 ? pulso(t, cue("pao_sobe") - 0.1, 0.2, 1.4, 0.5) : 0;
  const bRevela = f === 2 ? pulso(t, cue("erro_revela") - 0.1, 0.2, 2.6, 0.5) : 0;
  const bBotao = f === 2 ? pulso(t, cue("botao_gira") - 0.1, 0.2, 2.4, 0.6) : 0;
  const bEscuro = f === 2 ? pulso(t, cue("pao_escurece") - 0.1, 0.25, 2.2, 0.6) : 0;
  const bCheio = f === 1 ? ramp(t, cue("ima_solta") - 0.3, 0.25) * (1 - ramp(t, cue("ima_solta") + 0.3, 0.3)) : 0;
  return { g, f, q, v, cy, abaixada, fecha, brasa, ima, giro, tosta, bCorte, bHook, bProm, bAlav, bCont, bRes, bIma, bDoura, bCap, bSolta, bMola, bRevela, bBotao, bEscuro, bCheio };
}

// ---------- câmera ----------
type Cam = { az: number; el: number; dist: number; tx: number; ty: number; tz: number };
type Shot = { at: number; a: Cam; b: Cam; dur?: number };
const C = (az: number, el: number, dist: number, tx: number, ty: number, tz: number): Cam => ({ az, el: el + 0.16, dist: dist * 2.0, tx: tx * S, ty: ty * S, tz: tz * S });

function shots(cue: Cue): Shot[] {
  const fp = fimP2(cue);
  const list: Shot[] = [
    // gancho: já em corte, o botão girando e o pão escurecendo
    { at: 0, a: C(0.28, 0.12, 4.2, 0.1, 1.2, 0), b: C(0.16, 0.12, 3.9, 0.1, 1.2, 0) },
    { at: cue("corte") - 0.08, a: C(-0.3, 0.16, 4.5, 0.1, 1.2, 0), b: C(-0.2, 0.15, 4.2, 0.1, 1.2, 0) },
    { at: cue("erro_promessa") - 0.08, a: C(0.35, 0.18, 4.4, 0.2, 1.1, 0), b: C(0.25, 0.17, 4.1, 0.2, 1.1, 0) },
    // alavanca, contatos e fios
    { at: cue("passo_1") - 0.08, a: C(0.45, 0.14, 4.2, 0.6, 1.1, 0), b: C(0.35, 0.13, 3.9, 0.6, 1.1, 0) },
    { at: cue("contatos_fecham") - 0.08, a: C(0.3, 0.1, 4.0, 0.9, 0.9, 0), b: C(0.22, 0.1, 3.8, 0.9, 0.9, 0) },
    { at: cue("resistencia_acende") - 0.08, a: C(-0.3, 0.12, 4.2, -0.3, 1.1, 0), b: C(-0.22, 0.12, 3.9, -0.3, 1.1, 0) },
    // o eletroímã e o pão dourando
    { at: cue("passo_2") - 0.08, a: C(0.35, 0.08, 4.0, 0.8, 0.8, 0), b: C(0.27, 0.08, 3.8, 0.8, 0.8, 0) },
    { at: cue("pao_doura") - 0.08, a: C(-0.3, 0.12, 4.2, -0.3, 1.1, 0), b: C(-0.22, 0.12, 3.9, -0.3, 1.1, 0) },
    // o capacitor
    { at: cue("passo_3") - 0.08, a: C(0.4, 0.14, 4.2, 1.0, 1.2, 0), b: C(0.3, 0.14, 3.9, 1.0, 1.2, 0) },
    { at: cue("capacitor_enche") - 0.08, a: C(-0.25, 0.14, 4.0, 1.0, 1.2, 0), b: C(-0.18, 0.14, 3.8, 1.0, 1.2, 0) },
    // o ímã solta e a mola joga o pão
    { at: cue("ima_solta") - 0.08, a: C(0.3, 0.1, 4.2, 0.6, 1.0, 0), b: C(0.22, 0.1, 3.9, 0.6, 1.0, 0) },
    { at: cue("pao_sobe") - 0.08, a: C(-0.35, 0.16, 4.6, 0.1, 1.3, 0), b: C(-0.25, 0.16, 4.3, 0.1, 1.3, 0) },
    // a resposta
    { at: cue("erro_revela") - 0.08, a: C(0.35, 0.12, 4.6, 0.2, 1.1, 0), b: C(0.25, 0.12, 4.3, 0.2, 1.1, 0) },
    // fim (cartelas em cima): a torradeira no meio-baixo, o botão girando e o pão escurecendo
    { at: fp - 0.05, a: C(0.35, 0.16, 5.6, 0.2, 1.1, 0), b: C(0.25, 0.15, 5.2, 0.2, 1.1, 0) },
    { at: cue("pao_escurece") - 0.05, a: C(-0.3, 0.16, 5.4, 0.1, 1.1, 0), b: C(-0.22, 0.16, 5.1, 0.1, 1.1, 0) },
    { at: cue("end") - 0.05, a: C(0.5, 0.18, 6.0, 0.2, 1.1, 0), b: C(0.0, 0.18, 6.0, 0.2, 1.1, 0), dur: 5 },
  ];
  // com título: alvo mais alto e mais longe (a torradeira ocupa do meio da tela para baixo)
  const alto = (c: Cam): Cam => ({ ...c, el: Math.min(c.el, 0.26), ty: Math.max(c.ty + 0.15, 0.95), dist: Math.max(c.dist, 8.4) });
  return list.filter((s) => s.at < 900).map((s) => ({ ...s, a: alto(s.a), b: alto(s.b) })).sort((x, y) => x.at - y.at);
}

// closes: valem quando não há título na tela
function perto(cue: Cue): Shot[] {
  const list: Shot[] = [
    { at: 0, a: C(0.25, 0.12, 3.4, 0.1, 1.1, 0), b: C(0.15, 0.12, 3.2, 0.1, 1.1, 0) },
    { at: cue("corte") - 0.08, a: C(-0.3, 0.14, 3.6, 0.1, 1.1, 0), b: C(-0.22, 0.14, 3.3, 0.1, 1.1, 0) },
    // o botão, onde mora a pergunta
    { at: cue("erro_promessa") + 0.5, a: C(0.3, 0.06, 2.6, 1.3, 0.55, 0), b: C(0.22, 0.06, 2.4, 1.3, 0.55, 0) },
    // a alavanca descendo
    { at: cue("passo_1") + 1.0, a: C(0.4, 0.08, 2.8, 1.2, 0.85, 0), b: C(0.3, 0.08, 2.6, 1.2, 0.85, 0) },
    // os fios ficando vermelhos
    { at: cue("resistencia_acende") + 0.9, a: C(-0.3, 0.08, 2.9, -0.45, 1.15, 0), b: C(-0.22, 0.08, 2.7, -0.45, 1.15, 0) },
    // o eletroímã segurando a chapinha
    { at: cue("passo_2") + 0.9, a: C(0.35, 0.05, 2.5, 1.0, 0.5, 0), b: C(0.27, 0.05, 2.3, 1.0, 0.5, 0) },
    // o pão dourando
    { at: cue("pao_doura") + 0.5, a: C(-0.3, 0.1, 2.9, -0.45, 1.2, 0), b: C(-0.22, 0.1, 2.7, -0.45, 1.2, 0) },
    // o capacitor enchendo
    { at: cue("passo_3") + 0.9, a: C(0.35, 0.1, 2.5, 1.45, 1.35, 0), b: C(0.27, 0.1, 2.3, 1.45, 1.35, 0) },
    // o ímã soltando
    { at: cue("ima_solta") + 0.3, a: C(0.3, 0.06, 2.7, 0.95, 0.6, 0), b: C(0.22, 0.06, 2.5, 0.95, 0.6, 0) },
    // o pão pulando
    { at: cue("pao_sobe") + 0.6, a: C(-0.3, 0.14, 3.4, -0.3, 1.5, 0), b: C(-0.22, 0.14, 3.2, -0.3, 1.5, 0) },
    // a resposta: os fios com o mesmo calor
    { at: cue("erro_revela") + 1.0, a: C(-0.3, 0.08, 3.0, -0.2, 1.1, 0), b: C(-0.22, 0.08, 2.8, -0.2, 1.1, 0) },
  ];
  const longe = (c: Cam): Cam => ({ ...c, dist: c.dist * 1.1 });
  return list.filter((s) => s.at < 900).map((s, i) => (i <= 1 ? s : { ...s, a: longe(s.a), b: longe(s.b) })).sort((x, y) => x.at - y.at);
}

export const impactos = (cue: Cue) => [cue("corte"), cue("contatos_fecham"), cue("resistencia_acende"), cue("ima_solta"), cue("pao_sobe"), cue("erro_revela"), cue("pao_escurece")];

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
function bancadaTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  const r = rng(43);
  g.fillStyle = "#8a6a4c";
  g.fillRect(0, 0, 512, 512);
  for (let k = 0; k < 70; k++) {
    const y = r() * 512;
    g.strokeStyle = `rgba(${60 + r() * 40},${40 + r() * 25},${24 + r() * 16},${0.18 + r() * 0.25})`;
    g.lineWidth = 1 + r() * 3;
    g.beginPath();
    g.moveTo(0, y);
    g.bezierCurveTo(170, y + (r() - 0.5) * 20, 340, y + (r() - 0.5) * 20, 512, y + (r() - 0.5) * 10);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
// miolo do pão: poros claros e escuros (a cor vem do material)
function mioloTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const r = rng(71);
  g.fillStyle = "#ffffff";
  g.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 700; k++) {
    const tom = 150 + Math.floor(r() * 90);
    g.fillStyle = `rgba(${tom},${tom},${tom},${0.25 + r() * 0.45})`;
    g.beginPath();
    g.ellipse(r() * 256, r() * 256, 1 + r() * 3.5, 1 + r() * 2.2, r() * 3, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const OURO = new THREE.Color("#F1C46B");
const VERM = new THREE.Color("#E8573F");
const LARANJA = new THREE.Color("#ff7a2e");
const PAO_BRANCO = new THREE.Color("#f3e2bd");
const PAO_DOURADO = new THREE.Color("#d3924a");
const PAO_ESCURO = new THREE.Color("#5a2f14");
const CASCA_B = new THREE.Color("#c98a45");
const CASCA_E = new THREE.Color("#3a1d0c");
const corPao = (k: number) => (k < 0.5 ? PAO_BRANCO.clone().lerp(PAO_DOURADO, k / 0.5) : PAO_DOURADO.clone().lerp(PAO_ESCURO, (k - 0.5) / 0.5));
const corCasca = (k: number) => CASCA_B.clone().lerp(CASCA_E, clamp01(k * 0.9));

const moldura = (pts: number[][], k: number) =>
  pts.map(([x, y, w, h], i) => (
    <mesh key={`m${i}`} position={[x, y, 0.004]}>
      <planeGeometry args={[w, h]} />
      <meshStandardMaterial color="#8d939a" roughness={0.6} side={THREE.DoubleSide} emissive={OURO} emissiveIntensity={0.55 * k} />
    </mesh>
  ));

// fio de nicromo em zigue-zague (na frente do pão)
function zigue(x0: number, x1: number, y0: number, y1: number, n: number) {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const x = mix(x0, x1, i / n);
    const y = i % 2 ? y1 : y0;
    pts.push(new THREE.Vector3(x, y, 0), new THREE.Vector3(x + (x1 - x0) / n / 2, y, 0));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, "catmullrom", 0.02), n * 24, 0.016, 6, false);
}

// ---------- cena ----------
export const Torradeira3D: React.FC<{ cues: Record<string, number>; modo?: string }> = ({ cues }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const cue: Cue = (k) => cues[k] ?? 999;
  const e = estado(t, cue);

  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, -1), 0), []);
  const clip = useMemo(() => [plane], [plane]);
  const tex = useMemo(() => {
    const m = bancadaTexture();
    m.repeat.set(2, 2);
    const mi = mioloTexture();
    mi.repeat.set(1.5, 1.5);
    return { m, mi };
  }, []);

  const geo = useMemo(() => {
    const p = new THREE.Shape();
    p.moveTo(-0.72, 0);
    p.lineTo(0.72, 0);
    p.lineTo(0.72, 1.0);
    p.bezierCurveTo(0.92, 1.3, 0.55, 1.5, 0.2, 1.38);
    p.bezierCurveTo(0.06, 1.46, -0.06, 1.46, -0.2, 1.38);
    p.bezierCurveTo(-0.55, 1.5, -0.92, 1.3, -0.72, 1.0);
    p.closePath();
    const pao = new THREE.ExtrudeGeometry(p, { depth: 0.14, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 18 });
    const fio = zigue(FENDA.x0 + 0.08, FENDA.x1 - 0.12, CY_BAIXO + 0.12, 1.92, 14);
    // mola: hélice de altura 1 (escalada pela distância até a âncora)
    const hel: THREE.Vector3[] = [];
    for (let i = 0; i <= 240; i++) {
      const a = (i / 240) * Math.PI * 2 * 11;
      hel.push(new THREE.Vector3(Math.cos(a) * 0.07, i / 240, Math.sin(a) * 0.07));
    }
    const mola = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(hel), 480, 0.012, 6, false);
    return { pao, fio, mola };
  }, []);

  // partículas
  const calor = useMemo(() => {
    const r = rng(23);
    return Array.from({ length: 26 }, () => ({ x: mix(FENDA.x0 + 0.1, FENDA.x1 - 0.1, r()), ph: r(), s: 0.018 + r() * 0.02 }));
  }, []);
  const migalhas = useMemo(() => {
    const r = rng(31);
    return Array.from({ length: 22 }, () => ({ x: mix(FENDA.x0, FENDA.x1, r()), z: mix(-0.6, -0.15, r()), s: 0.012 + r() * 0.02 }));
  }, []);
  const poeiraAr = useMemo(() => {
    const r = rng(9);
    return Array.from({ length: 36 }, () => ({ p: [r() * 8 - 4, r() * 4, r() * 4 - 2.4], v: [(r() - 0.5) * 0.04, 0.015 + r() * 0.03, (r() - 0.5) * 0.03], s: 0.006 + r() * 0.01, ph: r() * 6 }));
  }, []);

  const { cam, livre } = camera(t, cue);
  const cy = e.cy;
  const altos: THREE.Vector3[] = [W(XE, Y1, 0), W(XD + 0.4, Y1, 0), W(X_PAO, cy + 1.5, Z_PAO), W(XE, Y1, ZB), W(XD, Y1, ZB)];
  const foco = [W(0.1, 0.0, 0)];

  const brilho = 0.15 + 1.6 * e.brasa;
  const corFio = new THREE.Color("#7a5a48").lerp(LARANJA, clamp01(e.brasa * 1.2));
  const pao = corPao(e.tosta);
  const casca = corCasca(e.tosta);
  const anelK = (t * 0.8) % 1;
  const anelPerg = Math.max(e.bProm, e.bHook * 0.6);
  const molaLen = Math.max(0.2, 2.05 - cy);
  // cargas correndo no fio da placa (do botão até o capacitor)
  const uCarga = t * (0.25 + 1.6 * e.v);

  return (
    <>
      <CameraRig cam={cam} baixo={300} altos={altos} foco={foco} ativo={livre} />
      <color attach="background" args={["#1b1714"]} />
      <hemisphereLight args={["#f4efe6", "#2a2622", 0.85]} />
      <directionalLight position={[5, 9, 8]} intensity={1.15} color="#fff1dc" />
      <directionalLight position={[-7, 5, 6]} intensity={0.55} color="#c9d6e6" />
      <directionalLight position={[4, 3, -6]} intensity={0.45} color="#dfe6ee" />
      <pointLight position={[X_PAO * S, 1.2 * S, 0.5]} intensity={0.2 + 1.5 * e.brasa} distance={2.2} decay={2} color="#ff8a4a" />
      <pointLight position={[1.4 * S, 1.2 * S, 1.1]} intensity={0.7} distance={3.0} decay={2} color="#fff1dc" />

      {/* bancada de madeira */}
      <mesh position={[0, -0.002, -0.5]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[12, 8]} />
        <meshStandardMaterial map={tex.m} roughness={0.7} />
      </mesh>
      {/* prato com uma torrada ao fundo, para dar escala */}
      <group position={[-1.95, 0, -1.2]}>
        <mesh position={[0, 0.02, 0]}>
          <cylinderGeometry args={[0.42, 0.36, 0.04, 36]} />
          <meshStandardMaterial color="#f1ece4" roughness={0.35} />
        </mesh>
        <mesh geometry={geo.pao} position={[-0.2, 0.05, 0.25]} rotation={[-Math.PI / 2, 0, 0.4]} scale={0.32}>
          <meshStandardMaterial attach="material-0" map={tex.mi} color={corPao(0.55)} roughness={0.9} />
          <meshStandardMaterial attach="material-1" color={corCasca(0.55)} roughness={0.8} />
        </mesh>
      </group>

      <group scale={S}>
        {/* ===== carcaça de aço escovado, em corte: fundo, paredes e tampa (a tampa deixa a fenda aberta) ===== */}
        {[
          [(XE + XD) / 2, Y0 + 0.03, ZB / 2, XD - XE, 0.06, -ZB],
          [XE + 0.03, (Y0 + Y1) / 2, ZB / 2, 0.06, Y1 - Y0, -ZB],
          [XD - 0.03, (Y0 + Y1) / 2, ZB / 2, 0.06, Y1 - Y0, -ZB],
          [(XE + FENDA.x0) / 2, Y1 - 0.03, ZB / 2, FENDA.x0 - XE, 0.06, -ZB],
          [(FENDA.x1 + XD) / 2, Y1 - 0.03, ZB / 2, XD - FENDA.x1, 0.06, -ZB],
          [(FENDA.x0 + FENDA.x1) / 2, Y1 - 0.03, FENDA.z1 / 2, FENDA.x1 - FENDA.x0, 0.06, -FENDA.z1],
          [(FENDA.x0 + FENDA.x1) / 2, Y1 - 0.03, (ZB + FENDA.z0) / 2, FENDA.x1 - FENDA.x0, 0.06, FENDA.z0 - ZB],
        ].map(([x, y, z, w, h, d], i) => (
          <mesh key={`cx${i}`} position={[x, y, z]}>
            <boxGeometry args={[w, h, d]} />
            <meshStandardMaterial color="#b7bcc3" roughness={0.6} metalness={0.55} clippingPlanes={clip} side={THREE.DoubleSide} />
          </mesh>
        ))}
        {/* fundo escuro de dentro */}
        <mesh position={[(XE + XD) / 2, (Y0 + Y1) / 2, ZB + 0.03]}>
          <planeGeometry args={[XD - XE - 0.1, Y1 - Y0 - 0.1]} />
          <meshStandardMaterial color="#17181b" roughness={0.9} />
        </mesh>
        {/* divisória entre a fenda e o mecanismo */}
        <mesh position={[X_DIV, (Y0 + Y1) / 2, ZB / 2]}>
          <boxGeometry args={[0.04, Y1 - Y0, -ZB]} />
          <meshStandardMaterial color="#6e737a" roughness={0.6} metalness={0.4} clippingPlanes={clip} side={THREE.DoubleSide} />
        </mesh>
        {moldura([[(XE + XD) / 2, Y1 - 0.02, XD - XE, 0.05], [(XE + XD) / 2, Y0 + 0.02, XD - XE, 0.05], [XE + 0.02, (Y0 + Y1) / 2, 0.05, Y1 - Y0], [XD - 0.02, (Y0 + Y1) / 2, 0.05, Y1 - Y0]], e.bCorte)}
        {/* pezinhos pretos */}
        {[XE + 0.3, XD - 0.3].map((x, i) => (
          <mesh key={`pe${i}`} position={[x, Y0 / 2, -0.4]}>
            <cylinderGeometry args={[0.1, 0.12, Y0, 16]} />
            <meshStandardMaterial color="#1c1c1e" roughness={0.6} />
          </mesh>
        ))}
        {/* bandeja de migalhas */}
        <mesh position={[(FENDA.x0 + FENDA.x1) / 2, Y0 + 0.09, -0.4]}>
          <boxGeometry args={[FENDA.x1 - FENDA.x0, 0.03, 0.5]} />
          <meshStandardMaterial color="#8e949b" roughness={0.5} metalness={0.5} clippingPlanes={clip} side={THREE.DoubleSide} />
        </mesh>
        {migalhas.map((m, i) => (
          <mesh key={`mg${i}`} position={[m.x, Y0 + 0.115, m.z]}>
            <sphereGeometry args={[m.s, 6, 5]} />
            <meshStandardMaterial color="#b77b3e" roughness={0.9} />
          </mesh>
        ))}

        {/* ===== a fenda: mica, pão e fios de nicromo ===== */}
        <mesh position={[(FENDA.x0 + FENDA.x1) / 2, (CY_BAIXO + 1.95) / 2 + 0.03, Z_FIO - 0.02]}>
          <planeGeometry args={[FENDA.x1 - FENDA.x0, 1.95 - CY_BAIXO]} />
          <meshStandardMaterial color="#e8c98a" roughness={0.5} transparent opacity={0.16} depthWrite={false} side={THREE.DoubleSide} emissive={OURO} emissiveIntensity={0.25 * e.bCorte} />
        </mesh>
        {/* pão (miolo + casca), em cima do suporte */}
        <mesh geometry={geo.pao} position={[X_PAO, cy + 0.06, Z_PAO]}>
          <meshStandardMaterial attach="material-0" map={tex.mi} color={pao} roughness={0.92}
            emissive={e.bEscuro > 0.2 ? VERM : OURO} emissiveIntensity={0.18 * Math.max(e.bDoura, e.bEscuro) + 0.08 * e.bMola} />
          <meshStandardMaterial attach="material-1" color={casca} roughness={0.8} />
        </mesh>
        {/* segunda fatia, na fenda de trás */}
        <mesh geometry={geo.pao} position={[X_PAO + 0.05, cy + 0.06, ZB + 0.08]}>
          <meshStandardMaterial attach="material-0" map={tex.mi} color={pao.clone().multiplyScalar(0.8)} roughness={0.92} />
          <meshStandardMaterial attach="material-1" color={casca} roughness={0.8} />
        </mesh>
        {/* suporte (grade) que sobe e desce com o braço */}
        <mesh position={[(FENDA.x0 + X_DIV) / 2, cy, -0.42]}>
          <boxGeometry args={[X_DIV - FENDA.x0 + 0.05, 0.04, 0.5]} />
          <meshStandardMaterial color="#9aa1a8" roughness={0.35} metalness={0.7} clippingPlanes={clip} side={THREE.DoubleSide} emissive={OURO} emissiveIntensity={0.5 * Math.max(e.bAlav, e.bMola)} />
        </mesh>
        {/* fios de nicromo (ficam vermelhos) */}
        <mesh geometry={geo.fio} position={[0, 0, Z_FIO]}>
          <meshStandardMaterial color={corFio} roughness={0.4} metalness={0.5} emissive={e.bRevela > 0.2 ? OURO : LARANJA}
            emissiveIntensity={brilho * (1 - 0.4 * e.bRevela) + 0.9 * e.bRevela + 0.6 * e.bRes} />
        </mesh>
        {/* calor subindo dos fios */}
        {e.brasa > 0.05 &&
          calor.map((c, i) => {
            const k = (t * (0.45 + c.s * 8) + c.ph) % 1;
            return (
              <mesh key={`cl${i}`} position={[c.x + Math.sin(k * 5 + i) * 0.03, mix(0.75, 2.2, k), Z_FIO + 0.03]} scale={(0.6 + k) * e.brasa}>
                <sphereGeometry args={[c.s, 8, 6]} />
                <meshBasicMaterial color={e.bRevela > 0.2 ? "#F1C46B" : "#ff9a52"} transparent opacity={0.55 * (1 - k)} blending={THREE.AdditiveBlending} depthWrite={false} />
              </mesh>
            );
          })}
        {/* anel dourado da resposta: o calor dos fios é o mesmo */}
        {e.bRevela > 0.03 && (
          <mesh position={[(FENDA.x0 + FENDA.x1) / 2 - 0.05, 1.25, Z_FIO + 0.05]} scale={[2.6 * (0.92 + 0.12 * anelK), 1.9 * (0.92 + 0.12 * anelK), 1]}>
            <torusGeometry args={[0.38, 0.01, 8, 64]} />
            <meshBasicMaterial color="#F1C46B" transparent opacity={0.9 * e.bRevela * (1 - anelK * 0.6)} depthWrite={false} />
          </mesh>
        )}

        {/* ===== mecanismo ===== */}
        {/* guia do braço */}
        <mesh position={[X_ROD, 1.17, Z_MEC]}>
          <cylinderGeometry args={[0.025, 0.025, 1.8, 10]} />
          <meshStandardMaterial color="#c6ccd3" roughness={0.25} metalness={0.85} />
        </mesh>
        {/* braço: liga o suporte à alavanca que sai pela lateral */}
        <mesh position={[(X_DIV + XD + 0.35) / 2, cy, Z_MEC]}>
          <boxGeometry args={[XD + 0.35 - X_DIV, 0.06, 0.12]} />
          <meshStandardMaterial color="#aeb4bb" roughness={0.35} metalness={0.7} emissive={OURO} emissiveIntensity={0.6 * e.bAlav} />
        </mesh>
        {/* alavanca (puxador preto do lado de fora) */}
        <mesh position={[XD + 0.22, cy + 0.02, -0.25]}>
          <boxGeometry args={[0.34, 0.16, 0.34]} />
          <meshStandardMaterial color="#1f2023" roughness={0.45} emissive={OURO} emissiveIntensity={0.45 * e.bAlav} />
        </mesh>
        {/* mola que puxa o suporte pra cima */}
        <mesh geometry={geo.mola} position={[X_MOLA, cy, Z_MEC]} scale={[1, molaLen, 1]}>
          <meshStandardMaterial color="#d2d6dc" roughness={0.3} metalness={0.8} emissive={OURO} emissiveIntensity={0.9 * e.bMola} />
        </mesh>
        <mesh position={[X_MOLA, 2.06, Z_MEC]}>
          <boxGeometry args={[0.2, 0.04, 0.12]} />
          <meshStandardMaterial color="#8e949b" roughness={0.4} metalness={0.6} />
        </mesh>
        {/* chapinha de metal presa no braço */}
        <mesh position={[X_IMA, cy - 0.055, Z_MEC]}>
          <boxGeometry args={[0.34, 0.05, 0.3]} />
          <meshStandardMaterial color="#7d848c" roughness={0.35} metalness={0.8} emissive={e.bSolta > 0.2 ? VERM : OURO} emissiveIntensity={0.55 * e.bIma + 0.7 * e.bSolta} />
        </mesh>
        {/* eletroímã: bobina de cobre com núcleo de ferro */}
        <mesh position={[X_IMA, 0.3, Z_MEC]}>
          <cylinderGeometry args={[0.15, 0.15, 0.22, 24]} />
          <meshStandardMaterial color="#b0642e" roughness={0.35} metalness={0.8} emissive={OURO} emissiveIntensity={0.15 * e.ima + 0.7 * e.bIma} />
        </mesh>
        {Array.from({ length: 6 }, (_, i) => (
          <mesh key={`bb${i}`} position={[X_IMA, 0.21 + i * 0.037, Z_MEC]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.152, 0.012, 6, 24]} />
            <meshStandardMaterial color="#c87a3c" roughness={0.3} metalness={0.8} emissive={OURO} emissiveIntensity={0.2 * e.ima + 0.8 * e.bIma} />
          </mesh>
        ))}
        <mesh position={[X_IMA, 0.43, Z_MEC]}>
          <cylinderGeometry args={[0.07, 0.07, 0.03, 16]} />
          <meshStandardMaterial color="#5b6168" roughness={0.4} metalness={0.8} />
        </mesh>
        {/* campo do ímã ligado (ondas douradas) */}
        {e.ima > 0.3 && (e.bIma > 0.05 || e.g) &&
          [0, 0.33, 0.66].map((o, i) => {
            const k = (t * 0.9 + o) % 1;
            return (
              <mesh key={`cp${i}`} position={[X_IMA, 0.42, Z_MEC + 0.2]} scale={0.6 + 1.4 * k}>
                <torusGeometry args={[0.16, 0.008, 6, 32]} />
                <meshBasicMaterial color="#F1C46B" transparent opacity={0.8 * (1 - k) * Math.max(e.bIma, e.g ? 0.35 : 0)} depthWrite={false} />
              </mesh>
            );
          })}
        {/* estalo do ímã soltando */}
        {e.bSolta > 0.03 && (
          <mesh position={[X_IMA, 0.44, Z_MEC + 0.2]} scale={0.5 + 1.6 * ramp(t, cue("ima_solta"), 0.5)}>
            <torusGeometry args={[0.2, 0.014, 8, 32]} />
            <meshBasicMaterial color="#E8573F" transparent opacity={0.9 * e.bSolta} depthWrite={false} />
          </mesh>
        )}
        {/* contatos: a peça plástica do braço empurra uma lâmina contra a outra */}
        <mesh position={[X_CONT + 0.08, Y_CONT, Z_MEC]}>
          <boxGeometry args={[0.03, 0.32, 0.1]} />
          <meshStandardMaterial color="#d9b26a" roughness={0.3} metalness={0.9} emissive={OURO} emissiveIntensity={0.9 * e.bCont} />
        </mesh>
        <group position={[X_CONT - 0.06, Y_CONT - 0.16, Z_MEC]} rotation={[0, 0, -0.35 * (1 - e.fecha)]}>
          <mesh position={[0, 0.16, 0]}>
            <boxGeometry args={[0.03, 0.32, 0.1]} />
            <meshStandardMaterial color="#d9b26a" roughness={0.3} metalness={0.9} emissive={OURO} emissiveIntensity={0.9 * e.bCont} />
          </mesh>
        </group>
        <mesh position={[X_CONT - 0.16, cy + 0.11, Z_MEC]}>
          <boxGeometry args={[0.1, 0.2, 0.1]} />
          <meshStandardMaterial color="#efe9dc" roughness={0.6} />
        </mesh>
        {/* faíscas dos contatos fechando */}
        {e.bCont > 0.03 &&
          Array.from({ length: 8 }, (_, i) => {
            const k = clamp01((t - cue("contatos_fecham")) / 0.6);
            const a = (i / 8) * Math.PI * 2;
            return (
              <mesh key={`fc${i}`} position={[X_CONT + 0.02 + Math.cos(a) * 0.25 * k, Y_CONT + 0.12 + Math.sin(a) * 0.25 * k, Z_MEC + 0.1]} scale={1 - k}>
                <sphereGeometry args={[0.025, 6, 6]} />
                <meshBasicMaterial color="#F1C46B" transparent opacity={0.95 * e.bCont} blending={THREE.AdditiveBlending} depthWrite={false} />
              </mesh>
            );
          })}

        {/* ===== placa de circuito com o capacitor e o resistor variável ===== */}
        <mesh position={[(PLACA.x0 + PLACA.x1) / 2, (PLACA.y0 + PLACA.y1) / 2, PLACA.z]}>
          <boxGeometry args={[PLACA.x1 - PLACA.x0, PLACA.y1 - PLACA.y0, 0.04]} />
          <meshStandardMaterial color="#1f5a3a" roughness={0.6} emissive={OURO} emissiveIntensity={0.12 * e.bCap} />
        </mesh>
        {/* trilha de cobre do resistor até o capacitor */}
        <mesh position={[X_POT + 0.2, (Y_POT + Y_CAP) / 2, PLACA.z + 0.025]}>
          <planeGeometry args={[0.035, Y_CAP - Y_POT]} />
          <meshBasicMaterial color={e.bBotao > 0.2 || e.bCap > 0.2 ? "#F1C46B" : "#c08a4a"} />
        </mesh>
        <mesh position={[X_POT + 0.1, Y_CAP - 0.02, PLACA.z + 0.025]}>
          <planeGeometry args={[0.22, 0.035]} />
          <meshBasicMaterial color="#c08a4a" />
        </mesh>
        <mesh position={[(X_CONT + PLACA.x1) / 2 - 0.1, 1.85, PLACA.z + 0.025]}>
          <planeGeometry args={[0.5, 0.03]} />
          <meshBasicMaterial color="#c08a4a" />
        </mesh>
        {/* cargas correndo pela trilha até o capacitor (mais devagar com o botão girado) */}
        {e.v > 0.01 &&
          Array.from({ length: 7 }, (_, i) => {
            const k = (uCarga + i / 7) % 1;
            return (
              <mesh key={`cg${i}`} position={[X_POT + 0.2, mix(Y_POT + 0.1, Y_CAP - 0.05, k), PLACA.z + 0.05]}>
                <sphereGeometry args={[0.03, 8, 6]} />
                <meshBasicMaterial color="#F1C46B" transparent opacity={0.95} blending={THREE.AdditiveBlending} depthWrite={false} />
              </mesh>
            );
          })}
        {/* capacitor: capa transparente e a carga subindo por dentro */}
        <mesh position={[X_CAP, Y_CAP + H_CAP / 2, PLACA.z + 0.16]}>
          <cylinderGeometry args={[0.14, 0.14, H_CAP, 28]} />
          <meshStandardMaterial color="#2c4c86" roughness={0.3} transparent opacity={0.45} depthWrite={false} emissive={OURO} emissiveIntensity={0.35 * e.bCap + 0.6 * e.bCheio} />
        </mesh>
        <mesh position={[X_CAP, Y_CAP + 0.02 + ((H_CAP - 0.04) * e.q) / 2, PLACA.z + 0.16]}>
          <cylinderGeometry args={[0.11, 0.11, Math.max(0.005, (H_CAP - 0.04) * e.q), 24]} />
          <meshStandardMaterial color="#f1c46b" roughness={0.3} emissive={OURO} emissiveIntensity={0.55 + 0.6 * e.bCap + 0.8 * e.bCheio} />
        </mesh>
        <mesh position={[X_CAP, Y_CAP + H_CAP + 0.01, PLACA.z + 0.16]}>
          <cylinderGeometry args={[0.14, 0.14, 0.02, 28]} />
          <meshStandardMaterial color="#c9ced4" roughness={0.3} metalness={0.8} />
        </mesh>
        {/* régua de carga ao lado do capacitor */}
        <mesh position={[X_CAP + 0.27, Y_CAP + H_CAP / 2, PLACA.z + 0.05]}>
          <planeGeometry args={[0.07, H_CAP]} />
          <meshBasicMaterial color="#0f2418" />
        </mesh>
        <mesh position={[X_CAP + 0.27, Y_CAP + (H_CAP * e.q) / 2, PLACA.z + 0.055]}>
          <planeGeometry args={[0.05, Math.max(0.003, H_CAP * e.q)]} />
          <meshBasicMaterial color={e.bCheio > 0.2 ? "#ffffff" : "#F1C46B"} />
        </mesh>
        {/* brilho de cheio */}
        {e.bCheio > 0.03 && (
          <mesh position={[X_CAP, Y_CAP + H_CAP / 2, PLACA.z + 0.3]} scale={0.7 + 0.8 * ramp(t, cue("ima_solta") - 0.3, 0.6)}>
            <torusGeometry args={[0.26, 0.012, 8, 40]} />
            <meshBasicMaterial color="#F1C46B" transparent opacity={0.95 * e.bCheio} depthWrite={false} />
          </mesh>
        )}
        {/* resistor variável (na placa) e o eixo até o botão */}
        <mesh position={[X_POT, Y_POT, PLACA.z + 0.05]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.16, 0.16, 0.06, 28]} />
          <meshStandardMaterial color="#2b2d31" roughness={0.5} emissive={OURO} emissiveIntensity={0.5 * e.bBotao} />
        </mesh>
        <mesh position={[X_POT, Y_POT, PLACA.z + 0.085]} rotation={[0, 0, e.giro]}>
          <torusGeometry args={[0.11, 0.018, 6, 28, Math.PI * 1.5]} />
          <meshStandardMaterial color="#8a5a3a" roughness={0.4} emissive={OURO} emissiveIntensity={0.2 + 0.7 * e.bBotao} />
        </mesh>
        <group position={[X_POT, Y_POT, PLACA.z + 0.09]} rotation={[0, 0, e.giro]}>
          <mesh position={[0, 0.06, 0]}>
            <boxGeometry args={[0.03, 0.12, 0.02]} />
            <meshStandardMaterial color="#d9b26a" metalness={0.8} roughness={0.3} emissive={OURO} emissiveIntensity={0.9 * e.bBotao} />
          </mesh>
        </group>
        <mesh position={[X_POT, Y_POT, (PLACA.z + 0.04) / 2]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.025, 0.025, -PLACA.z - 0.04, 10]} />
          <meshStandardMaterial color="#c6ccd3" roughness={0.25} metalness={0.85} />
        </mesh>
        {/* botão de tostar (na frente) */}
        <group position={[X_POT, Y_POT, 0.05]} rotation={[0, 0, e.giro]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.17, 0.19, 0.1, 32]} />
            <meshStandardMaterial color="#222327" roughness={0.45} emissive={OURO} emissiveIntensity={0.35 * Math.max(e.bBotao, e.bHook)} />
          </mesh>
          <mesh position={[0, 0.1, 0.055]}>
            <boxGeometry args={[0.035, 0.12, 0.01]} />
            <meshBasicMaterial color="#F1C46B" />
          </mesh>
        </group>
        {/* marcas em volta do botão, do claro ao escuro */}
        {Array.from({ length: 7 }, (_, i) => {
          const a = mix(0.9, -1.5, i / 6) + Math.PI / 2;
          return (
            <mesh key={`mk${i}`} position={[X_POT + Math.cos(a) * 0.27, Y_POT + Math.sin(a) * 0.27, 0.02]}>
              <circleGeometry args={[0.018 + i * 0.004, 10]} />
              <meshBasicMaterial color={new THREE.Color("#f3e2bd").lerp(new THREE.Color("#5a2f14"), i / 6)} />
            </mesh>
          );
        })}
        {/* anel da pergunta/promessa em volta do botão */}
        {anelPerg > 0.03 && (
          <mesh position={[X_POT, Y_POT, 0.12]} scale={0.95 + 0.2 * anelK}>
            <torusGeometry args={[0.36, 0.014, 8, 48]} />
            <meshBasicMaterial color={e.bProm > 0.2 ? "#E8573F" : "#F1C46B"} transparent opacity={0.9 * anelPerg * (1 - anelK * 0.6)} depthWrite={false} />
          </mesh>
        )}
        {/* anel do botão girando (a resposta) */}
        {e.bBotao > 0.03 && (
          <mesh position={[X_POT, Y_POT, 0.12]} scale={0.95 + 0.2 * anelK}>
            <torusGeometry args={[0.36, 0.014, 8, 48]} />
            <meshBasicMaterial color="#F1C46B" transparent opacity={0.9 * e.bBotao * (1 - anelK * 0.6)} depthWrite={false} />
          </mesh>
        )}
        {/* anel vermelho do pão mais escuro */}
        {e.bEscuro > 0.03 && (
          <mesh position={[X_PAO, cy + 0.75, Z_FIO + 0.08]} scale={[1.3 * (0.95 + 0.15 * anelK), 1.0 * (0.95 + 0.15 * anelK), 1]}>
            <torusGeometry args={[0.7, 0.014, 8, 64]} />
            <meshBasicMaterial color="#E8573F" transparent opacity={0.85 * e.bEscuro * (1 - anelK * 0.6)} depthWrite={false} />
          </mesh>
        )}
        {/* luzinha de ligado */}
        <mesh position={[XD - 0.2, 0.3, 0.03]}>
          <circleGeometry args={[0.04, 16]} />
          <meshBasicMaterial color={e.brasa > 0.3 ? "#ff6a3a" : "#4a2a20"} />
        </mesh>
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
