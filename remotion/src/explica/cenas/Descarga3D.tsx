// Cena 3D "O ronco da descarga não é defeito" (Reels #102, GUT #234). Tudo desenhado em código:
// vaso sanitário com caixa acoplada, em corte de perfil, num banheiro de azulejo. Na caixa (3D por dentro): o botão no
// tampo, a alavanca, a corrente, a tampinha (vedação) no fundo, o tubo-ladrão, a torre de entrada com a boia que sobe e
// desce com a água, o filete que entra pela válvula. Na louça (no plano do corte): o duto que leva a água da caixa até a
// borda, o poço com a água parada, o cano curvo (sifão) atrás do poço que enche e puxa tudo como canudo, o resto de água
// que fica na curva segurando o cheiro do esgoto e, no fim da puxada, as bolhas de ar e as ondas do ronco.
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

// ---------- medidas (unidade ~ 10 cm; perfil no plano x-y, profundidade em z; o corte tira a metade z > 0) ----------
const FLOOR = 0;
const TX0 = -3.2; // caixa
const TX1 = -1.2;
const TY0 = 2.1;
const TY1 = 4.0;
const TZ = 0.85;
const PAREDE = 0.1;
const AGUA_Y0 = TY0 + PAREDE; // fundo de dentro da caixa
const AGUA_MAX = 1.45; // altura da água com a caixa cheia
const ZM = -0.25; // plano das peças da caixa
const TORRE_X = -2.75;
const PIVO = new THREE.Vector2(-1.68, AGUA_Y0 + 0.06); // dobradiça da tampinha
const LADRAO_X = -1.56;
const BOTAO_X = -2.55;
const ALAV_PIVO = new THREE.Vector2(-2.3, 3.78);
const NIVEL = 0.99; // água parada no poço (altura da curva do sifão)
const R_SIFAO = 0.11;

type Cue = (k: string) => number;
export const hookEnd = (cue: Cue) => Math.min(cue("hook_descarga") + 2.2, 3.0);
// início das cartelas do fim: cue "parte2" ou, sem ele, o começo da penúltima linha (a do erro)
export const fimP2 = (cue: Cue) => Math.min(cue("parte2"), cue("erro_revela") - 0.2);

// títulos: cada um entra no seu cue e fica TITULO_DUR s; com título na tela, a câmera deixa o terço de cima livre;
// sem título, ela pode chegar perto (closes do sifão, da tampinha e da boia)
export const TITULO_DUR = 1.9;
export const inicios = (cue: Cue) => [0.12, cue("corte"), cue("botao_aperta"), cue("agua_desce"), cue("succao"), cue("boia_desce"), cue("entrada_fecha"), cue("fecho_hidrico"), cue("ronco"), cue("succao_para")];
export const janelas = (cue: Cue) => {
  const ini = inicios(cue);
  const f = fimP2(cue) - 0.15;
  return ini.map((de, i) => [de, Math.min(ini[i + 1] ?? 999, de + TITULO_DUR, f)] as [number, number]).filter(([de, ate]) => de < 900 && ate > de);
};
const comTitulo = (t: number, cue: Cue) => t >= fimP2(cue) - 0.1 || janelas(cue).some(([de, ate]) => t >= de - 0.08 && t < ate + 0.08);

// ---------- perfis 2D ----------
const v2 = (x: number, y: number) => new THREE.Vector2(x, y);
// louça por fora (bacia + apoio da caixa)
const LOUCA: THREE.Vector2[] = [v2(-0.7, 0), v2(0.95, 0), v2(1.05, 0.3), v2(1.45, 0.75), v2(1.95, 1.25), v2(2.18, 1.6), v2(2.2, 1.76),
  v2(-0.45, 1.76), v2(-0.45, 2.1), v2(-2.7, 2.1), v2(-2.7, 1.85), v2(-0.95, 1.5), v2(-0.75, 0.95)];
// parede de dentro da bacia (de trás para a frente)
const BACIA_PTS = [v2(-0.5, 1.76), v2(-0.5, 1.6), v2(-0.3, 1.5), v2(-0.05, 1.33), v2(0.2, 1.05), v2(0.38, 0.78), v2(0.55, 0.63), v2(0.85, 0.66),
  v2(1.15, 0.85), v2(1.5, 1.15), v2(1.82, 1.5), v2(1.95, 1.66), v2(1.95, 1.76)];
const bacia = (() => {
  const c = new THREE.SplineCurve(BACIA_PTS);
  return c.getSpacedPoints(70);
})();
// duto da caixa até a borda
const DUTO: THREE.Vector2[] = [v2(-2.06, 2.1), v2(-1.74, 2.1), v2(-0.62, 1.8), v2(-0.5, 1.66), v2(-0.5, 1.76), v2(-0.72, 1.95), v2(-1.6, 2.1)];
// eixo do sifão (do poço ao esgoto)
const SIFAO_EIXO = new THREE.SplineCurve([v2(0.46, 0.68), v2(0.24, 0.47), v2(0.0, 0.43), v2(-0.14, 0.64), v2(-0.2, 0.93), v2(-0.29, 1.1), v2(-0.42, 1.07),
  v2(-0.51, 0.86), v2(-0.55, 0.5), v2(-0.55, -0.02)]);
const SIF_N = 120;
const sifPts = SIFAO_EIXO.getSpacedPoints(SIF_N);
const sifNor = sifPts.map((p, i) => {
  const a = sifPts[Math.max(0, i - 1)];
  const b = sifPts[Math.min(SIF_N, i + 1)];
  const d = b.clone().sub(a).normalize();
  return v2(-d.y, d.x);
});
// ponto mais alto da curva (a água parada chega até aqui)
const S_CRISTA = (() => {
  let im = 0;
  sifPts.forEach((p, i) => { if (p.y > sifPts[im].y) im = i; });
  // a água parada fica até onde o eixo cruza o nível, antes da crista
  for (let i = 0; i < im; i++) if (sifPts[i].y >= NIVEL - 0.02) return i / SIF_N;
  return im / SIF_N;
})();
const sifAt = (s: number) => sifPts[Math.round(clamp01(s) * SIF_N)];

// polígono: corta pela linha y <= L (Sutherland-Hodgman)
function abaixo(poly: THREE.Vector2[], L: number) {
  const out: THREE.Vector2[] = [];
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const ina = a.y <= L;
    const inb = b.y <= L;
    if (ina) out.push(a);
    if (ina !== inb) {
      const k = (L - a.y) / (b.y - a.y);
      out.push(v2(a.x + (b.x - a.x) * k, L));
    }
  }
  return out;
}
// faixa do sifão entre s0 e s1
function faixa(s0: number, s1: number, r = R_SIFAO) {
  const i0 = Math.round(clamp01(s0) * SIF_N);
  const i1 = Math.round(clamp01(s1) * SIF_N);
  if (i1 - i0 < 1) return null;
  const esq: THREE.Vector2[] = [];
  const dir: THREE.Vector2[] = [];
  for (let i = i0; i <= i1; i++) {
    esq.push(sifPts[i].clone().addScaledVector(sifNor[i], r));
    dir.push(sifPts[i].clone().addScaledVector(sifNor[i], -r));
  }
  return [...esq, ...dir.reverse()];
}
// água parada no poço, cortada no nível
function aguaPoco(L: number) {
  return abaixo(bacia, L);
}

// ---------- estado no instante t ----------
export function estado(t: number, cue: Cue) {
  const he = hookEnd(cue);
  const g = t < he;
  const er = cue("erro_revela");
  const fr = cue("descarga_fraca");
  const tb = cue("entrada_abre"); // a caixa esvazia e a puxada acaba (fora de cena)
  const erro = g ? 0 : ramp(t, er - 0.1, 0.25);
  // botão e alavanca
  const aperta = g ? 0 : Math.max(pulso(t, cue("botao_aperta") - 0.05, 0.15, 1.5, 0.4), pulso(t, er + 0.35, 0.15, 1.2, 0.4));
  // tampinha aberta
  const aberta = g ? 0.15 : Math.max(ramp(t, cue("valvula_abre") - 0.15, 0.5) * (1 - ramp(t, tb - 0.3, 0.6)), pulso(t, er + 0.5, 0.4, Math.max(1, fr - er + 0.6), 0.5));
  // nível da caixa (0 vazia, 1 cheia)
  let caixa = 1 - ramp(t, cue("valvula_abre"), Math.max(2, cue("boia_desce") + 0.9 - cue("valvula_abre"))) * (1 - ramp(t, tb, Math.max(1.5, cue("entrada_fecha") - tb)));
  if (!g && t >= er - 0.1) caixa = mix(caixa, 0.5, ramp(t, er - 0.1, 0.4)) * (1 - 0.75 * ramp(t, er + 0.6, Math.max(1, fr - er))) + 0.4 * ramp(t, fr + 1.2, 2.5);
  if (g) caixa = 0.22;
  // válvula de entrada aberta (filete de água)
  const entrada = g ? 1 : Math.max(ramp(t, tb - 0.1, 0.3) * (1 - ramp(t, cue("entrada_fecha"), 0.3)), ramp(t, er - 0.1, 0.3));
  // água descendo da caixa para a bacia
  const desce = g ? 0 : Math.max(ramp(t, cue("valvula_abre") + 0.2, 0.5) * (1 - ramp(t, tb - 0.2, 0.6)), 0.4 * pulso(t, er + 0.6, 0.4, Math.max(1, fr - er + 0.8), 0.6));
  const forte = g ? 0 : pulso(t, cue("agua_desce") - 0.1, 0.2, 2.2, 0.6);
  // nível do poço
  let L = NIVEL + 0.2 * ramp(t, cue("agua_desce") - 0.3, 1.0);
  L = mix(L, 0.67, ramp(t, cue("succao") - 0.2, 1.5));
  L = mix(L, NIVEL, ramp(t, tb + 0.6, 3.0));
  if (t >= cue("ronco") - 0.05) {
    L = mix(NIVEL, 1.12, ramp(t, cue("ronco") - 0.05, 0.3));
    L = mix(L, 0.69, ramp(t, cue("ronco") + 0.3, Math.max(0.6, cue("succao_para") - cue("ronco") - 0.3)));
    L = mix(L, NIVEL, ramp(t, cue("succao_para") + 0.5, 1.8));
  }
  if (!g && t >= er) L = NIVEL + 0.09 * pulso(t, fr - 0.7, 0.6, 1.3, 1.2);
  if (g) L = 0.71 + 0.02 * Math.sin(t * 7);
  // sifão: a faixa cheia vai até "ate"; depois que a puxada acaba, a água da descida cai ("caiDe")
  let ate = mix(S_CRISTA, 1, ramp(t, cue("canal_enche") - 0.1, 1.0));
  let caiDe = mix(S_CRISTA, 1.02, ramp(t, tb, 0.9));
  if (t >= tb + 1.0) { ate = S_CRISTA; caiDe = S_CRISTA; }
  if (t >= cue("ronco") - 0.05) {
    ate = mix(S_CRISTA, 1, ramp(t, cue("ronco") - 0.05, 0.35));
    caiDe = mix(S_CRISTA, 1.02, ramp(t, cue("succao_para"), 0.8));
    if (t >= cue("succao_para") + 0.9) { ate = S_CRISTA; caiDe = S_CRISTA; }
  }
  if (!g && t >= er) { ate = mix(S_CRISTA, S_CRISTA + 0.26, pulso(t, fr - 0.4, 0.5, 1.2, 0.8)); caiDe = S_CRISTA; }
  if (g) { ate = 1; caiDe = S_CRISTA; }
  // velocidade do fluxo no sifão
  const fluxo = g ? 1 : Math.max(ramp(t, cue("canal_enche"), 0.6) * (1 - ramp(t, tb, 0.5)), pulso(t, cue("ronco"), 0.3, Math.max(0.5, cue("succao_para") - cue("ronco")), 0.3));
  const puxa = g ? 0.6 : Math.max(pulso(t, cue("succao") - 0.1, 0.2, Math.max(1.4, tb - cue("succao") - 0.4), 0.5), 0.6 * pulso(t, cue("ronco") + 0.2, 0.3, Math.max(0.4, cue("succao_para") - cue("ronco") - 0.3), 0.3));
  // ar entrando (bolhas) e ondas do ronco
  const bolhas = g ? 1 : Math.max(pulso(t, tb - 0.6, 0.2, 0.9, 0.3), pulso(t, cue("ronco") + 0.4, 0.3, Math.max(0.6, cue("succao_para") - cue("ronco")), 0.4));
  const ronco = g ? 1 : pulso(t, cue("ronco") - 0.05, 0.2, Math.max(0.8, cue("succao_para") - cue("ronco") + 0.6), 0.5);
  // boia, entrada, selo de água, erro
  const bBoia = g ? 0 : Math.max(pulso(t, cue("boia_desce"), 0.2, 1.8, 0.5), pulso(t, cue("boia_sobe"), 0.2, 1.3, 0.5));
  const bEntrada = g ? 0 : Math.max(pulso(t, cue("entrada_abre"), 0.2, 1.6, 0.5), pulso(t, cue("entrada_fecha"), 0.1, 0.8, 0.5));
  const fecha = g ? 0 : pulso(t, cue("entrada_fecha"), 0.05, 0.3, 0.6);
  const selo = g ? 0 : pulso(t, cue("fecho_hidrico") - 0.1, 0.3, Math.max(2, cue("ronco") - cue("fecho_hidrico") - 0.2), 0.4);
  const fraca = g ? 0 : pulso(t, fr - 0.1, 0.2, 2.0, 0.5);
  const bBotao = g ? 0 : Math.max(pulso(t, cue("botao_aperta") - 0.1, 0.2, 1.6, 0.5), erro * pulso(t, er + 0.3, 0.15, 1.2, 0.4));
  const bTampa = g ? 0 : pulso(t, cue("valvula_abre") - 0.1, 0.2, 1.8, 0.5);
  const bCano = g ? 0.5 : Math.max(pulso(t, cue("canal_enche") - 0.1, 0.2, 1.6, 0.5), puxa * 0.8);
  return { g, erro, aperta, aberta, caixa, entrada, desce, forte, L, ate, caiDe, fluxo, puxa, bolhas, ronco, bBoia, bEntrada, fecha, selo, fraca, bBotao, bTampa, bCano };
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
    // gancho: já em corte, o sifão puxando, bolhas e as ondas do ronco
    { at: 0, a: C(0.78, 0.22, 2.6, 0.2, 0.9, 0), b: C(0.66, 0.2, 2.3, 0.2, 0.9, 0), dur: he },
    // o vaso inteiro, fechado, no banheiro
    { at: he, a: C(-0.55, 0.24, 6.5, -0.5, 2.0, 0), b: C(-0.42, 0.23, 6.1, -0.5, 2.0, 0) },
    // o corte: a metade da frente some
    { at: co - 0.08, a: C(0.14, 0.2, 6.4, -0.5, 2.0, 0), b: C(0.04, 0.19, 6.0, -0.5, 2.0, 0) },
    // botão e alavanca
    { at: cue("botao_aperta") - 0.08, a: C(0.32, 0.22, 3.4, -2.3, 3.5, ZM), b: C(0.22, 0.2, 3.1, -2.3, 3.5, ZM) },
    // a tampinha levanta
    { at: cue("valvula_abre") - 0.08, a: C(-0.22, 0.26, 4.2, -2.0, 2.9, ZM), b: C(-0.12, 0.24, 3.9, -2.0, 2.9, ZM) },
    // a água desce para a bacia
    { at: cue("agua_desce") - 0.08, a: C(0.62, 0.24, 3.4, -0.2, 1.4, 0), b: C(0.52, 0.23, 3.1, -0.2, 1.4, 0) },
    // o cano curvo enche
    { at: cue("canal_enche") - 0.08, a: C(0.7, 0.18, 2.5, 0.15, 0.85, 0), b: C(0.6, 0.17, 2.2, 0.15, 0.85, 0) },
    // e puxa tudo, feito canudo
    { at: cue("succao") - 0.08, a: C(0.86, 0.22, 2.6, 0.4, 0.95, 0), b: C(0.76, 0.21, 2.3, 0.4, 0.95, 0) },
    // a boia desce
    { at: cue("boia_desce") - 0.08, a: C(-0.3, 0.22, 3.2, -2.6, 3.0, ZM), b: C(-0.2, 0.21, 2.9, -2.6, 3.0, ZM) },
    // a entrada abre (filete)
    { at: cue("entrada_abre") - 0.08, a: C(0.28, 0.22, 3.0, -2.7, 3.4, ZM), b: C(0.18, 0.21, 2.8, -2.7, 3.4, ZM) },
    // a caixa enche e a boia sobe
    { at: cue("boia_sobe") - 0.08, a: C(-0.16, 0.22, 4.0, -2.2, 3.0, ZM), b: C(-0.06, 0.21, 3.7, -2.2, 3.0, ZM) },
    // o resto de água na curva
    { at: cue("fecho_hidrico") - 0.08, a: C(0.74, 0.16, 2.3, 0.1, 0.8, 0), b: C(0.64, 0.15, 2.1, 0.1, 0.8, 0) },
    // o ronco
    { at: cue("ronco") - 0.08, a: C(0.58, 0.18, 2.6, 0.1, 0.9, 0), b: C(0.68, 0.17, 2.3, 0.1, 0.9, 0) },
    // a puxada acabou
    { at: cue("succao_para") - 0.08, a: C(0.84, 0.2, 2.8, 0.25, 0.95, 0), b: C(0.92, 0.19, 2.5, 0.25, 0.95, 0) },
    // fim (cartelas em cima): o vaso no meio-baixo; o erro e a descarga fraca
    { at: fp - 0.05, a: C(-0.18, 0.24, 6.2, -0.5, 2.0, 0), b: C(-0.1, 0.24, 5.9, -0.5, 2.0, 0), dur: 3.0 },
    { at: cue("descarga_fraca") - 0.08, a: C(0.16, 0.22, 5.6, -0.3, 1.8, 0), b: C(0.08, 0.22, 5.4, -0.3, 1.8, 0) },
    { at: cue("end") - 0.05, a: C(-0.06, 0.24, 6.4, -0.5, 2.0, 0), b: C(-0.4, 0.24, 6.4, -0.5, 2.0, 0), dur: 5 },
  ];
  return list.filter((s) => s.at < 900).sort((x, y) => x.at - y.at);
}

// closes: valem quando não há título na tela (sem o ajuste do terço de cima; o alvo fica no meio do quadro)
function perto(cue: Cue): Shot[] {
  const he = hookEnd(cue);
  const list: Shot[] = [
    // gancho: o sifão puxando, bolhas e ondas do ronco
    { at: 0, a: C(0.4, 0.14, 4.9, 0.0, 0.95, 0), b: C(0.28, 0.12, 4.3, 0.0, 0.95, 0) },
    // o vaso inteiro, fechado
    { at: he, a: C(-0.5, 0.2, 21.0, -0.6, 1.9, 0), b: C(-0.4, 0.2, 20.0, -0.6, 1.9, 0) },
    // o vaso em corte (antes do botão)
    { at: cue("corte") + 1.0, a: C(0.12, 0.18, 21.0, -0.6, 1.9, 0), b: C(0.02, 0.18, 20.0, -0.6, 1.9, 0) },
    // a tampinha levantada e a água saindo
    { at: cue("botao_aperta") + 1.0, a: C(-0.25, 0.28, 4.9, -1.9, 2.6, ZM), b: C(-0.15, 0.26, 4.5, -1.9, 2.6, ZM) },
    // a água entrando na bacia e enchendo o cano curvo
    { at: cue("agua_desce") + 1.0, a: C(0.3, 0.16, 5.9, 0.1, 1.1, 0), b: C(0.2, 0.15, 5.4, 0.1, 1.1, 0) },
    { at: cue("canal_enche") - 0.05, a: C(-0.3, 0.14, 4.6, 0.0, 0.85, 0), b: C(-0.2, 0.13, 4.2, 0.0, 0.85, 0) },
    // puxando tudo: poço e sifão
    { at: cue("succao") + 1.0, a: C(0.45, 0.18, 5.1, 0.3, 0.95, 0), b: C(0.35, 0.17, 4.6, 0.3, 0.95, 0) },
    // o filete entrando pela válvula
    { at: cue("boia_desce") + 1.0, a: C(0.3, 0.18, 4.6, -2.55, 3.2, ZM), b: C(0.2, 0.17, 4.2, -2.55, 3.2, ZM) },
    // a boia subindo com a água
    { at: cue("boia_sobe") - 0.6, a: C(-0.3, 0.2, 4.9, -2.4, 3.0, ZM), b: C(-0.2, 0.19, 4.5, -2.4, 3.0, ZM) },
    // a caixa cheia de novo
    { at: cue("entrada_fecha") + 1.0, a: C(0.1, 0.2, 6.2, -2.2, 3.0, ZM), b: C(0.0, 0.2, 5.7, -2.2, 3.0, ZM) },
    // o resto de água na curva e o cheiro barrado
    { at: cue("fecho_hidrico") + 1.0, a: C(0.35, 0.12, 4.3, -0.1, 0.8, 0), b: C(0.25, 0.11, 3.9, -0.1, 0.8, 0) },
    // o ronco: bolhas e ondas
    { at: cue("ronco") + 1.0, a: C(-0.3, 0.14, 4.6, -0.1, 0.9, 0), b: C(-0.2, 0.13, 4.2, -0.1, 0.9, 0) },
  ];
  return list.filter((s) => s.at < 900).sort((x, y) => x.at - y.at);
}

export const impactos = (cue: Cue) => [cue("hook_descarga"), cue("corte"), cue("botao_aperta"), cue("valvula_abre"), cue("succao"), cue("entrada_fecha"), cue("ronco"), cue("succao_para"), cue("erro_revela")];

function escolhe(L: Shot[], t: number, fim: boolean): { c: Cam; t0: number } {
  let i = 0;
  for (let k = 0; k < L.length; k++) if (t >= L[k].at) i = k;
  const s = L[i];
  const next = L[i + 1]?.at ?? s.at + 6;
  const span = Math.max(0.1, next - s.at);
  const partes = 1; // câmera contínua na tomada inteira (GUT #328: o recomeço a cada 2,8 s fazia a câmera pular)
  const sub = Math.min(partes - 1, Math.floor(((t - s.at) / span) * partes));
  const t0 = s.at + (span / partes) * sub;
  const k = easeOut((t - t0) / (s.dur ?? span + 0.6));
  let c: Cam = { az: mix(s.a.az, s.b.az, k), el: mix(s.a.el, s.b.el, k), dist: mix(s.a.dist, s.b.dist, k), tx: mix(s.a.tx, s.b.tx, k), ty: mix(s.a.ty, s.b.ty, k), tz: mix(s.a.tz, s.b.tz, k) };
  return { c, t0 };
}

function camera(t: number, cue: Cue): { cam: Cam; livre: boolean } {
  const fim = t >= fimP2(cue) - 0.05;
  const livre = comTitulo(t, cue);
  // troca de modo (título entra ou sai) = corte seco
  let tm = 0;
  for (const [de, ate] of janelas(cue)) for (const x of [de - 0.08, ate + 0.08]) if (x <= t) tm = Math.max(tm, x);
  const r = escolhe(livre ? shots(cue) : perto(cue), t, fim);
  const c = r.c;
  const t0 = Math.max(r.t0, tm);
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
    cm.position.set(x, Math.max(FLOOR + 0.25, y), z);
    cm.lookAt(cam.tx, cam.ty + sobe, cam.tz);
    cm.updateProjectionMatrix();
    cm.updateMatrixWorld(true);
    let pior = 1920;
    for (const p of altos) {
      w.copy(p).project(cm);
      if (w.z > 1 || Math.abs(w.x) > 1.05) continue;
      const py = (1 - (w.y + 1) / 2) * 1920;
      if (py < 0) continue; // acima do quadro: não aparece atrás do título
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
    // os dois ao mesmo tempo: afasta
    // perto do limite de baixo: subir o olhar faria o alvo passar dele (oscila); então afasta
    if (alto && (baixo2 || fundo > FOCO_MAX - 40)) {
      dist *= 1.008;
    }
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
  const r = rng(5);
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

// geometria 2D com cache (evita criar uma por quadro)
function useCache() {
  const ref = useRef(new Map<string, THREE.BufferGeometry>());
  return (key: string, make: () => THREE.BufferGeometry | null) => {
    const m = ref.current;
    if (m.has(key)) return m.get(key)!;
    const g = make();
    if (g) m.set(key, g);
    return g;
  };
}
const shapeGeo = (pts: THREE.Vector2[] | null) => (pts && pts.length >= 3 ? new THREE.ShapeGeometry(new THREE.Shape(pts)) : null);

const AGUA = new THREE.Color("#3f93dc");
const AGUA_CLARA = new THREE.Color("#8cc6f2");
const OURO = new THREE.Color("#F1C46B");
const VERM = new THREE.Color("#E8573F");
const SECAO = "#cfc6b6"; // louça cortada
const DENTRO = "#eef1f3"; // louça esmaltada por dentro
const CANO = "#59616a"; // dentro do cano (vazio)

// ---------- cena ----------
export const Descarga3D: React.FC<{ cues: Record<string, number>; modo?: string }> = ({ cues }) => {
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
  const cortado = zc < 0.9;
  const zs = Math.min(zc, 0.9); // plano onde moram as seções

  const tex = useMemo(() => {
    const parede = azulejoTexture("#d9d2c4", "#b9b1a2", 6);
    parede.repeat.set(5, 3);
    const piso = azulejoTexture("#7d746a", "#5d554c", 4);
    piso.repeat.set(5, 4);
    return { parede, piso, shadow: shadowTexture() };
  }, []);

  // louça por fora: perfil extrudado
  const loucaGeo = useMemo(() => {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(LOUCA), { depth: 1.5, bevelEnabled: true, bevelSize: 0.12, bevelThickness: 0.12, bevelSegments: 4, curveSegments: 12 });
    g.translate(0, 0, -0.75);
    return g;
  }, []);
  const secaoGeo = useMemo(() => shapeGeo(LOUCA)!, []);
  const baciaGeo = useMemo(() => shapeGeo(bacia)!, []);
  const dutoGeo = useMemo(() => shapeGeo(DUTO)!, []);
  const sifaoGeo = useMemo(() => shapeGeo(faixa(0, 1))!, []);

  // água no poço e no sifão (cache por nível)
  const qL = Math.round(e.L * 200) / 200;
  const pocoGeo = cache(`p${qL}`, () => shapeGeo(aguaPoco(qL)));
  const qA = Math.round(e.ate * 100) / 100;
  const qC = Math.round(e.caiDe * 100) / 100;
  const seloGeo = cache(`s${Math.min(qA, S_CRISTA).toFixed(2)}`, () => shapeGeo(faixa(0, Math.min(qA, S_CRISTA), R_SIFAO * 0.86)));
  const desceGeo = qA > S_CRISTA + 0.01 && qC < qA ? cache(`d${Math.max(qC, S_CRISTA).toFixed(2)}_${qA}`, () => shapeGeo(faixa(Math.max(qC, S_CRISTA), qA, R_SIFAO * 0.86))) : null;

  // partículas
  const fluxoPts = useMemo(() => {
    const r = rng(17);
    return Array.from({ length: 34 }, () => ({ ph: r(), off: (r() - 0.5) * 1.4, s: 0.022 + r() * 0.02 }));
  }, []);
  const bolhasPts = useMemo(() => {
    const r = rng(29);
    return Array.from({ length: 16 }, () => ({ ph: r(), off: (r() - 0.5) * 1.2, s: 0.03 + r() * 0.035 }));
  }, []);
  const queda = useMemo(() => {
    const r = rng(43);
    return Array.from({ length: 40 }, () => ({ ph: r(), off: (r() - 0.5) * 0.12, s: 0.025 + r() * 0.025 }));
  }, []);
  const filete = useMemo(() => {
    const r = rng(53);
    return Array.from({ length: 22 }, () => ({ ph: r(), off: (r() - 0.5) * 0.05, s: 0.018 + r() * 0.014 }));
  }, []);
  const gas = useMemo(() => {
    const r = rng(67);
    return Array.from({ length: 14 }, () => ({ ph: r(), off: (r() - 0.5) * 0.12, s: 0.05 + r() * 0.05 }));
  }, []);
  const redemoinho = useMemo(() => {
    const r = rng(71);
    return Array.from({ length: 18 }, () => ({ ph: r(), off: r(), s: 0.025 + r() * 0.02 }));
  }, []);
  const poeira = useMemo(() => {
    const r = rng(7);
    return Array.from({ length: 50 }, () => ({ p: [r() * 10 - 5, r() * 5, r() * 4 - 1.8], v: [(r() - 0.5) * 0.05, 0.025 + r() * 0.04, (r() - 0.5) * 0.04], s: 0.008 + r() * 0.012, ph: r() * 6 }));
  }, []);

  // caminho da água que cai: tampinha -> duto -> borda -> parede da bacia até o nível
  const quedaCaminho = useMemo(() => {
    const pts = [v2(-1.9, 2.2), v2(-1.8, 2.06), v2(-1.2, 1.94), v2(-0.8, 1.86), v2(-0.56, 1.7), ...bacia.slice(4, 30)];
    return new THREE.SplineCurve(pts);
  }, []);

  const { cam, livre } = camera(t, cue);
  const baixoPx = 300;
  const altos: THREE.Vector3[] = [];
  for (let x = TX0; x <= TX1 + 0.01; x += 0.4) for (const z of [-TZ, ZM, Math.min(TZ, zc)]) for (const y of [TY0, (TY0 + TY1) / 2, TY1 + 0.16]) altos.push(new THREE.Vector3(x, y, z));
  for (let x = -2.7; x <= 2.2; x += 0.3) for (const z of [-0.85, 0, Math.min(0.85, zc)]) altos.push(new THREE.Vector3(x, x < -0.45 ? 2.1 : 1.9, z));
  for (let x = -0.7; x <= 2.2; x += 0.3) for (const z of [-0.85, 0]) for (const y of [0.5, 0.9, 1.3, 1.7]) altos.push(new THREE.Vector3(x, y, z));
  altos.push(new THREE.Vector3(BOTAO_X, TY1 + 0.24, ZM));
  for (let y = AGUA_Y0 + 0.4; y <= TY1; y += 0.3) for (const x of [TORRE_X, ALAV_PIVO.x, LADRAO_X, -1.9]) altos.push(new THREE.Vector3(x, y, ZM));
  const foco = [new THREE.Vector3(cam.tx, cam.ty, cam.tz)];

  // ---- caixa: água, boia, tampinha, corrente ----
  const aguaTopo = AGUA_Y0 + AGUA_MAX * clamp01(e.caixa);
  const boiaY = Math.max(AGUA_Y0 + 0.35, Math.min(AGUA_Y0 + 1.3, aguaTopo - 0.13));
  const angTampa = 1.15 * e.aberta;
  const preso = (lx: number, ly: number) => {
    const c = Math.cos(-angTampa);
    const s = Math.sin(-angTampa);
    return v2(PIVO.x + lx * c - ly * s, PIVO.y + lx * s + ly * c);
  };
  const ganchoTampa = preso(-0.42, 0.05);
  const angAlav = 0.32 * e.aperta;
  const pontaAlav = v2(ALAV_PIVO.x + 0.24 * Math.cos(angAlav), ALAV_PIVO.y + 0.24 * Math.sin(angAlav));
  const elos = 14;
  const corrPts = Array.from({ length: elos }, (_, i) => {
    const k = i / (elos - 1);
    const p = pontaAlav.clone().lerp(ganchoTampa, k);
    // folga: a corrente pende um pouco quando a tampinha está fechada
    const folga = (1 - e.aberta) * 0.08 * Math.sin(k * Math.PI);
    return new THREE.Vector3(p.x + folga, p.y, ZM);
  });
  const corBotao = e.erro > 0.5 ? VERM : OURO;

  // seção da água da caixa (frente) e luz
  const zAgua = Math.min(zc, TZ - PAREDE);
  const sifaoBrilho = e.bCano;
  const corSelo = AGUA.clone().lerp(OURO, 0.1 * e.selo);
  const corPoco = AGUA.clone().lerp(VERM, 0.45 * e.fraca);

  return (
    <>
      <CameraRig cam={cam} baixo={baixoPx} altos={altos} foco={foco} ativo={livre} />
      <color attach="background" args={["#1c1a18"]} />
      <hemisphereLight args={["#f4efe6", "#2a2622", 0.85]} />
      <directionalLight position={[5, 9, 8]} intensity={1.4} color="#fff1dc" />
      <directionalLight position={[-7, 5, 6]} intensity={0.55} color="#c9d6e6" />
      <directionalLight position={[6, 6, -6]} intensity={0.6} color="#dfe6ee" />
      <pointLight position={[-2.2, 3.3, 0.9]} intensity={1.1 * cut} distance={4} decay={2} color="#cfe6ff" />
      <pointLight position={[-0.1, 0.9, 1.0]} intensity={(0.9 * sifaoBrilho + 1.2 * e.ronco) * cut} distance={2.8} decay={2} color="#ffd27a" />
      <pointLight position={[-1.4, 2.4, 0.8]} intensity={2.0 * e.erro * cut} distance={4} decay={2} color="#ff4a2a" />

      {/* piso, parede de azulejo e sombra */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, FLOOR - 0.001, 0]}>
        <planeGeometry args={[40, 40]} />
        <meshStandardMaterial map={tex.piso} roughness={0.5} metalness={0.05} />
      </mesh>
      <mesh position={[0, 6, -2.3]}>
        <planeGeometry args={[40, 12]} />
        <meshStandardMaterial map={tex.parede} roughness={0.35} metalness={0.05} side={THREE.FrontSide} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.3, FLOOR + 0.004, 0]}>
        <planeGeometry args={[4.4, 2.6]} />
        <meshBasicMaterial map={tex.shadow} transparent opacity={0.8} depthWrite={false} />
      </mesh>
      {/* registro na parede e mangueira até a caixa */}
      <mesh position={[-2.9, 0.6, -2.22]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.09, 0.09, 0.18, 18]} />
        <meshStandardMaterial color="#d8dce0" roughness={0.18} metalness={0.9} />
      </mesh>
      <mesh position={[-2.9, 0.6, -2.08]} rotation={[0, 0, Math.PI / 4]}>
        <boxGeometry args={[0.3, 0.06, 0.05]} />
        <meshStandardMaterial color="#d8dce0" roughness={0.18} metalness={0.9} />
      </mesh>
      <mesh>
        <tubeGeometry args={[new THREE.CatmullRomCurve3([new THREE.Vector3(-2.9, 0.6, -2.1), new THREE.Vector3(-2.9, 0.6, -1.3), new THREE.Vector3(-2.85, 1.2, -0.6), new THREE.Vector3(TORRE_X, TY0 - 0.05, ZM)]), 40, 0.035, 8, false]} />
        <meshStandardMaterial color="#c7ccd2" roughness={0.3} metalness={0.8} emissive={OURO} emissiveIntensity={0.5 * e.bEntrada} />
      </mesh>

      {/* ---- louça (bacia + apoio) ---- */}
      <mesh geometry={loucaGeo}>
        <meshStandardMaterial color="#f3f2ef" roughness={0.16} metalness={0.05} clippingPlanes={clip} side={THREE.DoubleSide} />
      </mesh>
      {/* assento */}
      <mesh position={[0.82, 1.83, 0]}>
        <boxGeometry args={[2.5, 0.1, 1.55]} />
        <meshStandardMaterial color="#e9e6df" roughness={0.3} clippingPlanes={clip} />
      </mesh>
      {/* seção no plano do corte: louça cortada, bacia esmaltada, duto, sifão */}
      {cortado && (
        <group position={[0, 0, zs]}>
          <mesh geometry={secaoGeo} position={[0, 0, 0.002]}>
            <meshStandardMaterial color={SECAO} roughness={0.8} />
          </mesh>
          <mesh geometry={baciaGeo} position={[0, 0, 0.004]}>
            <meshStandardMaterial color={DENTRO} roughness={0.25} />
          </mesh>
          <mesh geometry={dutoGeo} position={[0, 0, 0.004]}>
            <meshStandardMaterial color={CANO} roughness={0.6} emissive={OURO} emissiveIntensity={0.35 * e.forte} />
          </mesh>
          <mesh geometry={sifaoGeo} position={[0, 0, 0.005]}>
            <meshStandardMaterial color={CANO} roughness={0.6} emissive={OURO} emissiveIntensity={0.28 * sifaoBrilho} />
          </mesh>
          {/* contorno dourado do cano curvo quando enche */}
          {sifaoBrilho > 0.02 && (
            <mesh geometry={cache("contorno", () => shapeGeo(faixa(0, 1, R_SIFAO * 1.35)))!} position={[0, 0, 0.0045]}>
              <meshBasicMaterial color="#F1C46B" transparent opacity={0.55 * sifaoBrilho} depthWrite={false} />
            </mesh>
          )}
          {/* água: poço, selo e descida */}
          {pocoGeo && (
            <mesh geometry={pocoGeo} position={[0, 0, 0.007]}>
              <meshStandardMaterial color={corPoco} roughness={0.15} emissive={corPoco} emissiveIntensity={0.35} />
            </mesh>
          )}
          {seloGeo && (
            <mesh geometry={seloGeo} position={[0, 0, 0.008]}>
              <meshStandardMaterial color={corSelo} roughness={0.15} emissive={corSelo} emissiveIntensity={0.35 + 0.15 * e.selo} />
            </mesh>
          )}
          {desceGeo && (
            <mesh geometry={desceGeo} position={[0, 0, 0.008]}>
              <meshStandardMaterial color={AGUA} roughness={0.15} emissive={AGUA} emissiveIntensity={0.45} />
            </mesh>
          )}
          {/* linha da superfície do poço (brilha no selo) */}
          {(() => {
            const pts = aguaPoco(qL).filter((p) => Math.abs(p.y - qL) < 1e-6);
            if (pts.length < 2) return null;
            const x0 = Math.min(...pts.map((p) => p.x));
            const x1 = Math.max(...pts.map((p) => p.x));
            return (
              <mesh position={[(x0 + x1) / 2, qL, 0.01]}>
                <boxGeometry args={[x1 - x0, 0.022 + 0.02 * e.selo, 0.01]} />
                <meshBasicMaterial color={e.selo > 0.05 ? "#F1C46B" : "#d9efff"} transparent opacity={0.7 + 0.3 * e.selo} />
              </mesh>
            );
          })()}
        </group>
      )}

      {/* ---- caixa acoplada ---- */}
      <mesh position={[(TX0 + TX1) / 2, (TY0 + TY1) / 2, 0]}>
        <boxGeometry args={[TX1 - TX0, TY1 - TY0, 2 * TZ]} />
        <meshStandardMaterial color="#f3f2ef" roughness={0.16} metalness={0.05} clippingPlanes={clip} side={THREE.FrontSide} />
      </mesh>
      <mesh position={[(TX0 + TX1) / 2, (TY0 + TY1) / 2 + PAREDE / 2, -PAREDE / 2]}>
        <boxGeometry args={[TX1 - TX0 - 2 * PAREDE, TY1 - TY0 - PAREDE, 2 * TZ - PAREDE]} />
        <meshStandardMaterial color="#e6e9ec" roughness={0.3} clippingPlanes={clip} side={THREE.BackSide} />
      </mesh>
      {/* tampa */}
      <mesh position={[(TX0 + TX1) / 2, TY1 + 0.07, 0]}>
        <boxGeometry args={[TX1 - TX0 + 0.08, 0.14, 2 * TZ + 0.08]} />
        <meshStandardMaterial color="#f6f5f2" roughness={0.18} clippingPlanes={clip} />
      </mesh>
      {/* bordas das paredes no corte */}
      {cortado && (
        <group position={[0, 0, zs + 0.003]}>
          {[
            [TX0 + PAREDE / 2, (TY0 + TY1) / 2, PAREDE, TY1 - TY0],
            [TX1 - PAREDE / 2, (TY0 + TY1) / 2, PAREDE, TY1 - TY0],
            [(TX0 + TX1) / 2, TY0 + PAREDE / 2, TX1 - TX0, PAREDE],
            [(TX0 + TX1) / 2, TY1 + 0.07, TX1 - TX0 + 0.08, 0.14],
          ].map(([x, y, w, h], i) => (
            <mesh key={`bd${i}`} position={[x, y, 0]}>
              <planeGeometry args={[w, h]} />
              <meshStandardMaterial color={SECAO} roughness={0.8} />
            </mesh>
          ))}
        </group>
      )}
      {/* água da caixa */}
      {e.caixa > 0.01 && (
        <mesh position={[(TX0 + TX1) / 2, AGUA_Y0 + (aguaTopo - AGUA_Y0) / 2, (-(TZ - PAREDE) + zAgua) / 2]}>
          <boxGeometry args={[TX1 - TX0 - 2 * PAREDE - 0.01, Math.max(0.01, aguaTopo - AGUA_Y0), Math.max(0.01, zAgua + TZ - PAREDE)]} />
          <meshStandardMaterial color={AGUA_CLARA} roughness={0.1} transparent opacity={0.42} emissive={AGUA} emissiveIntensity={0.18} depthWrite={false} clippingPlanes={clip} />
        </mesh>
      )}
      {e.caixa > 0.01 && cortado && (
        <mesh position={[(TX0 + TX1) / 2, aguaTopo, (-(TZ - PAREDE) + zAgua) / 2]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[TX1 - TX0 - 2 * PAREDE - 0.01, zAgua + TZ - PAREDE]} />
          <meshBasicMaterial color="#cfe9ff" transparent opacity={0.35 + 0.08 * Math.sin(t * 5)} depthWrite={false} />
        </mesh>
      )}

      {/* botão no tampo */}
      <mesh position={[BOTAO_X, TY1 + 0.17 - 0.06 * e.aperta, ZM]}>
        <cylinderGeometry args={[0.2, 0.2, 0.09, 28]} />
        <meshStandardMaterial color="#d8dce0" roughness={0.15} metalness={0.9} emissive={corBotao} emissiveIntensity={0.9 * e.bBotao} />
      </mesh>
      {/* haste do botão e alavanca */}
      <mesh position={[BOTAO_X, TY1 - 0.1 - 0.06 * e.aperta, ZM]}>
        <cylinderGeometry args={[0.03, 0.03, 0.22, 10]} />
        <meshStandardMaterial color="#9aa0a6" roughness={0.4} metalness={0.6} />
      </mesh>
      <group position={[ALAV_PIVO.x, ALAV_PIVO.y, ZM]} rotation={[0, 0, angAlav]}>
        <mesh position={[0.0, 0, 0]}>
          <boxGeometry args={[0.6, 0.05, 0.06]} />
          <meshStandardMaterial color="#5c6168" roughness={0.4} metalness={0.5} emissive={corBotao} emissiveIntensity={0.6 * e.bBotao} />
        </mesh>
        <mesh>
          <cylinderGeometry args={[0.05, 0.05, 0.1, 12]} />
          <meshStandardMaterial color="#333" />
        </mesh>
      </group>
      {/* corrente (elos) */}
      {corrPts.map((p, i) => (
        <mesh key={`el${i}`} position={p} rotation={[0, i % 2 ? Math.PI / 2 : 0, 0]}>
          <torusGeometry args={[0.035, 0.011, 6, 12]} />
          <meshStandardMaterial color="#c9ced3" roughness={0.25} metalness={0.9} emissive={OURO} emissiveIntensity={0.9 * Math.max(e.bBotao, e.bTampa)} />
        </mesh>
      ))}
      {/* tubo-ladrão e assento da válvula de saída */}
      <mesh position={[LADRAO_X, AGUA_Y0 + 0.75, ZM]}>
        <cylinderGeometry args={[0.07, 0.07, 1.5, 16]} />
        <meshStandardMaterial color="#d8d2c2" roughness={0.45} />
      </mesh>
      <mesh position={[-1.9, AGUA_Y0 + 0.02, ZM]}>
        <cylinderGeometry args={[0.26, 0.28, 0.06, 28]} />
        <meshStandardMaterial color="#cfc8b8" roughness={0.5} />
      </mesh>
      {/* tampinha (vedação) com dobradiça */}
      <group position={[PIVO.x, PIVO.y, ZM]} rotation={[0, 0, -angTampa]}>
        <mesh position={[-0.22, 0, 0]}>
          <cylinderGeometry args={[0.22, 0.24, 0.08, 28]} />
          <meshStandardMaterial color="#2c2f33" roughness={0.55} emissive={e.erro > 0.5 ? VERM : OURO} emissiveIntensity={0.9 * Math.max(e.bTampa, e.erro * e.aberta)} />
        </mesh>
        <mesh position={[-0.22, 0.06, 0]}>
          <sphereGeometry args={[0.12, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
          <meshStandardMaterial color="#3a3e43" roughness={0.5} />
        </mesh>
      </group>
      {/* torre de entrada, boia e válvula */}
      <mesh position={[TORRE_X, AGUA_Y0 + 0.68, ZM]}>
        <cylinderGeometry args={[0.07, 0.08, 1.36, 16]} />
        <meshStandardMaterial color="#8d969e" roughness={0.45} />
      </mesh>
      <mesh position={[TORRE_X, boiaY, ZM]}>
        <cylinderGeometry args={[0.18, 0.18, 0.3, 28]} />
        <meshStandardMaterial color="#3d4248" roughness={0.45} emissive={OURO} emissiveIntensity={1.0 * e.bBoia} />
      </mesh>
      {e.bBoia > 0.05 && (
        <mesh position={[TORRE_X, boiaY, ZM]}>
          <sphereGeometry args={[0.34, 16, 12]} />
          <meshBasicMaterial color="#ffcf6a" transparent opacity={0.18 * e.bBoia} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      )}
      <mesh position={[TORRE_X, AGUA_Y0 + 1.45, ZM]}>
        <cylinderGeometry args={[0.13, 0.13, 0.2, 20]} />
        <meshStandardMaterial color="#6f7780" roughness={0.4} emissive={OURO} emissiveIntensity={0.8 * e.bEntrada} />
      </mesh>
      {/* haste da boia até a válvula */}
      <mesh position={[TORRE_X + 0.16, (boiaY + AGUA_Y0 + 1.45) / 2, ZM]}>
        <cylinderGeometry args={[0.015, 0.015, Math.max(0.05, AGUA_Y0 + 1.45 - boiaY), 8]} />
        <meshStandardMaterial color="#b0b6bc" roughness={0.3} metalness={0.7} emissive={OURO} emissiveIntensity={0.8 * e.bBoia} />
      </mesh>
      {/* mangueirinha de reposição até o ladrão */}
      <mesh>
        <tubeGeometry args={[new THREE.CatmullRomCurve3([new THREE.Vector3(TORRE_X + 0.1, AGUA_Y0 + 1.5, ZM), new THREE.Vector3(-2.2, AGUA_Y0 + 1.75, ZM), new THREE.Vector3(LADRAO_X, AGUA_Y0 + 1.62, ZM)]), 30, 0.018, 6, false]} />
        <meshStandardMaterial color="#2f3236" roughness={0.6} />
      </mesh>
      {/* clique: anel dourado quando a válvula fecha */}
      {e.fecha > 0.01 && (
        <mesh position={[TORRE_X, AGUA_Y0 + 1.45, ZM + 0.05]} scale={0.3 + 1.2 * (1 - e.fecha)}>
          <torusGeometry args={[0.3, 0.015, 8, 40]} />
          <meshBasicMaterial color="#F1C46B" transparent opacity={e.fecha} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      )}
      {/* filete de água entrando pela válvula */}
      {e.entrada > 0.01 &&
        filete.map((p, i) => {
          const k = (t * 1.6 + p.ph) % 1;
          const y = AGUA_Y0 + 1.35 - k * (AGUA_Y0 + 1.35 - aguaTopo);
          if (y < aguaTopo) return null;
          return (
            <mesh key={`fi${i}`} position={[TORRE_X + 0.15 + p.off, y, ZM + 0.05]}>
              <sphereGeometry args={[p.s, 8, 6]} />
              <meshBasicMaterial color="#d7efff" transparent opacity={0.9 * e.entrada} />
            </mesh>
          );
        })}

      {/* ---- água caindo da caixa para a bacia ---- */}
      {cortado && e.desce > 0.01 &&
        queda.map((p, i) => {
          const k = (t * (0.7 + 0.5 * e.forte) + p.ph) % 1;
          const q = quedaCaminho.getPointAt(k);
          if (q.y < e.L) return null;
          return (
            <mesh key={`q${i}`} position={[q.x + p.off * 0.4, q.y + p.off * 0.3, zs + 0.03]}>
              <sphereGeometry args={[p.s * (1 + 0.5 * e.forte), 8, 6]} />
              <meshBasicMaterial color={e.erro > 0.5 ? "#ffb1a3" : "#bfe2ff"} transparent opacity={0.9 * e.desce} />
            </mesh>
          );
        })}
      {/* redemoinho no poço quando o cano puxa */}
      {cortado && e.puxa > 0.02 &&
        redemoinho.map((p, i) => {
          const k = (t * 0.9 + p.ph) % 1;
          // da superfície do poço até a boca do sifão
          const a = v2(mix(0.4, 1.25, p.off), e.L - 0.03);
          const b = sifAt(0.02);
          const q = a.clone().lerp(b, k);
          return (
            <mesh key={`rd${i}`} position={[q.x + Math.sin(t * 6 + i) * 0.03, q.y, zs + 0.03]}>
              <sphereGeometry args={[p.s, 8, 6]} />
              <meshBasicMaterial color="#e8f6ff" transparent opacity={0.85 * e.puxa * Math.sin(k * Math.PI)} />
            </mesh>
          );
        })}
      {/* fluxo correndo dentro do sifão */}
      {cortado && e.fluxo > 0.02 &&
        fluxoPts.map((p, i) => {
          const s = (t * (0.45 + 0.35 * e.puxa) + p.ph) % 1;
          if (s > e.ate) return null;
          if (s > S_CRISTA && e.caiDe > S_CRISTA + 0.01 && s < e.caiDe) return null;
          const c = sifAt(s);
          const i0 = Math.round(s * SIF_N);
          const q = c.clone().addScaledVector(sifNor[i0], p.off * R_SIFAO * 0.6);
          return (
            <mesh key={`fx${i}`} position={[q.x, q.y, zs + 0.03]}>
              <sphereGeometry args={[p.s, 8, 6]} />
              <meshBasicMaterial color="#eaf7ff" transparent opacity={0.9 * e.fluxo} />
            </mesh>
          );
        })}
      {/* setas douradas de puxada (canudo) */}
      {cortado && e.puxa > 0.05 &&
        [0, 1, 2, 3].map((j) => {
          const s = ((t * 0.5 + j / 4) % 1);
          const c = sifAt(s);
          const i0 = Math.round(s * SIF_N);
          const ta = sifPts[Math.min(SIF_N, i0 + 1)].clone().sub(sifPts[Math.max(0, i0 - 1)]);
          const ang = Math.atan2(ta.y, ta.x) - Math.PI / 2;
          return (
            <mesh key={`sa${j}`} position={[c.x, c.y, zs + 0.045]} rotation={[0, 0, ang]}>
              <coneGeometry args={[0.06, 0.14, 3]} />
              <meshBasicMaterial color="#F1C46B" transparent opacity={0.9 * e.puxa * Math.sin(s * Math.PI)} />
            </mesh>
          );
        })}
      {/* bolhas de ar no fim da puxada */}
      {cortado && e.bolhas > 0.02 &&
        bolhasPts.map((p, i) => {
          const s = (t * 0.55 + p.ph) % 1;
          const ss = mix(0.02, 0.62, s);
          const c = sifAt(ss);
          const i0 = Math.round(ss * SIF_N);
          const q = c.clone().addScaledVector(sifNor[i0], p.off * R_SIFAO * 0.5);
          const w = 1 + 0.25 * Math.sin(t * 20 + i);
          return (
            <mesh key={`bo${i}`} position={[q.x, q.y, zs + 0.035]} scale={w}>
              <sphereGeometry args={[p.s, 10, 8]} />
              <meshStandardMaterial color="#ffffff" roughness={0.1} transparent opacity={0.75 * e.bolhas} />
            </mesh>
          );
        })}
      {/* ondas do ronco saindo da curva */}
      {cortado && e.ronco > 0.02 &&
        [0, 0.33, 0.66].map((d, i) => {
          const k = (t * 1.1 + d) % 1;
          return (
            <mesh key={`rn${i}`} position={[-0.3, 1.0, zs + 0.06]} scale={0.25 + k * 1.5}>
              <torusGeometry args={[0.5, 0.018, 8, 48]} />
              <meshBasicMaterial color="#F1C46B" transparent opacity={(1 - k) * 0.9 * e.ronco} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          );
        })}
      {/* cheiro do esgoto subindo e barrado pela água */}
      {cortado && e.selo > 0.02 &&
        gas.map((p, i) => {
          const k = (t * 0.45 + p.ph) % 1;
          const s = mix(1.0, S_CRISTA + 0.08, k);
          const c = sifAt(s);
          const bate = k > 0.85 ? (k - 0.85) / 0.15 : 0;
          return (
            <mesh key={`gs${i}`} position={[c.x + p.off - bate * 0.05, c.y - bate * 0.06, zs + 0.03]}>
              <sphereGeometry args={[p.s * (1 + k * 0.6), 10, 8]} />
              <meshBasicMaterial color="#9fbf62" transparent opacity={0.45 * e.selo * Math.sin(k * Math.PI)} depthWrite={false} />
            </mesh>
          );
        })}
      {/* barreira dourada do selo */}
      {cortado && e.selo > 0.02 && (() => {
        const c = sifAt(S_CRISTA);
        return (
          <mesh position={[c.x, c.y, zs + 0.05]}>
            <sphereGeometry args={[0.16 + 0.02 * Math.sin(t * 6), 16, 12]} />
            <meshBasicMaterial color="#ffd27a" transparent opacity={0.35 * e.selo} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        );
      })()}
      {/* descarga fraca: anel vermelho no poço */}
      {cortado && e.fraca > 0.02 && (
        <mesh position={[0.85, e.L, zs + 0.05]} scale={0.4 + 0.6 * ((t * 1.2) % 1)}>
          <torusGeometry args={[0.6, 0.02, 8, 48]} />
          <meshBasicMaterial color="#ff4a2a" transparent opacity={0.8 * e.fraca * (1 - ((t * 1.2) % 1))} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      )}

      {poeira.map((p, i) => {
        const x = p.p[0] + p.v[0] * t;
        const y = ((p.p[1] + p.v[1] * t) % 5.2);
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
