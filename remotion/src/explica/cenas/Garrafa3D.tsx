// Cena 3D "O que segura o calor da garrafa térmica é o nada" (Reels #107, GUT #234). Tudo desenhado em código:
// garrafa térmica de mesa em corte (a metade da frente some). Por fora, a carcaça de plástico com a alça; por dentro,
// a ampola de vidro de parede dupla, uma parede dentro da outra, com as faces espelhadas; entre elas, o vácuo (quase
// sem ar). Em cima, a tampa rosqueada. Três barreiras: 1) o vácuo: o calor do café bate e quase não atravessa;
// 2) o espelho: as ondas de calor voltam pro café; 3) a tampa: fechada, o ar quente não sai por cima.
// Vale pro gelado (gelo e água azul, o calor de fora bate e volta). O passo: escaldar a garrafa vazia e fria com
// água quente, balançar, jogar fora e só então pôr o café: o vidro já quente segura o café quente por mais tempo.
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

// ---------- medidas (unidades da garrafa; o grupo é escalado por S; o corte tira a metade z > 0) ----------
const S = 0.7;
const R_CAR = 1.22; // raio da carcaça
const R_AMP = 1.0; // parede de fora da ampola
const GAP = 0.16; // vão do vácuo
const R_IN = R_AMP - GAP; // parede de dentro (espelhada, encosta no café)
const Y_FUNDO = 0.32; // fundo da ampola
const Y_OMBRO = 2.95; // começo do ombro
const Y_GARGALO = 3.38;
const R_GARGALO = 0.5;
const Y_TAMPA = 3.46; // base da tampa fechada
const H_TAMPA = 0.52;
const LIQ = 2.62; // nível do café cheio
const W = (x: number, y: number, z: number) => new THREE.Vector3(x * S, y * S, z * S);

type Cue = (k: string) => number;
export const hookEnd = (cue: Cue) => Math.min(cue("hook_garrafa") + 2.2, 3.0);
// início das cartelas do fim: cue "parte2" ou, sem ele, o começo da penúltima linha ("Com o vidro já quente...")
export const fimP2 = (cue: Cue) => Math.min(cue("parte2"), cue("cafe_entra") + 0.45);

// títulos: cada um entra no seu cue e fica TITULO_DUR s; com título na tela, a câmera deixa o terço de cima livre
export const TITULO_DUR = 1.9;
export const inicios = (cue: Cue) => [0.12, cue("corte"), cue("passo_1"), cue("vacuo_aparece"), cue("passo_2"), cue("passo_3"), cue("agua_gelada"), cue("erro_revela"), cue("agua_escalda"), cue("cafe_entra")];
export const janelas = (cue: Cue) => {
  const ini = inicios(cue);
  const f = fimP2(cue) - 0.15;
  return ini.map((de, i) => [de, Math.min(ini[i + 1] ?? 999, de + TITULO_DUR, f)] as [number, number]).filter(([de, ate]) => de < 900 && ate > de);
};
const comTitulo = (t: number, cue: Cue) => t >= fimP2(cue) - 0.1 || janelas(cue).some(([de, ate]) => t >= de - 0.08 && t < ate + 0.08);

// ---------- estado no instante t ----------
export function estado(t: number, cue: Cue) {
  const g = t < hookEnd(cue);
  // tampa: fechada no gancho; abre no corte (o ar quente escapa por cima) e fecha na barreira três;
  // abre de novo no passo (garrafa vazia) e fecha no fim, com o café
  const abre1 = g ? 0 : ramp(t, cue("corte") + 0.2, 0.8);
  const fecha1 = ramp(t, cue("tampa_fecha") - 0.1, 0.7);
  const abre2 = ramp(t, cue("erro_revela") - 0.1, 0.6);
  const fecha2 = ramp(t, cue("calor_fica") - 0.15, 0.7);
  const aberta = g ? 0 : Math.max(abre1 * (1 - fecha1), abre2 * (1 - fecha2));
  const giroTampa = (fecha1 + fecha2) * Math.PI * 2.2 - (abre1 + abre2) * Math.PI * 2.2;
  // conteúdo: café → gelado → vazio (erro) → água quente → vazio → café
  const gelado = g ? 0 : ramp(t, cue("agua_gelada") - 0.1, 0.8) * (1 - ramp(t, cue("erro_revela") - 0.1, 0.3));
  const vazio1 = g ? 0 : ramp(t, cue("erro_revela") - 0.1, 0.7);
  const escalda = g ? 0 : ramp(t, cue("agua_escalda"), 1.4);
  const sai = g ? 0 : ramp(t, cue("agua_sai") - 0.05, 1.0);
  const cafe2 = g ? 0 : ramp(t, cue("cafe_entra") - 0.1, 1.6);
  let nivel = LIQ;
  if (!g) {
    nivel = mix(LIQ, Y_FUNDO, vazio1);
    nivel = mix(nivel, 1.55, escalda);
    nivel = mix(nivel, Y_FUNDO, sai);
    nivel = mix(nivel, LIQ, cafe2);
  }
  const tipo = !g && vazio1 > 0.5 && cafe2 < 0.02 ? "agua" : "cafe"; // o que está dentro (cor)
  // temperatura do vidro de dentro: 1 quente (laranja), 0 frio (azul)
  const frio = g ? 0 : Math.max(gelado, vazio1 * (1 - escalda));
  const vidroQuente = g ? 0.6 : clamp01(0.6 * (1 - frio) + 0.4 * escalda + 0.4 * ramp(t, cue("calor_fica") - 0.1, 0.8));
  // balançar e jogar fora: inclina, devolve
  const balanca = g ? 0 : clamp01((t - (cue("agua_sai") - 1.1)) / 0.3) * (1 - clamp01((t - cue("agua_sai") + 0.05) / 0.25));
  const inclina = sai * (1 - ramp(t, cue("agua_sai") + 1.0, 0.7));
  // vácuo: o ar do vão sai (fica quase vazio)
  const vacuo = g ? 1 : ramp(t, cue("passo_1") - 0.1, 1.5);
  // destaques
  const bCorte = g ? 0 : pulso(t, cue("corte") - 0.1, 0.25, 1.6, 0.5);
  const bProm = g ? 0 : pulso(t, cue("erro_promessa") - 0.1, 0.25, 1.4, 0.5);
  const bParedes = g ? 0 : pulso(t, cue("paredes_acendem") - 0.1, 0.2, 1.8, 0.5);
  const bVacuo = g ? 0 : pulso(t, cue("vacuo_aparece") - 0.1, 0.25, 2.2, 0.6);
  const bBate = g ? 0 : pulso(t, cue("calor_bate") - 0.1, 0.2, 2.0, 0.5);
  const bEspelho = g ? 0 : pulso(t, cue("passo_2") - 0.1, 0.2, 1.4, 0.5);
  const bReflete = g ? 0 : pulso(t, cue("calor_reflete") - 0.1, 0.2, 2.2, 0.6);
  const bTampa = g ? 0 : Math.max(pulso(t, cue("passo_3") - 0.1, 0.2, 1.2, 0.4), pulso(t, cue("tampa_fecha") - 0.1, 0.2, 1.6, 0.5));
  const bGelo = g ? 0 : pulso(t, cue("agua_gelada") - 0.1, 0.2, 2.0, 0.5);
  const bErro = g ? 0 : pulso(t, cue("erro_revela") - 0.1, 0.2, 1.6, 0.5);
  const bEscalda = g ? 0 : pulso(t, cue("agua_escalda") - 0.1, 0.2, 2.0, 0.5);
  const bCafe = g ? 0 : pulso(t, cue("cafe_entra") - 0.1, 0.2, 1.8, 0.5);
  const bFica = g ? 0 : pulso(t, cue("calor_fica") - 0.1, 0.25, 2.6, 0.6);
  // ondas de calor ligadas (café quente)
  const ondas = g ? 1 : Math.max(0.6 * (1 - gelado) * (1 - vazio1), cafe2);
  return { g, aberta, giroTampa, gelado, vazio1, escalda, sai, cafe2, nivel, tipo, frio, vidroQuente, balanca, inclina, vacuo, ondas,
    bCorte, bProm, bParedes, bVacuo, bBate, bEspelho, bReflete, bTampa, bGelo, bErro, bEscalda, bCafe, bFica };
}

// ---------- câmera ----------
type Cam = { az: number; el: number; dist: number; tx: number; ty: number; tz: number };
type Shot = { at: number; a: Cam; b: Cam; dur?: number };
const C = (az: number, el: number, dist: number, tx: number, ty: number, tz: number): Cam => ({ az, el: el + 0.18, dist: dist * 2.0, tx: tx * S, ty: ty * S, tz: tz * S });

function shots(cue: Cue): Shot[] {
  const he = hookEnd(cue);
  const fp = fimP2(cue);
  const list: Shot[] = [
    // gancho: já em corte, o café quente e as ondas batendo nas paredes
    { at: 0, a: C(0.28, 0.12, 3.6, 0, 2.0, 0), b: C(0.16, 0.12, 3.3, 0, 2.0, 0), dur: he },
    { at: he, a: C(-0.35, 0.18, 4.6, 0, 1.9, 0), b: C(-0.25, 0.17, 4.3, 0, 1.9, 0) },
    { at: cue("erro_promessa") - 0.08, a: C(0.4, 0.3, 4.4, 0, 2.2, 0), b: C(0.3, 0.28, 4.1, 0, 2.2, 0) },
    // as duas paredes
    { at: cue("corte") - 0.08, a: C(-0.2, 0.16, 4.8, 0, 1.8, 0), b: C(-0.1, 0.15, 4.4, 0, 1.8, 0) },
    { at: cue("paredes_acendem") - 0.08, a: C(0.5, 0.12, 4.0, -0.6, 1.7, 0), b: C(0.4, 0.12, 3.7, -0.6, 1.7, 0) },
    // barreira um: o vácuo
    { at: cue("passo_1") - 0.08, a: C(-0.45, 0.1, 4.0, -0.85, 1.5, 0), b: C(-0.35, 0.1, 3.7, -0.85, 1.5, 0) },
    { at: cue("vacuo_aparece") - 0.08, a: C(0.3, 0.06, 3.6, -0.9, 1.2, 0), b: C(0.22, 0.06, 3.3, -0.9, 1.2, 0) },
    { at: cue("calor_bate") - 0.08, a: C(-0.3, 0.14, 4.2, -0.5, 1.8, 0), b: C(-0.2, 0.13, 3.9, -0.5, 1.8, 0) },
    // barreira dois: o espelho
    { at: cue("passo_2") - 0.08, a: C(0.45, 0.2, 4.4, 0.4, 1.8, 0), b: C(0.35, 0.19, 4.1, 0.4, 1.8, 0) },
    { at: cue("calor_reflete") - 0.08, a: C(-0.15, 0.22, 4.6, 0, 1.7, 0), b: C(-0.05, 0.21, 4.2, 0, 1.7, 0) },
    // barreira três: a tampa
    { at: cue("passo_3") - 0.08, a: C(0.35, 0.34, 4.0, 0, 3.2, 0), b: C(0.25, 0.32, 3.7, 0, 3.2, 0) },
    { at: cue("tampa_fecha") - 0.08, a: C(-0.3, 0.28, 3.8, 0, 3.3, 0), b: C(-0.22, 0.27, 3.5, 0, 3.3, 0) },
    // vale pro gelado
    { at: cue("agua_gelada") - 0.08, a: C(0.25, 0.24, 4.8, 0, 1.8, 0), b: C(0.15, 0.23, 4.4, 0, 1.8, 0) },
    // o passo: garrafa vazia e fria
    { at: cue("erro_revela") - 0.08, a: C(-0.35, 0.22, 5.2, 0, 1.8, 0), b: C(-0.25, 0.21, 4.8, 0, 1.8, 0) },
    { at: cue("agua_escalda") - 0.08, a: C(0.3, 0.3, 5.0, 0, 2.2, 0), b: C(0.2, 0.29, 4.6, 0, 2.2, 0) },
    { at: cue("agua_sai") - 0.08, a: C(-0.25, 0.24, 5.6, 0.4, 1.8, 0), b: C(-0.15, 0.23, 5.2, 0.4, 1.8, 0) },
    { at: cue("cafe_entra") - 0.08, a: C(0.3, 0.3, 5.0, 0, 2.2, 0), b: C(0.2, 0.29, 4.6, 0, 2.2, 0) },
    // fim (cartelas em cima): a garrafa no meio-baixo, o café quente preso
    { at: fp - 0.05, a: C(0.35, 0.22, 6.0, 0, 1.9, 0), b: C(0.25, 0.21, 5.6, 0, 1.9, 0) },
    { at: cue("end") - 0.05, a: C(0.5, 0.24, 6.4, 0, 1.9, 0), b: C(0.0, 0.24, 6.4, 0, 1.9, 0), dur: 5 },
  ];
  // com título: alvo mais alto e mais longe (a garrafa ocupa do meio da tela para baixo)
  const alto = (c: Cam): Cam => ({ ...c, ty: Math.max(c.ty + 0.2, 1.5), dist: 6.2 });
  return list.filter((s) => s.at < 900).map((s) => ({ ...s, a: alto(s.a), b: alto(s.b) })).sort((x, y) => x.at - y.at);
}

// closes: valem quando não há título na tela
function perto(cue: Cue): Shot[] {
  const he = hookEnd(cue);
  const list: Shot[] = [
    { at: 0, a: C(0.25, 0.1, 2.8, -0.3, 2.1, 0), b: C(0.15, 0.1, 2.6, -0.3, 2.1, 0) },
    { at: he, a: C(-0.3, 0.18, 4.0, 0, 1.9, 0), b: C(-0.22, 0.17, 3.7, 0, 1.9, 0) },
    // o vão entre as paredes, de perto
    { at: cue("paredes_acendem") + 1.0, a: C(0.4, 0.1, 2.6, -0.85, 1.6, 0), b: C(0.32, 0.1, 2.4, -0.85, 1.6, 0) },
    // o vácuo quase vazio
    { at: cue("vacuo_aparece") + 1.0, a: C(-0.3, 0.06, 2.4, -0.92, 1.3, 0), b: C(-0.22, 0.06, 2.2, -0.92, 1.3, 0) },
    // o calor batendo e voltando
    { at: cue("calor_bate") + 0.2, a: C(0.3, 0.12, 2.8, -0.7, 1.9, 0), b: C(0.22, 0.12, 2.6, -0.7, 1.9, 0) },
    // o espelho refletindo
    { at: cue("calor_reflete") + 0.9, a: C(-0.35, 0.16, 3.0, 0.6, 1.8, 0), b: C(-0.27, 0.15, 2.8, 0.6, 1.8, 0) },
    // a tampa rosqueando
    { at: cue("tampa_fecha") + 0.7, a: C(0.3, 0.26, 2.6, 0, 3.4, 0), b: C(0.22, 0.25, 2.4, 0, 3.4, 0) },
    // o gelo
    { at: cue("agua_gelada") + 1.0, a: C(-0.25, 0.3, 3.0, 0, 2.4, 0), b: C(-0.17, 0.29, 2.8, 0, 2.4, 0) },
    // o vidro frio por dentro
    { at: cue("erro_revela") + 1.0, a: C(0.3, 0.2, 3.2, -0.5, 1.6, 0), b: C(0.22, 0.19, 3.0, -0.5, 1.6, 0) },
    // balança e joga a água fora (plano mais aberto, a garrafa inclina)
    { at: cue("agua_sai") - 1.15, a: C(-0.2, 0.26, 4.8, 0.5, 1.7, 0), b: C(-0.12, 0.25, 4.5, 0.5, 1.7, 0) },
    // a água quente esquentando o vidro
    { at: cue("agua_escalda") + 1.0, a: C(-0.3, 0.2, 3.4, 0, 1.6, 0), b: C(-0.22, 0.19, 3.2, 0, 1.6, 0) },
  ];
  const longe = (c: Cam): Cam => ({ ...c, dist: c.dist * 1.1 });
  return list.filter((s) => s.at < 900).map((s, i) => (i === 1 ? s : { ...s, a: longe(s.a), b: longe(s.b) })).sort((x, y) => x.at - y.at);
}

export const impactos = (cue: Cue) => [cue("hook_garrafa"), cue("corte"), cue("vacuo_aparece"), cue("calor_bate"), cue("calor_reflete"), cue("tampa_fecha"), cue("erro_revela"), cue("calor_fica")];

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

// ---------- texturas e perfis ----------
function mesaTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  const r = rng(19);
  for (let i = 0; i < 6; i++) {
    const tom = 92 + Math.floor(r() * 22);
    g.fillStyle = `rgb(${tom + 46},${tom + 22},${tom - 10})`;
    g.fillRect(0, i * 86, 512, 84);
    for (let k = 0; k < 50; k++) {
      g.fillStyle = `rgba(50,26,10,${0.05 + r() * 0.08})`;
      g.fillRect(r() * 512, i * 86 + r() * 82, 60 + r() * 160, 1.5);
    }
    g.fillStyle = "rgba(24,12,4,0.55)";
    g.fillRect(0, i * 86 + 84, 512, 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// perfil (raio, y) de uma parede da ampola: fundo arredondado, corpo reto, ombro e gargalo
const perfilAmpola = (r: number, fundo: number, n = 48): THREE.Vector2[] => {
  const pts: THREE.Vector2[] = [];
  const rb = 0.35; // raio do canto do fundo
  pts.push(new THREE.Vector2(0.001, fundo));
  for (let i = 0; i <= 8; i++) {
    const a = (i / 8) * (Math.PI / 2);
    pts.push(new THREE.Vector2(r - rb + Math.sin(a) * rb, fundo + rb - Math.cos(a) * rb));
  }
  pts.push(new THREE.Vector2(r, Y_OMBRO));
  const rg = R_GARGALO - (R_AMP - r) * 0.6;
  for (let i = 1; i <= n / 4; i++) {
    const k = i / (n / 4);
    pts.push(new THREE.Vector2(mix(r, rg, ease(k)), mix(Y_OMBRO, Y_GARGALO, k)));
  }
  pts.push(new THREE.Vector2(rg, Y_GARGALO + 0.08));
  return pts;
};
// faixa da seção (no plano do corte): a parede vista de lado, de um lado do eixo
const faixa = (pts: THREE.Vector2[], esp: number, lado: number) => {
  const s = new THREE.Shape();
  const a = pts.slice(1);
  s.moveTo(lado * a[0].x, a[0].y);
  for (const p of a) s.lineTo(lado * p.x, p.y);
  for (let i = a.length - 1; i >= 0; i--) s.lineTo(lado * (a[i].x + esp), a[i].y);
  return s;
};
// vão entre as paredes (o vácuo) no plano do corte
const vao = (lado: number) => {
  const fora = perfilAmpola(R_AMP, Y_FUNDO - GAP).slice(1);
  const dentro = perfilAmpola(R_IN, Y_FUNDO).slice(1);
  const s = new THREE.Shape();
  s.moveTo(lado * dentro[0].x, dentro[0].y);
  for (const p of dentro) s.lineTo(lado * p.x, p.y);
  for (let i = fora.length - 1; i >= 0; i--) s.lineTo(lado * fora[i].x, fora[i].y);
  return s;
};
// carcaça de plástico (perfil de fora)
const perfilCarcaca = (): THREE.Vector2[] => {
  const pts: THREE.Vector2[] = [new THREE.Vector2(0.001, 0.02)];
  pts.push(new THREE.Vector2(R_CAR - 0.08, 0.02), new THREE.Vector2(R_CAR, 0.12), new THREE.Vector2(R_CAR + 0.02, 0.4));
  pts.push(new THREE.Vector2(R_CAR - 0.02, 2.9), new THREE.Vector2(R_CAR - 0.1, 3.12));
  for (let i = 1; i <= 8; i++) {
    const k = i / 8;
    pts.push(new THREE.Vector2(mix(R_CAR - 0.1, R_GARGALO + 0.16, ease(k)), mix(3.12, 3.44, k)));
  }
  pts.push(new THREE.Vector2(R_GARGALO + 0.16, 3.48));
  return pts;
};

const AZUL = new THREE.Color("#7fc4ff");
const OURO = new THREE.Color("#F1C46B");
const VERM = new THREE.Color("#E8573F");
const LARANJA = new THREE.Color("#ff9a4a");
const CAFE = new THREE.Color("#4a2a17");
const AGUA_Q = new THREE.Color("#d98a52");
const AGUA_F = new THREE.Color("#5fa8e0");

// ---------- cena ----------
export const Garrafa3D: React.FC<{ cues: Record<string, number>; modo?: string }> = ({ cues }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const cue: Cue = (k) => cues[k] ?? 999;
  const e = estado(t, cue);

  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, -1), 0), []);
  const clip = useMemo(() => [plane], [plane]);
  const tex = useMemo(() => {
    const m = mesaTexture();
    m.repeat.set(3, 3);
    return { m };
  }, []);

  const geo = useMemo(() => {
    const pc = perfilCarcaca();
    const fora = perfilAmpola(R_AMP, Y_FUNDO - GAP);
    const dentro = perfilAmpola(R_IN, Y_FUNDO);
    return {
      carcaca: new THREE.LatheGeometry(pc, 72),
      ampFora: new THREE.LatheGeometry(fora, 72),
      ampDentro: new THREE.LatheGeometry(dentro, 72),
      secCarL: new THREE.ShapeGeometry(faixa(pc, -0.07, -1), 8),
      secCarR: new THREE.ShapeGeometry(faixa(pc, -0.07, 1), 8),
      secForaL: new THREE.ShapeGeometry(faixa(fora, 0.03, -1), 8),
      secForaR: new THREE.ShapeGeometry(faixa(fora, 0.03, 1), 8),
      secDentroL: new THREE.ShapeGeometry(faixa(dentro, -0.03, -1), 8),
      secDentroR: new THREE.ShapeGeometry(faixa(dentro, -0.03, 1), 8),
      vaoL: new THREE.ShapeGeometry(vao(-1), 8),
      vaoR: new THREE.ShapeGeometry(vao(1), 8),
    };
  }, []);
  const alcaCurva = useMemo(() => new THREE.CatmullRomCurve3([new THREE.Vector3(R_CAR - 0.05, 2.75, -0.05), new THREE.Vector3(R_CAR + 0.55, 2.55, -0.05), new THREE.Vector3(R_CAR + 0.62, 1.6, -0.05), new THREE.Vector3(R_CAR + 0.35, 0.95, -0.05), new THREE.Vector3(R_CAR - 0.02, 0.85, -0.05)]), []);

  // ar no vão (antes do vácuo); a maior parte sai pelo fundo, ficam poucas
  const arVao = useMemo(() => {
    const r = rng(23);
    return Array.from({ length: 70 }, (_, i) => ({ lado: r() < 0.5 ? -1 : 1, y: Y_FUNDO + 0.25 + r() * (Y_OMBRO - Y_FUNDO - 0.3), z: -r() * 0.5, ph: r() * 6, fica: i % 12 === 0, s: 0.022 + r() * 0.014 }));
  }, []);
  // calor do café até a parede (bate e volta)
  const pulsos = useMemo(() => {
    const r = rng(41);
    return Array.from({ length: 44 }, () => ({ lado: r() < 0.5 ? -1 : 1, y: Y_FUNDO + 0.3 + r() * (LIQ - Y_FUNDO - 0.45), z: 0.012 + r() * 0.02, ph: r(), s: 0.045 + r() * 0.03 }));
  }, []);
  const gelos = useMemo(() => {
    const r = rng(5);
    return Array.from({ length: 7 }, (_, i) => ({ x: (r() - 0.5) * 1.1, y: LIQ - 0.15 - r() * 0.9, z: 0.02 + r() * 0.05, rx: r() * 3, ry: r() * 3, s: 0.16 + r() * 0.08, i }));
  }, []);
  const vapor = useMemo(() => {
    const r = rng(77);
    return Array.from({ length: 34 }, () => ({ x: (r() - 0.5) * 0.7, z: -0.05 - r() * 0.4, ph: r(), s: 0.045 + r() * 0.035, w: r() * 6 }));
  }, []);
  const poeiraAr = useMemo(() => {
    const r = rng(9);
    return Array.from({ length: 36 }, () => ({ p: [r() * 8 - 4, r() * 4, r() * 4 - 2.4], v: [(r() - 0.5) * 0.04, 0.015 + r() * 0.03, (r() - 0.5) * 0.03], s: 0.006 + r() * 0.01, ph: r() * 6 }));
  }, []);

  const { cam, livre } = camera(t, cue);
  // pontos altos da garrafa (tampa aberta, alça, vapor) para manter o terço de cima livre
  const yTopo = Y_TAMPA + H_TAMPA + 0.2 + 1.05 * e.aberta;
  const altos: THREE.Vector3[] = [W(0, yTopo, 0), W(-0.6, yTopo, 0), W(0.6 + 0.35 * e.aberta, yTopo, 0), W(R_CAR + 0.6, 2.7, 0), W(-R_CAR, 3.1, 0)];
  const foco = [W(0, 0.02, 0)];

  // cores do momento
  const corVidro = AZUL.clone().lerp(LARANJA, e.vidroQuente);
  const emVidro = 0.08 + 0.35 * Math.abs(e.vidroQuente - 0.5) + 0.3 * e.bFica;
  const corLiq = e.tipo === "agua" ? AGUA_Q.clone() : CAFE.clone().lerp(AGUA_F, e.gelado);
  const yLiq = e.nivel;
  const hLiq = Math.max(0.001, yLiq - Y_FUNDO);
  const rLiq = R_IN - 0.035;
  const temLiq = hLiq > 0.03;
  const quenteLiq = e.tipo === "agua" ? 1 : 1 - e.gelado;
  // tampa: sobe e gira (rosca)
  const yT = Y_TAMPA + 0.75 * e.aberta;
  const xT = 0.35 * e.aberta;
  // inclinação da garrafa (balançar e jogar fora)
  const rotZ = 0.09 * Math.sin(t * 5.5) * e.balanca - 0.45 * e.inclina;
  const ondaK = (t * 0.55) % 1;
  const semClip = e.aberta > 0.3;
  // a garrafa inclina apoiada na quina da base (não afunda na mesa)
  const PIVO = (R_CAR + 0.02) * S;

  return (
    <>
      <CameraRig cam={cam} baixo={300} altos={altos} foco={foco} ativo={livre} />
      <color attach="background" args={["#1a1816"]} />
      <hemisphereLight args={["#f4efe6", "#2a2622", 0.85]} />
      <directionalLight position={[5, 9, 8]} intensity={1.25} color="#fff1dc" />
      <directionalLight position={[-7, 5, 6]} intensity={0.55} color="#c9d6e6" />
      <directionalLight position={[4, 3, -6]} intensity={0.45} color="#dfe6ee" />
      <pointLight position={[0, 1.6 * S, 0.9]} intensity={1.3 * quenteLiq * (temLiq ? 1 : 0.2) + 0.9 * e.bFica} distance={2.6} decay={2} color="#ffb36b" />
      <pointLight position={[0, 1.6 * S, 0.8]} intensity={1.4 * Math.max(e.gelado, e.frio * 0.6)} distance={2.6} decay={2} color="#6aa8ff" />
      <pointLight position={[0.3, 2.2 * S, 1.6]} intensity={1.0} distance={4} decay={2} color="#fff1dc" />

      {/* mesa de madeira */}
      <mesh position={[0, -0.002, -0.5]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[12, 8]} />
        <meshStandardMaterial map={tex.m} roughness={0.75} />
      </mesh>
      {/* xícara ao fundo, para dar escala */}
      <group position={[-1.75, 0, -1.2]}>
        <mesh position={[0, 0.2, 0]}>
          <cylinderGeometry args={[0.26, 0.2, 0.4, 32, 1, true]} />
          <meshStandardMaterial color="#efe9df" roughness={0.4} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0, 0.36, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.245, 32]} />
          <meshStandardMaterial color="#3b2112" roughness={0.3} />
        </mesh>
        <mesh position={[0.3, 0.22, 0]} rotation={[0, 0, -Math.PI / 2]}>
          <torusGeometry args={[0.1, 0.03, 10, 20, Math.PI]} />
          <meshStandardMaterial color="#efe9df" roughness={0.4} />
        </mesh>
      </group>

      <group position={[PIVO, 0, 0]} rotation={[0, 0, rotZ]}>
      <group position={[-PIVO, 0, 0]} scale={S}>
        {/* carcaça de plástico (verde-escuro) em corte */}
        <mesh geometry={geo.carcaca}>
          <meshStandardMaterial color="#2f5a4a" roughness={0.35} metalness={0.05} clippingPlanes={clip} side={THREE.FrontSide} />
        </mesh>
        <mesh geometry={geo.carcaca} scale={[0.95, 1, 0.95]}>
          <meshStandardMaterial color="#20262a" roughness={0.85} clippingPlanes={clip} side={THREE.BackSide} />
        </mesh>
        {[geo.secCarL, geo.secCarR].map((g, i) => (
          <mesh key={`sc${i}`} geometry={g} position={[0, 0, 0.004]}>
            <meshStandardMaterial color="#3d6b59" roughness={0.6} side={THREE.DoubleSide} emissive={OURO} emissiveIntensity={0.35 * e.bCorte} />
          </mesh>
        ))}
        {/* alça */}
        <mesh>
          <tubeGeometry args={[alcaCurva, 40, 0.11, 12, false]} />
          <meshStandardMaterial color="#2a4e40" roughness={0.4} clippingPlanes={clip} side={THREE.DoubleSide} />
        </mesh>

        {/* ampola: parede de fora (espelhada por dentro) */}
        <mesh geometry={geo.ampFora}>
          <meshStandardMaterial color="#d9dee3" roughness={0.18} metalness={0.85} clippingPlanes={clip} side={THREE.DoubleSide}
            emissive={OURO} emissiveIntensity={0.25 * Math.max(e.bParedes, e.bEspelho, e.bReflete * 0.6)} />
        </mesh>
        {/* parede de dentro (espelhada, encosta no café): fica azul fria ou laranja quente; vermelha no erro */}
        <mesh geometry={geo.ampDentro}>
          <meshStandardMaterial color="#e4e8ec" roughness={0.12} metalness={0.9} clippingPlanes={clip} side={THREE.DoubleSide}
            emissive={e.bErro > 0.3 ? VERM : corVidro} emissiveIntensity={emVidro + 0.4 * e.bErro + 0.3 * Math.max(e.bParedes, e.bEspelho)} />
        </mesh>
        {/* seção do vidro (prata) e do vão (o vácuo) */}
        {[geo.secForaL, geo.secForaR, geo.secDentroL, geo.secDentroR].map((g, i) => (
          <mesh key={`sv${i}`} geometry={g} position={[0, 0, 0.006]}>
            <meshStandardMaterial color="#f2f4f6" roughness={0.2} metalness={0.6} side={THREE.DoubleSide}
              emissive={i >= 2 ? corVidro : OURO} emissiveIntensity={(i >= 2 ? 0.4 * emVidro : 0) + 0.9 * Math.max(e.bParedes, e.bEspelho)} />
          </mesh>
        ))}
        {[geo.vaoL, geo.vaoR].map((g, i) => (
          <mesh key={`vv${i}`} geometry={g} position={[0, 0, 0.005]}>
            <meshBasicMaterial color={new THREE.Color("#0d1a2c").lerp(new THREE.Color("#2c5c9c"), 0.6 * e.bVacuo + 0.15 * e.vacuo)} side={THREE.DoubleSide} />
          </mesh>
        ))}
        {/* selo do vácuo (biquinho no fundo da ampola) */}
        <mesh position={[0, Y_FUNDO - GAP - 0.06, -0.02]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.07, 0.14, 16]} />
          <meshStandardMaterial color="#c9ced4" roughness={0.2} metalness={0.8} emissive={OURO} emissiveIntensity={0.8 * (e.g ? 0 : pulso(t, cue("passo_1"), 0.2, 1.4, 0.4))} />
        </mesh>
        {/* ar no vão: antes do vácuo, cheio de pontinhos; eles descem e saem pelo selo e ficam poucos */}
        {arVao.map((p, i) => {
          const sai = p.fica ? 0 : clamp01((e.vacuo - (i % 10) * 0.05) / 0.5);
          if (sai >= 0.999) return null;
          const yy = mix(p.y + Math.sin(t * 1.3 + p.ph) * 0.06, Y_FUNDO - GAP * 0.5, sai);
          const xx = p.lado * mix(R_IN + GAP * 0.5, 0.05, clamp01((sai - 0.65) / 0.35));
          return (
            <mesh key={`av${i}`} position={[xx, yy, 0.012]}>
              <sphereGeometry args={[p.s, 6, 6]} />
              <meshBasicMaterial color={p.fica ? "#9fd0ff" : "#cfe6ff"} transparent opacity={(p.fica ? 0.9 : 0.75) * (1 - sai * sai)} depthWrite={false} />
            </mesh>
          );
        })}

        {/* conteúdo: café / água gelada / água quente (meio cilindro no corte + face de seção) */}
        {temLiq && (
          <>
            <mesh position={[0, Y_FUNDO + hLiq / 2, 0]}>
              <cylinderGeometry args={[rLiq, rLiq, hLiq, 48, 1, true]} />
              <meshStandardMaterial color={corLiq} roughness={0.25} clippingPlanes={clip} side={THREE.BackSide} transparent opacity={e.tipo === "agua" ? 0.75 : 0.95} />
            </mesh>
            <mesh position={[0, Y_FUNDO + hLiq / 2, 0.003]}>
              <planeGeometry args={[rLiq * 2, hLiq]} />
              <meshStandardMaterial color={corLiq} roughness={0.3} transparent opacity={e.tipo === "agua" ? 0.55 : 0.8} depthWrite={false}
                emissive={e.gelado > 0.5 ? AZUL : LARANJA} emissiveIntensity={0.12 + 0.25 * Math.max(e.bCafe, e.bEscalda, e.bGelo, e.bFica)} />
            </mesh>
            {/* superfície (só a metade de trás) */}
            <mesh position={[0, yLiq, 0]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[rLiq, 48, 0, Math.PI]} />
              <meshStandardMaterial color={corLiq.clone().lerp(new THREE.Color("#ffffff"), 0.08)} roughness={0.15} side={THREE.DoubleSide} />
            </mesh>
          </>
        )}
        {/* gelo boiando (vale pro gelado) */}
        {e.gelado > 0.02 &&
          gelos.map((p) => {
            const k = clamp01((e.gelado - p.i * 0.08) / 0.4);
            return (
              <mesh key={`ge${p.i}`} position={[p.x, mix(LIQ + 0.8, p.y, easeOut(k)) + Math.sin(t * 1.4 + p.i) * 0.03, p.z]} rotation={[p.rx + t * 0.2, p.ry, 0]} scale={p.s * k}>
                <boxGeometry args={[1, 1, 1]} />
                <meshStandardMaterial color="#e8f6ff" roughness={0.1} transparent opacity={0.8} emissive={AZUL} emissiveIntensity={0.3 + 0.5 * e.bGelo} />
              </mesh>
            );
          })}

        {/* calor do café até a parede de dentro: bate no vão e volta (barreira um) */}
        {pulsos.map((p, i) => {
          const on = Math.max(e.ondas * (e.g ? 0.8 : 0.5), e.bBate, e.bFica * 0.8) * (temLiq && yLiq > p.y ? 1 : 0) * quenteLiq;
          if (on < 0.03) return null;
          const k = (t * 0.7 + p.ph) % 1;
          const ida = k < 0.6 ? k / 0.6 : 1 - (k - 0.6) / 0.4; // vai até a parede e volta
          const x = p.lado * mix(0.05, R_IN - 0.06, ida);
          const bate = k > 0.52 && k < 0.68 ? 1 - Math.abs(k - 0.6) / 0.08 : 0;
          return (
            <mesh key={`pu${i}`} position={[x, p.y, p.z]} scale={1 + 0.8 * bate}>
              <sphereGeometry args={[p.s, 8, 6]} />
              <meshBasicMaterial color={bate > 0.3 ? OURO : LARANJA} transparent opacity={Math.min(1, on * (0.7 + 0.6 * bate))} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          );
        })}
        {/* anéis onde o calor bate na parede (no destaque) */}
        {e.bBate > 0.05 &&
          [-1, 1].map((lado) => (
            <mesh key={`fb${lado}`} position={[lado * (R_IN - 0.02), 1.5, 0.02]} scale={0.6 + 0.8 * ondaK}>
              <torusGeometry args={[0.22, 0.025, 8, 30]} />
              <meshBasicMaterial color="#F1C46B" transparent opacity={0.9 * e.bBate * (1 - ondaK)} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          ))}
        {/* ondas de calor (radiação) que vão até o espelho e voltam pro café (barreira dois) */}
        {Array.from({ length: 4 }, (_, j) => {
          const on = Math.max(e.ondas * (e.g ? 0.9 : 0.55), e.bReflete, e.bEspelho * 0.7, e.bFica) * (temLiq ? 1 : 0) * quenteLiq;
          if (on < 0.03) return null;
          const k = (t * 0.45 + j * 0.25) % 1;
          const ida = k < 0.55 ? k / 0.55 : 1 - (k - 0.55) / 0.45;
          const r = mix(0.12, R_IN - 0.05, easeOut(ida));
          const volta = k >= 0.55;
          const yc = Math.max(Y_FUNDO + 0.4, Math.min(1.5, yLiq - 0.5));
          return (
            <mesh key={`on${j}`} position={[0, yc, 0.016]} scale={[r, r * 1.4, 1]}>
              <ringGeometry args={[0.9, 1, 64]} />
              <meshBasicMaterial color={volta ? OURO : "#ffc07a"} transparent opacity={Math.min(1, on * (volta ? 1 : 0.8) * (0.4 + 0.6 * ida))}
                blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} />
            </mesh>
          );
        })}
        {/* setas do calor de fora batendo na carcaça e voltando (gelado) */}
        {e.gelado > 0.05 &&
          Array.from({ length: 6 }, (_, j) => {
            const lado = j % 2 ? 1 : -1;
            const y = 0.8 + Math.floor(j / 2) * 0.75;
            const k = (t * 0.8 + j * 0.17) % 1;
            const ida = k < 0.6 ? k / 0.6 : 1 - (k - 0.6) / 0.4;
            return (
              <mesh key={`cf${j}`} position={[lado * mix(R_CAR + 0.9, R_CAR + 0.08, ida), y, 0.02]} rotation={[0, 0, lado * (k < 0.6 ? Math.PI / 2 : -Math.PI / 2)]}>
                <coneGeometry args={[0.07, 0.22, 4]} />
                <meshBasicMaterial color={k < 0.6 ? "#ff9a4a" : "#F1C46B"} transparent opacity={0.9 * e.gelado * (0.3 + 0.7 * ida)} />
              </mesh>
            );
          })}

        {/* ar quente subindo: com a tampa aberta ele escapa; fechada, ele bate na tampa e volta (barreira três) */}
        {temLiq && quenteLiq > 0.3 &&
          vapor.map((p, i) => {
            const k = (t * 0.32 + p.ph) % 1;
            const escapa = e.aberta > 0.5;
            const teto = Y_TAMPA - 0.05;
            let y = yLiq + k * (escapa ? 2.0 : Math.max(0.1, teto - yLiq));
            let x = p.x * (1 - 0.5 * clamp01((y - Y_OMBRO) / 0.4)) + Math.sin(t * 1.1 + p.w) * 0.05;
            let op = 0.55 * Math.sin(k * Math.PI);
            if (!escapa && y > teto - 0.15) {
              x += Math.sign(p.x) * 0.25 * clamp01((y - teto + 0.15) / 0.15);
              y = teto - 0.1;
            }
            if (escapa) x += xT * clamp01((y - Y_TAMPA) / 1.0) * 0.6;
            op *= Math.max(0.5, e.bTampa, e.bFica, e.g ? 0.8 : 0);
            if (op < 0.03) return null;
            return (
              <mesh key={`vp${i}`} position={[x, y, p.z]} scale={1 + 0.6 * k}>
                <sphereGeometry args={[p.s, 8, 6]} />
                <meshBasicMaterial color={escapa ? "#ffd2a6" : "#ffe3c2"} transparent opacity={op} depthWrite={false} />
              </mesh>
            );
          })}

        {/* tampa rosqueada (sobe e gira para abrir; desce girando para fechar) */}
        <group position={[xT, yT, 0]} rotation={[0, e.giroTampa, 0.25 * e.aberta]}>
          <mesh position={[0, H_TAMPA / 2, 0]}>
            <cylinderGeometry args={[R_GARGALO + 0.14, R_GARGALO + 0.18, H_TAMPA, 40, 1, true]} />
            <meshStandardMaterial color="#d7cfbf" roughness={0.45} clippingPlanes={semClip ? [] : clip} side={THREE.DoubleSide} emissive={OURO} emissiveIntensity={0.55 * e.bTampa} />
          </mesh>
          <mesh position={[0, H_TAMPA, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[R_GARGALO + 0.14, 40]} />
            <meshStandardMaterial color="#cfc6b4" roughness={0.45} clippingPlanes={semClip ? [] : clip} side={THREE.DoubleSide} />
          </mesh>
          {/* botão */}
          <mesh position={[0, H_TAMPA + 0.09, 0]}>
            <cylinderGeometry args={[0.2, 0.24, 0.18, 24]} />
            <meshStandardMaterial color="#2a4e40" roughness={0.4} clippingPlanes={semClip ? [] : clip} />
          </mesh>
          {/* rosca: anéis por dentro da tampa */}
          {Array.from({ length: 4 }, (_, i) => (
            <mesh key={`rs${i}`} position={[0, 0.08 + i * 0.1, 0]} rotation={[Math.PI / 2, 0, i * 0.4]}>
              <torusGeometry args={[R_GARGALO + 0.1, 0.022, 6, 36]} />
              <meshStandardMaterial color="#b9b09c" roughness={0.4} clippingPlanes={semClip ? [] : clip} emissive={OURO} emissiveIntensity={0.7 * e.bTampa} />
            </mesh>
          ))}
          {/* vedação de borracha */}
          <mesh position={[0, 0.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[R_GARGALO - 0.02, 0.035, 8, 36]} />
            <meshStandardMaterial color="#3a3a3a" roughness={0.8} clippingPlanes={semClip ? [] : clip} />
          </mesh>
        </group>
        {/* rosca do gargalo */}
        {Array.from({ length: 3 }, (_, i) => (
          <mesh key={`rg${i}`} position={[0, Y_GARGALO + 0.12 + i * 0.1, 0]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[R_GARGALO + 0.12, 0.02, 6, 36]} />
            <meshStandardMaterial color="#9da39c" roughness={0.4} clippingPlanes={clip} emissive={OURO} emissiveIntensity={0.6 * e.bTampa} />
          </mesh>
        ))}

        {/* jato que entra pelo gargalo: água quente (escaldar) e depois o café */}
        {[
          { on: e.g ? 0 : pulso(t, cue("agua_escalda") - 0.05, 0.15, 1.1, 0.3), cor: "#e9a36b" },
          { on: e.g ? 0 : pulso(t, cue("cafe_entra") - 0.05, 0.15, 1.4, 0.3), cor: "#5a3420" },
        ].map((j, i) =>
          j.on > 0.02 ? (
            <mesh key={`jt${i}`} position={[0, (Y_TAMPA + 1.4 + yLiq) / 2, -0.02]}>
              <cylinderGeometry args={[0.07, 0.09, Math.max(0.05, Y_TAMPA + 1.4 - yLiq), 16, 1, true]} />
              <meshStandardMaterial color={j.cor} roughness={0.2} transparent opacity={0.9 * j.on} emissive={LARANJA} emissiveIntensity={0.2} />
            </mesh>
          ) : null,
        )}
        {/* vapor da água quente saindo pelo gargalo enquanto escalda */}
        {e.escalda > 0.05 && e.sai < 0.95 &&
          Array.from({ length: 10 }, (_, i) => {
            const k = (t * 0.5 + i * 0.1) % 1;
            return (
              <mesh key={`ve${i}`} position={[Math.sin(i * 2.1 + t) * 0.15, Y_GARGALO + 0.2 + k * 0.6, -0.05]} scale={1 + k}>
                <sphereGeometry args={[0.06, 8, 6]} />
                <meshBasicMaterial color="#fff1e0" transparent opacity={0.45 * Math.sin(k * Math.PI) * (1 - e.sai)} depthWrite={false} />
              </mesh>
            );
          })}
      </group>
      </group>

      {/* água jogada fora: sai do gargalo inclinado e cai na pia (fora do quadro), no referencial do mundo */}
      {e.inclina > 0.15 &&
        Array.from({ length: 18 }, (_, i) => {
          const k = (t * 1.4 + i / 18) % 1;
          const h = (Y_GARGALO + 0.15) * S;
          const bx = PIVO + Math.cos(rotZ) * -PIVO - Math.sin(rotZ) * h;
          const by = Math.sin(rotZ) * -PIVO + Math.cos(rotZ) * h;
          return (
            <mesh key={`es${i}`} position={[bx + 0.25 + 1.1 * k, by + 0.15 * k - 1.9 * k * k, 0.02]} scale={1 - 0.4 * k}>
              <sphereGeometry args={[0.045, 8, 6]} />
              <meshBasicMaterial color="#f0b07a" transparent opacity={0.9 * e.inclina * (1 - 0.6 * k)} />
            </mesh>
          );
        })}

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
