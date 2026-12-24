// Cena 3D "Seu aspirador não puxa a sujeira" (Reels #106, GUT #234). Tudo desenhado em código:
// aspirador de pó de chão (com saco) em corte (a metade da frente some). Na frente, a mangueira e o bocal no piso;
// dentro, o saco de papel poroso preso na boca de entrada, o filtro sanfonado, a ventoinha de pás e o motor com o
// enrolamento de cobre; atrás, a grade de saída. O motor gira a ventoinha, que joga o ar pra fora pela traseira; atrás
// dela a pressão fica menor (zona azul) e o ar da sala, com mais pressão, empurra pelo bocal levando a poeira. O saco
// deixa o ar passar e segura a sujeira. Erro: saco/filtro cheio demais: o ar encontra resistência, o fluxo cai e o
// aspirador perde força; esvaziar devolve o fluxo.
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

// ---------- medidas (unidades do aspirador; o grupo é escalado por S; o corte tira a metade z > 0) ----------
const S = 0.62;
const Y_BASE = 0.25; // fundo da carcaça
const Y_TOPO = 1.8; // topo da carcaça
const X_TRAS = -2.6;
const X_FRENTE = 2.35;
const X_FILTRO = -0.35;
const X_FAN = -0.72;
const Y_EIXO = 1.02; // eixo do motor, da ventoinha e da boca de entrada
const BOCAL = new THREE.Vector3(4.55, 0.09, 0);
const SACO = { x: 0.95, y: 1.02, rx: 1.02, ry: 0.6, rz: 0.78 };
const W = (x: number, y: number, z: number) => new THREE.Vector3(x * S, y * S, z * S);

type Cue = (k: string) => number;
export const hookEnd = (cue: Cue) => Math.min(cue("hook_aspirador") + 2.2, 3.0);
// início das cartelas do fim: cue "parte2" ou, sem ele, o começo da penúltima linha ("Trocar ou esvaziar...")
export const fimP2 = (cue: Cue) => Math.min(cue("parte2"), cue("saco_esvazia") - 0.6);

// títulos: cada um entra no seu cue e fica TITULO_DUR s; com título na tela, a câmera deixa o terço de cima livre
export const TITULO_DUR = 1.9;
export const inicios = (cue: Cue) => [0.12, cue("corte"), cue("motor_acende"), cue("ar_sai_tras"), cue("pressao_cai"), cue("ar_entra_bocal"), cue("saco_acende"), cue("erro_revela"), cue("forca_cai")];
export const janelas = (cue: Cue) => {
  const ini = inicios(cue);
  const f = fimP2(cue) - 0.15;
  return ini.map((de, i) => [de, Math.min(ini[i + 1] ?? 999, de + TITULO_DUR, f)] as [number, number]).filter(([de, ate]) => de < 900 && ate > de);
};
const comTitulo = (t: number, cue: Cue) => t >= fimP2(cue) - 0.1 || janelas(cue).some(([de, ate]) => t >= de - 0.08 && t < ate + 0.08);

// ---------- estado no instante t ----------
function base(t: number, cue: Cue) {
  const g = t < hookEnd(cue);
  const volta = g ? 0 : ramp(t, cue("saco_esvazia") - 0.1, 0.9);
  const trava = g ? 0 : ramp(t, cue("ar_trava") - 0.1, 0.6) * (1 - volta);
  const giro = g ? 1 : ramp(t, cue("ventoinha_gira") - 0.1, 0.9);
  const entra = g ? 1 : ramp(t, cue("ar_entra_bocal") - 0.1, 0.6);
  return { g, volta, trava, giro, entra };
}
// velocidade do ar (integrada quadro a quadro, para não saltar quando muda)
const vAr = (t: number, cue: Cue) => {
  const b = base(t, cue);
  return b.giro * (1 - 0.8 * b.trava) * (1 + 0.25 * b.volta);
};
const vFan = (t: number, cue: Cue) => base(t, cue).giro;
const integra = (t: number, cue: Cue, f: (x: number, c: Cue) => number) => {
  const dt = 1 / 30;
  let s = 0;
  for (let x = 0; x < t; x += dt) s += f(x, cue) * Math.min(dt, t - x);
  return s;
};

export function estado(t: number, cue: Cue) {
  const b = base(t, cue);
  const { g, volta, trava, giro, entra } = b;
  const motor = g ? 1 : ramp(t, cue("motor_acende") - 0.1, 0.5);
  const sai = g ? 1 : ramp(t, cue("ar_sai_tras") - 0.1, 0.6);
  const pressao = g ? 1 : ramp(t, cue("pressao_cai") - 0.1, 0.9);
  const po = g ? 1 : ramp(t, cue("poeira_entra") - 0.1, 0.5);
  // o saco enche: um pouco com a poeira, lotado no erro, vazio depois de esvaziar
  const erro = g ? 0 : ramp(t, cue("erro_revela") - 0.1, 0.4);
  let cheio = 0.12 + 0.18 * ramp(t, cue("poeira_entra"), 4.0);
  cheio = mix(cheio, 0.98, ramp(t, cue("saco_cheio") - 0.2, 1.4) * (1 - volta));
  cheio = mix(cheio, 0.08, volta);
  if (g) cheio = 0.25;
  const fraco = g ? 0 : ramp(t, cue("forca_cai") - 0.1, 0.6) * (1 - volta);
  // destaques
  const bCorte = g ? 0 : pulso(t, cue("corte") - 0.1, 0.25, 2.0, 0.5);
  const bMotor = g ? 0 : pulso(t, cue("motor_acende") - 0.1, 0.2, 1.6, 0.5);
  const bFan = g ? 0 : pulso(t, cue("ventoinha_gira") - 0.1, 0.2, 1.8, 0.5);
  const bSai = g ? 0 : pulso(t, cue("ar_sai_tras") - 0.1, 0.2, 1.8, 0.5);
  const bPress = g ? 0 : pulso(t, cue("pressao_cai") - 0.1, 0.25, 2.6, 0.6);
  const bBocal = g ? 0 : pulso(t, cue("ar_entra_bocal") - 0.1, 0.2, 2.0, 0.5);
  const bPo = g ? 0 : pulso(t, cue("poeira_entra") - 0.1, 0.2, 1.4, 0.5);
  const bSaco = g ? 0 : pulso(t, cue("saco_acende") - 0.1, 0.2, 1.4, 0.5);
  const bPassa = g ? 0 : pulso(t, cue("ar_passa_saco") - 0.1, 0.2, 1.2, 0.5);
  const bFica = g ? 0 : pulso(t, cue("sujeira_fica") - 0.1, 0.2, 1.2, 0.5);
  const bCheio = g ? 0 : pulso(t, cue("saco_cheio") - 0.1, 0.2, 1.8, 0.5);
  const bTrava = g ? 0 : pulso(t, cue("ar_trava") - 0.1, 0.2, 2.6, 0.5);
  const bVolta = g ? 0 : pulso(t, cue("saco_esvazia") - 0.1, 0.2, 2.0, 0.6);
  return { g, motor, giro, sai, pressao, entra, po, erro, cheio, trava, fraco, volta, bCorte, bMotor, bFan, bSai, bPress, bBocal, bPo, bSaco, bPassa, bFica, bCheio, bTrava, bVolta };
}

// ---------- câmera ----------
type Cam = { az: number; el: number; dist: number; tx: number; ty: number; tz: number };
type Shot = { at: number; a: Cam; b: Cam; dur?: number };
// alvo em unidades do aspirador (convertido por S)
const C = (az: number, el: number, dist: number, tx: number, ty: number, tz: number): Cam => ({ az, el: el + 0.22, dist: dist * 2.0, tx: tx * S, ty: ty * S, tz: tz * S });

function shots(cue: Cue): Shot[] {
  const he = hookEnd(cue);
  const fp = fimP2(cue);
  const list: Shot[] = [
    // gancho: já em corte, a ventoinha girando e a poeira entrando
    { at: 0, a: C(0.32, 0.26, 4.8, 0.4, 0.9, 0), b: C(0.2, 0.24, 4.4, 0.4, 0.9, 0), dur: he },
    { at: he, a: C(0.62, 0.34, 7.0, 1.0, 0.8, 0), b: C(0.5, 0.32, 6.6, 1.0, 0.8, 0) },
    // o ar da casa, no bocal
    { at: cue("corte") - 0.08, a: C(0.75, 0.26, 5.6, 3.2, 0.5, 0), b: C(0.65, 0.25, 5.2, 3.2, 0.5, 0) },
    // o erro prometido: o saco
    { at: cue("erro_promessa") - 0.08, a: C(-0.15, 0.34, 5.2, 1.0, 0.9, 0), b: C(-0.05, 0.32, 4.8, 1.0, 0.9, 0) },
    // passo 1: motor e ventoinha
    { at: cue("motor_acende") - 0.08, a: C(0.3, 0.26, 4.8, -1.3, 0.95, 0), b: C(0.22, 0.25, 4.5, -1.3, 0.95, 0) },
    { at: cue("ventoinha_gira") - 0.08, a: C(-0.25, 0.22, 4.4, -0.8, 1.0, 0), b: C(-0.17, 0.21, 4.1, -0.8, 1.0, 0) },
    // passo 2: o ar sai por trás
    { at: cue("ar_sai_tras") - 0.08, a: C(-0.55, 0.26, 5.0, -2.1, 1.0, 0), b: C(-0.45, 0.25, 4.7, -2.1, 1.0, 0) },
    // passo 3: a pressão cai dentro
    { at: cue("pressao_cai") - 0.08, a: C(0.12, 0.3, 5.8, 0.3, 1.0, 0), b: C(0.04, 0.29, 5.4, 0.3, 1.0, 0) },
    // o ar da sala empurra pelo bocal, com a poeira
    { at: cue("ar_entra_bocal") - 0.08, a: C(0.6, 0.26, 5.6, 3.6, 0.5, 0), b: C(0.5, 0.25, 5.2, 3.6, 0.5, 0) },
    { at: cue("poeira_entra") - 0.08, a: C(0.85, 0.3, 5.0, 4.2, 0.35, 0), b: C(0.75, 0.29, 4.7, 4.2, 0.35, 0) },
    // o saco poroso
    { at: cue("saco_acende") - 0.08, a: C(0.12, 0.3, 5.0, 1.0, 1.0, 0), b: C(0.04, 0.29, 4.7, 1.0, 1.0, 0) },
    { at: cue("ar_passa_saco") - 0.08, a: C(-0.2, 0.26, 4.6, 0.3, 1.0, 0), b: C(-0.12, 0.25, 4.3, 0.3, 1.0, 0) },
    { at: cue("sujeira_fica") - 0.08, a: C(0.25, 0.4, 4.4, 1.0, 0.7, 0), b: C(0.17, 0.38, 4.1, 1.0, 0.7, 0) },
    // o erro: saco e filtro lotados
    { at: cue("erro_revela") - 0.08, a: C(0.3, 0.32, 6.6, 0.8, 0.9, 0), b: C(0.22, 0.31, 6.2, 0.8, 0.9, 0) },
    { at: cue("saco_cheio") - 0.08, a: C(0.0, 0.38, 4.8, 0.9, 0.8, 0), b: C(-0.08, 0.37, 4.5, 0.9, 0.8, 0) },
    { at: cue("ar_trava") - 0.08, a: C(-0.3, 0.3, 4.8, -0.2, 1.0, 0), b: C(-0.22, 0.29, 4.5, -0.2, 1.0, 0) },
    { at: cue("forca_cai") - 0.08, a: C(0.6, 0.3, 6.2, 2.4, 0.6, 0), b: C(0.5, 0.29, 5.8, 2.4, 0.6, 0) },
    // fim (cartelas em cima): o aspirador no meio-baixo, o saco esvaziando
    { at: fp - 0.05, a: C(0.4, 0.26, 7.2, 1.0, 1.0, 0), b: C(0.32, 0.25, 6.8, 1.0, 1.0, 0) },
    { at: cue("end") - 0.05, a: C(0.55, 0.3, 7.6, 1.0, 1.0, 0), b: C(0.1, 0.3, 7.6, 1.0, 1.0, 0), dur: 5 },
  ];
  // com título: alvo mais alto e um pouco mais longe (o aspirador ocupa do meio da tela para baixo)
  const alto = (c: Cam): Cam => ({ ...c, ty: Math.max(c.ty + 0.25, 1.05), dist: Math.max(c.dist * 1.0, 9.6) });
  return list.filter((s) => s.at < 900).map((s) => ({ ...s, a: alto(s.a), b: alto(s.b) })).sort((x, y) => x.at - y.at);
}

// closes: valem quando não há título na tela
function perto(cue: Cue): Shot[] {
  const he = hookEnd(cue);
  const list: Shot[] = [
    { at: 0, a: C(0.3, 0.3, 3.6, -0.2, 0.9, 0), b: C(0.2, 0.3, 3.3, -0.2, 0.9, 0) },
    { at: he, a: C(0.6, 0.36, 6.4, 1.0, 0.8, 0), b: C(0.5, 0.35, 6.0, 1.0, 0.8, 0) },
    // o saco por dentro (o erro prometido)
    { at: cue("erro_promessa") + 1.0, a: C(-0.15, 0.36, 3.6, 1.0, 0.9, 0), b: C(-0.07, 0.35, 3.3, 1.0, 0.9, 0) },
    // a ventoinha de perto
    { at: cue("ventoinha_gira") + 1.0, a: C(-0.3, 0.26, 3.0, -0.7, 1.0, 0), b: C(-0.22, 0.25, 2.8, -0.7, 1.0, 0) },
    // a saída de trás
    { at: cue("ar_sai_tras") + 1.0, a: C(-0.6, 0.3, 3.4, -2.3, 1.0, 0), b: C(-0.5, 0.29, 3.2, -2.3, 1.0, 0) },
    // a zona de pressão menor
    { at: cue("pressao_cai") + 1.0, a: C(0.1, 0.3, 4.0, 0.5, 1.0, 0), b: C(0.02, 0.29, 3.7, 0.5, 1.0, 0) },
    // o bocal sugando a poeira do piso
    { at: cue("poeira_entra") + 0.3, a: C(0.9, 0.32, 3.4, 4.5, 0.25, 0), b: C(0.82, 0.31, 3.2, 4.5, 0.25, 0) },
    // a poeira ficando no saco
    { at: cue("sujeira_fica") - 0.5, a: C(0.2, 0.45, 3.4, 1.0, 0.6, 0), b: C(0.12, 0.44, 3.2, 1.0, 0.6, 0) },
    // o saco lotado
    { at: cue("saco_cheio"), a: C(0.0, 0.4, 3.8, 0.9, 0.75, 0), b: C(-0.08, 0.39, 3.6, 0.9, 0.75, 0) },
    // o filtro entupido, o ar travando
    { at: cue("ar_trava"), a: C(-0.35, 0.3, 3.2, -0.3, 1.0, 0), b: C(-0.27, 0.29, 3.0, -0.3, 1.0, 0) },
    // o bocal sem força: a poeira fica no piso
    { at: cue("ar_trava") + 1.6, a: C(0.8, 0.3, 3.6, 4.4, 0.3, 0), b: C(0.72, 0.29, 3.4, 4.4, 0.3, 0) },
  ];
  const longe = (c: Cam): Cam => ({ ...c, dist: c.dist * 1.1 });
  return list.filter((s) => s.at < 900).map((s, i) => (i === 1 ? s : { ...s, a: longe(s.a), b: longe(s.b) })).sort((x, y) => x.at - y.at);
}

export const impactos = (cue: Cue) => [cue("hook_aspirador"), cue("corte"), cue("motor_acende"), cue("ventoinha_gira"), cue("pressao_cai"), cue("ar_entra_bocal"), cue("erro_revela"), cue("ar_trava"), cue("saco_esvazia")];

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
function pisoTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  const r = rng(11);
  // tacos de madeira
  for (let i = 0; i < 8; i++) {
    const tom = 70 + Math.floor(r() * 25);
    g.fillStyle = `rgb(${tom + 40},${tom + 18},${tom - 8})`;
    g.fillRect(0, i * 64, 512, 62);
    for (let k = 0; k < 40; k++) {
      g.fillStyle = `rgba(40,22,10,${0.05 + r() * 0.08})`;
      g.fillRect(r() * 512, i * 64 + r() * 60, 40 + r() * 120, 1.5);
    }
    g.fillStyle = "rgba(20,10,4,0.6)";
    g.fillRect(0, i * 64 + 62, 512, 2);
    g.fillRect((i * 197) % 512, i * 64, 2, 62);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// perfil lateral da carcaça (x, y), extrudado no z
const perfil = (d = 0) => {
  const s = new THREE.Shape();
  s.moveTo(X_TRAS + d, Y_BASE + 0.12 + d);
  s.lineTo(X_TRAS + d, Y_TOPO - 0.35);
  s.quadraticCurveTo(X_TRAS + d, Y_TOPO - d, X_TRAS + 0.35, Y_TOPO - d);
  s.lineTo(1.55, Y_TOPO - d);
  s.quadraticCurveTo(X_FRENTE - d, Y_TOPO - 0.1 - d, X_FRENTE - d, 1.15);
  s.lineTo(X_FRENTE - d, Y_BASE + 0.3);
  s.quadraticCurveTo(X_FRENTE - d, Y_BASE + d, 2.0, Y_BASE + d);
  s.lineTo(X_TRAS + 0.3, Y_BASE + d);
  s.quadraticCurveTo(X_TRAS + d, Y_BASE + d, X_TRAS + d, Y_BASE + 0.12 + d);
  return s;
};

const AZUL = new THREE.Color("#7fc4ff");
const OURO = new THREE.Color("#F1C46B");
const VERM = new THREE.Color("#E8573F");
const LARANJA = new THREE.Color("#ffb36b");
const POEIRA = new THREE.Color("#b9a585");
const SECAO = "#d6d0c4";

// ---------- cena ----------
export const Aspirador3D: React.FC<{ cues: Record<string, number>; modo?: string }> = ({ cues }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const cue: Cue = (k) => cues[k] ?? 999;
  const e = estado(t, cue);
  const D = integra(t, cue, vAr); // distância percorrida pelo ar
  const ang = integra(t, cue, vFan) * 9; // ângulo da ventoinha

  // ---- corte: a metade da frente da carcaça some (já aberto desde o gancho) ----
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, -1), 0), []);
  const clip = useMemo(() => [plane], [plane]);

  const tex = useMemo(() => {
    const piso = pisoTexture();
    piso.repeat.set(4, 4);
    return { piso };
  }, []);

  const carcacaGeo = useMemo(() => {
    const g = new THREE.ExtrudeGeometry(perfil(), { depth: 1.9, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.06, bevelSegments: 4, curveSegments: 30 });
    g.translate(0, 0, -0.95);
    return g;
  }, []);
  const secaoGeo = useMemo(() => {
    const s = perfil();
    s.holes.push(perfil(0.09) as unknown as THREE.Path);
    return new THREE.ShapeGeometry(s, 30);
  }, []);
  const alcaCurva = useMemo(() => new THREE.CatmullRomCurve3([new THREE.Vector3(-1.3, Y_TOPO, 0), new THREE.Vector3(-1.0, 2.25, 0), new THREE.Vector3(1.0, 2.25, 0), new THREE.Vector3(1.3, Y_TOPO, 0)]), []);
  const fioCurva = useMemo(() => new THREE.CatmullRomCurve3([new THREE.Vector3(X_TRAS, 0.5, -0.5), new THREE.Vector3(-3.3, 0.3, -0.9), new THREE.Vector3(-4.5, 0.05, -2.2)]), []);
  // mangueira: da boca de entrada até o bocal no piso
  const mangCurva = useMemo(() => new THREE.CatmullRomCurve3([new THREE.Vector3(2.62, Y_EIXO, 0), new THREE.Vector3(3.2, 1.12, 0), new THREE.Vector3(3.85, 0.95, 0), new THREE.Vector3(4.3, 0.55, 0), new THREE.Vector3(4.45, 0.3, 0), new THREE.Vector3(4.5, 0.2, 0)]), []);
  const aneis = useMemo(() => {
    const out: { p: THREE.Vector3; q: THREE.Quaternion }[] = [];
    for (let i = 1; i < 22; i++) {
      const u = i / 22;
      const p = mangCurva.getPointAt(u);
      const tg = mangCurva.getTangentAt(u);
      out.push({ p, q: new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), tg) });
    }
    return out;
  }, [mangCurva]);
  // caminho do ar: piso → bocal → mangueira → saco → filtro → ventoinha → em volta do motor → grade de trás
  const arCurva = useMemo(() => new THREE.CatmullRomCurve3([
    new THREE.Vector3(5.7, 0.06, -0.1), new THREE.Vector3(4.95, 0.06, -0.05), new THREE.Vector3(4.55, 0.12, 0), new THREE.Vector3(4.48, 0.26, 0), new THREE.Vector3(4.3, 0.55, 0),
    new THREE.Vector3(3.85, 0.95, 0), new THREE.Vector3(3.2, 1.12, 0), new THREE.Vector3(2.62, Y_EIXO, 0), new THREE.Vector3(2.0, Y_EIXO, -0.2), new THREE.Vector3(1.2, Y_EIXO, -0.3),
    new THREE.Vector3(0.3, 1.0, -0.35), new THREE.Vector3(X_FILTRO, 1.0, -0.35), new THREE.Vector3(X_FAN, Y_EIXO, -0.3), new THREE.Vector3(-1.05, 1.42, -0.3),
    new THREE.Vector3(-1.6, 1.5, -0.3), new THREE.Vector3(-2.15, 1.3, -0.3), new THREE.Vector3(X_TRAS, 1.0, -0.3), new THREE.Vector3(-3.7, 1.0, -0.3),
  ], false, "catmullrom", 0.4), []);
  // marcos do caminho (u): entra no saco, chega no monte de poeira, passa a ventoinha
  const marcos = useMemo(() => {
    const achar = (f: (p: THREE.Vector3) => boolean) => {
      for (let i = 0; i <= 400; i++) if (f(arCurva.getPointAt(i / 400))) return i / 400;
      return 1;
    };
    return { saco: achar((p) => p.x < 2.05 && p.y > 0.8), monte: achar((p) => p.x < 1.25 && p.y > 0.8), fan: achar((p) => p.x < X_FAN) };
  }, [arCurva]);

  const parts = useMemo(() => {
    const r = rng(31);
    return Array.from({ length: 90 }, () => ({ ph: r(), dz: -r() * 0.35, dy: (r() - 0.5) * 0.18, s: 0.055 + r() * 0.03 }));
  }, []);
  const graos = useMemo(() => {
    const r = rng(47);
    return Array.from({ length: 44 }, () => ({ ph: r(), dz: -r() * 0.3, dy: (r() - 0.5) * 0.12, s: 0.06 + r() * 0.035 }));
  }, []);
  // poeira no piso, na frente do bocal
  const pisoPo = useMemo(() => {
    const r = rng(59);
    return Array.from({ length: 30 }, (_, i) => ({ x: 4.95 + r() * 1.5, z: (r() - 0.5) * 1.6, s: 0.03 + r() * 0.035, i, ph: r() }));
  }, []);
  const poeiraAr = useMemo(() => {
    const r = rng(7);
    return Array.from({ length: 40 }, () => ({ p: [r() * 10 - 4, r() * 4, r() * 4 - 2.2], v: [(r() - 0.5) * 0.05, 0.02 + r() * 0.03, (r() - 0.5) * 0.04], s: 0.006 + r() * 0.01, ph: r() * 6 }));
  }, []);

  const { cam, livre } = camera(t, cue);
  const altos: THREE.Vector3[] = [];
  for (let x = X_TRAS; x <= X_FRENTE; x += 0.4) altos.push(W(x, Y_TOPO + 0.06, -0.9), W(x, Y_TOPO + 0.06, 0));
  for (let x = -1.2; x <= 1.2; x += 0.4) altos.push(W(x, 2.35, 0));
  altos.push(W(3.2, 1.3, 0));
  const foco = [W(0.9, Y_BASE, 0)];

  // cores do momento
  const corAr = AZUL.clone().lerp(VERM, 0.85 * e.trava).lerp(OURO, 0.5 * e.bVolta);
  const corSaco = new THREE.Color("#e9dcc0").lerp(new THREE.Color("#8c857a"), e.cheio > 0.5 ? (e.cheio - 0.5) * 1.6 : 0);
  const corFiltro = new THREE.Color("#f2efe8").lerp(new THREE.Color("#6d655a"), 0.85 * e.erro * (1 - e.volta));
  const vis = (u: number) => {
    // cada trecho do caminho aparece no seu momento
    if (u < marcos.saco) return e.entra;
    if (u < marcos.fan) return Math.max(e.entra, 0.55 * e.pressao * e.giro, 0.4 * e.sai);
    return Math.max(e.sai, e.entra);
  };
  const pressaoZona = 0.22 * e.pressao + 0.3 * e.bPress + 0.1 * e.trava;
  const forcaBocal = e.entra * (1 - 0.85 * e.fraco);
  const t2 = cue("erro_revela") + 0.5; // 2ª leva de poeira no piso: aparece no erro e fica

  return (
    <>
      <CameraRig cam={cam} baixo={300} altos={altos} foco={foco} ativo={livre} />
      <color attach="background" args={["#1b1a19"]} />
      <hemisphereLight args={["#f4efe6", "#2a2622", 0.85]} />
      <directionalLight position={[5, 9, 8]} intensity={1.3} color="#fff1dc" />
      <directionalLight position={[-7, 5, 6]} intensity={0.55} color="#c9d6e6" />
      <directionalLight position={[6, 4, -6]} intensity={0.5} color="#dfe6ee" />
      <pointLight position={[-1.5 * S, Y_EIXO * S, 0.7]} intensity={1.6 * e.motor * (0.5 + 0.5 * e.bMotor) + 1.4 * e.trava} distance={2.4} decay={2} color={e.trava > 0.3 ? "#ff5a3a" : "#ffb36b"} />
      <pointLight position={[0.6 * S, Y_EIXO * S, 0.6]} intensity={1.4 * pressaoZona} distance={2.6} decay={2} color="#4a8ad0" />
      <pointLight position={[0.2 * S, 1.3 * S, 1.2]} intensity={1.1} distance={3.2} decay={2} color="#fff1dc" />
      <pointLight position={[BOCAL.x * S, 0.35, 0.6]} intensity={1.2 * Math.max(e.bBocal, e.bPo, e.bCorte)} distance={2.4} decay={2} color="#ffd27a" />

      {/* piso de madeira */}
      <mesh position={[0.6, -0.002, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[16, 8]} />
        <meshStandardMaterial map={tex.piso} roughness={0.8} />
      </mesh>

      <group scale={S}>
        {/* carcaça (plástico) em corte */}
        <mesh geometry={carcacaGeo}>
          <meshStandardMaterial color="#c8423a" roughness={0.3} metalness={0.1} clippingPlanes={clip} side={THREE.FrontSide} />
        </mesh>
        <mesh geometry={carcacaGeo} scale={[0.99, 0.985, 0.95]}>
          <meshStandardMaterial color="#2f3338" roughness={0.8} clippingPlanes={clip} side={THREE.BackSide} />
        </mesh>
        <mesh geometry={secaoGeo} position={[0, 0, 0.003]}>
          <meshStandardMaterial color={SECAO} roughness={0.8} side={THREE.DoubleSide} />
        </mesh>
        {/* alça em cima */}
        <mesh>
          <tubeGeometry args={[alcaCurva, 40, 0.12, 12, false]} />
          <meshStandardMaterial color="#2b2d31" roughness={0.5} clippingPlanes={clip} side={THREE.DoubleSide} />
        </mesh>
        {/* rodinhas (só as de trás; as da frente saem com o corte) */}
        {[-1.9, 1.6].map((x, i) => (
          <mesh key={`rd${i}`} position={[x, 0.3, -0.98]} rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.3, 0.3, 0.16, 28]} />
            <meshStandardMaterial color="#1f2124" roughness={0.6} />
          </mesh>
        ))}

        {/* zona de pressão menor (atrás da ventoinha, até a boca de entrada) */}
        {pressaoZona > 0.01 && (
          <mesh position={[0.85, Y_EIXO, -0.46]}>
            <boxGeometry args={[3.1, 1.32, 0.9]} />
            <meshBasicMaterial color="#2a5fb0" transparent opacity={Math.min(0.5, pressaoZona)} depthWrite={false} />
          </mesh>
        )}
        {/* setas da pressão de fora, apertando para dentro (no destaque da pressão) */}
        {e.bPress > 0.05 &&
          [-1.2, -0.2, 0.8, 1.8].map((x, j) => {
            const k = (t * 1.1 + j * 0.25) % 1;
            return (
              <mesh key={`ps${j}`} position={[x * 0.7 + 0.6, Y_TOPO + 0.75 - k * 0.45, -0.2]} rotation={[Math.PI, 0, 0]}>
                <coneGeometry args={[0.11, 0.26, 4]} />
                <meshBasicMaterial color="#F1C46B" transparent opacity={0.95 * e.bPress * Math.sin(k * Math.PI)} />
              </mesh>
            );
          })}

        {/* boca de entrada e o colar do saco */}
        <mesh position={[2.45, Y_EIXO, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.22, 0.22, 0.4, 24, 1, true]} />
          <meshStandardMaterial color="#3a3d42" roughness={0.4} metalness={0.4} clippingPlanes={clip} side={THREE.DoubleSide} emissive={e.trava > 0.3 ? VERM : OURO} emissiveIntensity={0.6 * Math.max(e.bBocal, e.bTrava)} />
        </mesh>
        <mesh position={[2.02, Y_EIXO, -0.02]}>
          <boxGeometry args={[0.06, 0.95, 1.2]} />
          <meshStandardMaterial color="#d8c9a6" roughness={0.9} clippingPlanes={clip} />
        </mesh>
        {/* saco de papel poroso */}
        <mesh position={[SACO.x, SACO.y, 0]} scale={[SACO.rx, SACO.ry, SACO.rz]}>
          <sphereGeometry args={[1, 40, 28]} />
          <meshStandardMaterial color={corSaco} roughness={0.95} transparent opacity={0.5} side={THREE.DoubleSide} depthWrite={false} clippingPlanes={clip}
            emissive={e.erro > 0.3 && e.volta < 0.5 ? VERM : OURO} emissiveIntensity={0.55 * Math.max(e.bSaco, e.bPassa * 0.7, e.bCheio, e.bVolta)} />
        </mesh>
        {/* poros do saco: pontinhos na parede de trás */}
        {(e.bPassa > 0.05 || e.bSaco > 0.05) &&
          Array.from({ length: 24 }, (_, i) => {
            const a = (i / 24) * Math.PI * 2;
            return (
              <mesh key={`po${i}`} position={[SACO.x + Math.cos(a) * SACO.rx * 0.92, SACO.y + Math.sin(a) * SACO.ry * 0.92, -0.42]}>
                <sphereGeometry args={[0.025, 6, 6]} />
                <meshBasicMaterial color="#F1C46B" transparent opacity={0.9 * Math.max(e.bPassa, 0.6 * e.bSaco)} />
              </mesh>
            );
          })}
        {/* monte de poeira dentro do saco (cresce com o uso) */}
        <mesh position={[SACO.x, SACO.y - SACO.ry + 0.08 + 0.34 * e.cheio, -0.12]} scale={[0.95 * (0.55 + 0.45 * e.cheio), 0.06 + 0.42 * e.cheio, 0.62 * (0.6 + 0.4 * e.cheio)]}>
          <sphereGeometry args={[1, 32, 20]} />
          <meshStandardMaterial color="#8a7c66" roughness={1} clippingPlanes={clip} emissive={e.erro > 0.3 && e.volta < 0.5 ? VERM : OURO} emissiveIntensity={0.5 * Math.max(e.bFica, e.bCheio)} />
        </mesh>

        {/* filtro sanfonado (entre o saco e a ventoinha) */}
        {Array.from({ length: 10 }, (_, i) => (
          <mesh key={`fl${i}`} position={[X_FILTRO, 0.5 + i * 0.115, -0.05]} rotation={[0, 0, i % 2 ? 0.55 : -0.55]}>
            <boxGeometry args={[0.2, 0.025, 1.7]} />
            <meshStandardMaterial color={corFiltro} roughness={0.95} clippingPlanes={clip} emissive={e.trava > 0.3 ? VERM : OURO} emissiveIntensity={0.6 * Math.max(e.bTrava, e.bPassa * 0.5)} />
          </mesh>
        ))}
        {[0.42, 1.65].map((y, i) => (
          <mesh key={`ff${i}`} position={[X_FILTRO, y, -0.05]}>
            <boxGeometry args={[0.28, 0.06, 1.75]} />
            <meshStandardMaterial color="#45494f" roughness={0.6} clippingPlanes={clip} />
          </mesh>
        ))}

        {/* ventoinha de pás (gira em volta do eixo x) */}
        <group position={[X_FAN, Y_EIXO, 0]} rotation={[ang, 0, 0]}>
          <mesh rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.12, 0.12, 0.2, 20]} />
            <meshStandardMaterial color="#c9ced4" roughness={0.3} metalness={0.8} />
          </mesh>
          {Array.from({ length: 8 }, (_, i) => {
            const a = (i / 8) * Math.PI * 2;
            return (
              <mesh key={`pa${i}`} position={[0, Math.cos(a) * 0.34, Math.sin(a) * 0.34]} rotation={[a, 0.35, 0]}>
                <boxGeometry args={[0.06, 0.46, 0.16]} />
                <meshStandardMaterial color="#dfe3e8" roughness={0.25} metalness={0.85} emissive={OURO} emissiveIntensity={0.7 * e.bFan} />
              </mesh>
            );
          })}
        </group>
        {/* disco de borrão da ventoinha girando */}
        {e.giro > 0.3 && (
          <mesh position={[X_FAN - 0.01, Y_EIXO, -0.001]} rotation={[0, Math.PI / 2, 0]}>
            <circleGeometry args={[0.6, 40]} />
            <meshBasicMaterial color="#cfd8e2" transparent opacity={0.12 * e.giro} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
        )}
        {/* eixo e motor com o enrolamento de cobre */}
        <mesh position={[(X_FAN - 0.95) / 2, Y_EIXO, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.04, 0.04, 0.95 + X_FAN, 10]} />
          <meshStandardMaterial color="#b8bec4" roughness={0.3} metalness={0.8} />
        </mesh>
        <mesh position={[-1.5, Y_EIXO, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.44, 0.44, 1.1, 32]} />
          <meshStandardMaterial color="#5b6068" roughness={0.4} metalness={0.7} clippingPlanes={clip} side={THREE.DoubleSide} />
        </mesh>
        {Array.from({ length: 6 }, (_, i) => (
          <mesh key={`cb${i}`} position={[-1.95 + i * 0.18, Y_EIXO, 0]} rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[0.3, 0.07, 10, 28]} />
            <meshStandardMaterial color="#b8733a" roughness={0.35} metalness={0.8} clippingPlanes={clip}
              emissive={e.trava > 0.3 ? VERM : new THREE.Color("#ff8a3a")} emissiveIntensity={0.15 + 0.5 * e.motor * (0.4 + e.bMotor) + 0.6 * e.trava} />
          </mesh>
        ))}
        {/* grade de saída de ar (traseira) */}
        {Array.from({ length: 6 }, (_, i) => (
          <mesh key={`gr${i}`} position={[X_TRAS - 0.03, 0.62 + i * 0.15, -0.1]}>
            <boxGeometry args={[0.08, 0.05, 1.6]} />
            <meshStandardMaterial color="#26282c" roughness={0.6} clippingPlanes={clip} emissive={LARANJA} emissiveIntensity={0.5 * e.bSai} />
          </mesh>
        ))}
        {/* fio da tomada */}
        <mesh>
          <tubeGeometry args={[fioCurva, 30, 0.06, 8, false]} />
          <meshStandardMaterial color="#2b2d31" roughness={0.6} />
        </mesh>

        {/* mangueira sanfonada (translúcida: dá pra ver o ar passando) */}
        <mesh>
          <tubeGeometry args={[mangCurva, 80, 0.17, 16, false]} />
          <meshStandardMaterial color="#9aa1a8" roughness={0.4} transparent opacity={0.3} depthWrite={false} side={THREE.DoubleSide} emissive={e.trava > 0.3 ? VERM : OURO} emissiveIntensity={0.25 * Math.max(e.bBocal, e.bTrava)} />
        </mesh>
        {aneis.map((a, i) => (
          <mesh key={`an${i}`} position={a.p} quaternion={a.q}>
            <torusGeometry args={[0.175, 0.018, 6, 24]} />
            <meshStandardMaterial color="#6e757c" roughness={0.5} />
          </mesh>
        ))}
        {/* bocal no piso */}
        <mesh position={[BOCAL.x, BOCAL.y, 0]}>
          <boxGeometry args={[0.6, 0.16, 1.5]} />
          <meshStandardMaterial color="#2f3236" roughness={0.5} emissive={OURO} emissiveIntensity={0.5 * Math.max(e.bBocal, e.bPo)} />
        </mesh>
        <mesh position={[BOCAL.x + 0.31, 0.06, 0]}>
          <boxGeometry args={[0.03, 0.06, 1.45]} />
          <meshBasicMaterial color="#0d0e10" />
        </mesh>
        {/* anel vermelho na boca de entrada quando o ar trava */}
        {e.trava > 0.05 && (
          <mesh position={[2.3, Y_EIXO, 0.05]} rotation={[0, Math.PI / 2, 0]} scale={0.7 + 0.7 * ((t * 1.1) % 1)}>
            <torusGeometry args={[0.32, 0.022, 8, 32]} />
            <meshBasicMaterial color="#ff4a2a" transparent opacity={0.85 * e.trava * (1 - ((t * 1.1) % 1))} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        )}

        {/* o ar da sala empurrando pelo bocal (setas de fora para dentro) */}
        {Array.from({ length: 9 }, (_, j) => {
          const a = -1.3 + (j / 8) * 2.6;
          const k = (D * 0.9 + j * 0.13) % 1;
          const r = 1.35 - k * 1.0;
          const op = Math.max(0.9 * e.bCorte, 0.85 * e.bBocal, 0.35 * forcaBocal) * Math.sin(k * Math.PI);
          if (op < 0.02) return null;
          const x = BOCAL.x + 0.3 + Math.cos(a) * r;
          const z = Math.sin(a) * r;
          return (
            <mesh key={`sa${j}`} position={[x, 0.22, z * 0.9]} rotation={[0, -a + Math.PI, -Math.PI / 2]}>
              <coneGeometry args={[0.07, 0.24, 4]} />
              <meshBasicMaterial color={e.trava > 0.3 ? "#ff6a4a" : "#F1C46B"} transparent opacity={op} />
            </mesh>
          );
        })}

        {/* partículas de ar no caminho (azul; laranja depois do motor; vermelho quando trava) */}
        {parts.map((p, i) => {
          const u = (p.ph + D * 0.11) % 1;
          const v = vis(u);
          if (v < 0.02) return null;
          const q = arCurva.getPointAt(u);
          const dentro = q.x < 2.1 && q.x > X_TRAS;
          const quente = u > marcos.fan;
          const cor = quente ? LARANJA.clone().lerp(VERM, 0.6 * e.trava) : corAr;
          const brilho = quente ? Math.max(0.6, e.bSai) : Math.max(0.6, e.bPassa, e.bBocal);
          return (
            <mesh key={`ar${i}`} position={[q.x, q.y + (dentro ? p.dy : p.dy * 0.4), q.z + (dentro ? p.dz : 0)]}>
              <sphereGeometry args={[p.s, 8, 6]} />
              <meshBasicMaterial color={cor} transparent opacity={Math.min(1, 1.1 * v * brilho)} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          );
        })}
        {/* grãos de poeira: entram pelo bocal e param no saco */}
        {graos.map((p, i) => {
          const u = (p.ph * marcos.monte + D * 0.11) % marcos.monte;
          const op = e.po * e.entra * (1 - 0.8 * e.fraco);
          if (op < 0.02) return null;
          const q = arCurva.getPointAt(u);
          const dentro = q.x < 2.1;
          const cai = dentro ? clamp01((2.1 - q.x) / 0.9) : 0; // dentro do saco, a poeira cai para o monte
          return (
            <mesh key={`gp${i}`} position={[q.x, q.y + p.dy - cai * 0.45, q.z + (dentro ? p.dz : 0)]}>
              <dodecahedronGeometry args={[p.s, 0]} />
              <meshStandardMaterial color={POEIRA} roughness={1} transparent opacity={op * (1 - 0.6 * cai)} emissive={OURO} emissiveIntensity={0.5 * Math.max(e.bPo, e.bFica)} />
            </mesh>
          );
        })}

        {/* poeira no piso: some para dentro do bocal quando há fluxo; fica parada quando o aspirador perde força */}
        {pisoPo.map((p) => {
          let k: number;
          let fade: number;
          if (e.g) {
            k = (t * 0.6 + p.ph) % 1;
            fade = Math.sin(k * Math.PI);
          } else if (t < t2) {
            k = clamp01((t - (cue("poeira_entra") - 0.2 + p.i * 0.09)) / 0.7);
            fade = 1;
          } else {
            k = clamp01((t - (cue("saco_esvazia") + 0.2 + p.i * 0.06)) / 0.7);
            fade = clamp01((t - t2) / 0.6);
          }
          if (k >= 0.999 || fade < 0.02) return null;
          const kk = k * k;
          const tremor = e.fraco * 0.02 * Math.sin(t * 6 + p.ph * 10);
          return (
            <mesh key={`pp${p.i}`} position={[mix(p.x, BOCAL.x + 0.32, kk) + tremor, 0.03 + 0.06 * kk, mix(p.z, p.z * 0.3, kk)]} scale={1 - 0.6 * k}>
              <dodecahedronGeometry args={[p.s, 0]} />
              <meshStandardMaterial color={POEIRA} roughness={1} transparent opacity={0.95 * fade} emissive={e.fraco > 0.3 ? VERM : OURO} emissiveIntensity={0.4 * Math.max(e.bPo, e.fraco * 0.6)} />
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
            <meshBasicMaterial color="#f3dcb4" transparent opacity={0.2} depthWrite={false} />
          </mesh>
        );
      })}
    </>
  );
};
