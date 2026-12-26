// Cena 3D "Cada dente do zíper é um gancho" (Reels #108, GUT #234). Tudo desenhado em código:
// um zíper de dentes de metal deitado sobre o tecido de uma jaqueta, com o cursor (a peça do puxador) em corte.
// Cada dente tem um gancho (o calombo dourado) e um buraco (o encaixe azul). Por dentro, o cursor tem cunhas:
// as paredes inclinadas dos lados empurram as duas fileiras uma contra a outra e cada gancho cai no buraco do
// dente vizinho; na descida, a cunha do meio (em forma de arado) solta os dentes um por um.
// O erro: o cursor frouxo (placas afastadas) não segura os dentes, e eles se soltam atrás dele. Um aperto leve
// de alicate nas placas de cima e de baixo resolve; força demais deixa o cursor duro.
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

// ---------- medidas ----------
// o zíper corre no eixo x (fechado à esquerda do cursor, aberto em V à direita); as fileiras ficam em z
const PASSO = 0.2; // distância entre dentes da mesma fileira
const N = 34; // dentes por fileira
const X0 = -3.4; // primeiro dente
const DL = 0.26; // comprimento do dente (em z)
const DW = 0.13; // largura (em x)
const DH = 0.07; // espessura (em y)
const Y_D = 0.12; // altura dos dentes (acima do tecido)
const ABRE = 0.42; // abertura do V por unidade de x
const ABRE_MAX = 0.75;
const CL = 0.95; // comprimento do cursor (em x)
const CW_ABERTO = 1.2; // largura do cursor na boca aberta (em z)
const CW_FECHADO = 0.66; // largura na saída fechada
const YP = 0.2; // altura da placa de cima (a de baixo é -YP + 2*Y_D)

type Cue = (k: string) => number;
export const hookEnd = (cue: Cue) => Math.min(cue("hook_ziper") + 2.2, 3.0);
// início das cartelas do fim: cue "parte2" ou, sem ele, o começo da penúltima linha ("Força demais deixa ele duro.")
export const fimP2 = (cue: Cue) => Math.min(cue("parte2"), cue("cursor_duro") - 1.3);

// títulos: cada um entra no seu cue e fica TITULO_DUR s; com título na tela, a câmera deixa o terço de cima livre
export const TITULO_DUR = 1.9;
export const inicios = (cue: Cue) => [0.12, cue("corte"), cue("cunhas_acendem"), cue("passo_1"), cue("passo_2"), cue("dentes_trancam"), cue("passo_3"), cue("erro_revela"), cue("cursor_frouxo"), cue("alicate_aperta")];
export const janelas = (cue: Cue) => {
  const ini = inicios(cue);
  const f = fimP2(cue) - 0.15;
  return ini.map((de, i) => [de, Math.min(ini[i + 1] ?? 999, de + TITULO_DUR, f)] as [number, number]).filter(([de, ate]) => de < 900 && ate > de);
};
const comTitulo = (t: number, cue: Cue) => t >= fimP2(cue) - 0.1 || janelas(cue).some(([de, ate]) => t >= de - 0.08 && t < ate + 0.08);

// posição do cursor (x do meio) no instante t: anda pra direita fechando, volta pra esquerda abrindo
export function posCursor(t: number, cue: Cue) {
  const he = hookEnd(cue);
  let x = -1.9 + 0.9 * ramp(t, 0, he + 0.6);
  x += 0.9 * ramp(t, cue("fileiras_entram") - 0.3, Math.max(1.2, cue("passo_3") - cue("fileiras_entram")));
  x -= 1.6 * ramp(t, cue("cunha_separa") - 0.2, 1.8);
  x += 1.3 * ramp(t, cue("erro_revela") + 0.2, Math.max(1.2, cue("dentes_soltam") - cue("erro_revela")));
  x += 0.7 * ramp(t, cue("alicate_aperta") + 0.9, 1.6);
  x += 0.18 * ramp(t, cue("cursor_duro") - 0.1, 1.4); // duro: quase não anda
  x += 0.35 * ramp(t, cue("end") + 0.3, 2.4);
  return x;
}

// ---------- estado no instante t ----------
export function estado(t: number, cue: Cue) {
  const g = t < hookEnd(cue) + 0.9;
  const xs = posCursor(t, cue);
  const vel = (xs - posCursor(t - 0.06, cue)) / 0.06; // > 0 fechando, < 0 abrindo
  // a placa de cima fica transparente (corte) a partir de "dentro"
  const corte = ramp(t, cue("corte") - 0.1, 0.6);
  // frouxo: as placas se afastam; o alicate aperta e volta ao normal; força demais aperta além da conta
  const frouxo = ramp(t, cue("cursor_frouxo") - 0.1, 0.8) * (1 - ramp(t, cue("alicate_aperta") + 0.3, 0.7));
  const duro = ramp(t, cue("cursor_duro") - 0.15, 0.6) * (1 - ramp(t, cue("end") + 0.2, 0.8));
  // dentes que se soltam atrás do cursor (frouxo) e voltam a fechar depois do alicate
  const soltam = ramp(t, cue("dentes_soltam") - 0.3, 1.0) * (1 - ramp(t, cue("alicate_aperta") + 0.9, 1.6));
  // alicate: chega, aperta (leve) e sai; volta a apertar com força demais
  const alicate = ramp(t, cue("alicate_aperta") - 0.5, 0.6) * (1 - ramp(t, cue("alicate_aperta") + 1.7, 0.6));
  const alicate2 = ramp(t, cue("cursor_duro") - 0.6, 0.5) * (1 - ramp(t, cue("cursor_duro") + 1.4, 0.6));
  const aperto = Math.max(ramp(t, cue("alicate_aperta") - 0.05, 0.45) * alicate, ramp(t, cue("cursor_duro") - 0.2, 0.4) * alicate2);
  // dente herói: sai da fileira, mostra o gancho e o buraco e volta
  const heroi = ramp(t, cue("hook_ziper") - 0.7, 0.6) * (1 - ramp(t, cue("erro_promessa") - 0.2, 0.7));
  const vira = ramp(t, cue("dente_buraco") - 0.25, 0.55);
  // destaques
  const bGancho = pulso(t, cue("hook_ziper") - 0.1, 0.2, 1.0, 0.4);
  const bBuraco = pulso(t, cue("dente_buraco") - 0.1, 0.2, 1.2, 0.4);
  const bProm = pulso(t, cue("erro_promessa") - 0.1, 0.25, 1.4, 0.5);
  const bCorte = pulso(t, cue("corte") - 0.1, 0.25, 1.2, 0.5);
  const bCunhas = Math.max(pulso(t, cue("cunhas_acendem") - 0.1, 0.25, 2.0, 0.5), pulso(t, cue("cunhas_apertam") - 0.1, 0.2, 1.6, 0.5));
  const bFileiras = pulso(t, cue("fileiras_entram") - 0.1, 0.25, 2.2, 0.5);
  const bTrava = pulso(t, cue("dentes_trancam") - 0.1, 0.2, 1.6, 0.5);
  const bArado = pulso(t, cue("cunha_separa") - 0.1, 0.2, 2.0, 0.5);
  const bErro = pulso(t, cue("erro_revela") - 0.1, 0.2, 1.6, 0.5);
  const bFrouxo = Math.max(frouxo * 0.7, pulso(t, cue("cursor_frouxo") - 0.1, 0.2, 2.0, 0.5));
  const bSoltam = pulso(t, cue("dentes_soltam") - 0.1, 0.2, 1.6, 0.5);
  const bAlicate = pulso(t, cue("alicate_aperta") - 0.1, 0.2, 1.6, 0.5);
  const bDuro = pulso(t, cue("cursor_duro") - 0.1, 0.2, 2.2, 0.5);
  return { g, xs, vel, corte, frouxo, duro, soltam, alicate: Math.max(alicate, alicate2), aperto, heroi, vira,
    bGancho, bBuraco, bProm, bCorte, bCunhas, bFileiras, bTrava, bArado, bErro, bFrouxo, bSoltam, bAlicate, bDuro };
}

// abertura (meia distância extra entre as fileiras, em z) do dente que está em x
function abertura(x: number, e: ReturnType<typeof estado>) {
  const frente = x - (e.xs + CL * 0.5 - 0.1);
  let d = frente > 0 ? Math.min(ABRE_MAX, frente * ABRE) : 0;
  // dentro do cursor, as paredes inclinadas guiam as fileiras do V até fechar
  const dentro = x - (e.xs - CL * 0.5);
  if (dentro > 0 && frente <= 0) d = Math.max(0, dentro / CL) * 0.13;
  // atrás do cursor (frouxo): os dentes se soltam e abrem
  const atras = e.xs - CL * 0.5 - x;
  if (atras > 0 && e.soltam > 0.001) d = Math.max(d, e.soltam * Math.min(0.5, atras * 0.28) * clamp01(atras / 0.4));
  return d;
}

// ---------- câmera ----------
type Cam = { az: number; el: number; dist: number; tx: number; ty: number; tz: number };
type Shot = { at: number; a: Cam; b: Cam; dur?: number };
const C = (az: number, el: number, dist: number, tx: number, ty: number, tz: number): Cam => ({ az, el, dist, tx, ty, tz });

// o alvo de cada tomada é a posição do cursor naquela tomada (fixa dentro dela: um movimento contínuo, sem perseguir)
function shots(cue: Cue): Shot[] {
  const he = hookEnd(cue);
  const fp = fimP2(cue);
  const x = (at: number) => posCursor(at + 0.8, cue);
  const list: Shot[] = [
    { at: 0, a: C(0.3, 0.75, 3.6, x(0), 0.1, 0), b: C(0.18, 0.72, 3.3, x(0) + 0.2, 0.1, 0), dur: he },
    { at: he, a: C(-0.3, 0.8, 4.0, x(he), 0.1, 0), b: C(-0.2, 0.78, 3.7, x(he), 0.1, 0) },
    { at: cue("erro_promessa") - 0.08, a: C(0.35, 0.7, 4.6, x(cue("erro_promessa")) - 0.8, 0.1, 0), b: C(0.25, 0.68, 4.2, x(cue("erro_promessa")) - 0.8, 0.1, 0) },
    { at: cue("corte") - 0.08, a: C(-0.25, 0.95, 3.8, x(cue("corte")), 0.1, 0), b: C(-0.15, 0.93, 3.5, x(cue("corte")), 0.1, 0) },
    { at: cue("cunhas_acendem") - 0.08, a: C(0.4, 1.0, 3.4, x(cue("cunhas_acendem")), 0.1, 0), b: C(0.3, 0.98, 3.1, x(cue("cunhas_acendem")), 0.1, 0) },
    { at: cue("passo_1") - 0.08, a: C(-0.45, 0.8, 4.2, x(cue("passo_1")) + 0.6, 0.1, 0), b: C(-0.35, 0.78, 3.9, x(cue("passo_1")) + 0.6, 0.1, 0) },
    { at: cue("fileiras_entram") - 0.08, a: C(0.25, 0.85, 4.0, x(cue("fileiras_entram")) + 0.5, 0.1, 0), b: C(0.15, 0.83, 3.7, x(cue("fileiras_entram")) + 0.5, 0.1, 0) },
    { at: cue("passo_2") - 0.08, a: C(-0.3, 1.0, 3.6, x(cue("passo_2")), 0.1, 0), b: C(-0.2, 0.98, 3.3, x(cue("passo_2")), 0.1, 0) },
    { at: cue("dentes_trancam") - 0.08, a: C(0.35, 0.85, 3.6, x(cue("dentes_trancam")) - 0.5, 0.1, 0), b: C(0.25, 0.83, 3.3, x(cue("dentes_trancam")) - 0.5, 0.1, 0) },
    { at: cue("passo_3") - 0.08, a: C(-0.4, 0.9, 4.2, x(cue("passo_3")), 0.1, 0), b: C(-0.3, 0.88, 3.9, x(cue("passo_3")), 0.1, 0) },
    { at: cue("cunha_separa") - 0.08, a: C(0.3, 1.05, 3.8, x(cue("cunha_separa")) + 0.4, 0.1, 0), b: C(0.2, 1.03, 3.5, x(cue("cunha_separa")) + 0.4, 0.1, 0) },
    { at: cue("erro_revela") - 0.08, a: C(-0.3, 0.75, 4.8, x(cue("erro_revela")), 0.1, 0), b: C(-0.2, 0.73, 4.4, x(cue("erro_revela")), 0.1, 0) },
    { at: cue("cursor_frouxo") - 0.08, a: C(0.55, 0.45, 3.8, x(cue("cursor_frouxo")), 0.1, 0), b: C(0.45, 0.44, 3.5, x(cue("cursor_frouxo")), 0.1, 0) },
    { at: cue("dentes_soltam") - 0.08, a: C(-0.3, 0.85, 4.6, x(cue("dentes_soltam")) - 0.9, 0.1, 0), b: C(-0.2, 0.83, 4.2, x(cue("dentes_soltam")) - 0.9, 0.1, 0) },
    { at: cue("alicate_aperta") - 0.08, a: C(0.5, 0.5, 4.6, x(cue("alicate_aperta")) + 0.3, 0.2, 0), b: C(0.4, 0.48, 4.2, x(cue("alicate_aperta")) + 0.3, 0.2, 0) },
    { at: fp - 0.05, a: C(0.35, 0.7, 5.6, x(fp), 0.1, 0), b: C(0.25, 0.68, 5.2, x(fp), 0.1, 0) },
    { at: cue("end") - 0.05, a: C(0.45, 0.72, 6.0, x(cue("end")), 0.1, 0), b: C(0.0, 0.72, 6.0, x(cue("end")), 0.1, 0), dur: 5 },
  ];
  // com título: mais longe (o zíper ocupa do meio da tela para baixo)
  const alto = (c: Cam): Cam => ({ ...c, dist: Math.max(c.dist, 5.4) });
  return list.filter((s) => s.at < 900).map((s) => ({ ...s, a: alto(s.a), b: alto(s.b) })).sort((p, q) => p.at - q.at);
}

// closes: valem quando não há título na tela
function perto(cue: Cue): Shot[] {
  const he = hookEnd(cue);
  const x = (at: number) => posCursor(at + 0.6, cue);
  const list: Shot[] = [
    { at: 0, a: C(0.3, 0.7, 4.6, x(0) - 0.6, 0.15, 0.2), b: C(0.2, 0.68, 4.2, x(0) - 0.6, 0.15, 0.2) },
    { at: he, a: C(-0.3, 0.8, 5.2, posCursor(cue("hook_ziper"), cue) - 0.7, 0.3, 0.3), b: C(-0.22, 0.78, 4.8, posCursor(cue("hook_ziper"), cue) - 0.7, 0.3, 0.3) },
    // o canal por dentro, de cima
    { at: cue("corte") + 1.0, a: C(0.25, 1.15, 4.9, x(cue("corte")), 0.1, 0), b: C(0.18, 1.13, 4.6, x(cue("corte")), 0.1, 0) },
    // as cunhas
    { at: cue("cunhas_acendem") + 1.0, a: C(-0.35, 1.0, 4.6, x(cue("cunhas_acendem")) + 0.2, 0.1, 0), b: C(-0.27, 0.98, 4.2, x(cue("cunhas_acendem")) + 0.2, 0.1, 0) },
    // as fileiras entrando tortas
    { at: cue("fileiras_entram") + 1.0, a: C(0.4, 0.85, 5.3, x(cue("fileiras_entram")) + 0.9, 0.1, 0), b: C(0.32, 0.83, 4.9, x(cue("fileiras_entram")) + 0.9, 0.1, 0) },
    // o encaixe saindo do cursor
    { at: cue("dentes_trancam") + 0.9, a: C(-0.3, 0.9, 4.6, x(cue("dentes_trancam")) - 0.7, 0.1, 0), b: C(-0.22, 0.88, 4.2, x(cue("dentes_trancam")) - 0.7, 0.1, 0) },
    // a cunha do meio separando
    { at: cue("cunha_separa") + 0.9, a: C(0.3, 1.05, 4.9, x(cue("cunha_separa")) + 0.3, 0.1, 0), b: C(0.22, 1.03, 4.6, x(cue("cunha_separa")) + 0.3, 0.1, 0) },
    // o cursor frouxo, de lado (as placas afastadas)
    { at: cue("cursor_frouxo") + 0.9, a: C(0.75, 0.35, 5.3, x(cue("cursor_frouxo")), 0.12, 0), b: C(0.67, 0.34, 4.9, x(cue("cursor_frouxo")), 0.12, 0) },
    // os dentes se soltando atrás
    { at: cue("dentes_soltam") + 0.9, a: C(-0.35, 0.8, 5.7, x(cue("dentes_soltam")) - 1.2, 0.1, 0), b: C(-0.27, 0.78, 5.3, x(cue("dentes_soltam")) - 1.2, 0.1, 0) },
    // o alicate apertando
    { at: cue("alicate_aperta") + 0.9, a: C(0.6, 0.45, 6.1, x(cue("alicate_aperta")) + 0.3, 0.25, 0), b: C(0.52, 0.44, 5.7, x(cue("alicate_aperta")) + 0.3, 0.25, 0) },
  ];
  return list.filter((s) => s.at < 900).sort((p, q) => p.at - q.at);
}

export const impactos = (cue: Cue) => [cue("hook_ziper"), cue("corte"), cue("cunhas_apertam"), cue("dentes_trancam"), cue("erro_revela"), cue("dentes_soltam"), cue("alicate_aperta"), cue("cursor_duro")];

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

// terço de cima livre (padrão do PTK, 13/12): se alguma peça subir acima de LIVRE px, a câmera sobe o alvo ou afasta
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
function brimTexture(base: [number, number, number], seed: number) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const r = rng(seed);
  g.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 256; i += 3) {
    g.fillStyle = `rgba(255,255,255,${0.03 + r() * 0.05})`;
    g.fillRect(0, i, 256, 1);
    g.fillStyle = `rgba(0,0,0,${0.05 + r() * 0.07})`;
    g.fillRect(i, 0, 1, 256);
  }
  for (let k = 0; k < 900; k++) {
    g.fillStyle = `rgba(${r() < 0.5 ? "255,255,255" : "0,0,0"},${0.04 + r() * 0.06})`;
    g.fillRect(r() * 256, r() * 256, 1 + r() * 3, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// placa do cursor: trapézio no plano xz (boca larga à direita, saída estreita à esquerda), espessura em y
function placaGeo() {
  const s = new THREE.Shape();
  s.moveTo(-CL / 2, -CW_FECHADO / 2);
  s.lineTo(CL / 2, -CW_ABERTO / 2);
  s.lineTo(CL / 2, CW_ABERTO / 2);
  s.lineTo(-CL / 2, CW_FECHADO / 2);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.045, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2 });
  g.rotateX(Math.PI / 2); // shape xy -> xz; extrusão para -y
  return g;
}
// cunha do meio (arado): triângulo apontando para a saída fechada
function aradoGeo() {
  const s = new THREE.Shape();
  s.moveTo(-0.02, 0);
  s.lineTo(CL / 2 - 0.02, -0.2);
  s.lineTo(CL / 2 - 0.02, 0.2);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: 2 * (YP - Y_D) + 0.02, bevelEnabled: false });
  g.rotateX(Math.PI / 2);
  return g;
}

const OURO = new THREE.Color("#F1C46B");
const VERM = new THREE.Color("#E8573F");
const AZUL = new THREE.Color("#7fc4ff");
const LATAO = new THREE.Color("#c9a25a");
const FERRO = new THREE.Color("#a9adb3");

// ---------- cena ----------
export const Ziper3D: React.FC<{ cues: Record<string, number>; modo?: string }> = ({ cues }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const cue: Cue = (k) => cues[k] ?? 999;
  const e = estado(t, cue);

  const tex = useMemo(() => {
    const jaqueta = brimTexture([46, 70, 104], 11);
    jaqueta.repeat.set(6, 4);
    const fita = brimTexture([28, 30, 36], 7);
    fita.repeat.set(10, 1);
    const mesa = brimTexture([62, 44, 32], 3);
    mesa.repeat.set(4, 4);
    return { jaqueta, fita, mesa };
  }, []);
  const geo = useMemo(() => ({ placa: placaGeo(), arado: aradoGeo() }), []);
  const faiscas = useMemo(() => {
    const r = rng(31);
    return Array.from({ length: 16 }, () => ({ dx: (r() - 0.5) * 0.3, dz: (r() - 0.5) * 0.3, vy: 0.4 + r() * 0.6, ph: r(), s: 0.012 + r() * 0.012 }));
  }, []);
  const poeira = useMemo(() => {
    const r = rng(9);
    return Array.from({ length: 30 }, () => ({ p: [r() * 8 - 4, 0.3 + r() * 2.5, r() * 4 - 2], v: [(r() - 0.5) * 0.04, 0.01 + r() * 0.02, (r() - 0.5) * 0.03], s: 0.006 + r() * 0.008, ph: r() * 6 }));
  }, []);

  const { cam, livre } = camera(t, cue);
  const xs = e.xs;
  const yCima = YP + 0.08 * e.frouxo - 0.025 * e.aperto;
  const yBaixo = 2 * Y_D - YP - 0.08 * e.frouxo + 0.025 * e.aperto;
  // pontos altos (placa, puxador, alicate, dente herói) para manter o terço de cima livre
  const altos = [new THREE.Vector3(xs, yCima + 0.25, 0), new THREE.Vector3(xs + 0.7, yCima + 0.1, 0)];
  if (e.alicate > 0.05) altos.push(new THREE.Vector3(xs + 1.4, mix(2.4, 0.9, e.alicate), 0));
  if (e.heroi > 0.05) altos.push(new THREE.Vector3(posCursor(cue("hook_ziper"), cue) - 0.7, 0.75, 0.6));
  const foco = [new THREE.Vector3(xs, -0.05, 0.5)];

  // cor do cursor: dourado nos destaques, vermelho no erro/frouxo/duro
  const erroK = Math.max(e.bFrouxo, e.bDuro, e.duro * 0.6, e.bErro * 0.5);
  const emCursor = erroK > 0.15 ? VERM : OURO;
  const emCursorI = 0.55 * Math.max(e.bCorte, e.bAlicate, e.bCunhas * 0.4) + 0.6 * erroK;
  const opCima = mix(1, 0.22, e.corte);

  // dentes das duas fileiras
  const dentes: React.ReactNode[] = [];
  const heroiI = Math.round((posCursor(cue("hook_ziper"), cue) - 0.7 - X0) / PASSO); // dente herói (fileira de trás, atrás do cursor)
  for (let fil = 0; fil < 2; fil++) {
    const lado = fil === 0 ? -1 : 1; // -1 = fileira de trás (z<0), 1 = da frente
    for (let i = 0; i < N; i++) {
      const x = X0 + i * PASSO + (fil === 1 ? PASSO / 2 : 0);
      const d = abertura(x, e);
      // a fileira entra torta: inclinada na direção do V
      const torto = x > xs ? Math.atan(ABRE) * clamp01((x - xs - CL * 0.4) / 0.4) : 0;
      const z = lado * (DL * 0.38 + d);
      // dente que acabou de encaixar (logo atrás do cursor) brilha quando o cursor sobe
      const atras = xs - CL * 0.5 - x;
      const trava = e.vel > 0.05 && atras > -0.05 && atras < 0.45 ? (1 - atras / 0.45) * Math.min(1, e.vel * 1.6) : 0;
      const solto = atras > 0 && e.soltam > 0.05 ? e.bSoltam : 0;
      const fileira = x > xs + CL * 0.3 ? e.bFileiras : 0;
      const ehHeroi = fil === 0 && i === heroiI && e.heroi > 0.01;
      // o herói sai da fileira, sobe na frente da câmera e vira para mostrar o buraco
      const hy = ehHeroi ? mix(Y_D, 0.62, easeOut(e.heroi)) : Y_D;
      const hz = ehHeroi ? mix(z, 0.55, easeOut(e.heroi)) : z;
      const hs = ehHeroi ? mix(1, 2.0, easeOut(e.heroi)) : 1;
      const rx = ehHeroi ? -e.vira * Math.PI * 0.85 : 0;
      const em = Math.max(0.9 * trava * (0.4 + e.bTrava), 0.6 * fileira);
      const emC = solto > 0.1 ? VERM : fileira > 0.1 && trava < 0.1 ? AZUL : OURO;
      dentes.push(
        <group key={`d${fil}-${i}`} position={[x, hy, hz]} rotation={[rx, lado * torto, 0]} scale={hs}>
          {/* corpo do dente, preso na fita */}
          <mesh position={[0, 0, -lado * DL * 0.12]}>
            <boxGeometry args={[DW * 0.8, DH, DL * 0.7]} />
            <meshStandardMaterial color={LATAO} metalness={0.85} roughness={0.28} emissive={emC} emissiveIntensity={em + 0.6 * solto} />
          </mesh>
          {/* cabeça (mais larga) na ponta */}
          <mesh position={[0, 0, lado * DL * 0.24]}>
            <cylinderGeometry args={[DW * 0.55, DW * 0.55, DH, 18]} />
            <meshStandardMaterial color={LATAO} metalness={0.85} roughness={0.25} emissive={emC} emissiveIntensity={em + 0.6 * solto} />
          </mesh>
          {/* gancho: calombo em cima da cabeça */}
          <mesh position={[0, DH * 0.55, lado * DL * 0.24]}>
            <cylinderGeometry args={[DW * 0.26, DW * 0.3, DH * 0.5, 14]} />
            <meshStandardMaterial color="#e3c27a" metalness={0.8} roughness={0.2} emissive={OURO} emissiveIntensity={(ehHeroi ? 1.6 * e.bGancho : 0) + em} />
          </mesh>
          {/* buraco: encaixe embaixo da cabeça (onde entra o gancho do vizinho) */}
          <mesh position={[0, -DH * 0.51, lado * DL * 0.24]} rotation={[Math.PI / 2, 0, 0]}>
            <circleGeometry args={[DW * 0.3, 16]} />
            <meshStandardMaterial color="#1a140c" side={THREE.DoubleSide} emissive={AZUL} emissiveIntensity={ehHeroi ? 1.5 * e.bBuraco : 0} />
          </mesh>
          {ehHeroi && e.bBuraco > 0.05 && (
            <mesh position={[0, -DH * 0.53, lado * DL * 0.24]} rotation={[Math.PI / 2, 0, 0]} scale={1 + 0.5 * ((t * 1.2) % 1)}>
              <ringGeometry args={[DW * 0.32, DW * 0.4, 24]} />
              <meshBasicMaterial color="#9fd8ff" transparent opacity={e.bBuraco * (1 - ((t * 1.2) % 1))} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          )}
          {ehHeroi && e.bGancho > 0.05 && (
            <mesh position={[0, DH * 0.9, lado * DL * 0.24]} rotation={[-Math.PI / 2, 0, 0]} scale={1 + 0.5 * ((t * 1.2) % 1)}>
              <ringGeometry args={[DW * 0.32, DW * 0.4, 24]} />
              <meshBasicMaterial color="#F1C46B" transparent opacity={e.bGancho * (1 - ((t * 1.2) % 1))} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          )}
        </group>,
      );
    }
  }

  // fitas de tecido (seguem a abertura das fileiras): segmentos curtos
  const fitas: React.ReactNode[] = [];
  for (let fil = 0; fil < 2; fil++) {
    const lado = fil === 0 ? -1 : 1;
    for (let i = 0; i < N; i++) {
      const x = X0 + i * PASSO + PASSO * 0.25;
      const d = abertura(x, e);
      fitas.push(
        <mesh key={`f${fil}-${i}`} position={[x, Y_D - 0.02, lado * (DL * 0.38 + d + 0.25)]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[PASSO * 1.02, 0.42]} />
          <meshStandardMaterial map={tex.fita} roughness={0.9} side={THREE.DoubleSide} />
        </mesh>,
      );
    }
  }

  // setas douradas das cunhas empurrando as fileiras (de fora para dentro)
  const setas = e.bCunhas > 0.05 ? [-1, 1].map((lado) => {
    const k = (t * 1.3) % 1;
    return (
      <mesh key={`st${lado}`} position={[xs + 0.15, YP + 0.12, lado * mix(0.85, 0.42, k)]} rotation={[lado > 0 ? -Math.PI / 2 : Math.PI / 2, 0, 0]}>
        <coneGeometry args={[0.07, 0.2, 4]} />
        <meshBasicMaterial color="#F1C46B" transparent opacity={e.bCunhas * (0.4 + 0.6 * Math.sin(k * Math.PI))} />
      </mesh>
    );
  }) : null;

  // faíscas douradas no encaixe (quando o cursor fecha) e vermelhas quando os dentes se soltam
  const faiscaOn = Math.max(e.bTrava * (e.vel > 0.05 ? 1 : 0.3), e.g ? 0.5 * clamp01(e.vel) : 0);
  const faiscaErro = e.bSoltam;

  // alicate: duas mandíbulas que descem/sobem até as placas, com cabos vermelhos
  const ab = mix(1.4, 0, e.alicate);
  const gapA = (1 - e.aperto) * 0.06;

  return (
    <>
      <CameraRig cam={cam} baixo={300} altos={altos} foco={foco} ativo={livre} />
      <color attach="background" args={["#171513"]} />
      <hemisphereLight args={["#f4efe6", "#2a2622", 0.8]} />
      <directionalLight position={[3, 8, 6]} intensity={1.3} color="#fff1dc" />
      <directionalLight position={[-6, 4, 4]} intensity={0.55} color="#c9d6e6" />
      <directionalLight position={[2, 3, -6]} intensity={0.4} color="#dfe6ee" />
      <pointLight position={[xs, 0.9, 0.6]} intensity={0.9 + 1.2 * Math.max(e.bCunhas, e.bTrava, e.bAlicate)} distance={3} decay={2} color="#ffd59a" />
      <pointLight position={[xs, 0.9, 0.6]} intensity={1.4 * erroK} distance={3} decay={2} color="#ff6a50" />

      {/* mesa ao fundo e a jaqueta (tecido) dos dois lados do zíper */}
      <mesh position={[0, -0.4, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[20, 14]} />
        <meshStandardMaterial map={tex.mesa} roughness={0.85} />
      </mesh>
      {[-1, 1].map((lado) => (
        <mesh key={`jq${lado}`} position={[0, Y_D - 0.05, lado * 2.3]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[9, 3.2]} />
          <meshStandardMaterial map={tex.jaqueta} roughness={0.9} />
        </mesh>
      ))}
      {/* costura que prende a fita na jaqueta */}
      {[-1, 1].map((lado) =>
        Array.from({ length: 44 }, (_, i) => (
          <mesh key={`cs${lado}-${i}`} position={[-4.3 + i * 0.2, Y_D - 0.035, lado * 0.72]} rotation={[-Math.PI / 2, 0, 0]}>
            <planeGeometry args={[0.11, 0.025]} />
            <meshBasicMaterial color="#e0b866" />
          </mesh>
        )),
      )}

      {fitas}
      {dentes}

      {/* batente do fim (embaixo, à esquerda) */}
      <mesh position={[X0 - 0.2, Y_D, 0]}>
        <boxGeometry args={[0.22, DH * 1.4, DL * 1.3]} />
        <meshStandardMaterial color={FERRO} metalness={0.8} roughness={0.3} />
      </mesh>

      {/* cursor (a peça do puxador) */}
      <group position={[xs, 0, 0]}>
        {/* placa de cima: fica transparente no corte */}
        <mesh geometry={geo.placa} position={[0, yCima + 0.045, 0]}>
          <meshStandardMaterial color={FERRO} metalness={0.85} roughness={0.25} transparent opacity={opCima} depthWrite={opCima > 0.9}
            emissive={emCursor} emissiveIntensity={emCursorI} />
        </mesh>
        {/* contorno dourado da placa transparente */}
        {e.corte > 0.05 &&
          [
            [[-CL / 2, -CW_FECHADO / 2], [CL / 2, -CW_ABERTO / 2]],
            [[-CL / 2, CW_FECHADO / 2], [CL / 2, CW_ABERTO / 2]],
          ].map((seg, i) => {
            const [a, b] = seg as number[][];
            const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
            const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
            return (
              <mesh key={`ct${i}`} position={[(a[0] + b[0]) / 2, yCima + 0.05, (a[1] + b[1]) / 2]} rotation={[0, -ang, 0]}>
                <boxGeometry args={[len, 0.012, 0.012]} />
                <meshBasicMaterial color={erroK > 0.15 ? "#E8573F" : "#F1C46B"} transparent opacity={0.8 * e.corte} />
              </mesh>
            );
          })}
        {/* placa de baixo */}
        <mesh geometry={geo.placa} position={[0, yBaixo, 0]}>
          <meshStandardMaterial color={FERRO} metalness={0.85} roughness={0.3} emissive={emCursor} emissiveIntensity={emCursorI * 0.8} />
        </mesh>
        {/* cunhas dos lados: paredes inclinadas que empurram as fileiras uma contra a outra */}
        {[-1, 1].map((lado) => {
          const ang = Math.atan2((CW_ABERTO - CW_FECHADO) / 2, CL);
          const h = yCima - yBaixo;
          return (
            <mesh key={`cw${lado}`} position={[0, (yCima + yBaixo) / 2, lado * ((CW_ABERTO + CW_FECHADO) / 4 - 0.04)]} rotation={[0, -lado * ang, 0]}>
              <boxGeometry args={[CL * 1.02, h, 0.07]} />
              <meshStandardMaterial color="#8d939a" metalness={0.8} roughness={0.3} emissive={erroK > 0.15 ? VERM : OURO} emissiveIntensity={1.1 * e.bCunhas + 0.5 * erroK} />
            </mesh>
          );
        })}
        {/* cunha do meio (arado): separa os dentes na descida */}
        <mesh geometry={geo.arado} position={[0, yCima, 0]}>
          <meshStandardMaterial color="#8d939a" metalness={0.8} roughness={0.3} emissive={OURO} emissiveIntensity={0.6 * e.bCunhas + 1.4 * e.bArado} />
        </mesh>
        {/* puxador: deitado sobre a placa de cima */}
        <group position={[CL * 0.25, yCima + 0.09, 0]} rotation={[0, 0, -0.12]}>
          <mesh position={[0.05, 0, 0]}>
            <boxGeometry args={[0.18, 0.05, 0.14]} />
            <meshStandardMaterial color={FERRO} metalness={0.85} roughness={0.25} transparent opacity={opCima} />
          </mesh>
          <mesh position={[0.55, 0.05, 0]} rotation={[0, 0, 0.1]}>
            <boxGeometry args={[0.8, 0.04, 0.3]} />
            <meshStandardMaterial color="#b9bec4" metalness={0.85} roughness={0.22} transparent opacity={mix(1, 0.5, e.corte)} emissive={emCursor} emissiveIntensity={emCursorI * 0.6} />
          </mesh>
          <mesh position={[0.8, 0.078, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.05, 0.08, 20]} />
            <meshStandardMaterial color="#2a2a2a" side={THREE.DoubleSide} />
          </mesh>
        </group>
        {/* folga do cursor frouxo: régua vermelha entre as placas */}
        {e.frouxo > 0.05 &&
          [yCima + 0.02, yBaixo - 0.01].map((y, i) => (
            <mesh key={`fg${i}`} position={[-CL / 2 - 0.08, y, 0]}>
              <boxGeometry args={[0.02, 0.012, CW_FECHADO * 1.1]} />
              <meshBasicMaterial color="#E8573F" transparent opacity={e.frouxo} />
            </mesh>
          ))}
        {e.frouxo > 0.05 && (
          <mesh position={[-CL / 2 - 0.08, (yCima + yBaixo) / 2, 0]}>
            <boxGeometry args={[0.012, yCima - yBaixo, 0.012]} />
            <meshBasicMaterial color="#E8573F" transparent opacity={e.frouxo} />
          </mesh>
        )}

        {/* alicate: mandíbulas de cima e de baixo com cabos vermelhos (chega pela direita) */}
        {e.alicate > 0.01 && (
          <group position={[0.15 + ab, 0, 0]}>
            {[1, -1].map((s) => {
              const yj = s > 0 ? yCima + 0.1 + gapA + ab * 0.3 : yBaixo - 0.06 - gapA - ab * 0.3;
              return (
                <group key={`al${s}`}>
                  <mesh position={[0, yj, 0]}>
                    <boxGeometry args={[0.3, 0.1, 0.5]} />
                    <meshStandardMaterial color="#5d636a" metalness={0.9} roughness={0.35} emissive={erroK > 0.15 ? VERM : OURO} emissiveIntensity={0.7 * Math.max(e.bAlicate, e.bDuro)} />
                  </mesh>
                  <mesh position={[0.7, yj + s * 0.25, 0]} rotation={[0, 0, s * 0.35]}>
                    <boxGeometry args={[1.2, 0.08, 0.16]} />
                    <meshStandardMaterial color="#5d636a" metalness={0.9} roughness={0.35} />
                  </mesh>
                  <mesh position={[1.45, yj + s * 0.52, 0]} rotation={[0, 0, s * 0.35]}>
                    <boxGeometry args={[0.8, 0.13, 0.2]} />
                    <meshStandardMaterial color="#c2372a" roughness={0.6} />
                  </mesh>
                </group>
              );
            })}
            <mesh position={[0.2, (yCima + yBaixo) / 2, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <cylinderGeometry args={[0.07, 0.07, 0.24, 16]} />
              <meshStandardMaterial color="#3d4248" metalness={0.9} roughness={0.3} />
            </mesh>
          </group>
        )}
      </group>

      {setas}

      {/* faíscas do encaixe, na saída do cursor */}
      {(faiscaOn > 0.03 || faiscaErro > 0.03) &&
        faiscas.map((p, i) => {
          const k = (t * 1.6 + p.ph) % 1;
          const erro = faiscaErro > faiscaOn;
          const x0 = erro ? xs - CL * 0.5 - 0.9 : xs - CL * 0.5 - 0.08;
          return (
            <mesh key={`fs${i}`} position={[x0 + p.dx * k, Y_D + 0.05 + p.vy * k * (1 - 0.6 * k) * 0.4, p.dz * (erro ? 2.5 : 1) * k]}>
              <sphereGeometry args={[p.s, 6, 6]} />
              <meshBasicMaterial color={erro ? "#ff6a50" : "#ffd27a"} transparent opacity={Math.max(faiscaOn, faiscaErro) * (1 - k)} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          );
        })}

      {/* promessa do erro: anel vermelho atrás do cursor */}
      {e.bProm > 0.05 && (
        <mesh position={[xs - CL * 0.5 - 0.6, Y_D + 0.06, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={0.8 + 0.6 * ((t * 0.9) % 1)}>
          <ringGeometry args={[0.32, 0.37, 40]} />
          <meshBasicMaterial color="#E8573F" transparent opacity={e.bProm * (1 - ((t * 0.9) % 1))} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      )}

      {poeira.map((p, i) => {
        const x = p.p[0] + p.v[0] * t;
        const y = 0.3 + ((p.p[1] + p.v[1] * t) % 2.6);
        const z = p.p[2] + p.v[2] * t + Math.sin(t * 0.7 + p.ph) * 0.05;
        return (
          <mesh key={`pa${i}`} position={[x, y, z]}>
            <sphereGeometry args={[p.s, 6, 6]} />
            <meshBasicMaterial color="#f3dcb4" transparent opacity={0.16} depthWrite={false} />
          </mesh>
        );
      })}
    </>
  );
};
