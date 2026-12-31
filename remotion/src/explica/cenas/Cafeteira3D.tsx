// Cena 3D "Sua cafeteira não tem bomba" (Reels #113, GUT #234). Tudo desenhado em código:
// cafeteira elétrica de filtro em corte (a metade da frente some). À direita, o tanque de água fria; embaixo dele, o tubo
// de descida e a válvula de mão única; na base, o tubo de alumínio colado na resistência (embaixo da placa que aquece a jarra);
// à esquerda, o tubinho branco que sobe até o chuveirinho na tampa; no meio, o porta-filtro com o pó e a jarra de vidro.
// Fase 1: a água desce, a válvula abre e fecha, a resistência ferve a água e as bolhas sobem pelo tubinho levando a água
// quente até o chuveirinho; o café pinga na jarra. Fase 2 (o erro): o calcário cobre a resistência e entope o tubo; a água
// esquenta menos e o café sai ralo. Fase 3 (o certo): vinagre passa pelo tubo, a crosta sai e o tubo fica limpo.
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

// ---------- medidas (unidades da cafeteira; o grupo é escalado por S; o corte tira a metade z > 0) ----------
const S = 0.7;
const H_BASE = 0.58; // altura da base
const Y_TUBO = 0.3; // tubo de alumínio (horizontal, dentro da base)
const R_TUBO = 0.12;
const Y_RES = 0.13; // resistência, colada embaixo do tubo
const X_VAL = 1.1; // válvula (embaixo do tanque)
const X_SOBE = -1.38; // tubinho que sobe (coluna da esquerda)
const X_JARRA = -0.35; // eixo da jarra, do filtro e do chuveirinho
const Y_TOPO = 3.45; // tubinho de cima, dentro da tampa
const Y_CHUV = 3.22; // chuveirinho
const Y_FILTRO_B = 2.28; // fundo do porta-filtro
const Y_FILTRO_T = 3.0; // boca do porta-filtro
const Y_JARRA_B = 0.66; // fundo de dentro da jarra
const TANQUE = { x0: 0.72, x1: 1.5, y0: 0.66, y1: 3.15 };
const W = (x: number, y: number, z: number) => new THREE.Vector3(x * S, y * S, z * S);

type Cue = (k: string) => number;
// início das cartelas do fim: cue "parte2" ou, sem ele, o começo da penúltima linha ("Todo mês, passe vinagre...")
export const fimP2 = (cue: Cue) => Math.min(cue("parte2"), cue("vinagre_limpa") - 1.2);

// títulos: cada um entra no seu cue e fica TITULO_DUR s; com título na tela, a câmera deixa o terço de cima livre
export const TITULO_DUR = 1.9;
export const inicios = (cue: Cue) => [0.12, cue("passo_1"), cue("agua_entra"), cue("passo_2"), cue("bolhas_sobem"), cue("passo_3"), cue("erro_revela"), cue("resistencia_coberta")];
export const janelas = (cue: Cue) => {
  const ini = inicios(cue);
  const f = fimP2(cue) - 0.15;
  return ini.map((de, i) => [de, Math.min(ini[i + 1] ?? 999, de + TITULO_DUR, f)] as [number, number]).filter(([de, ate]) => de < 900 && ate > de);
};
const comTitulo = (t: number, cue: Cue) => t >= fimP2(cue) - 0.1 || janelas(cue).some(([de, ate]) => t >= de - 0.08 && t < ate + 0.08);

// ---------- fluxo (0 parado, 1 cheio): quanta água quente sobe pelo tubinho ----------
function fase(t: number, cue: Cue) {
  return t < cue("erro_revela") - 0.1 ? 1 : t < fimP2(cue) - 0.05 ? 2 : 3;
}
function fluxo(t: number, cue: Cue) {
  const f = fase(t, cue);
  if (f === 1) {
    if (t < cue("passo_1") - 0.1) return 1; // gancho: já funcionando
    return ramp(t, cue("bolhas_sobem") - 0.4, 0.7);
  }
  if (f === 2) return mix(1, 0.32, ramp(t, cue("tubo_entope"), 1.6)); // entupido: as bolhas sobem devagar
  return 0.55 + 0.45 * ramp(t, cue("tubo_limpo"), 1.2);
}
// fase das bolhas no tubinho (integrada quadro a quadro)
function integra(t: number, cue: Cue) {
  let u = 0;
  const dt = 1 / 30;
  for (let x = 0; x < t; x += dt) u += fluxo(x, cue) * 0.32 * dt;
  return u;
}

// ---------- estado no instante t ----------
export function estado(t: number, cue: Cue) {
  const g = t < cue("passo_1") - 0.1; // gancho e promessa: tudo funcionando
  const f = fase(t, cue);
  const v = fluxo(t, cue);
  const u = integra(t, cue);
  // passo a passo (fase 1 depois do gancho)
  const abre = g ? 1 : f === 1 ? ramp(t, cue("valvula_abre"), 0.4) * (1 - ramp(t, cue("valvula_fecha"), 0.3)) : 0.3;
  const enche = g || f > 1 ? 1 : ramp(t, cue("agua_entra") - 0.2, 1.6);
  const quente = g ? 1 : f === 1 ? ramp(t, cue("resistencia_acende"), 0.6) : f === 2 ? mix(1, 0.45, ramp(t, cue("resistencia_coberta"), 1.2)) : 0.9;
  const ferve = g ? 1 : f === 1 ? ramp(t, cue("agua_ferve"), 0.6) : f === 2 ? mix(1, 0.45, ramp(t, cue("tubo_entope"), 1.2)) : 0.8;
  const chuva = g ? 1 : f === 1 ? ramp(t, cue("chuveiro_molha") - 0.3, 0.5) : v;
  const pinga = g ? 1 : f === 1 ? ramp(t, cue("cafe_pinga") - 0.2, 0.5) : v;
  // pó molhado (escurece)
  const molhado = g ? 1 : f === 1 ? ramp(t, cue("chuveiro_molha"), 1.4) : 1;
  // calcário (0 limpo, 1 crosta grossa)
  const crosta = f === 2 ? mix(0.45, 1, ramp(t, cue("tubo_entope"), 1.4)) * (0.6 + 0.4 * ramp(t, cue("erro_revela"), 0.6)) : f === 3 ? 1 - ramp(t, cue("vinagre_limpa"), 2.4) : 0;
  const cobre = f === 2 ? ramp(t, cue("resistencia_coberta") - 0.1, 0.8) : f === 3 ? 1 - ramp(t, cue("vinagre_limpa"), 2.4) : 0;
  // cor do café: 1 forte, 0 ralo
  const forca = f === 2 ? 1 - 0.8 * ramp(t, cue("cafe_ralo") - 0.1, 1.2) : f === 3 ? 0.2 + 0.8 * ramp(t, cue("tubo_limpo") + 0.6, 2.0) : 1;
  const vinagre = f === 3 ? ramp(t, cue("vinagre_limpa") - 0.3, 0.6) * (1 - ramp(t, cue("tubo_limpo") + 0.2, 0.8)) : 0;
  // nível da jarra e do tanque
  const nivelJarra = g ? 1.35 : f === 1 ? 1.35 + 0.35 * ramp(t, cue("cafe_pinga"), 3.5) : f === 2 ? 1.25 + 0.25 * ramp(t, cue("erro_revela"), 6) : 1.05 + 0.3 * ramp(t, cue("vinagre_limpa"), 4);
  const nivelTanque = g ? 2.35 : f === 1 ? 2.85 - 0.25 * ramp(t, cue("valvula_abre"), 2.5) - 0.3 * ramp(t, cue("bolhas_sobem"), 6) : f === 2 ? 2.4 - 0.3 * ramp(t, cue("erro_revela"), 6) : 2.7 - 0.4 * ramp(t, cue("vinagre_limpa"), 4.5);
  // destaques
  const bCorte = pulso(t, cue("corte") - 0.1, 0.25, 1.4, 0.5);
  const bHook = pulso(t, cue("hook_cafeteira") - 0.1, 0.2, 1.4, 0.5);
  const bProm = pulso(t, cue("erro_promessa") - 0.1, 0.25, 1.6, 0.5);
  const bTanque = g ? 0 : pulso(t, cue("passo_1") - 0.1, 0.2, 1.6, 0.5);
  const bValv = g ? 0 : Math.max(pulso(t, cue("valvula_abre") - 0.1, 0.2, 1.2, 0.4), pulso(t, cue("valvula_fecha") - 0.05, 0.15, 1.2, 0.5));
  const anelValv = g ? 0 : pulso(t, cue("valvula_fecha") - 0.05, 0.12, 0.8, 0.5);
  const bEntra = g ? 0 : pulso(t, cue("agua_entra") - 0.1, 0.25, 1.6, 0.5);
  const bRes = g ? 0 : Math.max(pulso(t, cue("passo_2") - 0.1, 0.2, 1.0, 0.4), pulso(t, cue("resistencia_acende") - 0.1, 0.2, 1.4, 0.5));
  const bBolhas = Math.max(bHook, g ? 0 : pulso(t, cue("bolhas_sobem") - 0.1, 0.25, 2.4, 0.6));
  const bChuv = g ? 0 : Math.max(pulso(t, cue("passo_3") - 0.1, 0.2, 1.0, 0.4), pulso(t, cue("chuveiro_molha") - 0.1, 0.2, 1.4, 0.5));
  const bPinga = g ? 0 : pulso(t, cue("cafe_pinga") - 0.1, 0.25, 1.4, 0.5);
  const bErro = f === 2 ? Math.max(pulso(t, cue("erro_revela") - 0.1, 0.2, 1.4, 0.5), pulso(t, cue("tubo_entope") - 0.1, 0.2, 2.0, 0.5)) : 0;
  const bCobre = f === 2 ? pulso(t, cue("resistencia_coberta") - 0.1, 0.2, 2.2, 0.5) : 0;
  const bRalo = f === 2 ? ramp(t, cue("cafe_ralo") - 0.05, 0.4) : 0;
  const bVin = f === 3 ? pulso(t, cue("vinagre_limpa") - 0.1, 0.25, 2.0, 0.5) : 0;
  const bLimpo = f === 3 ? pulso(t, cue("tubo_limpo") - 0.1, 0.25, 2.4, 0.6) : 0;
  return { g, f, v, u, abre, enche, quente, ferve, chuva, pinga, molhado, crosta, cobre, forca, vinagre, nivelJarra, nivelTanque,
    bCorte, bHook, bProm, bTanque, bValv, anelValv, bEntra, bRes, bBolhas, bChuv, bPinga, bErro, bCobre, bRalo, bVin, bLimpo };
}

// ---------- câmera ----------
type Cam = { az: number; el: number; dist: number; tx: number; ty: number; tz: number };
type Shot = { at: number; a: Cam; b: Cam; dur?: number };
const C = (az: number, el: number, dist: number, tx: number, ty: number, tz: number): Cam => ({ az, el: el + 0.16, dist: dist * 2.0, tx: tx * S, ty: ty * S, tz: tz * S });

function shots(cue: Cue): Shot[] {
  const fp = fimP2(cue);
  const list: Shot[] = [
    // gancho: já em corte, as bolhas subindo e o café pingando
    { at: 0, a: C(0.28, 0.12, 4.4, 0, 1.9, 0), b: C(0.16, 0.12, 4.1, 0, 1.9, 0) },
    { at: cue("corte") - 0.08, a: C(-0.3, 0.16, 4.8, 0, 1.8, 0), b: C(-0.2, 0.15, 4.5, 0, 1.8, 0) },
    { at: cue("erro_promessa") - 0.08, a: C(0.35, 0.18, 4.6, 0, 1.6, 0), b: C(0.25, 0.17, 4.3, 0, 1.6, 0) },
    // o tanque e a válvula
    { at: cue("passo_1") - 0.08, a: C(0.45, 0.14, 4.4, 0.6, 1.7, 0), b: C(0.35, 0.13, 4.1, 0.6, 1.7, 0) },
    { at: cue("valvula_abre") - 0.08, a: C(0.4, 0.08, 4.0, 0.7, 1.0, 0), b: C(0.3, 0.08, 3.8, 0.7, 1.0, 0) },
    { at: cue("agua_entra") - 0.08, a: C(-0.3, 0.1, 4.4, 0.1, 1.0, 0), b: C(-0.22, 0.1, 4.1, 0.1, 1.0, 0) },
    { at: cue("valvula_fecha") - 0.08, a: C(0.35, 0.06, 4.0, 0.7, 0.9, 0), b: C(0.27, 0.06, 3.8, 0.7, 0.9, 0) },
    // a resistência e a fervura
    { at: cue("passo_2") - 0.08, a: C(-0.35, 0.08, 4.2, -0.1, 0.9, 0), b: C(-0.27, 0.08, 3.9, -0.1, 0.9, 0) },
    { at: cue("resistencia_acende") - 0.08, a: C(0.3, 0.06, 4.0, -0.2, 0.9, 0), b: C(0.22, 0.06, 3.8, -0.2, 0.9, 0) },
    { at: cue("agua_ferve") - 0.08, a: C(-0.25, 0.08, 4.0, -0.4, 0.9, 0), b: C(-0.18, 0.08, 3.8, -0.4, 0.9, 0) },
    // as bolhas sobem
    { at: cue("bolhas_sobem") - 0.08, a: C(-0.45, 0.12, 4.6, -0.6, 1.8, 0), b: C(-0.32, 0.14, 4.3, -0.6, 1.9, 0) },
    // o chuveirinho e o café pingando
    { at: cue("passo_3") - 0.08, a: C(0.35, 0.2, 4.6, -0.3, 2.2, 0), b: C(0.25, 0.19, 4.3, -0.3, 2.2, 0) },
    { at: cue("chuveiro_molha") - 0.08, a: C(-0.3, 0.22, 4.4, -0.3, 2.3, 0), b: C(-0.22, 0.21, 4.1, -0.3, 2.3, 0) },
    { at: cue("cafe_pinga") - 0.08, a: C(0.3, 0.12, 4.6, -0.3, 1.6, 0), b: C(0.2, 0.12, 4.3, -0.3, 1.6, 0) },
    // o erro
    { at: cue("erro_revela") - 0.08, a: C(-0.35, 0.12, 4.8, 0, 1.4, 0), b: C(-0.25, 0.11, 4.5, 0, 1.4, 0) },
    { at: cue("tubo_entope") - 0.08, a: C(0.3, 0.06, 4.2, -0.2, 0.9, 0), b: C(0.22, 0.06, 3.9, -0.2, 0.9, 0) },
    { at: cue("resistencia_coberta") - 0.08, a: C(-0.3, 0.06, 4.2, -0.3, 0.9, 0), b: C(-0.22, 0.06, 3.9, -0.3, 0.9, 0) },
    { at: cue("cafe_ralo") - 0.08, a: C(0.35, 0.12, 4.6, -0.3, 1.5, 0), b: C(0.25, 0.12, 4.3, -0.3, 1.5, 0) },
    // fim (cartelas em cima): a cafeteira no meio-baixo, o vinagre limpando o tubo
    { at: fp - 0.05, a: C(0.35, 0.16, 6.0, 0, 1.6, 0), b: C(0.25, 0.15, 5.6, 0, 1.6, 0) },
    { at: cue("end") - 0.05, a: C(0.5, 0.18, 6.4, 0, 1.6, 0), b: C(0.0, 0.18, 6.4, 0, 1.6, 0), dur: 5 },
  ];
  // com título: alvo mais alto e mais longe (a cafeteira ocupa do meio da tela para baixo)
  const alto = (c: Cam): Cam => ({ ...c, el: Math.min(c.el, 0.24), ty: Math.max(c.ty + 0.2, 1.4), dist: 6.4 });
  return list.filter((s) => s.at < 900).map((s) => ({ ...s, a: alto(s.a), b: alto(s.b) })).sort((x, y) => x.at - y.at);
}

// closes: valem quando não há título na tela
function perto(cue: Cue): Shot[] {
  const list: Shot[] = [
    { at: 0, a: C(0.25, 0.14, 3.8, 0, 1.9, 0), b: C(0.15, 0.13, 3.5, 0, 1.9, 0) },
    { at: cue("corte") - 0.08, a: C(-0.3, 0.16, 4.0, 0, 1.8, 0), b: C(-0.22, 0.15, 3.7, 0, 1.8, 0) },
    // a base, onde mora o erro
    { at: cue("erro_promessa") + 0.6, a: C(0.3, 0.06, 2.8, -0.1, 0.4, 0), b: C(0.22, 0.06, 2.6, -0.1, 0.4, 0) },
    // a válvula
    { at: cue("passo_1") + 1.0, a: C(0.35, 0.06, 2.4, 1.0, 0.6, 0), b: C(0.27, 0.06, 2.2, 1.0, 0.6, 0) },
    // o tubo enchendo
    { at: cue("agua_entra") + 1.0, a: C(-0.3, 0.05, 2.6, 0.2, 0.35, 0), b: C(-0.22, 0.05, 2.4, 0.2, 0.35, 0) },
    // resistência e fervura
    { at: cue("passo_2") + 1.0, a: C(0.3, 0.05, 2.4, -0.4, 0.3, 0), b: C(0.22, 0.05, 2.2, -0.4, 0.3, 0) },
    // o tubinho com as bolhas
    { at: cue("bolhas_sobem") + 1.0, a: C(-0.5, 0.1, 3.0, -1.2, 1.8, 0), b: C(-0.4, 0.14, 2.8, -1.2, 2.2, 0) },
    // o chuveirinho molhando o pó
    { at: cue("passo_3") + 1.0, a: C(0.3, 0.2, 2.6, -0.35, 2.8, 0), b: C(0.22, 0.19, 2.4, -0.35, 2.8, 0) },
    // o café na jarra
    { at: cue("cafe_pinga") + 0.6, a: C(-0.3, 0.12, 3.0, -0.35, 1.6, 0), b: C(-0.22, 0.12, 2.8, -0.35, 1.6, 0) },
    // o tubo entupido
    { at: cue("erro_revela") + 1.0, a: C(0.3, 0.05, 2.6, -0.1, 0.32, 0), b: C(0.22, 0.05, 2.4, -0.1, 0.32, 0) },
    // a resistência coberta
    { at: cue("resistencia_coberta") + 1.0, a: C(-0.3, 0.05, 2.4, -0.5, 0.25, 0), b: C(-0.22, 0.05, 2.2, -0.5, 0.25, 0) },
    // o café ralo
    { at: cue("cafe_ralo") + 0.5, a: C(0.3, 0.12, 3.0, -0.35, 1.4, 0), b: C(0.22, 0.12, 2.8, -0.35, 1.4, 0) },
  ];
  const longe = (c: Cam): Cam => ({ ...c, dist: c.dist * 1.1 });
  return list.filter((s) => s.at < 900).map((s, i) => (i <= 1 ? s : { ...s, a: longe(s.a), b: longe(s.b) })).sort((x, y) => x.at - y.at);
}

export const impactos = (cue: Cue) => [cue("corte"), cue("hook_cafeteira"), cue("valvula_fecha"), cue("agua_ferve"), cue("bolhas_sobem"), cue("erro_revela"), cue("tubo_entope"), cue("cafe_ralo"), cue("tubo_limpo")];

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
  // madeira: veios compridos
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
function crostaTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const r = rng(77);
  g.fillStyle = "#ece6da";
  g.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 900; k++) {
    const tom = 190 + Math.floor(r() * 60);
    g.fillStyle = `rgba(${tom},${tom - 6},${tom - 18},${0.4 + r() * 0.5})`;
    g.beginPath();
    g.arc(r() * 256, r() * 256, 1 + r() * 4, 0, Math.PI * 2);
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// perfil da jarra de vidro (parede de dentro)
const R_JARRA = 0.62;
const rJarra = (y: number) => {
  const k = clamp01((y - Y_JARRA_B) / (2.05 - Y_JARRA_B));
  return R_JARRA * (1 - 0.18 * Math.pow(k, 2.2));
};
const perfilJarra = (esp: number): THREE.Vector2[] => {
  const pts: THREE.Vector2[] = [new THREE.Vector2(0.001, Y_JARRA_B - 0.05 - esp)];
  pts.push(new THREE.Vector2(R_JARRA - 0.08 + esp, Y_JARRA_B - 0.05 - esp), new THREE.Vector2(R_JARRA + esp, Y_JARRA_B + 0.04));
  for (let i = 1; i <= 10; i++) {
    const y = mix(Y_JARRA_B + 0.04, 2.05, i / 10);
    pts.push(new THREE.Vector2(rJarra(y) + esp, y));
  }
  pts.push(new THREE.Vector2(rJarra(2.05) + esp + 0.08, 2.12));
  return pts;
};
// porta-filtro (cone)
const rFiltro = (y: number) => mix(0.14, 0.58, clamp01((y - Y_FILTRO_B) / (Y_FILTRO_T - Y_FILTRO_B)));

// caminho do tubinho que sobe: da ponta esquerda do tubo de alumínio, sobe pela coluna, vai pela tampa até o chuveirinho
const P0 = new THREE.Vector3(X_SOBE, Y_TUBO, 0);
const P1 = new THREE.Vector3(X_SOBE, Y_TOPO, 0);
const P2 = new THREE.Vector3(X_JARRA, Y_TOPO, 0);
const P3 = new THREE.Vector3(X_JARRA, Y_CHUV + 0.06, 0);
const L1 = Y_TOPO - Y_TUBO;
const L2 = X_JARRA - X_SOBE;
const L3 = Y_TOPO - Y_CHUV - 0.06;
const LT = L1 + L2 + L3;
function noTubinho(s: number): THREE.Vector3 {
  const d = clamp01(s) * LT;
  if (d < L1) return P0.clone().lerp(P1, d / L1);
  if (d < L1 + L2) return P1.clone().lerp(P2, (d - L1) / L2);
  return P2.clone().lerp(P3, (d - L1 - L2) / L3);
}

const OURO = new THREE.Color("#F1C46B");
const VERM = new THREE.Color("#E8573F");
const LARANJA = new THREE.Color("#ff8a3a");
const CAFE = new THREE.Color("#3a1d0e");
const RALO = new THREE.Color("#b8834a");
const AGUA = new THREE.Color("#9fd2f2");
const VINAGRE = new THREE.Color("#f3e3a6");

const moldura = (pts: number[][], k: number) =>
  pts.map(([x, y, w, h], i) => (
    <mesh key={`m${i}`} position={[x, y, 0.004]}>
      <planeGeometry args={[w, h]} />
      <meshStandardMaterial color="#4a4e55" roughness={0.6} side={THREE.DoubleSide} emissive={OURO} emissiveIntensity={0.5 * k} />
    </mesh>
  ));

// ---------- cena ----------
export const Cafeteira3D: React.FC<{ cues: Record<string, number>; modo?: string }> = ({ cues }) => {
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
    const cr = crostaTexture();
    cr.repeat.set(4, 1);
    return { m, cr };
  }, []);

  const geo = useMemo(() => {
    const dentro = perfilJarra(0);
    const tubinho = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([P0, new THREE.Vector3(X_SOBE, Y_TUBO + 0.2, 0), new THREE.Vector3(X_SOBE, Y_TOPO - 0.12, 0), new THREE.Vector3(X_SOBE + 0.1, Y_TOPO, 0),
        P2.clone().add(new THREE.Vector3(-0.1, 0, 0)), new THREE.Vector3(X_JARRA, Y_TOPO - 0.08, 0), P3], false, "catmullrom", 0.06),
      120, 0.075, 12, false);
    const filtroPts: THREE.Vector2[] = [];
    for (let i = 0; i <= 8; i++) {
      const y = mix(Y_FILTRO_B, Y_FILTRO_T, i / 8);
      filtroPts.push(new THREE.Vector2(rFiltro(y), y));
    }
    const poPts: THREE.Vector2[] = [new THREE.Vector2(0.001, Y_FILTRO_B + 0.05)];
    for (let i = 0; i <= 6; i++) {
      const y = mix(Y_FILTRO_B + 0.05, Y_FILTRO_B + 0.42, i / 6);
      poPts.push(new THREE.Vector2(rFiltro(y) - 0.03, y));
    }
    poPts.push(new THREE.Vector2(0.001, Y_FILTRO_B + 0.38));
    // face da seção do pó (o cone cortado)
    const poS = new THREE.Shape();
    poS.moveTo(-(rFiltro(Y_FILTRO_B + 0.05) - 0.03), Y_FILTRO_B + 0.05);
    poS.lineTo(rFiltro(Y_FILTRO_B + 0.05) - 0.03, Y_FILTRO_B + 0.05);
    poS.lineTo(rFiltro(Y_FILTRO_B + 0.42) - 0.03, Y_FILTRO_B + 0.42);
    poS.quadraticCurveTo(0, Y_FILTRO_B + 0.34, -(rFiltro(Y_FILTRO_B + 0.42) - 0.03), Y_FILTRO_B + 0.42);
    // faixas da seção da jarra e do filtro
    const faixa = (lado: number) => {
      const s = new THREE.Shape();
      const a = dentro.slice(1);
      s.moveTo(lado * a[0].x, a[0].y);
      for (const p of a) s.lineTo(lado * p.x, p.y);
      for (let i = a.length - 1; i >= 0; i--) s.lineTo(lado * (a[i].x + 0.06), a[i].y);
      return new THREE.ShapeGeometry(s, 6);
    };
    const faixaFiltro = (lado: number) => {
      const sh = new THREE.Shape();
      sh.moveTo(lado * rFiltro(Y_FILTRO_B), Y_FILTRO_B);
      sh.lineTo(lado * rFiltro(Y_FILTRO_T), Y_FILTRO_T);
      sh.lineTo(lado * (rFiltro(Y_FILTRO_T) + 0.05), Y_FILTRO_T);
      sh.lineTo(lado * (rFiltro(Y_FILTRO_B) + 0.05), Y_FILTRO_B);
      return new THREE.ShapeGeometry(sh);
    };
    return {
      jarra: new THREE.LatheGeometry(perfilJarra(0.06), 64),
      secJarra: [faixa(-1), faixa(1)],
      secFiltro: [faixaFiltro(-1), faixaFiltro(1)],
      tubinho,
      filtro: new THREE.LatheGeometry(filtroPts, 48),
      po: new THREE.LatheGeometry(poPts, 48),
      poSec: new THREE.ShapeGeometry(poS, 6),
    };
  }, []);

  // partículas
  const gotasDesce = useMemo(() => {
    const r = rng(11);
    return Array.from({ length: 10 }, () => ({ ph: r(), dx: (r() - 0.5) * 0.06 }));
  }, []);
  const bolhasTubo = useMemo(() => {
    const r = rng(23);
    return Array.from({ length: 24 }, () => ({ x: mix(-1.25, 0.95, r()), ph: r(), s: 0.02 + r() * 0.03, z: -r() * 0.06 }));
  }, []);
  const gotasChuva = useMemo(() => {
    const r = rng(37);
    return Array.from({ length: 18 }, () => ({ x: (r() - 0.5) * 0.46, ph: r(), z: -r() * 0.25 }));
  }, []);
  const vapor = useMemo(() => {
    const r = rng(53);
    return Array.from({ length: 14 }, () => ({ x: (r() - 0.5) * 0.7, ph: r(), z: -r() * 0.4 }));
  }, []);
  const graos = useMemo(() => {
    const r = rng(5);
    return Array.from({ length: 9 }, () => ({ x: r() * 0.7, z: r() * 0.5, ry: r() * 3 }));
  }, []);
  const poeiraAr = useMemo(() => {
    const r = rng(9);
    return Array.from({ length: 36 }, () => ({ p: [r() * 8 - 4, r() * 4, r() * 4 - 2.4], v: [(r() - 0.5) * 0.04, 0.015 + r() * 0.03, (r() - 0.5) * 0.03], s: 0.006 + r() * 0.01, ph: r() * 6 }));
  }, []);

  const { cam, livre } = camera(t, cue);
  const altos: THREE.Vector3[] = [W(-1.72, 3.78, 0), W(1.8, 3.78, 0), W(X_JARRA, 3.78, 0), W(-1.72, 3.78, -1.0), W(1.8, 3.78, -1.0)];
  const foco = [W(0, 0.0, 0)];

  // cores do momento
  const corAguaTubo = AGUA.clone().lerp(LARANJA, 0.85 * e.ferve).lerp(VINAGRE, e.vinagre);
  const corCafe = RALO.clone().lerp(CAFE, e.forca);
  const corTanque = AGUA.clone().lerp(VINAGRE, e.vinagre);
  const resCor = e.cobre > 0.5 ? new THREE.Color("#c9a27a") : LARANJA;
  const resBrilho = (0.25 + 1.3 * e.quente) * (1 - 0.75 * e.cobre) + 0.6 * e.bRes;
  // tubo de alumínio (enche da válvula para a esquerda)
  const XD = X_VAL;
  const XE = X_SOBE;
  const cheioAte = mix(XD, XE, e.enche);
  const lumen = R_TUBO - 0.025 - 0.05 * e.crosta; // o calcário estreita o tubo
  const anelErro = Math.max(e.bProm, e.bErro);
  const anelK = (t * 0.8) % 1;
  const nivelT = e.nivelTanque;
  const xm = (TANQUE.x0 + TANQUE.x1) / 2;
  const RES_X0 = XE + 0.1;
  const RES_X1 = 0.75;
  const corGota = e.vinagre > 0.3 ? "#fff1b8" : e.f === 2 ? "#ffd2a0" : "#ffb070";

  return (
    <>
      <CameraRig cam={cam} baixo={300} altos={altos} foco={foco} ativo={livre} />
      <color attach="background" args={["#1b1714"]} />
      <hemisphereLight args={["#f4efe6", "#2a2622", 0.85]} />
      <directionalLight position={[5, 9, 8]} intensity={1.2} color="#fff1dc" />
      <directionalLight position={[-7, 5, 6]} intensity={0.55} color="#c9d6e6" />
      <directionalLight position={[4, 3, -6]} intensity={0.45} color="#dfe6ee" />
      <pointLight position={[-0.3 * S, 0.3 * S, 0.9]} intensity={0.4 + 1.2 * e.quente * (1 - 0.6 * e.cobre)} distance={2.4} decay={2} color={e.cobre > 0.5 ? "#e0b48a" : "#ff8a4a"} />
      <pointLight position={[X_JARRA * S, 2.6 * S, 1.4]} intensity={0.9} distance={3.5} decay={2} color="#fff1dc" />
      <pointLight position={[1.1 * S, 1.6 * S, 1.2]} intensity={0.5 + 0.9 * e.bTanque} distance={2.6} decay={2} color="#cfe8ff" />

      {/* bancada de madeira */}
      <mesh position={[0, -0.002, -0.5]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[12, 8]} />
        <meshStandardMaterial map={tex.m} roughness={0.7} />
      </mesh>
      {/* xícara e grãos de café ao fundo, para dar escala */}
      <group position={[1.85, 0, -1.1]}>
        <mesh position={[0, 0.16, 0]}>
          <cylinderGeometry args={[0.2, 0.15, 0.32, 28]} />
          <meshStandardMaterial color="#f1ece4" roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.31, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.18, 28]} />
          <meshStandardMaterial color="#3a1d0e" roughness={0.3} />
        </mesh>
        <mesh position={[0.24, 0.17, 0]}>
          <torusGeometry args={[0.08, 0.02, 8, 20]} />
          <meshStandardMaterial color="#f1ece4" roughness={0.35} />
        </mesh>
      </group>
      {graos.map((g, i) => (
        <mesh key={`gr${i}`} position={[-2.0 + g.x, 0.03, -1.0 + g.z]} rotation={[Math.PI / 2, 0, g.ry]} scale={[1, 0.7, 0.5]}>
          <sphereGeometry args={[0.05, 10, 8]} />
          <meshStandardMaterial color="#4a2a16" roughness={0.5} />
        </mesh>
      ))}

      <group scale={S}>
        {/* ===== base (plástico preto, em corte) ===== */}
        <mesh position={[0.0, H_BASE / 2, -0.5]}>
          <boxGeometry args={[3.5, H_BASE, 1.0]} />
          <meshStandardMaterial color="#25272b" roughness={0.45} clippingPlanes={clip} side={THREE.DoubleSide} />
        </mesh>
        {moldura([[0, H_BASE - 0.03, 3.5, 0.06], [0, 0.03, 3.5, 0.06], [1.72, H_BASE / 2, 0.06, H_BASE]], e.bCorte)}
        {/* fundo escuro de dentro da base */}
        <mesh position={[0, H_BASE / 2, -0.62]}>
          <planeGeometry args={[3.4, H_BASE - 0.08]} />
          <meshStandardMaterial color="#141517" roughness={0.9} />
        </mesh>

        {/* placa que aquece a jarra */}
        <mesh position={[X_JARRA, H_BASE + 0.025, 0]}>
          <cylinderGeometry args={[0.72, 0.72, 0.05, 48]} />
          <meshStandardMaterial color="#5b5f66" roughness={0.3} metalness={0.7} clippingPlanes={clip} side={THREE.DoubleSide}
            emissive={LARANJA} emissiveIntensity={0.12 * e.quente * (1 - 0.6 * e.cobre)} />
        </mesh>

        {/* ===== tubo de alumínio (em corte: a água aparece por dentro) ===== */}
        <mesh position={[(XD + XE) / 2, Y_TUBO, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[R_TUBO, R_TUBO, XD - XE, 28, 1, true]} />
          <meshStandardMaterial color="#c6ccd3" roughness={0.25} metalness={0.85} clippingPlanes={clip} side={THREE.DoubleSide}
            emissive={OURO} emissiveIntensity={0.35 * e.bCorte + 0.5 * e.bLimpo + 0.3 * e.bEntra} />
        </mesh>
        {[1, -1].map((s) => (
          <mesh key={`bt${s}`} position={[(XD + XE) / 2, Y_TUBO + s * (R_TUBO - 0.012), 0.004]}>
            <planeGeometry args={[XD - XE, 0.025]} />
            <meshBasicMaterial color={e.bLimpo > 0.2 ? "#F1C46B" : "#dfe4ea"} />
          </mesh>
        ))}
        {/* água dentro do tubo */}
        {e.enche > 0.01 && (
          <>
            <mesh position={[(XD + cheioAte) / 2, Y_TUBO, -0.004]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[lumen, lumen, Math.max(0.01, XD - cheioAte), 24, 1, true]} />
              <meshStandardMaterial color={corAguaTubo} roughness={0.2} transparent opacity={0.9} clippingPlanes={clip} side={THREE.DoubleSide}
                emissive={corAguaTubo} emissiveIntensity={0.25 + 0.4 * e.bEntra + 0.3 * e.ferve} />
            </mesh>
            <mesh position={[(XD + cheioAte) / 2, Y_TUBO, 0.006]}>
              <planeGeometry args={[Math.max(0.01, XD - cheioAte), lumen * 2]} />
              <meshStandardMaterial color={corAguaTubo} transparent opacity={0.6} depthWrite={false} side={THREE.DoubleSide}
                emissive={corAguaTubo} emissiveIntensity={0.3 + 0.5 * e.bEntra + 0.3 * e.ferve} />
            </mesh>
          </>
        )}
        {/* calcário: crosta branca por dentro do tubo (o erro) */}
        {e.crosta > 0.02 &&
          [1, -1].map((s) => (
            <mesh key={`cr${s}`} position={[(XD + XE) / 2, Y_TUBO + s * (R_TUBO - 0.025 - 0.025 * e.crosta), 0.008]}>
              <planeGeometry args={[XD - XE - 0.1, 0.05 * e.crosta + 0.01]} />
              <meshStandardMaterial map={tex.cr} color="#f2ede2" roughness={0.9} transparent opacity={Math.min(1, e.crosta * 1.4)}
                emissive={e.bErro > 0.2 ? VERM : OURO} emissiveIntensity={0.35 * e.bErro + 0.25 * e.bVin} />
            </mesh>
          ))}
        {/* bolhinhas da fervura dentro do tubo */}
        {e.ferve > 0.05 &&
          bolhasTubo.map((b, i) => {
            const k = (t * (0.9 + b.s * 10) + b.ph) % 1;
            if (b.x < cheioAte) return null;
            const y = Y_TUBO - lumen * 0.7 + k * lumen * 1.4;
            return (
              <mesh key={`bf${i}`} position={[b.x + Math.sin(k * 6 + i) * 0.02, y, b.z]} scale={(0.6 + 0.8 * k) * e.ferve}>
                <sphereGeometry args={[b.s, 8, 6]} />
                <meshBasicMaterial color="#fff3e0" transparent opacity={0.85 * (1 - k * 0.5)} depthWrite={false} />
              </mesh>
            );
          })}

        {/* resistência (em brasa), colada embaixo do tubo */}
        <mesh position={[(RES_X0 + RES_X1) / 2, Y_RES, -0.02]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.055, 0.055, RES_X1 - RES_X0, 16]} />
          <meshStandardMaterial color="#6a4b3a" roughness={0.4} metalness={0.6} emissive={resCor} emissiveIntensity={resBrilho} />
        </mesh>
        {Array.from({ length: 16 }, (_, i) => (
          <mesh key={`es${i}`} position={[RES_X0 + 0.07 + i * ((RES_X1 - RES_X0 - 0.14) / 15), Y_RES, -0.02]} rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[0.062, 0.012, 6, 16]} />
            <meshStandardMaterial color="#8a5a3a" metalness={0.6} roughness={0.4} emissive={resCor} emissiveIntensity={resBrilho * 1.1} />
          </mesh>
        ))}
        {/* calcário cobrindo a resistência */}
        {e.cobre > 0.02 && (
          <mesh position={[(RES_X0 + RES_X1) / 2, Y_RES, -0.02]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.07 + 0.035 * e.cobre, 0.07 + 0.035 * e.cobre, RES_X1 - RES_X0 + 0.04, 20]} />
            <meshStandardMaterial map={tex.cr} color="#efe8da" roughness={0.95} transparent opacity={Math.min(1, e.cobre * 1.3)}
              emissive={e.bCobre > 0.2 ? VERM : OURO} emissiveIntensity={0.3 * e.bCobre + 0.2 * e.bVin} />
          </mesh>
        )}
        {/* fios da resistência */}
        {[RES_X1 + 0.08, RES_X1 + 0.16].map((x, i) => (
          <mesh key={`fi${i}`} position={[x, Y_RES + 0.05, -0.2]}>
            <boxGeometry args={[0.03, 0.18, 0.03]} />
            <meshStandardMaterial color={i ? "#2d5fb0" : "#b8352a"} roughness={0.6} />
          </mesh>
        ))}
        {/* anel vermelho do erro (alfinete / revelação) em volta do tubo e da resistência */}
        {anelErro > 0.03 && (
          <mesh position={[-0.25, (Y_TUBO + Y_RES) / 2, 0.03]} scale={[3.6 * (0.9 + 0.2 * anelK), 0.9 + 0.2 * anelK, 1]}>
            <torusGeometry args={[0.3, 0.012, 8, 64]} />
            <meshBasicMaterial color="#E8573F" transparent opacity={0.9 * anelErro * (1 - anelK * 0.6)} depthWrite={false} />
          </mesh>
        )}

        {/* ===== tanque de água fria (direita) ===== */}
        <mesh position={[xm, (TANQUE.y0 + TANQUE.y1) / 2, -0.35]}>
          <boxGeometry args={[TANQUE.x1 - TANQUE.x0, TANQUE.y1 - TANQUE.y0, 0.9]} />
          <meshStandardMaterial color="#dfe9ee" roughness={0.08} transparent opacity={0.2} clippingPlanes={clip} side={THREE.DoubleSide} depthWrite={false}
            emissive={OURO} emissiveIntensity={0.35 * e.bTanque} />
        </mesh>
        {[TANQUE.x0, TANQUE.x1].map((x, i) => (
          <mesh key={`tq${i}`} position={[x, (TANQUE.y0 + TANQUE.y1) / 2, 0.004]}>
            <planeGeometry args={[0.05, TANQUE.y1 - TANQUE.y0]} />
            <meshStandardMaterial color="#e8f2f6" transparent opacity={0.8} emissive={OURO} emissiveIntensity={0.4 * e.bCorte + 0.9 * e.bTanque} side={THREE.DoubleSide} />
          </mesh>
        ))}
        {/* régua de nível pintada no tanque */}
        {Array.from({ length: 6 }, (_, i) => (
          <mesh key={`rg${i}`} position={[TANQUE.x1 - 0.1, TANQUE.y0 + 0.4 + i * 0.4, 0.006]}>
            <planeGeometry args={[i % 2 ? 0.08 : 0.14, 0.015]} />
            <meshBasicMaterial color="#cfd8de" transparent opacity={0.7} />
          </mesh>
        ))}
        {/* água do tanque */}
        <mesh position={[xm, (TANQUE.y0 + 0.03 + nivelT) / 2, -0.35]}>
          <boxGeometry args={[TANQUE.x1 - TANQUE.x0 - 0.06, nivelT - TANQUE.y0 - 0.03, 0.84]} />
          <meshStandardMaterial color={corTanque} roughness={0.2} transparent opacity={0.55} clippingPlanes={clip} side={THREE.DoubleSide} depthWrite={false}
            emissive={corTanque} emissiveIntensity={0.15 + 0.35 * e.bTanque + 0.3 * e.bVin} />
        </mesh>
        <mesh position={[xm, nivelT, 0.002]}>
          <planeGeometry args={[TANQUE.x1 - TANQUE.x0 - 0.06, 0.03]} />
          <meshBasicMaterial color={e.vinagre > 0.3 ? "#fff1b8" : "#cfeaff"} />
        </mesh>
        {/* tubo de descida do tanque até a válvula */}
        <mesh position={[X_VAL, (TANQUE.y0 + Y_TUBO) / 2, 0]}>
          <cylinderGeometry args={[0.07, 0.07, TANQUE.y0 - Y_TUBO, 16, 1, true]} />
          <meshStandardMaterial color="#e8eef2" roughness={0.3} transparent opacity={0.55} clippingPlanes={clip} side={THREE.DoubleSide} />
        </mesh>
        {e.abre > 0.05 &&
          gotasDesce.map((g, i) => {
            const k = (t * 1.3 + g.ph) % 1;
            return (
              <mesh key={`gd${i}`} position={[X_VAL + g.dx, mix(TANQUE.y0 + 0.02, Y_TUBO + 0.12, k), -0.01]}>
                <sphereGeometry args={[0.028, 8, 6]} />
                <meshBasicMaterial color={e.vinagre > 0.3 ? "#fff1b8" : "#bfe4ff"} transparent opacity={0.9 * e.abre} depthWrite={false} />
              </mesh>
            );
          })}
        {/* válvula de mão única: corpo e a tampinha que abre e fecha */}
        <mesh position={[X_VAL, Y_TUBO + 0.12, -0.02]}>
          <cylinderGeometry args={[0.15, 0.15, 0.12, 24, 1, true]} />
          <meshStandardMaterial color="#9aa1a8" roughness={0.35} metalness={0.7} clippingPlanes={clip} side={THREE.DoubleSide}
            emissive={OURO} emissiveIntensity={0.7 * e.bValv} />
        </mesh>
        <group position={[X_VAL - 0.12, Y_TUBO + 0.08, 0]} rotation={[0, 0, -1.0 * e.abre]}>
          <mesh position={[0.12, 0, -0.02]}>
            <boxGeometry args={[0.24, 0.03, 0.18]} />
            <meshStandardMaterial color="#d9534a" roughness={0.5} emissive={OURO} emissiveIntensity={0.9 * e.bValv} />
          </mesh>
        </group>
        {e.anelValv > 0.03 && (
          <mesh position={[X_VAL, Y_TUBO + 0.1, 0.03]} scale={0.6 + 0.9 * ramp(t, cue("valvula_fecha"), 0.6)}>
            <torusGeometry args={[0.2, 0.02, 8, 32]} />
            <meshBasicMaterial color="#F1C46B" transparent opacity={0.95 * e.anelValv} depthWrite={false} />
          </mesh>
        )}

        {/* ===== coluna da esquerda e tampa (plástico preto, em corte) ===== */}
        <mesh position={[-1.5, (H_BASE + 3.33) / 2, -0.5]}>
          <boxGeometry args={[0.44, 3.33 - H_BASE, 1.0]} />
          <meshStandardMaterial color="#25272b" roughness={0.45} clippingPlanes={clip} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[0.05, 3.55, -0.5]}>
          <boxGeometry args={[3.5, 0.44, 1.0]} />
          <meshStandardMaterial color="#25272b" roughness={0.45} clippingPlanes={clip} side={THREE.DoubleSide} />
        </mesh>
        {moldura([[0.05, 3.76, 3.5, 0.04], [0.05, 3.34, 3.5, 0.03], [-1.71, (H_BASE + 3.77) / 2, 0.04, 3.77 - H_BASE], [-1.29, (H_BASE + 3.34) / 2, 0.03, 3.34 - H_BASE]], e.bCorte)}
        {/* fundo escuro dentro da coluna e da tampa */}
        <mesh position={[-1.5, (H_BASE + 3.33) / 2, -0.62]}>
          <planeGeometry args={[0.4, 3.3 - H_BASE]} />
          <meshStandardMaterial color="#141517" roughness={0.9} />
        </mesh>
        <mesh position={[0.05, 3.55, -0.62]}>
          <planeGeometry args={[3.4, 0.4]} />
          <meshStandardMaterial color="#141517" roughness={0.9} />
        </mesh>
        {/* luzinha de ligado */}
        <mesh position={[-1.5, H_BASE + 0.3, 0.01]}>
          <circleGeometry args={[0.05, 16]} />
          <meshBasicMaterial color={e.quente > 0.3 ? "#ff6a3a" : "#4a2a20"} />
        </mesh>

        {/* tubinho branco que sobe (translúcido) */}
        <mesh geometry={geo.tubinho}>
          <meshStandardMaterial color="#f4f6f8" roughness={0.3} transparent opacity={0.35} clippingPlanes={clip} side={THREE.DoubleSide} depthWrite={false}
            emissive={OURO} emissiveIntensity={0.3 * e.bCorte + 0.45 * e.bBolhas} />
        </mesh>
        {/* bolhas de vapor e goles de água quente subindo pelo tubinho */}
        {e.v > 0.02 &&
          Array.from({ length: 18 }, (_, j) => {
            const s = (((e.u + j / 18) % 1) + 1) % 1;
            const p = noTubinho(s);
            const bolha = j % 2 === 0;
            const vis = e.v * (s < 0.03 ? s / 0.03 : 1);
            const corAgua = e.vinagre > 0.3 ? "#f3e3a6" : e.f === 2 ? "#e9b27a" : "#ff9a52";
            const horiz = s * LT > L1 && s * LT < L1 + L2;
            return (
              <mesh key={`bs${j}`} position={[p.x, p.y, -0.005]} rotation={[0, 0, horiz ? Math.PI / 2 : 0]} scale={bolha && e.f === 2 ? 0.7 : 1}>
                {bolha ? <sphereGeometry args={[0.052, 12, 8]} /> : <cylinderGeometry args={[0.05, 0.05, 0.13, 12]} />}
                <meshBasicMaterial color={bolha ? "#ffffff" : corAgua} transparent opacity={(bolha ? 0.9 : 0.95) * vis} depthWrite={false} />
              </mesh>
            );
          })}
        {/* setas douradas das bolhas subindo (ao lado da coluna) */}
        {e.bBolhas > 0.03 &&
          Array.from({ length: 4 }, (_, j) => {
            const s = ((((e.u * 0.7 + j / 4) % 1) + 1) % 1) * (L1 / LT);
            const p = noTubinho(s);
            return (
              <mesh key={`sa${j}`} position={[p.x + 0.2, p.y, 0.03]}>
                <coneGeometry args={[0.06, 0.18, 4]} />
                <meshBasicMaterial color="#F1C46B" transparent opacity={0.95 * e.bBolhas} depthWrite={false} />
              </mesh>
            );
          })}

        {/* chuveirinho (disco furado) */}
        <mesh position={[X_JARRA, Y_CHUV, 0]}>
          <cylinderGeometry args={[0.32, 0.32, 0.06, 32, 1, true]} />
          <meshStandardMaterial color="#c8ccd2" roughness={0.3} metalness={0.5} clippingPlanes={clip} side={THREE.DoubleSide}
            emissive={OURO} emissiveIntensity={0.8 * e.bChuv} />
        </mesh>
        <mesh position={[X_JARRA, Y_CHUV - 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <circleGeometry args={[0.32, 32]} />
          <meshStandardMaterial color="#b9bec5" roughness={0.4} metalness={0.5} clippingPlanes={clip} side={THREE.DoubleSide} emissive={OURO} emissiveIntensity={0.6 * e.bChuv} />
        </mesh>
        {e.chuva > 0.03 &&
          gotasChuva.map((g, i) => {
            const k = (t * 1.6 + g.ph) % 1;
            return (
              <mesh key={`gc${i}`} position={[X_JARRA + g.x, mix(Y_CHUV - 0.05, Y_FILTRO_B + 0.42, k), g.z]} scale={[1, 1.6, 1]}>
                <sphereGeometry args={[0.022, 8, 6]} />
                <meshBasicMaterial color={corGota} transparent opacity={0.9 * e.chuva} depthWrite={false} />
              </mesh>
            );
          })}

        {/* porta-filtro e papel */}
        <mesh geometry={geo.filtro} position={[X_JARRA, 0, 0]}>
          <meshStandardMaterial color="#f1e6cf" roughness={0.85} clippingPlanes={clip} side={THREE.DoubleSide} />
        </mesh>
        {geo.secFiltro.map((g, i) => (
          <mesh key={`fl${i}`} geometry={g} position={[X_JARRA, 0, 0.004]}>
            <meshStandardMaterial color="#e9dcc0" side={THREE.DoubleSide} emissive={OURO} emissiveIntensity={0.3 * e.bCorte} />
          </mesh>
        ))}
        {/* pó de café (escurece molhado) */}
        <group position={[X_JARRA, 0, 0]}>
          <mesh geometry={geo.po}>
            <meshStandardMaterial color={new THREE.Color("#7a4a28").lerp(new THREE.Color("#2a140a"), e.molhado)} roughness={0.95} clippingPlanes={clip} side={THREE.DoubleSide} />
          </mesh>
          <mesh geometry={geo.poSec} position={[0, 0, 0.005]}>
            <meshStandardMaterial color={new THREE.Color("#8a5630").lerp(new THREE.Color("#341a0c"), e.molhado)} roughness={0.95} side={THREE.DoubleSide}
              emissive={OURO} emissiveIntensity={0.15 * e.bChuv} />
          </mesh>
        </group>
        {/* fio de café pingando do filtro na jarra */}
        {e.pinga > 0.03 && (
          <>
            <mesh position={[X_JARRA, (Y_FILTRO_B + e.nivelJarra) / 2, -0.01]}>
              <cylinderGeometry args={[0.018, 0.012, Y_FILTRO_B - e.nivelJarra, 8]} />
              <meshStandardMaterial color={corCafe} roughness={0.2} transparent opacity={0.9 * e.pinga} emissive={OURO} emissiveIntensity={0.25 * e.bPinga} />
            </mesh>
            {Array.from({ length: 5 }, (_, i) => {
              const k = (t * 1.4 + i / 5) % 1;
              return (
                <mesh key={`pg${i}`} position={[X_JARRA, mix(Y_FILTRO_B - 0.02, e.nivelJarra + 0.02, k), 0]} scale={[1, 1.5, 1]}>
                  <sphereGeometry args={[0.03, 8, 6]} />
                  <meshStandardMaterial color={corCafe} roughness={0.2} transparent opacity={0.95 * e.pinga} />
                </mesh>
              );
            })}
          </>
        )}

        {/* jarra de vidro em corte */}
        <group position={[X_JARRA, 0, 0]}>
          <mesh geometry={geo.jarra}>
            <meshStandardMaterial color="#dfe9ee" roughness={0.08} metalness={0.1} transparent opacity={0.2} clippingPlanes={clip} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
          {geo.secJarra.map((g, i) => (
            <mesh key={`sj${i}`} geometry={g} position={[0, 0, 0.006]}>
              <meshStandardMaterial color="#e8f2f6" roughness={0.15} transparent opacity={0.7} side={THREE.DoubleSide} emissive={OURO} emissiveIntensity={0.25 * e.bCorte + 0.6 * e.bPinga} />
            </mesh>
          ))}
          {/* café na jarra (volume de trás + face do corte) */}
          <mesh position={[0, (Y_JARRA_B + e.nivelJarra) / 2, 0]}>
            <cylinderGeometry args={[rJarra(e.nivelJarra) - 0.02, R_JARRA - 0.03, e.nivelJarra - Y_JARRA_B, 40, 1, false]} />
            <meshStandardMaterial color={corCafe} roughness={0.25} transparent opacity={mix(0.75, 0.95, e.forca)} clippingPlanes={clip} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, (Y_JARRA_B + e.nivelJarra) / 2, 0.003]}>
            <planeGeometry args={[2 * (R_JARRA - 0.04), e.nivelJarra - Y_JARRA_B]} />
            <meshStandardMaterial color={corCafe} roughness={0.3} transparent opacity={mix(0.7, 0.92, e.forca)} side={THREE.DoubleSide}
              emissive={e.bRalo > 0.3 ? VERM : OURO} emissiveIntensity={0.06 + 0.25 * Math.max(e.bPinga, e.bRalo * 0.8)} />
          </mesh>
          {/* tampinha e alça da jarra */}
          <mesh position={[0, 2.16, -0.02]}>
            <cylinderGeometry args={[0.56, 0.56, 0.06, 40, 1, true]} />
            <meshStandardMaterial color="#25272b" roughness={0.5} clippingPlanes={clip} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[R_JARRA + 0.12, 1.35, -0.05]} rotation={[0, 0, -Math.PI / 2]}>
            <torusGeometry args={[0.32, 0.06, 10, 24, Math.PI]} />
            <meshStandardMaterial color="#25272b" roughness={0.5} />
          </mesh>
          {/* vapor saindo da jarra */}
          {vapor.map((v, i) => {
            const k = (t * 0.35 + v.ph) % 1;
            const forte = e.f === 2 ? 0.35 : 1;
            return (
              <mesh key={`vp${i}`} position={[v.x * (1 + k * 0.4), e.nivelJarra + 0.1 + k * 0.5, v.z]} scale={0.6 + k * 1.4}>
                <sphereGeometry args={[0.05, 8, 6]} />
                <meshBasicMaterial color="#ffffff" transparent opacity={0.16 * forte * Math.sin(k * Math.PI)} depthWrite={false} />
              </mesh>
            );
          })}
          {/* anel vermelho do café ralo */}
          {e.bRalo > 0.03 && (
            <mesh position={[0, (Y_JARRA_B + e.nivelJarra) / 2, 0.03]} scale={[0.95 + 0.2 * anelK, 0.6 * (0.95 + 0.2 * anelK), 1]}>
              <torusGeometry args={[0.72, 0.015, 8, 48]} />
              <meshBasicMaterial color="#E8573F" transparent opacity={0.85 * e.bRalo * (1 - anelK * 0.6)} depthWrite={false} />
            </mesh>
          )}
        </group>

        {/* faíscas douradas do tubo limpo */}
        {e.bLimpo > 0.03 &&
          Array.from({ length: 12 }, (_, i) => {
            const k = (t * 0.8 + i / 12) % 1;
            return (
              <mesh key={`fl2${i}`} position={[mix(XD - 0.1, XE + 0.1, (i + 0.5) / 12), Y_TUBO + 0.12 + k * 0.25, 0.03]} scale={1 - 0.5 * k}>
                <sphereGeometry args={[0.03, 6, 6]} />
                <meshBasicMaterial color="#F1C46B" transparent opacity={0.95 * e.bLimpo * (1 - k)} blending={THREE.AdditiveBlending} depthWrite={false} />
              </mesh>
            );
          })}
        {/* lascas de calcário soltando com o vinagre */}
        {e.bVin > 0.03 &&
          Array.from({ length: 14 }, (_, i) => {
            const k = (t * 0.9 + i / 14) % 1;
            return (
              <mesh key={`lc${i}`} position={[mix(XD - 0.15, XE + 0.15, ((i * 7) % 14) / 14) - k * 0.3, Y_TUBO + (i % 2 ? 0.05 : -0.05), 0.01]} scale={1 - 0.6 * k}>
                <boxGeometry args={[0.04, 0.025, 0.02]} />
                <meshBasicMaterial color="#f6f1e6" transparent opacity={0.9 * e.bVin * (1 - k)} depthWrite={false} />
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
