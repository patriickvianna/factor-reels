// Cena 3D "Seu ferro de passar liga e desliga sozinho" (Reels #105, GUT #234). Tudo desenhado em código:
// ferro de passar a vapor em cima de uma camisa na tábua, em corte (a metade da frente some). Por dentro: a placa de
// metal com os furinhos do vapor, a resistência em U dentro do corpo, logo acima da placa (sem encostar), que fica em
// brasa e passa o calor pra placa; a lâmina de dois metais (latão embaixo, aço em cima) presa num pilar, com a ponta
// apoiada no contato; o botão de temperatura com o eixo que desce o contato; a luzinha no corpo; o reservatório de
// água com a válvula que pinga na câmara de vapor; o fio com a corrente correndo. Erro: vapor aberto com a placa
// fria: a água não vira vapor e pinga pelos furos, molhando a camisa.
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

// ---------- medidas (unidades do ferro; o grupo do ferro é escalado por S; o corte tira a metade z > 0) ----------
const S = 0.62;
const Y_PLACA = 0.22; // topo da placa
const Y_RES = 0.36; // resistência (acima da placa, sem encostar)
const Y_TOPO = 1.55; // topo da carcaça
const X_PILAR = -1.55; // pilar da lâmina
const L_LAM = 1.5; // comprimento da lâmina
const Y_LAM = 0.82; // altura da lâmina
const X_BOTAO = -0.25; // botão de temperatura (em cima)
const LUZ = new THREE.Vector3(-2.05, Y_TOPO + 0.06, -0.34);
const W = (x: number, y: number, z: number) => new THREE.Vector3(x * S, y * S, z * S);

type Cue = (k: string) => number;
export const hookEnd = (cue: Cue) => Math.min(cue("hook_ferro") + 2.2, 3.0);
// início das cartelas do fim: cue "parte2" ou, sem ele, o começo da penúltima linha ("A água não vira vapor...")
export const fimP2 = (cue: Cue) => Math.min(cue("parte2"), cue("agua_vaza") - 1.9);

// títulos: cada um entra no seu cue e fica TITULO_DUR s; com título na tela, a câmera deixa o terço de cima livre
export const TITULO_DUR = 1.9;
export const inicios = (cue: Cue) => [0.12, cue("erro_promessa"), cue("passo_1"), cue("lamina_acende"), cue("passo_2"), cue("luz_apaga"), cue("passo_3"), cue("botao_gira"), cue("erro_revela")];
export const janelas = (cue: Cue) => {
  const ini = inicios(cue);
  const f = fimP2(cue) - 0.15;
  return ini.map((de, i) => [de, Math.min(ini[i + 1] ?? 999, de + TITULO_DUR, f)] as [number, number]).filter(([de, ate]) => de < 900 && ate > de);
};
const comTitulo = (t: number, cue: Cue) => t >= fimP2(cue) - 0.1 || janelas(cue).some(([de, ate]) => t >= de - 0.08 && t < ate + 0.08);

// ---------- estado no instante t ----------
export function estado(t: number, cue: Cue) {
  const he = hookEnd(cue);
  const g = t < he;
  // gancho: o ciclo inteiro, liga e desliga, já em movimento
  const cyc = 0.5 - 0.5 * Math.cos((t / 1.5) * Math.PI * 2);
  const ab = cue("contato_abre");
  const fe = cue("contato_fecha");
  // a lâmina entorta com o calor e volta quando a placa esfria
  const entorta = ramp(t, cue("lamina_entorta") - 0.1, Math.max(0.4, ab - cue("lamina_entorta") + 0.1));
  const volta = ramp(t, cue("placa_esfria") - 0.05, Math.max(0.5, fe - cue("placa_esfria")));
  let bend = entorta * (1 - volta);
  // contato aberto (corrente cortada)
  let aberto = ramp(t, ab - 0.06, 0.18) * (1 - ramp(t, fe - 0.06, 0.18));
  let corrente = 1 - aberto;
  // luzinha: apaga no "apaga", volta quando o contato fecha
  let luz = 1 - ramp(t, cue("luz_apaga") - 0.08, 0.15) * (1 - ramp(t, fe - 0.05, 0.15));
  // brasa da resistência
  let brasa = corrente * (0.35 + 0.65 * ramp(t, cue("resistencia_acende") - 0.1, 0.7));
  // temperatura da placa (0 fria, 1 quente)
  let calor = 0.35 + 0.55 * ramp(t, cue("resistencia_acende"), 2.4);
  calor = mix(calor, 0.62, ramp(t, cue("placa_esfria") - 0.1, 0.9));
  calor = mix(calor, 0.92, ramp(t, fe + 0.3, 1.6));
  // botão: gira e o contato desce (escolhe o ponto de desligar)
  const botao = ramp(t, cue("botao_gira") - 0.1, 0.9);
  // depois do botão, o ciclo continua devagar
  const ciclo2 = ramp(t, cue("botao_gira") + 0.9, 0.5) * (1 - ramp(t, cue("erro_revela") - 0.2, 0.3));
  if (ciclo2 > 0.001) {
    const c2 = 0.5 - 0.5 * Math.cos(((t - cue("botao_gira") - 0.9) / 2.4) * Math.PI * 2);
    const ab2 = clamp01((c2 - 0.8) / 0.08);
    bend = mix(bend, 0.9 * c2, ciclo2);
    aberto = mix(aberto, ab2, ciclo2);
    corrente = 1 - aberto;
    luz = mix(luz, 1 - ab2, ciclo2);
    brasa = mix(brasa, 1 - ab2, ciclo2);
  }
  // erro: vapor aberto com a placa ainda fria (luz acesa)
  const erro = g ? 0 : ramp(t, cue("erro_revela") - 0.1, 0.35);
  if (erro > 0.001) {
    bend = mix(bend, 0, erro);
    aberto = mix(aberto, 0, erro);
    corrente = 1 - aberto;
    luz = mix(luz, 1, erro);
    calor = mix(calor, 0.18, erro);
    brasa = mix(brasa, 0.55, erro);
  }
  const vaza = g ? 0 : ramp(t, cue("agua_vaza") - 0.5, 0.5);
  const mancha = g ? 0 : ramp(t, cue("agua_vaza") - 0.3, 3.0);
  // o ferro sobe da camisa no erro (dá pra ver a água pingando)
  let sobe = erro * 0.9;
  if (g) {
    bend = 0.85 * cyc;
    aberto = clamp01((cyc - 0.74) / 0.06);
    corrente = 1 - aberto;
    luz = corrente;
    brasa = corrente;
    calor = 0.85;
    sobe = 0.12 + 0.08 * Math.sin(t * 2.0);
  }
  const vapor = g ? 1 : 0;
  // destaques
  const bRes = g ? 0 : Math.max(pulso(t, cue("passo_1") - 0.1, 0.2, 2.0, 0.5), pulso(t, cue("resistencia_acende") - 0.1, 0.2, 1.6, 0.5));
  const bLam = g ? 0.3 : Math.max(pulso(t, cue("lamina_acende") - 0.1, 0.2, 1.8, 0.5), pulso(t, cue("passo_2") - 0.1, 0.2, 2.2, 0.5));
  const bDil = g ? 0 : pulso(t, cue("metais_dilatam") - 0.1, 0.2, 1.6, 0.5);
  const bCont = g ? 0 : Math.max(pulso(t, ab - 0.1, 0.2, 1.4, 0.5), pulso(t, fe - 0.1, 0.2, 1.4, 0.5));
  const faisca = g ? 0.6 * clamp01(1 - Math.abs(cyc - 0.76) * 12) : Math.max(pulso(t, fe - 0.05, 0.05, 0.3, 0.45), 0.6 * pulso(t, ab - 0.05, 0.05, 0.2, 0.4));
  const bLuz = g ? 0 : Math.max(pulso(t, cue("luz_apaga") - 0.1, 0.2, 1.4, 0.5), pulso(t, fe - 0.05, 0.2, 1.0, 0.5));
  const bPlaca = g ? 0 : Math.max(pulso(t, cue("placa_esfria") - 0.1, 0.2, 1.6, 0.5), pulso(t, cue("passo_3") - 0.1, 0.2, 1.0, 0.5));
  const bBotao = g ? 0 : pulso(t, cue("botao_gira") - 0.1, 0.2, 2.0, 0.5);
  return { g, bend, aberto, corrente, luz, brasa, calor, botao, erro, vaza, mancha, sobe, vapor, bRes, bLam, bDil, bCont, faisca, bLuz, bPlaca, bBotao };
}

// ---------- câmera ----------
type Cam = { az: number; el: number; dist: number; tx: number; ty: number; tz: number };
type Shot = { at: number; a: Cam; b: Cam; dur?: number };
// alvo em unidades do ferro (convertido por S)
const C = (az: number, el: number, dist: number, tx: number, ty: number, tz: number): Cam => ({ az, el: el + 0.22, dist: dist * 2.0, tx: tx * S, ty: ty * S, tz: tz * S });

function shots(cue: Cue): Shot[] {
  const he = hookEnd(cue);
  const fp = fimP2(cue);
  const list: Shot[] = [
    // gancho: já em corte, a lâmina entortando e a luz piscando
    { at: 0, a: C(0.55, 0.32, 4.6, -0.7, 0.8, 0), b: C(0.42, 0.3, 4.2, -0.7, 0.8, 0), dur: he },
    // o ferro inteiro, fechado, em cima da camisa
    { at: he, a: C(0.95, 0.42, 6.6, 0.2, 1.0, 0), b: C(0.82, 0.4, 6.1, 0.2, 1.0, 0) },
    // o erro prometido: a placa e os furinhos
    { at: cue("erro_promessa") - 0.08, a: C(1.25, 0.22, 5.2, 1.0, 0.6, 0), b: C(1.15, 0.2, 4.8, 1.0, 0.6, 0) },
    // passo 1 e o corte
    { at: cue("passo_1") - 0.08, a: C(0.35, 0.36, 6.0, 0.1, 0.9, 0), b: C(0.25, 0.34, 5.6, 0.1, 0.9, 0) },
    { at: cue("corte") - 0.08, a: C(0.2, 0.34, 5.8, 0.1, 0.8, 0), b: C(0.1, 0.32, 5.4, 0.1, 0.8, 0) },
    { at: cue("resistencia_acende") - 0.08, a: C(-0.25, 0.4, 5.0, 0.6, 0.5, -0.4), b: C(-0.15, 0.38, 4.6, 0.6, 0.5, -0.4) },
    // a lâmina de dois metais
    { at: cue("lamina_acende") - 0.08, a: C(0.4, 0.26, 4.6, -0.9, 0.7, 0), b: C(0.3, 0.24, 4.3, -0.9, 0.7, 0) },
    // passo 2: dilata e entorta
    { at: cue("passo_2") - 0.08, a: C(-0.3, 0.24, 4.4, -0.9, 0.7, 0), b: C(-0.2, 0.22, 4.1, -0.9, 0.7, 0) },
    { at: cue("lamina_entorta") - 0.08, a: C(0.3, 0.2, 4.2, -0.5, 0.7, 0), b: C(0.22, 0.19, 3.9, -0.5, 0.7, 0) },
    // o contato abre e a luz apaga
    { at: cue("contato_abre") - 0.08, a: C(0.5, 0.3, 4.6, -0.9, 0.8, 0), b: C(0.4, 0.28, 4.3, -0.9, 0.8, 0) },
    { at: cue("luz_apaga") - 0.08, a: C(-0.45, 0.36, 4.8, -1.4, 0.9, 0), b: C(-0.35, 0.34, 4.5, -1.4, 0.9, 0) },
    // passo 3: a placa esfria e a lâmina volta
    { at: cue("passo_3") - 0.08, a: C(0.6, 0.3, 5.6, 0.1, 0.6, 0), b: C(0.5, 0.28, 5.2, 0.1, 0.6, 0) },
    { at: cue("contato_fecha") - 0.08, a: C(-0.2, 0.26, 4.4, -0.6, 0.7, 0), b: C(-0.12, 0.25, 4.1, -0.6, 0.7, 0) },
    // o botão escolhe o ponto
    { at: cue("botao_gira") - 0.08, a: C(0.3, 0.5, 4.8, -0.4, 1.0, 0), b: C(0.2, 0.48, 4.5, -0.4, 1.0, 0) },
    // o erro: vapor com a luz acesa
    { at: cue("erro_revela") - 0.08, a: C(0.75, 0.28, 6.2, 0.2, 1.0, 0), b: C(0.65, 0.26, 5.8, 0.2, 1.0, 0) },
    // fim (cartelas em cima): o ferro no meio-baixo, pingando na camisa
    { at: fp - 0.05, a: C(0.95, 0.24, 6.8, 0.6, 1.0, 0), b: C(0.85, 0.23, 6.4, 0.6, 1.0, 0) },
    { at: cue("end") - 0.05, a: C(0.8, 0.3, 7.0, 0.3, 1.0, 0), b: C(0.3, 0.3, 7.0, 0.3, 1.0, 0), dur: 5 },
  ];
  // com título: alvo mais alto e um pouco mais longe (o ferro ocupa do meio da tela para baixo)
  const alto = (c: Cam): Cam => ({ ...c, ty: Math.max(c.ty + 0.25, 1.05), dist: Math.max(c.dist * 1.0, 8.4) });
  return list.filter((s) => s.at < 900).map((s) => ({ ...s, a: alto(s.a), b: alto(s.b) })).sort((x, y) => x.at - y.at);
}

// closes: valem quando não há título na tela
function perto(cue: Cue): Shot[] {
  const he = hookEnd(cue);
  const list: Shot[] = [
    { at: 0, a: C(0.5, 0.34, 3.6, -0.7, 0.7, 0), b: C(0.4, 0.34, 3.3, -0.7, 0.7, 0) },
    { at: he, a: C(0.9, 0.40, 6.0, 0.2, 0.9, 0), b: C(0.8, 0.38, 5.6, 0.2, 0.9, 0) },
    // a placa e os furinhos
    { at: cue("erro_promessa") + 1.0, a: C(1.3, 0.34, 4.0, 1.4, 0.4, 0), b: C(1.2, 0.34, 3.7, 1.4, 0.4, 0) },
    // em corte: a resistência passando calor pra placa
    { at: cue("corte") + 1.0, a: C(-0.2, 0.42, 3.4, 0.8, 0.35, -0.4), b: C(-0.1, 0.40, 3.1, 0.8, 0.35, -0.4) },
    // a lâmina de perto
    { at: cue("lamina_acende") + 1.0, a: C(0.25, 0.34, 3.0, -0.8, 0.65, 0), b: C(0.15, 0.34, 2.8, -0.8, 0.65, 0) },
    // a ponta da lâmina e o contato
    { at: cue("passo_2") + 1.0, a: C(-0.3, 0.34, 2.8, -0.1, 0.6, 0), b: C(-0.2, 0.34, 2.6, -0.1, 0.6, 0) },
    // a luzinha
    { at: cue("luz_apaga") + 1.0, a: C(-0.5, 0.40, 3.2, -1.9, 1.1, -0.3), b: C(-0.4, 0.38, 3.0, -1.9, 1.1, -0.3) },
    // a placa esfriando
    { at: cue("passo_3") + 1.0, a: C(0.5, 0.34, 3.6, 0.3, 0.35, 0), b: C(0.4, 0.34, 3.3, 0.3, 0.35, 0) },
    // o botão e o eixo
    { at: cue("botao_gira") + 1.0, a: C(0.25, 0.40, 3.2, -0.3, 0.9, 0), b: C(0.15, 0.38, 3.0, -0.3, 0.9, 0) },
    // os pingos na camisa
    { at: cue("erro_revela") + 1.0, a: C(1.2, 0.34, 4.2, 1.2, 0.3, 0), b: C(1.1, 0.34, 3.9, 1.2, 0.3, 0) },
  ];
  const longe = (c: Cam): Cam => ({ ...c, dist: c.dist * 1.35 });
  return list.filter((s) => s.at < 900).map((s, i) => (i === 1 ? s : { ...s, a: longe(s.a), b: longe(s.b) })).sort((x, y) => x.at - y.at);
}

export const impactos = (cue: Cue) => [cue("hook_ferro"), cue("corte"), cue("resistencia_acende"), cue("lamina_entorta"), cue("contato_abre"), cue("contato_fecha"), cue("botao_gira"), cue("erro_revela")];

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
function camisaTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = "#9fb8d6";
  g.fillRect(0, 0, 512, 512);
  const r = rng(5);
  // trama do tecido
  for (let i = 0; i < 512; i += 4) {
    g.fillStyle = `rgba(255,255,255,${0.05 + r() * 0.05})`;
    g.fillRect(i, 0, 2, 512);
    g.fillStyle = `rgba(30,50,80,${0.04 + r() * 0.04})`;
    g.fillRect(0, i, 512, 2);
  }
  // listras finas da camisa
  for (let i = 0; i < 512; i += 64) {
    g.fillStyle = "rgba(255,255,255,0.35)";
    g.fillRect(i, 0, 6, 512);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// contorno da placa (vista de cima, em x e z): calcanhar reto atrás, ponta fina na frente
const contorno = (esc = 1, dx = 0) => {
  const s = new THREE.Shape();
  const P = (x: number, z: number) => [x * esc + dx, z * esc] as [number, number];
  s.moveTo(...P(-2.6, -1.15));
  s.lineTo(...P(0.6, -1.15));
  s.bezierCurveTo(...P(1.8, -1.12), ...P(2.7, -0.6), ...P(3.05, 0));
  s.bezierCurveTo(...P(2.7, 0.6), ...P(1.8, 1.12), ...P(0.6, 1.15));
  s.lineTo(...P(-2.6, 1.15));
  s.quadraticCurveTo(...P(-2.75, 0), ...P(-2.6, -1.15));
  return s;
};

const AZUL = new THREE.Color("#5aa6e6");
const OURO = new THREE.Color("#F1C46B");
const VERM = new THREE.Color("#E8573F");
const BRASA = new THREE.Color("#ff5a1f");
const SECAO = "#d6d0c4";

// ---------- cena ----------
export const Ferro3D: React.FC<{ cues: Record<string, number>; modo?: string }> = ({ cues }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const cue: Cue = (k) => cues[k] ?? 999;
  const e = estado(t, cue);

  // ---- corte: a metade da frente some ----
  const cut = e.g ? 1 : ramp(t, cue("corte"), 1.2);
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, -1), 3), []);
  plane.constant = mix(3, 0.0, cut);
  const clip = useMemo(() => [plane], [plane]);
  const zc = plane.constant;
  const cortado = zc < 0.8;

  const tex = useMemo(() => {
    const camisa = camisaTexture();
    camisa.repeat.set(5, 5);
    return { camisa };
  }, []);

  // placa (extrudada para cima) e carcaça
  const placaGeo = useMemo(() => {
    const g = new THREE.ExtrudeGeometry(contorno(), { depth: Y_PLACA, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.04, bevelSegments: 3, curveSegments: 40 });
    g.rotateX(-Math.PI / 2);
    return g;
  }, []);
  const carcacaGeo = useMemo(() => {
    const g = new THREE.ExtrudeGeometry(contorno(0.93, -0.12), { depth: Y_TOPO - Y_PLACA - 0.16, bevelEnabled: true, bevelThickness: 0.16, bevelSize: 0.12, bevelSegments: 6, curveSegments: 40 });
    g.rotateX(-Math.PI / 2);
    g.translate(0, Y_PLACA + 0.16, 0);
    return g;
  }, []);
  // seção da carcaça no plano do corte (paredes de cima, de trás e da ponta)
  const secaoGeo = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-2.62, Y_PLACA + 0.02);
    s.lineTo(-2.62, Y_TOPO - 0.08);
    s.quadraticCurveTo(-2.62, Y_TOPO, -2.4, Y_TOPO);
    s.lineTo(2.2, Y_TOPO);
    s.quadraticCurveTo(2.85, Y_TOPO - 0.1, 2.95, Y_PLACA + 0.02);
    s.lineTo(2.8, Y_PLACA + 0.02);
    s.quadraticCurveTo(2.7, Y_TOPO - 0.2, 2.15, Y_TOPO - 0.1);
    s.lineTo(-2.4, Y_TOPO - 0.1);
    s.lineTo(-2.5, Y_TOPO - 0.16);
    s.lineTo(-2.5, Y_PLACA + 0.02);
    s.lineTo(-2.62, Y_PLACA + 0.02);
    return new THREE.ShapeGeometry(s);
  }, []);
  // resistência em U, dentro do corpo e acima da placa
  const resCurva = useMemo(() => new THREE.CatmullRomCurve3([new THREE.Vector3(-2.0, Y_RES, 0.72), new THREE.Vector3(0.6, Y_RES, 0.72), new THREE.Vector3(1.9, Y_RES, 0.5), new THREE.Vector3(2.35, Y_RES, 0),
    new THREE.Vector3(1.9, Y_RES, -0.5), new THREE.Vector3(0.6, Y_RES, -0.72), new THREE.Vector3(-2.0, Y_RES, -0.72)], false, "catmullrom", 0.3), []);
  const resGeo = useMemo(() => new THREE.TubeGeometry(resCurva, 160, 0.07, 12, false), [resCurva]);
  // alça
  const alcaCurva = useMemo(() => new THREE.CatmullRomCurve3([new THREE.Vector3(-2.3, Y_TOPO - 0.05, 0), new THREE.Vector3(-2.15, 2.35, 0), new THREE.Vector3(-1.6, 2.75, 0), new THREE.Vector3(0.6, 2.8, 0),
    new THREE.Vector3(1.4, 2.5, 0), new THREE.Vector3(1.75, Y_TOPO - 0.05, 0)]), []);
  // fio da tomada
  const fioCurva = useMemo(() => new THREE.CatmullRomCurve3([new THREE.Vector3(-2.55, 0.85, -0.2), new THREE.Vector3(-3.4, 0.9, -0.3), new THREE.Vector3(-4.4, 0.4, -1.0), new THREE.Vector3(-6.5, 0.1, -2.6)]), []);
  // fios internos: do cabo até o contato fixo e do pilar da lâmina até a resistência
  const fioIn1 = useMemo(() => new THREE.CatmullRomCurve3([new THREE.Vector3(-2.55, 0.85, -0.2), new THREE.Vector3(-2.2, 0.8, -0.1), new THREE.Vector3(-1.2, 0.62, -0.05), new THREE.Vector3(-0.1, 0.68, -0.05)]), []);
  const fioIn2 = useMemo(() => new THREE.CatmullRomCurve3([new THREE.Vector3(X_PILAR, Y_LAM - 0.1, -0.05), new THREE.Vector3(-1.85, 0.5, -0.4), new THREE.Vector3(-2.0, Y_RES, -0.72)]), []);

  const furos = useMemo(() => {
    const out: { x: number; z: number }[] = [];
    for (let i = 0; i < 9; i++) for (const z of [-0.55, -0.2, 0.2, 0.55]) out.push({ x: -0.4 + i * 0.34 + (Math.abs(z) < 0.3 ? 0.17 : 0), z: z * (1 - Math.max(0, i - 5) * 0.12) });
    return out;
  }, []);
  const pingos = useMemo(() => {
    const r = rng(23);
    return Array.from({ length: 40 }, () => ({ f: Math.floor(r() * 36), ph: r(), s: 0.05 + r() * 0.03, v: 0.8 + r() * 0.4 }));
  }, []);
  const fumaca = useMemo(() => {
    const r = rng(53);
    return Array.from({ length: 26 }, () => ({ ph: r(), f: Math.floor(r() * 36), dx: (r() - 0.5) * 1.2, s: 0.16 + r() * 0.16 }));
  }, []);
  const calorP = useMemo(() => {
    const r = rng(61);
    return Array.from({ length: 30 }, () => ({ ph: r(), u: r(), s: 0.025 + r() * 0.02 }));
  }, []);
  const poeira = useMemo(() => {
    const r = rng(7);
    return Array.from({ length: 40 }, () => ({ p: [r() * 8 - 4, r() * 4, r() * 4 - 2.2], v: [(r() - 0.5) * 0.05, 0.02 + r() * 0.03, (r() - 0.5) * 0.04], s: 0.006 + r() * 0.01, ph: r() * 6 }));
  }, []);

  const { cam, livre } = camera(t, cue);
  const yS = e.sobe; // o ferro sobe da camisa no erro
  const altos: THREE.Vector3[] = [];
  for (let x = -2.6; x <= 3.0; x += 0.4) altos.push(W(x, Y_TOPO + yS, -0.6), W(x, Y_TOPO + yS, Math.min(0.6, zc / S)));
  for (const p of alcaCurva.getSpacedPoints(14)) altos.push(W(p.x, p.y + 0.3 + yS, 0));
  const foco = [W(0.2, Y_PLACA + yS, 0)];

  // ---- lâmina de dois metais: segmentos ao longo de um arco (a curva cresce com bend) ----
  const N = 22;
  const kappa = 0.55 * e.bend;
  const dil = 1 + 0.03 * e.bDil; // o latão "estica" um pouco no destaque da dilatação
  const segs: { x: number; y: number; a: number }[] = [];
  {
    let x = X_PILAR;
    let y = Y_LAM;
    let a = 0;
    const ds = L_LAM / N;
    for (let i = 0; i < N; i++) {
      a = (kappa * (i + 0.5)) / N;
      segs.push({ x: x + Math.cos(a) * ds * 0.5, y: y + Math.sin(a) * ds * 0.5, a });
      x += Math.cos(a) * ds;
      y += Math.sin(a) * ds;
    }
    segs.push({ x, y, a });
  }
  const ponta = segs[segs.length - 1];
  const yContFixo = Y_LAM - 0.11 - 0.08 * e.botao; // o botão desce o contato (a lâmina precisa entortar mais)
  const corBrasa = BRASA.clone().lerp(OURO, 0.25 * e.bRes);
  const corPlaca = new THREE.Color("#b9bec4").lerp(new THREE.Color("#d98b5a"), 0.55 * e.calor).lerp(new THREE.Color("#6a9fd6"), 0.6 * e.erro + 0.25 * e.bPlaca);
  const angBotao = -0.6 - 1.3 * e.botao;
  const lumLuz = e.luz;

  return (
    <>
      <CameraRig cam={cam} baixo={300} altos={altos} foco={foco} ativo={livre} />
      <color attach="background" args={["#1b1a19"]} />
      <hemisphereLight args={["#f4efe6", "#2a2622", 0.85]} />
      <directionalLight position={[5, 9, 8]} intensity={1.3} color="#fff1dc" />
      <directionalLight position={[-7, 5, 6]} intensity={0.55} color="#c9d6e6" />
      <directionalLight position={[6, 4, -6]} intensity={0.5} color="#dfe6ee" />
      <pointLight position={[0.3 * S, (0.7 + yS) * S, 0.8]} intensity={1.8 * e.brasa * cut} distance={2.6} decay={2} color="#ff7a3a" />
      <pointLight position={[-0.1 * S, (0.7 + yS) * S, 0.6]} intensity={1.6 * e.faisca * cut} distance={1.6} decay={2} color="#ffd27a" />
      <pointLight position={[LUZ.x * S, (LUZ.y + 0.3 + yS) * S, LUZ.z * S + 0.3]} intensity={0.9 * lumLuz} distance={1.6} decay={2} color={e.erro > 0.3 ? "#ff5a3a" : "#ff9a3a"} />
      <pointLight position={[1.2 * S, 0.2, 0.9]} intensity={1.4 * e.erro} distance={3} decay={2} color="#ff4a2a" />

      {/* tábua de passar com a camisa */}
      <mesh position={[0.6, -0.06, 0]}>
        <boxGeometry args={[14, 0.1, 6]} />
        <meshStandardMaterial color="#2c2a28" roughness={0.9} />
      </mesh>
      <mesh position={[0.6, -0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[13.6, 5.6]} />
        <meshStandardMaterial map={tex.camisa} roughness={0.95} />
      </mesh>
      {/* mancha de água na camisa (erro) */}
      {e.mancha > 0.01 && (
        <mesh position={[1.2 * S, 0.002, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={[0.4 + 1.4 * e.mancha, 0.3 + 0.9 * e.mancha, 1]}>
          <circleGeometry args={[0.55, 40]} />
          <meshStandardMaterial color="#3c5a82" roughness={0.2} metalness={0.1} transparent opacity={0.7 * e.mancha} emissive={VERM} emissiveIntensity={0.25 * e.vaza} />
        </mesh>
      )}

      {/* ---- o ferro ---- */}
      <group position={[0, yS * S, 0]} scale={S}>
        {/* placa de metal */}
        <mesh geometry={placaGeo}>
          <meshStandardMaterial color={corPlaca} roughness={0.22} metalness={0.85} emissive={new THREE.Color("#ff6a2a").lerp(new THREE.Color("#4a8ad0"), e.erro)} emissiveIntensity={0.28 * e.calor + 0.35 * e.erro + 0.3 * e.bPlaca} clippingPlanes={clip} />
        </mesh>
        {/* furinhos do vapor (embaixo da placa) */}
        {furos.map((f, i) => (
          <mesh key={`fu${i}`} position={[f.x, -0.035, f.z]} rotation={[Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.045, 10]} />
            <meshBasicMaterial color="#3b3f44" side={THREE.FrontSide} />
          </mesh>
        ))}
        {/* câmara de vapor (cavidade na placa) */}
        <mesh position={[0.9, Y_PLACA + 0.02, 0]}>
          <boxGeometry args={[1.0, 0.05, 0.9]} />
          <meshStandardMaterial color="#5b5f64" roughness={0.5} metalness={0.6} emissive={e.erro > 0.3 ? VERM : OURO} emissiveIntensity={0.4 * e.vaza} clippingPlanes={clip} />
        </mesh>

        {/* carcaça (plástico) */}
        <mesh geometry={carcacaGeo}>
          <meshStandardMaterial color="#f2f1ee" roughness={0.28} metalness={0.05} clippingPlanes={clip} side={THREE.FrontSide} />
        </mesh>
        <mesh geometry={carcacaGeo} scale={[0.985, 0.97, 0.96]}>
          <meshStandardMaterial color="#3a3f46" roughness={0.7} clippingPlanes={clip} side={THREE.BackSide} />
        </mesh>
        {cortado && (
          <mesh geometry={secaoGeo} position={[0, 0, Math.min(zc / S, 0.8) + 0.003]}>
            <meshStandardMaterial color={SECAO} roughness={0.8} side={THREE.DoubleSide} />
          </mesh>
        )}
        

        {/* alça */}
        <mesh>
          <tubeGeometry args={[alcaCurva, 80, 0.26, 18, false]} />
          <meshStandardMaterial color="#f2f1ee" roughness={0.3} clippingPlanes={clip} side={THREE.DoubleSide} transparent opacity={mix(1, 0.4, cut)} depthWrite={cut < 0.05} />
        </mesh>
        {/* botão do vapor na alça: abre no erro */}
        <mesh position={[0.9, 3.08, 0]}>
          <boxGeometry args={[0.5, 0.1, 0.24]} />
          <meshStandardMaterial color="#3d6fb0" roughness={0.3} emissive={VERM} emissiveIntensity={0.9 * e.erro} />
        </mesh>
        <mesh position={[0.65 + 0.5 * e.erro, 3.16, 0]}>
          <boxGeometry args={[0.16, 0.1, 0.22]} />
          <meshStandardMaterial color="#e9e7e2" roughness={0.3} emissive={VERM} emissiveIntensity={0.6 * e.erro} />
        </mesh>

        {/* reservatório de água (na frente, em cima) */}
        <mesh position={[1.35, 1.1, -0.1]}>
          <boxGeometry args={[1.4, 0.6, 1.1]} />
          <meshStandardMaterial color={AZUL} roughness={0.1} transparent opacity={0.4} emissive={AZUL} emissiveIntensity={0.25} depthWrite={false} clippingPlanes={clip} />
        </mesh>
        {/* válvula do vapor: gota que desce até a câmara */}
        <mesh position={[0.9, 0.55, 0]}>
          <cylinderGeometry args={[0.04, 0.04, 0.5, 10]} />
          <meshStandardMaterial color="#9aa3ab" roughness={0.3} metalness={0.8} clippingPlanes={clip} />
        </mesh>
        {(e.vapor > 0.5 || e.erro > 0.05) && cortado && (
          <mesh position={[0.9, 0.78 - ((t * 1.6) % 1) * 0.5, 0.05]}>
            <sphereGeometry args={[0.05, 10, 8]} />
            <meshBasicMaterial color="#9fd3ff" transparent opacity={0.9} />
          </mesh>
        )}

        {/* resistência em U (acima da placa, sem encostar) */}
        <mesh geometry={resGeo}>
          <meshStandardMaterial color="#7d4a32" roughness={0.4} metalness={0.5} emissive={corBrasa} emissiveIntensity={0.1 + 1.5 * e.brasa} clippingPlanes={clip} />
        </mesh>
        {/* calor descendo da resistência para a placa */}
        {cortado && e.brasa > 0.1 &&
          calorP.map((p, i) => {
            const k = (t * 0.9 + p.ph) % 1;
            const q = resCurva.getPointAt(p.u);
            if (q.z > zc / S - 0.02) return null;
            return (
              <mesh key={`cp${i}`} position={[q.x, Y_RES - 0.04 - k * 0.12, q.z]}>
                <sphereGeometry args={[p.s, 8, 6]} />
                <meshBasicMaterial color="#ffb36b" transparent opacity={0.9 * e.brasa * Math.sin(k * Math.PI)} blending={THREE.AdditiveBlending} depthWrite={false} />
              </mesh>
            );
          })}

        {/* pilar da lâmina */}
        <mesh position={[X_PILAR, (Y_PLACA + Y_LAM) / 2, 0]}>
          <boxGeometry args={[0.22, Y_LAM - Y_PLACA + 0.05, 0.46]} />
          <meshStandardMaterial color="#e7e0d2" roughness={0.7} />
        </mesh>
        {/* lâmina: latão embaixo (dilata mais), aço em cima */}
        {segs.slice(0, N).map((s, i) => {
          const nx = -Math.sin(s.a);
          const ny = Math.cos(s.a);
          const len = L_LAM / N + 0.004;
          return (
            <group key={`lm${i}`}>
              <mesh position={[s.x - nx * 0.031, s.y - ny * 0.031, 0]} rotation={[0, 0, s.a]}>
                <boxGeometry args={[len * dil, 0.06, 0.42]} />
                <meshStandardMaterial color="#e0a35c" roughness={0.35} metalness={0.6} emissive={OURO} emissiveIntensity={0.15 + 0.8 * Math.max(e.bLam, e.bDil)} />
              </mesh>
              <mesh position={[s.x + nx * 0.031, s.y + ny * 0.031, 0]} rotation={[0, 0, s.a]}>
                <boxGeometry args={[len, 0.06, 0.42]} />
                <meshStandardMaterial color="#c9d2da" roughness={0.35} metalness={0.5} emissive={new THREE.Color("#cfe0ff")} emissiveIntensity={0.12 + 0.5 * Math.max(e.bLam, 0.5 * e.bDil)} />
              </mesh>
            </group>
          );
        })}
        {/* setas da dilatação: a de baixo (latão) maior */}
        {e.bDil > 0.05 &&
          [0, 1].map((j) => {
            const k = (t * 1.2) % 1;
            return (
              <mesh key={`dl${j}`} position={[X_PILAR + 0.5 + k * (j ? 0.5 : 0.9), Y_LAM + (j ? 0.16 : -0.16), 0.25]} rotation={[0, 0, -Math.PI / 2]}>
                <coneGeometry args={[0.05, 0.14, 3]} />
                <meshBasicMaterial color={j ? "#cfe0ff" : "#F1C46B"} transparent opacity={0.9 * e.bDil * Math.sin(k * Math.PI)} />
              </mesh>
            );
          })}
        {/* contato móvel na ponta da lâmina */}
        <mesh position={[ponta.x, ponta.y - 0.08, 0]}>
          <cylinderGeometry args={[0.11, 0.11, 0.06, 20]} />
          <meshStandardMaterial color="#dfe3e8" roughness={0.2} metalness={0.95} emissive={e.erro > 0.5 ? VERM : OURO} emissiveIntensity={0.9 * e.bCont} />
        </mesh>
        {/* contato fixo (preso no eixo do botão) */}
        <mesh position={[X_PILAR + L_LAM, yContFixo - 0.03, 0]}>
          <cylinderGeometry args={[0.12, 0.12, 0.06, 20]} />
          <meshStandardMaterial color="#dfe3e8" roughness={0.2} metalness={0.95} emissive={OURO} emissiveIntensity={0.9 * Math.max(e.bCont, e.bBotao)} />
        </mesh>
        <mesh position={[X_PILAR + L_LAM + 0.18, yContFixo - 0.05, 0]}>
          <boxGeometry args={[0.42, 0.03, 0.2]} />
          <meshStandardMaterial color="#c9a46a" roughness={0.3} metalness={0.8} />
        </mesh>
        {/* eixo do botão: desce até o contato fixo */}
        <mesh position={[X_BOTAO, (yContFixo + Y_TOPO) / 2, 0]}>
          <cylinderGeometry args={[0.04, 0.04, Y_TOPO - yContFixo, 10]} />
          <meshStandardMaterial color="#b8bec4" roughness={0.3} metalness={0.8} emissive={OURO} emissiveIntensity={0.9 * e.bBotao} />
        </mesh>
        {/* botão de temperatura com as marcas */}
        <group position={[X_BOTAO, Y_TOPO + 0.08, -0.05]} rotation={[0, angBotao, 0]}>
          <mesh>
            <cylinderGeometry args={[0.36, 0.38, 0.14, 40]} />
            <meshStandardMaterial color="#3d6fb0" roughness={0.3} emissive={OURO} emissiveIntensity={0.5 * e.bBotao} />
          </mesh>
          <mesh position={[0.25, 0.08, 0]}>
            <boxGeometry args={[0.16, 0.03, 0.05]} />
            <meshStandardMaterial color="#ffffff" emissive={OURO} emissiveIntensity={1.0 * e.bBotao} />
          </mesh>
        </group>
        {[0, 1, 2].map((i) => (
          <mesh key={`mk${i}`} position={[X_BOTAO + Math.cos(0.6 + i * 0.65) * 0.5, Y_TOPO + 0.02, -0.05 - Math.sin(0.6 + i * 0.65) * 0.5]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.035 + i * 0.008, 12]} />
            <meshBasicMaterial color={i === 2 ? "#ff9a4a" : "#f2ead8"} />
          </mesh>
        ))}
        {/* faísca no contato */}
        {e.faisca > 0.01 && (
          <mesh position={[X_PILAR + L_LAM, (ponta.y + yContFixo) / 2 - 0.03, 0.08]} scale={0.4 + 1.0 * e.faisca}>
            <sphereGeometry args={[0.07, 16, 12]} />
            <meshBasicMaterial color="#ffe39a" transparent opacity={0.9 * e.faisca} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        )}
        {/* anel dourado no vão do contato aberto */}
        {cortado && e.bCont > 0.05 && e.aberto > 0.3 && (
          <mesh position={[X_PILAR + L_LAM, (ponta.y + yContFixo) / 2 - 0.03, 0.15]} scale={0.5 + 0.6 * ((t * 1.3) % 1)}>
            <torusGeometry args={[0.14, 0.012, 8, 32]} />
            <meshBasicMaterial color="#F1C46B" transparent opacity={0.8 * e.bCont * (1 - ((t * 1.3) % 1))} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        )}

        {/* fios internos */}
        {[fioIn1, fioIn2].map((c, i) => (
          <mesh key={`fi${i}`}>
            <tubeGeometry args={[c, 40, 0.025, 8, false]} />
            <meshStandardMaterial color={i ? "#2a2a2a" : "#8a2a22"} roughness={0.5} emissive={OURO} emissiveIntensity={0.45 * e.corrente} />
          </mesh>
        ))}
        {/* fio da tomada */}
        <mesh>
          <tubeGeometry args={[fioCurva, 60, 0.07, 10, false]} />
          <meshStandardMaterial color="#2b2d31" roughness={0.6} />
        </mesh>
        {/* corrente: pontinhos dourados no fio, nos fios internos e na resistência */}
        {e.corrente > 0.02 &&
          Array.from({ length: 30 }, (_, i) => {
            const k = (t * 0.5 + i / 30) % 1;
            const q = i < 10 ? fioCurva.getPointAt(1 - k) : i < 16 ? fioIn1.getPointAt(k) : i < 19 ? fioIn2.getPointAt(k) : resCurva.getPointAt(k);
            if (q.z > zc / S + 0.05 && i >= 10) return null;
            return (
              <mesh key={`cr${i}`} position={q}>
                <sphereGeometry args={[i < 10 ? 0.06 : 0.04, 8, 6]} />
                <meshBasicMaterial color="#ffe08a" transparent opacity={0.95 * e.corrente} />
              </mesh>
            );
          })}

        {/* luzinha no corpo */}
        <mesh position={[LUZ.x, LUZ.y, LUZ.z]}>
          <sphereGeometry args={[0.17, 20, 14]} />
          <meshStandardMaterial color={lumLuz > 0.5 ? "#ff8a3a" : "#5a3a2a"} roughness={0.2} emissive={e.erro > 0.3 ? "#ff3a2a" : "#ff8a2a"} emissiveIntensity={2.2 * lumLuz} />
        </mesh>
        {lumLuz > 0.05 && (
          <mesh position={[LUZ.x, LUZ.y, LUZ.z]} scale={1 + 0.5 * e.bLuz}>
            <sphereGeometry args={[0.26, 20, 14]} />
            <meshBasicMaterial color={e.erro > 0.3 ? "#ff4a2a" : "#ffa64a"} transparent opacity={0.25 * lumLuz} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        )}
        {/* anel no erro: a luz ainda acesa */}
        {e.erro > 0.05 && (
          <mesh position={[LUZ.x, LUZ.y + 0.05, LUZ.z]} rotation={[-Math.PI / 2, 0, 0]} scale={0.6 + 0.8 * ((t * 1.1) % 1)}>
            <torusGeometry args={[0.32, 0.018, 8, 32]} />
            <meshBasicMaterial color="#ff4a2a" transparent opacity={0.85 * e.erro * (1 - ((t * 1.1) % 1))} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        )}

        {/* vapor saindo pelos furos (placa quente) */}
        {e.vapor > 0.05 &&
          fumaca.map((p, i) => {
            const f = furos[p.f];
            const k = (t * 0.35 + p.ph) % 1;
            return (
              <mesh key={`va${i}`} position={[f.x + p.dx * k, 0.05 + k * 1.6, f.z * (1 + k * 1.8) + (f.z > 0 ? 0.3 : -0.3) * k]} scale={1 + k * 2}>
                <sphereGeometry args={[p.s, 10, 8]} />
                <meshBasicMaterial color="#ffffff" transparent opacity={0.22 * e.vapor * Math.sin(k * Math.PI)} depthWrite={false} />
              </mesh>
            );
          })}
      </group>

      {/* pingos de água pelos furos (placa fria, erro) */}
      {e.vaza > 0.02 &&
        pingos.map((p, i) => {
          const f = furos[p.f];
          const k = (t * 0.9 * p.v + p.ph) % 1;
          const y = (yS - 0.04 - k * k * yS) * S;
          return (
            <mesh key={`pg${i}`} position={[f.x * S, y, f.z * S]} scale={[1, 1.6, 1]}>
              <sphereGeometry args={[p.s * S, 8, 6]} />
              <meshStandardMaterial color="#8fc8ff" emissive="#5aa6e6" emissiveIntensity={0.6} roughness={0.1} transparent opacity={0.9 * e.vaza * (1 - k * 0.4)} />
            </mesh>
          );
        })}
      {/* anel vermelho na camisa onde a água cai */}
      {e.vaza > 0.05 && (
        <mesh position={[1.2 * S, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={0.6 + 0.8 * ((t * 1.0) % 1)}>
          <torusGeometry args={[0.9, 0.02, 8, 48]} />
          <meshBasicMaterial color="#ff4a2a" transparent opacity={0.8 * e.vaza * (1 - ((t * 1.0) % 1))} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      )}

      {poeira.map((p, i) => {
        const x = p.p[0] + p.v[0] * t;
        const y = (p.p[1] + p.v[1] * t) % 4.2;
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
