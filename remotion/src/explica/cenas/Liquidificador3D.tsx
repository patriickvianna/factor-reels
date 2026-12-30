// Cena 3D "A ordem que deixa a vitamina lisa" (Reels #112, GUT #234). Tudo desenhado em código:
// liquidificador em corte (a metade da frente some). Na base, o motor (bobinas de cobre, rotor, ventoinha) gira o eixo
// até o acoplamento; em cima, o copo afunilado de vidro com a lâmina em cruz no fundo. Fase 1: o motor gira a lâmina,
// ela bate e esmaga os pedaços de fruta e o copo afunilado faz um redemoinho que puxa tudo de volta pra lâmina.
// Fase 2 (o erro): gelo e congelado no fundo, o líquido por cima; pode se formar um bolsão de ar em volta da lâmina,
// ela gira no vazio e a mistura empaca. Fase 3 (o certo): líquido primeiro, depois a fruta e, por último, o gelo;
// o redemoinho volta. Cada movimento começa no instante da palavra que o dispara (props.cues).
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

// ---------- medidas (unidades do liquidificador; o grupo é escalado por S; o corte tira a metade z > 0) ----------
const S = 0.7;
const R_BASE = 1.08; // raio da base
const H_BASE = 1.05; // altura da base
const YB = 1.32; // fundo de dentro do copo
const YT = 4.2; // boca do copo
const R0 = 0.72; // raio de dentro no fundo (afunilado)
const R1 = 1.12; // raio de dentro na boca
const Y_LAM = 1.5; // altura da lâmina
const rj = (y: number) => R0 + (R1 - R0) * clamp01((y - YB) / (YT - YB));
const W = (x: number, y: number, z: number) => new THREE.Vector3(x * S, y * S, z * S);

type Cue = (k: string) => number;
export const hookEnd = (cue: Cue) => Math.min(cue("hook_liquidificador") + 2.2, 3.0);
// início das cartelas do fim: cue "parte2" ou, sem ele, o começo da penúltima linha ("O certo: líquido primeiro...")
export const fimP2 = (cue: Cue) => Math.min(cue("parte2"), cue("liquido_primeiro") - 0.5);

// títulos: cada um entra no seu cue e fica TITULO_DUR s; com título na tela, a câmera deixa o terço de cima livre
export const TITULO_DUR = 1.9;
export const inicios = (cue: Cue) => [0.12, cue("corte"), cue("passo_1"), cue("passo_2"), cue("passo_3"), cue("erro_revela"), cue("bolsao_ar"), cue("mistura_trava")];
export const janelas = (cue: Cue) => {
  const ini = inicios(cue);
  const f = fimP2(cue) - 0.15;
  return ini.map((de, i) => [de, Math.min(ini[i + 1] ?? 999, de + TITULO_DUR, f)] as [number, number]).filter(([de, ate]) => de < 900 && ate > de);
};
const comTitulo = (t: number, cue: Cue) => t >= fimP2(cue) - 0.1 || janelas(cue).some(([de, ate]) => t >= de - 0.08 && t < ate + 0.08);

// ---------- velocidade da lâmina (0 parada, 1 cheia) ----------
function velocidade(t: number, cue: Cue) {
  const he = hookEnd(cue);
  if (t < cue("erro_revela") - 0.1) {
    if (t < he) return 1;
    const para = 1 - ramp(t, he, 0.6);
    const liga = ramp(t, cue("motor_gira"), 0.8);
    return Math.max(para, liga);
  }
  if (t < fimP2(cue) - 0.05) {
    // o erro: liga no bolsão (gira no vazio, mais rápido) e empaca
    const liga = ramp(t, cue("bolsao_ar") - 0.6, 0.6);
    const trava = ramp(t, cue("mistura_trava"), 0.9);
    return liga * mix(1.15, 0.12, trava);
  }
  // o certo: parado enquanto enche; liga depois do gelo cair
  return ramp(t, cue("gelo_cima") + 1.0, 0.8);
}
// ângulo e fase do redemoinho (integrados quadro a quadro)
function integra(t: number, cue: Cue) {
  let ang = 0;
  let circ = 0;
  const dt = 1 / 30;
  for (let x = 0; x < t; x += dt) {
    const v = velocidade(x, cue);
    ang += v * 13 * dt;
    const fase2 = x >= cue("erro_revela") - 0.1 && x < fimP2(cue) - 0.05;
    circ += (fase2 ? 0 : v) * 0.42 * dt;
  }
  return { ang, circ };
}

// ---------- estado no instante t ----------
export function estado(t: number, cue: Cue) {
  const g = t < hookEnd(cue);
  const fase = t < cue("erro_revela") - 0.1 ? 1 : t < fimP2(cue) - 0.05 ? 2 : 3;
  const v = velocidade(t, cue);
  const { ang, circ } = integra(t, cue);
  // redemoinho: só quando há líquido em volta da lâmina
  const vort = fase === 2 ? 0 : v;
  // fruta esmagada (pedaços diminuem e o leite fica rosa)
  const esmaga1 = g ? 0.15 : ramp(t, cue("lamina_esmaga"), 3.2);
  const rosa = fase === 1 ? (g ? 0.55 : 0.2 + 0.6 * ramp(t, cue("lamina_esmaga"), 5)) : fase === 2 ? 0 : 0.7 * ramp(t, cue("gelo_cima") + 1.0, 3);
  // fase 3: enche em ordem
  const enche = fase === 3 ? ramp(t, cue("liquido_primeiro") - 0.1, 1.2) : 0;
  const frutaCai = fase === 3 ? ramp(t, cue("liquido_primeiro") + 1.3, 1.1) : 0;
  const geloCai = fase === 3 ? ramp(t, cue("gelo_cima") - 0.1, 0.9) : 0;
  // bolsão de ar (fase 2)
  const bolsao = fase === 2 ? ramp(t, cue("bolsao_ar") - 0.2, 1.0) : 0;
  const trava = fase === 2 ? ramp(t, cue("mistura_trava"), 0.6) : 0;
  // tampa: aberta enquanto entra o gelo (fase 3)
  const aberta = fase === 3 ? ramp(t, cue("liquido_primeiro") - 0.1, 0.6) * (1 - ramp(t, cue("gelo_cima") + 0.7, 0.5)) : 0;
  // destaques
  const bProm = g ? 0 : pulso(t, cue("erro_promessa") - 0.1, 0.25, 1.4, 0.5);
  const bCorte = g ? 0 : pulso(t, cue("corte") - 0.1, 0.25, 1.6, 0.5);
  const bMotor = g ? 0 : Math.max(pulso(t, cue("motor_gira") - 0.1, 0.2, 1.6, 0.5), pulso(t, cue("passo_1") - 0.1, 0.2, 1.4, 0.5));
  const bLamina = g ? 0 : Math.max(pulso(t, cue("passo_2") - 0.1, 0.2, 1.2, 0.4), pulso(t, cue("lamina_esmaga") - 0.1, 0.2, 1.8, 0.5));
  const bEsmaga = g ? 0 : pulso(t, cue("lamina_esmaga") - 0.05, 0.15, 1.8, 0.5);
  const bCopo = g ? 0 : pulso(t, cue("passo_3") - 0.1, 0.2, 1.4, 0.5);
  const bRede = g ? 0.5 : Math.max(pulso(t, cue("redemoinho_forma") - 0.1, 0.25, 2.0, 0.6), pulso(t, cue("comida_desce") - 0.1, 0.25, 1.8, 0.6));
  const bDesce = g ? 0 : pulso(t, cue("comida_desce") - 0.1, 0.25, 1.8, 0.6);
  const bErro = fase === 2 ? Math.max(pulso(t, cue("erro_revela") - 0.1, 0.2, 1.4, 0.5), pulso(t, cue("gelo_fundo") - 0.1, 0.2, 2.4, 0.5)) : 0;
  const bBolsao = fase === 2 ? pulso(t, cue("bolsao_ar") - 0.1, 0.25, 2.4, 0.5) : 0;
  const bTrava = fase === 2 ? ramp(t, cue("mistura_trava") - 0.05, 0.3) : 0;
  const bLiq = fase === 3 ? pulso(t, cue("liquido_primeiro") - 0.1, 0.2, 1.8, 0.5) : 0;
  const bGelo = fase === 3 ? pulso(t, cue("gelo_cima") - 0.1, 0.2, 1.8, 0.5) : 0;
  return { g, fase, v, ang, circ, vort, esmaga1, rosa, enche, frutaCai, geloCai, bolsao, trava, aberta,
    bProm, bCorte, bMotor, bLamina, bEsmaga, bCopo, bRede, bDesce, bErro, bBolsao, bTrava, bLiq, bGelo };
}

// ---------- câmera ----------
type Cam = { az: number; el: number; dist: number; tx: number; ty: number; tz: number };
type Shot = { at: number; a: Cam; b: Cam; dur?: number };
const C = (az: number, el: number, dist: number, tx: number, ty: number, tz: number): Cam => ({ az, el: el + 0.18, dist: dist * 2.0, tx: tx * S, ty: ty * S, tz: tz * S });

function shots(cue: Cue): Shot[] {
  const he = hookEnd(cue);
  const fp = fimP2(cue);
  const list: Shot[] = [
    // gancho: já em corte, o redemoinho e a fruta girando
    { at: 0, a: C(0.28, 0.16, 3.6, 0, 2.4, 0), b: C(0.16, 0.15, 3.3, 0, 2.4, 0), dur: he },
    { at: he, a: C(-0.35, 0.2, 4.6, 0, 2.2, 0), b: C(-0.25, 0.19, 4.3, 0, 2.2, 0) },
    { at: cue("erro_promessa") - 0.08, a: C(0.4, 0.24, 4.4, 0, 1.9, 0), b: C(0.3, 0.23, 4.1, 0, 1.9, 0) },
    // por dentro
    { at: cue("corte") - 0.08, a: C(-0.2, 0.16, 4.8, 0, 2.0, 0), b: C(-0.1, 0.15, 4.4, 0, 2.0, 0) },
    { at: cue("motor_gira") - 0.08, a: C(0.45, 0.06, 4.0, 0, 1.2, 0), b: C(0.35, 0.06, 3.7, 0, 1.2, 0) },
    { at: cue("passo_1") - 0.08, a: C(-0.4, 0.08, 4.2, 0, 1.3, 0), b: C(-0.3, 0.08, 3.9, 0, 1.3, 0) },
    // a lâmina
    { at: cue("passo_2") - 0.08, a: C(0.4, 0.2, 4.2, 0, 1.6, 0), b: C(0.3, 0.19, 3.9, 0, 1.6, 0) },
    { at: cue("lamina_esmaga") - 0.08, a: C(-0.3, 0.22, 4.0, 0, 1.6, 0), b: C(-0.22, 0.21, 3.7, 0, 1.6, 0) },
    // o copo e o redemoinho
    { at: cue("passo_3") - 0.08, a: C(0.35, 0.22, 4.8, 0, 2.4, 0), b: C(0.25, 0.21, 4.4, 0, 2.4, 0) },
    { at: cue("redemoinho_forma") - 0.08, a: C(-0.3, 0.3, 4.4, 0, 2.6, 0), b: C(-0.2, 0.29, 4.1, 0, 2.6, 0) },
    { at: cue("comida_desce") - 0.08, a: C(0.3, 0.2, 4.6, 0, 2.2, 0), b: C(0.2, 0.19, 4.3, 0, 2.2, 0) },
    // o erro
    { at: cue("erro_revela") - 0.08, a: C(-0.35, 0.22, 5.0, 0, 2.0, 0), b: C(-0.25, 0.21, 4.6, 0, 2.0, 0) },
    { at: cue("gelo_fundo") - 0.08, a: C(0.3, 0.14, 4.2, 0, 1.7, 0), b: C(0.22, 0.14, 3.9, 0, 1.7, 0) },
    { at: cue("bolsao_ar") - 0.08, a: C(-0.3, 0.16, 4.2, 0, 1.6, 0), b: C(-0.22, 0.15, 3.9, 0, 1.6, 0) },
    { at: cue("mistura_trava") - 0.08, a: C(0.35, 0.12, 4.6, 0, 1.4, 0), b: C(0.25, 0.12, 4.3, 0, 1.4, 0) },
    // fim (cartelas em cima): o liquidificador no meio-baixo, enchendo na ordem certa
    { at: fp - 0.05, a: C(0.35, 0.24, 6.0, 0, 2.1, 0), b: C(0.25, 0.23, 5.6, 0, 2.1, 0) },
    { at: cue("end") - 0.05, a: C(0.5, 0.24, 6.4, 0, 2.1, 0), b: C(0.0, 0.24, 6.4, 0, 2.1, 0), dur: 5 },
  ];
  // com título: alvo mais alto e mais longe (o liquidificador ocupa do meio da tela para baixo)
  const alto = (c: Cam): Cam => ({ ...c, ty: Math.max(c.ty + 0.2, 1.6), dist: 6.4 });
  return list.filter((s) => s.at < 900).map((s) => ({ ...s, a: alto(s.a), b: alto(s.b) })).sort((x, y) => x.at - y.at);
}

// closes: valem quando não há título na tela
function perto(cue: Cue): Shot[] {
  const he = hookEnd(cue);
  const list: Shot[] = [
    { at: 0, a: C(0.25, 0.18, 2.8, 0, 2.6, 0), b: C(0.15, 0.17, 2.6, 0, 2.6, 0) },
    { at: he, a: C(-0.3, 0.2, 4.0, 0, 2.2, 0), b: C(-0.22, 0.19, 3.7, 0, 2.2, 0) },
    // o fundo do copo (onde mora o erro)
    { at: cue("erro_promessa") + 0.8, a: C(0.3, 0.12, 3.0, 0, 1.5, 0), b: C(0.22, 0.12, 2.8, 0, 1.5, 0) },
    // o motor por dentro
    { at: cue("passo_1") + 1.0, a: C(0.35, 0.04, 2.6, 0, 0.7, 0), b: C(0.27, 0.04, 2.4, 0, 0.7, 0) },
    // a lâmina esmagando
    { at: cue("lamina_esmaga") + 0.8, a: C(-0.3, 0.16, 2.6, 0, 1.6, 0), b: C(-0.22, 0.15, 2.4, 0, 1.6, 0) },
    // o redemoinho de cima
    { at: cue("redemoinho_forma") + 1.0, a: C(0.3, 0.36, 3.0, 0, 2.8, 0), b: C(0.22, 0.35, 2.8, 0, 2.8, 0) },
    // o gelo no fundo
    { at: cue("gelo_fundo") + 0.9, a: C(-0.3, 0.14, 2.8, 0, 1.7, 0), b: C(-0.22, 0.14, 2.6, 0, 1.7, 0) },
    // o bolsão em volta da lâmina
    { at: cue("bolsao_ar") + 1.0, a: C(0.3, 0.1, 2.6, 0, 1.5, 0), b: C(0.22, 0.1, 2.4, 0, 1.5, 0) },
    // a mistura empacada
    { at: cue("mistura_trava") + 0.9, a: C(-0.3, 0.14, 3.2, 0, 1.6, 0), b: C(-0.22, 0.13, 3.0, 0, 1.6, 0) },
  ];
  const longe = (c: Cam): Cam => ({ ...c, dist: c.dist * 1.1 });
  return list.filter((s) => s.at < 900).map((s, i) => (i === 1 ? s : { ...s, a: longe(s.a), b: longe(s.b) })).sort((x, y) => x.at - y.at);
}

export const impactos = (cue: Cue) => [cue("hook_liquidificador"), cue("corte"), cue("motor_gira"), cue("lamina_esmaga"), cue("redemoinho_forma"), cue("erro_revela"), cue("bolsao_ar"), cue("mistura_trava"), cue("gelo_cima")];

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
function bancadaTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d")!;
  const r = rng(31);
  g.fillStyle = "#cfc8bb";
  g.fillRect(0, 0, 512, 512);
  for (let k = 0; k < 900; k++) {
    const tom = 150 + Math.floor(r() * 70);
    g.fillStyle = `rgba(${tom},${tom - 6},${tom - 16},${0.25 + r() * 0.3})`;
    g.fillRect(r() * 512, r() * 512, 1 + r() * 3, 1 + r() * 3);
  }
  for (let k = 0; k < 8; k++) {
    g.strokeStyle = `rgba(120,110,96,${0.08 + r() * 0.08})`;
    g.lineWidth = 1 + r() * 2;
    g.beginPath();
    g.moveTo(r() * 512, 0);
    g.bezierCurveTo(r() * 512, 170, r() * 512, 340, r() * 512, 512);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// perfil do vidro do copo (parede de dentro) e de fora
const perfilCopo = (esp: number): THREE.Vector2[] => {
  const pts: THREE.Vector2[] = [new THREE.Vector2(0.001, YB - 0.06 - esp)];
  pts.push(new THREE.Vector2(R0 - 0.1 + esp, YB - 0.06 - esp), new THREE.Vector2(R0 + esp, YB + 0.04));
  for (let i = 1; i <= 10; i++) {
    const y = mix(YB + 0.04, YT, i / 10);
    pts.push(new THREE.Vector2(rj(y) + esp, y));
  }
  pts.push(new THREE.Vector2(rj(YT) + esp + 0.06, YT + 0.04));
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
// base (perfil de fora)
const perfilBase = (): THREE.Vector2[] => [
  new THREE.Vector2(0.001, 0.0),
  new THREE.Vector2(R_BASE - 0.06, 0.0),
  new THREE.Vector2(R_BASE, 0.08),
  new THREE.Vector2(R_BASE - 0.02, 0.5),
  new THREE.Vector2(R_BASE - 0.12, H_BASE - 0.05),
  new THREE.Vector2(R_BASE - 0.22, H_BASE),
  new THREE.Vector2(0.001, H_BASE),
];

// superfície do líquido com o redemoinho: altura em função do raio
const superficie = (nivel: number, prof: number, r: number) => nivel + prof * 0.3 * Math.pow(r / rj(nivel), 2) - prof * Math.exp(-Math.pow(r / 0.32, 2));
// volume do líquido (metade de trás, por torno) e a face da seção
function liquidoGeo(y0: number, nivel: number, prof: number) {
  const pts: THREE.Vector2[] = [new THREE.Vector2(0.001, y0)];
  const n = 14;
  for (let i = 0; i <= 8; i++) {
    const y = mix(y0, nivel, i / 8);
    pts.push(new THREE.Vector2(rj(y) - 0.03, y));
  }
  for (let i = n; i >= 0; i--) {
    const r = (rj(nivel) - 0.03) * (i / n);
    pts.push(new THREE.Vector2(Math.max(0.001, r), Math.max(y0 + 0.02, superficie(nivel, prof, r))));
  }
  const volume = new THREE.LatheGeometry(pts, 48);
  const s = new THREE.Shape();
  s.moveTo(-(rj(y0) - 0.03), y0);
  s.lineTo(rj(y0) - 0.03, y0);
  for (let i = 1; i <= 8; i++) {
    const y = mix(y0, nivel, i / 8);
    s.lineTo(rj(y) - 0.03, y);
  }
  for (let i = n; i >= -n; i--) {
    const r = (rj(nivel) - 0.03) * (i / n);
    s.lineTo(r, Math.max(y0 + 0.02, superficie(nivel, prof, Math.abs(r))));
  }
  for (let i = 8; i >= 1; i--) {
    const y = mix(y0, nivel, i / 8);
    s.lineTo(-(rj(y) - 0.03), y);
  }
  return { volume, secao: new THREE.ShapeGeometry(s, 4) };
}

const AZUL = new THREE.Color("#7fc4ff");
const OURO = new THREE.Color("#F1C46B");
const VERM = new THREE.Color("#E8573F");
const COBRE = new THREE.Color("#c77a3a");
const LEITE = new THREE.Color("#f2ebe0");
const ROSA = new THREE.Color("#e98a9c");
const MORANGO = new THREE.Color("#d2283c");

// caminho do redemoinho: desce pelo meio até a lâmina, sai pelo fundo até a parede, sobe pela parede e volta pela superfície
function caminho(u: number, nivel: number, prof: number): [number, number] {
  const top = nivel - 0.15;
  const k = ((u % 1) + 1) % 1;
  if (k < 0.3) {
    const q = k / 0.3;
    return [0.12 + 0.08 * Math.sin(q * 3), mix(top - prof * 0.6, Y_LAM + 0.12, q)];
  }
  if (k < 0.45) {
    const q = (k - 0.3) / 0.15;
    return [mix(0.2, rj(Y_LAM + 0.1) - 0.16, q), Y_LAM + 0.12 + 0.05 * q];
  }
  if (k < 0.8) {
    const q = (k - 0.45) / 0.35;
    const y = mix(Y_LAM + 0.17, top, q);
    return [rj(y) - 0.17, y];
  }
  const q = (k - 0.8) / 0.2;
  return [mix(rj(top) - 0.17, 0.2, q), top - prof * 0.3 * q];
}

// ---------- cena ----------
export const Liquidificador3D: React.FC<{ cues: Record<string, number>; modo?: string }> = ({ cues }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const cue: Cue = (k) => cues[k] ?? 999;
  const e = estado(t, cue);

  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, -1), 0), []);
  const clip = useMemo(() => [plane], [plane]);
  const tex = useMemo(() => {
    const m = bancadaTexture();
    m.repeat.set(3, 3);
    return { m };
  }, []);

  const geo = useMemo(() => {
    const pb = perfilBase();
    const dentro = perfilCopo(0);
    return {
      base: new THREE.LatheGeometry(pb, 72),
      copoFora: new THREE.LatheGeometry(perfilCopo(0.07), 72),
      secBaseL: new THREE.ShapeGeometry(faixa(pb.slice(0, 6), -0.07, -1), 8),
      secBaseR: new THREE.ShapeGeometry(faixa(pb.slice(0, 6), -0.07, 1), 8),
      secCopoL: new THREE.ShapeGeometry(faixa(dentro, 0.07, -1), 8),
      secCopoR: new THREE.ShapeGeometry(faixa(dentro, 0.07, 1), 8),
    };
  }, []);

  // pedaços de fruta (fase 1 e 3) e cubos de gelo
  const frutas = useMemo(() => {
    const r = rng(13);
    return Array.from({ length: 16 }, (_, i) => ({ u: r(), a: r() * Math.PI * 2, s: 0.12 + r() * 0.06, rx: r() * 3, ry: r() * 3, i, cor: r() < 0.7 ? MORANGO : new THREE.Color("#f3d36b") }));
  }, []);
  const gelos = useMemo(() => {
    const r = rng(7);
    return Array.from({ length: 12 }, (_, i) => ({ u: r(), a: -Math.PI * (0.08 + 0.84 * r()), rr: 0.1 + r() * 0.42, yy: r(), rx: r() * 3, ry: r() * 3, s: 0.22 + r() * 0.06, i }));
  }, []);
  const faiscas = useMemo(() => {
    const r = rng(51);
    return Array.from({ length: 26 }, () => ({ a: -Math.PI * r(), v: 0.4 + r() * 0.5, ph: r(), up: (r() - 0.3) * 0.5 }));
  }, []);
  const bolhas = useMemo(() => {
    const r = rng(61);
    return Array.from({ length: 22 }, () => ({ a: -Math.PI * r(), rr: 0.15 + r() * 0.45, y: r(), ph: r(), s: 0.03 + r() * 0.03 }));
  }, []);
  const poeiraAr = useMemo(() => {
    const r = rng(9);
    return Array.from({ length: 36 }, () => ({ p: [r() * 8 - 4, r() * 4, r() * 4 - 2.4], v: [(r() - 0.5) * 0.04, 0.015 + r() * 0.03, (r() - 0.5) * 0.03], s: 0.006 + r() * 0.01, ph: r() * 6 }));
  }, []);

  // líquido do momento
  let y0 = YB;
  let nivel = 3.35;
  if (e.fase === 2) {
    y0 = 2.15;
    nivel = 3.3;
  } else if (e.fase === 3) {
    nivel = mix(YB + 0.02, 2.55, e.enche) + 0.35 * e.frutaCai + 0.35 * e.geloCai;
  }
  const prof = 0.95 * e.vort * (e.fase === 3 ? 0.9 : 1);
  const temLiq = nivel - y0 > 0.05;
  const kY0 = Math.round(y0 * 50);
  const kNv = Math.round(nivel * 50);
  const kPf = Math.round(prof * 40);
  const liq = useMemo(() => liquidoGeo(kY0 / 50, Math.max(kY0 / 50 + 0.06, kNv / 50), kPf / 40), [kY0, kNv, kPf]);
  const corLiq = LEITE.clone().lerp(ROSA, e.rosa);

  const { cam, livre } = camera(t, cue);
  const yTopo = YT + 0.45 + 0.9 * e.aberta;
  const altos: THREE.Vector3[] = [W(0, yTopo, 0), W(-R1, YT + 0.2, 0), W(R1 + 0.35 * e.aberta, YT + 0.2 + 0.6 * e.aberta, 0), W(R1 + 0.3, YT - 0.4, 0)];
  const foco = [W(0, 0.0, 0)];

  const lamCor = e.bTrava > 0.3 ? VERM : OURO;
  const lamBrilho = 0.9 * e.bLamina + 0.6 * e.bTrava + 0.35 * e.bBolsao;
  const motorQuente = e.bTrava;
  // tampa
  const yTampa = YT + 0.02 + 0.8 * e.aberta;
  const xTampa = 0.45 * e.aberta;
  const semClipTampa = e.aberta > 0.3;
  const blur = clamp01((e.v - 0.35) / 0.4);

  return (
    <>
      <CameraRig cam={cam} baixo={300} altos={altos} foco={foco} ativo={livre} />
      <color attach="background" args={["#1a1816"]} />
      <hemisphereLight args={["#f4efe6", "#2a2622", 0.85]} />
      <directionalLight position={[5, 9, 8]} intensity={1.25} color="#fff1dc" />
      <directionalLight position={[-7, 5, 6]} intensity={0.55} color="#c9d6e6" />
      <directionalLight position={[4, 3, -6]} intensity={0.45} color="#dfe6ee" />
      <pointLight position={[0, 0.6 * S, 0.9]} intensity={0.9 * e.bMotor + 1.2 * motorQuente} distance={2.2} decay={2} color={motorQuente > 0.3 ? "#ff6a4a" : "#ffc27a"} />
      <pointLight position={[0, Y_LAM * S, 0.8]} intensity={0.8 * e.bLamina + 1.1 * e.bBolsao} distance={2.0} decay={2} color={e.fase === 2 ? "#7fb8ff" : "#ffd28a"} />
      <pointLight position={[0.3, 2.6 * S, 1.6]} intensity={1.0} distance={4} decay={2} color="#fff1dc" />

      {/* bancada de pedra clara */}
      <mesh position={[0, -0.002, -0.5]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[12, 8]} />
        <meshStandardMaterial map={tex.m} roughness={0.6} />
      </mesh>
      {/* morangos e uma caixinha de leite ao fundo, para dar escala */}
      <group position={[-1.7, 0, -1.1]}>
        {[[0, 0], [0.22, 0.1], [0.08, 0.24]].map(([x, z], i) => (
          <mesh key={`mo${i}`} position={[x, 0.09, z]} rotation={[0.3, i, 0.2]}>
            <coneGeometry args={[0.09, 0.2, 10]} />
            <meshStandardMaterial color="#c8202f" roughness={0.45} />
          </mesh>
        ))}
      </group>
      <mesh position={[1.75, 0.42, -1.3]}>
        <boxGeometry args={[0.42, 0.84, 0.42]} />
        <meshStandardMaterial color="#eef1f4" roughness={0.5} />
      </mesh>
      <mesh position={[1.75, 0.5, -1.088]}>
        <planeGeometry args={[0.36, 0.3]} />
        <meshStandardMaterial color="#3d78c2" roughness={0.5} />
      </mesh>

      <group scale={S}>
        {/* base em corte (plástico grafite) */}
        <mesh geometry={geo.base}>
          <meshStandardMaterial color="#3a3d42" roughness={0.4} metalness={0.1} clippingPlanes={clip} side={THREE.FrontSide} />
        </mesh>
        <mesh geometry={geo.base} scale={[0.94, 0.96, 0.94]}>
          <meshStandardMaterial color="#191b1e" roughness={0.9} clippingPlanes={clip} side={THREE.BackSide} />
        </mesh>
        {[geo.secBaseL, geo.secBaseR].map((g, i) => (
          <mesh key={`sb${i}`} geometry={g} position={[0, 0, 0.004]}>
            <meshStandardMaterial color="#555a61" roughness={0.6} side={THREE.DoubleSide} emissive={OURO} emissiveIntensity={0.35 * e.bCorte} />
          </mesh>
        ))}
        {/* botão giratório na lateral */}
        <mesh position={[-R_BASE + 0.02, 0.5, -0.35]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.16, 0.16, 0.1, 24]} />
          <meshStandardMaterial color="#c9ccd0" roughness={0.3} metalness={0.6} />
        </mesh>

        {/* motor: bobinas de cobre (estator), rotor girando, ventoinha embaixo */}
        <group position={[0, 0.28, 0]}>
          <mesh position={[0, 0.28, 0]}>
            <cylinderGeometry args={[0.5, 0.5, 0.5, 40, 1, true]} />
            <meshStandardMaterial color="#6d7177" roughness={0.4} metalness={0.7} clippingPlanes={clip} side={THREE.DoubleSide} />
          </mesh>
          {Array.from({ length: 6 }, (_, i) => (
            <mesh key={`bo${i}`} position={[0, 0.08 + i * 0.08, 0]} rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[0.41, 0.035, 8, 40]} />
              <meshStandardMaterial color={COBRE} roughness={0.35} metalness={0.8} clippingPlanes={clip}
                emissive={motorQuente > 0.3 ? VERM : OURO} emissiveIntensity={0.9 * e.bMotor + 0.8 * motorQuente} />
            </mesh>
          ))}
          <group rotation={[0, -e.ang, 0]}>
            <mesh position={[0, 0.28, 0]}>
              <cylinderGeometry args={[0.24, 0.24, 0.46, 24]} />
              <meshStandardMaterial color="#8b9097" roughness={0.3} metalness={0.8} />
            </mesh>
            {Array.from({ length: 8 }, (_, i) => (
              <mesh key={`ro${i}`} position={[Math.cos((i / 8) * Math.PI * 2) * 0.245, 0.28, Math.sin((i / 8) * Math.PI * 2) * 0.245]} rotation={[0, -(i / 8) * Math.PI * 2, 0]}>
                <boxGeometry args={[0.02, 0.44, 0.06]} />
                <meshStandardMaterial color="#c77a3a" roughness={0.4} metalness={0.7} emissive={OURO} emissiveIntensity={0.5 * e.bMotor} />
              </mesh>
            ))}
            {/* ventoinha */}
            {Array.from({ length: 6 }, (_, i) => (
              <mesh key={`ve${i}`} position={[Math.cos((i / 6) * Math.PI * 2) * 0.2, -0.12, Math.sin((i / 6) * Math.PI * 2) * 0.2]} rotation={[0.5, -(i / 6) * Math.PI * 2, 0]}>
                <boxGeometry args={[0.28, 0.02, 0.1]} />
                <meshStandardMaterial color="#2a2c30" roughness={0.6} />
              </mesh>
            ))}
            {/* eixo até o acoplamento */}
            <mesh position={[0, 0.65, 0]}>
              <cylinderGeometry args={[0.05, 0.05, 0.9, 12]} />
              <meshStandardMaterial color="#d8dbe0" roughness={0.2} metalness={0.9} emissive={OURO} emissiveIntensity={0.5 * e.bMotor} />
            </mesh>
            {/* acoplamento em estrela */}
            {Array.from({ length: 6 }, (_, i) => (
              <mesh key={`ac${i}`} position={[Math.cos((i / 6) * Math.PI * 2) * 0.12, 0.84, Math.sin((i / 6) * Math.PI * 2) * 0.12]} rotation={[0, -(i / 6) * Math.PI * 2, 0]}>
                <boxGeometry args={[0.14, 0.12, 0.07]} />
                <meshStandardMaterial color="#9aa0a8" roughness={0.3} metalness={0.8} emissive={OURO} emissiveIntensity={0.6 * e.bMotor} />
              </mesh>
            ))}
          </group>
          {/* calor do motor empacado */}
          {motorQuente > 0.05 &&
            Array.from({ length: 8 }, (_, i) => {
              const k = (t * 0.6 + i / 8) % 1;
              return (
                <mesh key={`mq${i}`} position={[Math.sin(i * 2.3) * 0.35, 0.55 + k * 0.5, -0.1 - (i % 3) * 0.1]} scale={1 + k}>
                  <sphereGeometry args={[0.05, 8, 6]} />
                  <meshBasicMaterial color="#ff7a4a" transparent opacity={0.6 * motorQuente * Math.sin(k * Math.PI)} blending={THREE.AdditiveBlending} depthWrite={false} />
                </mesh>
              );
            })}
        </group>

        {/* colar do copo (encaixe na base) */}
        <mesh position={[0, H_BASE + 0.14, 0]}>
          <cylinderGeometry args={[R0 + 0.18, R0 + 0.22, 0.28, 40, 1, true]} />
          <meshStandardMaterial color="#26282c" roughness={0.5} clippingPlanes={clip} side={THREE.DoubleSide} />
        </mesh>

        {/* copo de vidro em corte */}
        <mesh geometry={geo.copoFora}>
          <meshStandardMaterial color="#dfe9ee" roughness={0.08} metalness={0.1} transparent opacity={0.22} clippingPlanes={clip} side={THREE.DoubleSide}
            emissive={OURO} emissiveIntensity={0.25 * e.bCopo} depthWrite={false} />
        </mesh>
        {[geo.secCopoL, geo.secCopoR].map((g, i) => (
          <mesh key={`sc${i}`} geometry={g} position={[0, 0, 0.006]}>
            <meshStandardMaterial color="#e8f2f6" roughness={0.15} transparent opacity={0.7} side={THREE.DoubleSide} emissive={OURO} emissiveIntensity={0.25 * e.bCorte + 0.9 * e.bCopo} />
          </mesh>
        ))}

        {/* lâmina em cruz (2 pás para cima, 2 retas) */}
        <group position={[0, Y_LAM, 0]} rotation={[0, -e.ang, 0]}>
          <mesh position={[0, -0.1, 0]}>
            <cylinderGeometry args={[0.1, 0.12, 0.2, 16]} />
            <meshStandardMaterial color="#bfc4ca" roughness={0.2} metalness={0.9} />
          </mesh>
          {[0, 1, 2, 3].map((i) => (
            <mesh key={`la${i}`} position={[Math.cos((i * Math.PI) / 2) * 0.28, i % 2 ? 0.06 : 0, Math.sin((i * Math.PI) / 2) * 0.28]} rotation={[0, -(i * Math.PI) / 2, i % 2 ? 0.45 : -0.08]}>
              <boxGeometry args={[0.48, 0.025, 0.11]} />
              <meshStandardMaterial color="#e2e6ea" roughness={0.15} metalness={0.95} emissive={lamCor} emissiveIntensity={lamBrilho} />
            </mesh>
          ))}
        </group>
        {/* disco de borrão da lâmina girando rápido */}
        {blur > 0.02 && (
          <mesh position={[0, Y_LAM + 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.12, 0.54, 48, 1, Math.PI, Math.PI]} />
            <meshBasicMaterial color={e.fase === 2 && e.bTrava > 0.3 ? "#ff8a6a" : "#f4f6f8"} transparent opacity={0.22 * blur} side={THREE.DoubleSide} depthWrite={false} />
          </mesh>
        )}
        {/* anel vermelho do erro prometido (alfinete) e do erro revelado, em volta da lâmina */}
        {Math.max(e.bProm, e.bErro, e.bTrava * 0.8) > 0.03 && (
          <mesh position={[0, Y_LAM + 0.05, 0.02]} scale={0.9 + 0.25 * ((t * 0.8) % 1)}>
            <torusGeometry args={[0.62, 0.03, 8, 40]} />
            <meshBasicMaterial color="#E8573F" transparent opacity={0.9 * Math.max(e.bProm, e.bErro, e.bTrava * 0.8) * (1 - ((t * 0.8) % 1) * 0.6)} depthWrite={false} />
          </mesh>
        )}

        {/* líquido (metade de trás + face da seção) */}
        {temLiq && (
          <>
            <mesh geometry={liq.volume}>
              <meshStandardMaterial color={corLiq} roughness={0.3} clippingPlanes={clip} side={THREE.BackSide} transparent opacity={0.92} />
            </mesh>
            <mesh geometry={liq.secao} position={[0, 0, 0.003]}>
              <meshStandardMaterial color={corLiq} roughness={0.35} transparent opacity={0.62} depthWrite={false} side={THREE.DoubleSide}
                emissive={OURO} emissiveIntensity={0.08 + 0.25 * Math.max(e.bLiq, e.bRede * 0.6)} />
            </mesh>
          </>
        )}

        {/* setas douradas do redemoinho: descem pelo meio e sobem pela parede */}
        {Array.from({ length: 10 }, (_, j) => {
          const on = Math.max(e.bRede, e.bDesce, e.bCopo * 0.6) * e.vort;
          if (on < 0.03 || !temLiq) return null;
          const u = e.circ * 1.4 + j / 10;
          const [r, y] = caminho(u, nivel, prof);
          const k = ((u % 1) + 1) % 1;
          const lado = j % 2 ? -1 : 1;
          const rot = k < 0.3 ? Math.PI : k < 0.45 ? (-lado * Math.PI) / 2 : k < 0.8 ? 0 : (lado * Math.PI) / 2;
          return (
            <mesh key={`sr${j}`} position={[lado * r, y, 0.03]} rotation={[0, 0, rot]}>
              <coneGeometry args={[0.07, 0.2, 4]} />
              <meshBasicMaterial color="#F1C46B" transparent opacity={0.95 * on} depthWrite={false} />
            </mesh>
          );
        })}

        {/* fruta: gira no redemoinho (fase 1 e 3), diminui quando a lâmina esmaga */}
        {e.fase !== 2 &&
          frutas.map((p) => {
            let x = 0;
            let y = 0;
            let z = 0;
            let tam = 1;
            if (e.fase === 1) {
              const u = p.u + e.circ * (0.9 + 0.2 * (p.i % 3));
              const [r, yy] = caminho(u, nivel, prof);
              const a = p.a + e.circ * 6;
              x = Math.cos(a) * r;
              z = -Math.abs(Math.sin(a) * r) - 0.02;
              y = e.v < 0.05 && !e.g ? mix(yy, YB + 0.25 + (p.i % 4) * 0.22, 0.6) : yy;
              tam = mix(1, 0.4, e.esmaga1);
            } else {
              const cai = clamp01((e.frutaCai - (p.i % 5) * 0.08) / 0.6);
              if (cai <= 0.001) return null;
              if (e.v > 0.05) {
                const u = p.u + e.circ * (0.9 + 0.2 * (p.i % 3));
                const [r, yy] = caminho(u, nivel, prof);
                const a = p.a + e.circ * 6;
                x = Math.cos(a) * r;
                z = -Math.abs(Math.sin(a) * r) - 0.02;
                y = yy;
                tam = mix(1, 0.5, ramp(t, cue("gelo_cima") + 1.2, 3));
              } else {
                const rr = 0.15 + (p.i % 4) * 0.13;
                x = Math.cos(p.a) * rr;
                z = -Math.abs(Math.sin(p.a) * rr) - 0.02;
                y = mix(YT + 0.8, 2.15 + (p.i % 3) * 0.14, easeOut(cai));
              }
            }
            return (
              <mesh key={`fr${p.i}`} position={[x, y, z]} rotation={[p.rx + e.circ * 4, p.ry + e.circ * 3, 0]} scale={p.s * tam}>
                <icosahedronGeometry args={[1, 0]} />
                <meshStandardMaterial color={p.cor} roughness={0.45} flatShading clippingPlanes={clip}
                  emissive={e.bDesce > 0.3 ? OURO : p.cor} emissiveIntensity={0.08 + 0.45 * e.bDesce} />
              </mesh>
            );
          })}
        {/* lascas da fruta esmagada na lâmina */}
        {e.bEsmaga > 0.03 &&
          faiscas.map((f, i) => {
            const k = (t * 1.6 + f.ph) % 1;
            const r = 0.3 + k * f.v;
            return (
              <mesh key={`fa${i}`} position={[Math.cos(f.a) * r, Y_LAM + 0.05 + k * f.up, Math.sin(f.a) * r]} scale={1 - 0.6 * k}>
                <sphereGeometry args={[0.035, 6, 6]} />
                <meshBasicMaterial color={i % 3 ? "#ff5a6e" : "#F1C46B"} transparent opacity={0.95 * e.bEsmaga * (1 - k)} blending={THREE.AdditiveBlending} depthWrite={false} />
              </mesh>
            );
          })}

        {/* gelo: fase 2 = empilhado no fundo, parado; fase 3 = cai por cima e depois gira */}
        {e.fase !== 1 &&
          gelos.map((p) => {
            let x = 0;
            let y = 0;
            let z = 0;
            let tam = 1;
            let rot = 0;
            if (e.fase === 2) {
              const cam1 = Math.floor(p.i / 4);
              y = YB + 0.28 + cam1 * 0.26 + p.yy * 0.06;
              const rr = Math.min(p.rr, rj(y) - 0.2);
              x = Math.cos(p.a) * rr;
              z = Math.sin(p.a) * rr;
              rot = p.ry;
            } else {
              const cai = clamp01((e.geloCai - (p.i % 6) * 0.07) / 0.55);
              if (cai <= 0.001) return null;
              if (e.v > 0.05) {
                const u = p.u + e.circ * 0.8;
                const [r, yy] = caminho(u, nivel, prof);
                const a = p.a + e.circ * 5;
                x = Math.cos(a) * r;
                z = -Math.abs(Math.sin(a) * r) - 0.02;
                y = yy;
                tam = mix(1, 0.35, ramp(t, cue("gelo_cima") + 1.2, 3.5));
                rot = e.circ * 4;
              } else {
                const rr = Math.min(p.rr, 0.6);
                x = Math.cos(p.a) * rr;
                z = Math.sin(p.a) * rr;
                y = mix(YT + 1.0, 2.75 + (p.i % 3) * 0.16, easeOut(cai));
                rot = p.ry + (1 - cai) * 2;
              }
            }
            return (
              <mesh key={`ge${p.i}`} position={[x, y, z]} rotation={[p.rx + rot, rot, 0]} scale={p.s * tam}>
                <boxGeometry args={[1, 1, 1]} />
                <meshStandardMaterial color="#e8f6ff" roughness={0.1} transparent opacity={0.85} clippingPlanes={clip}
                  emissive={e.fase === 2 && e.bErro > 0.2 ? VERM : AZUL} emissiveIntensity={0.25 + 0.5 * Math.max(e.bErro, e.bGelo)} />
              </mesh>
            );
          })}

        {/* bolsão de ar em volta da lâmina (o erro) */}
        {e.bolsao > 0.02 && (
          <>
            <mesh position={[0, Y_LAM + 0.12, 0]} scale={[0.62 * e.bolsao, 0.42 * e.bolsao, 0.62 * e.bolsao]}>
              <sphereGeometry args={[1, 32, 20]} />
              <meshStandardMaterial color="#bfe2ff" roughness={0.1} transparent opacity={0.28} clippingPlanes={clip} side={THREE.DoubleSide}
                emissive={AZUL} emissiveIntensity={0.5 + 0.6 * e.bBolsao} depthWrite={false} />
            </mesh>
            <mesh position={[0, Y_LAM + 0.12, 0.008]} scale={[0.62 * e.bolsao, 0.42 * e.bolsao, 1]}>
              <ringGeometry args={[0.92, 1, 48]} />
              <meshBasicMaterial color={e.bTrava > 0.3 ? "#ff8a6a" : "#cfe8ff"} transparent opacity={0.9 * e.bolsao} side={THREE.DoubleSide} depthWrite={false} />
            </mesh>
            {bolhas.map((b, i) => {
              const k = (t * 0.5 + b.ph) % 1;
              return (
                <mesh key={`bh${i}`} position={[Math.cos(b.a) * b.rr * e.bolsao, Y_LAM + 0.1 + (b.y - 0.5) * 0.5 * e.bolsao, Math.sin(b.a) * b.rr * e.bolsao]} scale={0.7 + 0.5 * Math.sin(k * Math.PI)}>
                  <sphereGeometry args={[b.s, 8, 6]} />
                  <meshBasicMaterial color="#dff0ff" transparent opacity={0.7 * e.bolsao} depthWrite={false} />
                </mesh>
              );
            })}
          </>
        )}

        {/* tampa do copo (abre enquanto entra o gelo) */}
        <group position={[xTampa, yTampa, 0]} rotation={[0, 0, -0.3 * e.aberta]}>
          <mesh position={[0, 0.08, 0]}>
            <cylinderGeometry args={[R1 + 0.1, R1 + 0.1, 0.16, 48, 1, true]} />
            <meshStandardMaterial color="#2c2f34" roughness={0.5} clippingPlanes={semClipTampa ? [] : clip} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, 0.16, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[R1 + 0.1, 48]} />
            <meshStandardMaterial color="#34383d" roughness={0.5} clippingPlanes={semClipTampa ? [] : clip} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, 0.26, 0]}>
            <cylinderGeometry args={[0.28, 0.3, 0.2, 24]} />
            <meshStandardMaterial color="#cfd6dc" roughness={0.2} transparent opacity={0.7} clippingPlanes={semClipTampa ? [] : clip} />
          </mesh>
        </group>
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
