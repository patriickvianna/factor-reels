// Cena 3D "O chaveiro não mede a sua chave" (Reels #99, parte 2 do #98, GUT #234). Tudo desenhado em código:
// máquina de copiar chave em corte, sobre a bancada: base com fuso e trilhos, carrinho com dois tornos (a chave original
// de latão atrás e a chave virgem prateada na frente), cabeçote que sobe e desce com a guia (atrás) e o disco de corte
// dentado (na frente), motor e correia, e a escova redonda do lado. Os tornos fecham, a virgem entra, o carrinho desliza
// com as duas juntas, a guia encosta e desce em cada vale da original, o disco desce junto e corta o mesmo vale na virgem
// (faíscas), os dentes da cópia acendem com a mesma altura, aparecem as farpinhas e a escova limpa a cópia.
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
// chave: lâmina ao longo de X (u = 0 na ponta), dentes para cima; mesmos dentes da chave certa do Reels #98
const BLADE = 3.0;
const BLADE_BOT = -0.38;
const PEAK = 0.3;
const TU = [0.4, 0.9, 1.4, 1.9, 2.4]; // posição de cada dente (u)
const BITS = [0.18, 0.02, 0.24, 0.08, 0.14]; // altura de cada vale
const KY = 0.25; // altura das chaves no mundo
const ZO = -0.8; // chave original (atrás)
const ZV = 0.8; // chave virgem (na frente)
const DISC_R = 0.58;
const RAISE = 0.8; // cabeçote erguido
const U0 = 2.85; // começo do corte (perto do ombro)
const U1 = 0.15; // fim do corte (perto da ponta)
const BRUSH_X = -3.2;
const BRUSH_R = 0.6;
const BRUSH_Y = KY + PEAK + BRUSH_R;
const ARM_Y = KY + PEAK + 2 * DISC_R + 0.12; // braço do cabeçote (logo acima do disco)
const MOTOR_X = 1.6;
const MOTOR_Y = KY + PEAK + DISC_R + 0.2;
const COL_TOP = ARM_Y + 0.55;

const perfil = (bits: number[]) => {
  const pts: [number, number][] = [[0, -0.22]];
  bits.forEach((h, i) => pts.push([TU[i] - 0.25, PEAK], [TU[i] - 0.06, h], [TU[i] + 0.06, h]));
  pts.push([TU[4] + 0.25, PEAK], [BLADE, PEAK]);
  return pts;
};
const ORIG = perfil(BITS);
const alturaEm = (pts: [number, number][], u: number) => {
  if (u < 0 || u > BLADE) return -9;
  for (let i = 1; i < pts.length; i++) {
    const [ua, ha] = pts[i - 1];
    const [ub, hb] = pts[i];
    if (u <= ub) return ub === ua ? hb : mix(ha, hb, (u - ua) / (ub - ua));
  }
  return PEAK;
};
const orig = (u: number) => alturaEm(ORIG, u);
// a virgem: ponta já moldada; o resto liso até o disco passar (corte = u >= uc)
const virgem = (u: number, uc: number) => (u < 0.15 ? orig(u) : u >= uc ? orig(u) : PEAK);

// ---------- câmera ----------
type Cue = (k: string) => number;
export const hookEnd = (cue: Cue) => Math.min(cue("hook_maquina") + 2.2, 3.0);
// início das cartelas do fim: cue "parte2" ou, sem ele, o começo da penúltima linha ("Por isso ... escova")
export const fimP2 = (cue: Cue) => Math.min(cue("parte2"), Math.max(cue("rebarba") + 1.9, cue("escova_limpa") - 3.5));

// ---------- mecanismo no instante t ----------
// u sob a guia/disco no corte; cx = deslocamento do carrinho; ponta da chave no mundo = cx - 1.5 (u = 1.5 - cx em x = 0)
function uCorte(t: number, cue: Cue): number {
  const gd = cue("guia_desce");
  const dc = Math.max(gd + 0.8, cue("disco_corta"));
  const da = Math.max(dc + 0.6, cue("dentes_aparecem"));
  const fim = Math.max(da + 1.2, cue("alturas_iguais") - 0.15);
  let u = U0;
  u = mix(u, 2.1, ramp(t, gd, dc - gd));
  u = mix(u, 1.62, ramp(t, dc, da - dc));
  u = mix(u, U1, ramp(t, da, fim - da));
  return u;
}
type Mec = { cx: number; uc: number; gy: number; jo: number; jb: number; vin: number; spin: number; cortando: number };
export function mecanismo(t: number, cue: Cue): Mec {
  const he = hookEnd(cue);
  if (t < he) {
    // gancho: a cópia sendo cortada, já em movimento
    const cx = mix(-0.25, 0.95, t / he);
    const u = 1.5 - cx;
    return { cx, uc: u, gy: KY + orig(u), jo: 1, jb: 1, vin: 0, spin: 1, cortando: 1 };
  }
  const jo = ramp(t, cue("tornos_fecham"), 0.6);
  const vin = 1 - ramp(t, cue("chave_virgem") - 0.15, 0.8);
  const jb = ramp(t, cue("chave_virgem") + 0.6, 0.5);
  // o carrinho desliza com as duas chaves: vai, volta e para no começo do corte
  const d = cue("carrinho_desliza");
  let cx = mix(0, 1.0, ramp(t, d, 0.6));
  cx = mix(cx, 1.5 - U0, ramp(t, d + 0.65, 0.9));
  const gd = cue("guia_desce");
  let u = 1.5 - cx;
  let uc = 99;
  if (t >= gd) {
    u = uCorte(t, cue);
    cx = 1.5 - u;
    uc = u;
  }
  // depois do corte: o cabeçote sobe; nas cartelas, o carrinho leva a cópia até a escova
  const sobe = ramp(t, cue("alturas_iguais") + 0.3, 0.7);
  const fp = fimP2(cue);
  const es = cue("escova_limpa");
  const vaiEscova = ramp(t, fp + 0.2, Math.max(0.8, es - fp - 0.3));
  cx = mix(cx, -1.4, ramp(t, cue("rebarba") - 0.75, 0.6)); // tira a cópia de baixo do cabeçote para ver as farpinhas
  cx = mix(cx, -2.9, vaiEscova) + 0.45 * Math.sin((t - es) * 4.2) * pulso(t, es, 0.3, 2.4, 0.6);
  const desce = ramp(t, cue("guia_encosta"), 0.6);
  const gy = mix(KY + PEAK + RAISE, KY + orig(t >= gd ? u : U0), desce * (1 - sobe));
  const spin = ramp(t, cue("disco_gira"), 0.8);
  const cortando = t >= gd ? 1 - ramp(t, cue("alturas_iguais") - 0.2, 0.3) : 0;
  return { cx, uc, gy, jo, jb, vin, spin, cortando };
}
// quantos dentes da cópia já foram cortados (contador dos títulos)
export const cortados = (t: number, cue: Cue) => {
  if (t < cue("guia_desce")) return 0;
  const u = uCorte(t, cue);
  return TU.filter((x) => u < x - 0.04).length;
};

type Cam = { az: number; el: number; dist: number; tx: number; ty: number; tz: number };
type Shot = { at: number; a: Cam; b: Cam; dur?: number };
const C = (az: number, el: number, dist: number, tx: number, ty: number, tz: number): Cam => ({ az, el, dist, tx, ty, tz });

function shots(cue: Cue): Shot[] {
  const he = hookEnd(cue);
  const fp = fimP2(cue);
  const co = cue("corte");
  const list: Shot[] = [
    // gancho: o disco cortando a cópia, em macro, com faíscas
    { at: 0, a: C(0.42, 0.22, 4.6, 0, 0.5, ZV), b: C(0.3, 0.2, 5.3, 0, 0.5, ZV), dur: he },
    // a máquina inteira
    { at: he, a: C(0.62, 0.3, 21, 0, 0.3, 0), b: C(0.5, 0.28, 19.5, 0, 0.3, 0) },
    // o corte: a metade da frente some (motor, correia, fuso)
    { at: co - 0.08, a: C(0.16, 0.24, 17.5, 0, 0.6, 0), b: C(0.06, 0.22, 16.2, 0, 0.6, 0) },
    { at: co + 1.9, a: C(-0.45, 0.16, 9.5, 0, 1.6, 0.4), b: C(-0.35, 0.16, 8.6, 0, 1.6, 0.4) },
    { at: co + 3.6, a: C(0.35, 0.12, 10, 0, -1.0, 0), b: C(0.22, 0.12, 9.0, 0, -1.0, 0) },
    // passo 1: os tornos fecham na original
    { at: cue("tornos_fecham") - 0.08, a: C(0.5, 0.5, 7.4, 0.3, 0.0, ZO), b: C(0.38, 0.46, 6.6, 0.3, 0.0, ZO) },
    // a virgem entra
    { at: cue("chave_virgem") - 0.08, a: C(0.95, 0.3, 8.2, 1.2, 0.1, ZV), b: C(0.8, 0.3, 7.4, 1.0, 0.1, ZV) },
    // o carrinho
    { at: cue("carrinho_acende") - 0.08, a: C(-0.45, 0.36, 13, 0, -0.3, 0), b: C(-0.35, 0.34, 12, 0, -0.3, 0) },
    { at: cue("carrinho_desliza") - 0.05, a: C(0.18, 0.2, 12, 0, 0.0, 0), b: C(0.1, 0.2, 11, 0, 0.0, 0) },
    // passo 2: a guia (vista de trás, sem o disco na frente)
    { at: cue("passo_2") - 0.08, a: C(2.75, 0.3, 6.0, 0, 0.9, ZO), b: C(2.85, 0.28, 5.4, 0, 0.9, ZO) },
    { at: cue("guia_encosta") - 0.05, a: C(3.05, 0.14, 4.8, 0, 0.6, ZO), b: C(3.15, 0.14, 4.4, 0, 0.6, ZO) },
    // passo 3: o disco
    { at: cue("passo_3") - 0.08, a: C(0.28, 0.12, 6.0, 0, 1.2, ZV), b: C(0.18, 0.12, 5.4, 0, 1.2, ZV) },
    { at: cue("disco_gira") - 0.05, a: C(-0.35, 0.1, 7.2, 0, 1.6, 1.0), b: C(-0.25, 0.1, 6.6, 0, 1.6, 1.0) },
    // a guia desce no vale (de trás)
    { at: cue("guia_desce") - 0.08, a: C(3.3, 0.2, 5.2, 0, 0.55, ZO), b: C(3.2, 0.2, 4.7, 0, 0.55, ZO) },
    // o disco corta o mesmo vale (de frente, faíscas)
    { at: cue("disco_corta") - 0.08, a: C(0.32, 0.2, 4.9, 0, 0.6, ZV), b: C(0.22, 0.2, 4.4, 0, 0.6, ZV) },
    // os dentes aparecem (de cima, as duas chaves)
    { at: cue("dentes_aparecem") - 0.08, a: C(0.75, 0.62, 9.0, 0.3, 0.2, 0), b: C(0.62, 0.58, 8.0, 0.5, 0.2, 0) },
    // mesmas alturas (do lado da ponta, as duas lado a lado)
    { at: cue("alturas_iguais") - 0.08, a: C(1.05, 0.5, 6.6, 1.0, 0.5, 0), b: C(0.95, 0.48, 6.0, 1.0, 0.5, 0) },
    // farpinhas na beirada
    { at: cue("rebarba") - 0.08, a: C(-0.28, 0.3, 4.6, -1.5, 0.55, ZV), b: C(-0.16, 0.28, 4.1, -1.5, 0.55, ZV) },
    // fim: plano aberto, máquina no meio-baixo da tela (as cartelas ficam em cima)
    { at: fp - 0.05, a: C(0.4, 0.3, 21.5, -0.8, 0.2, 0), b: C(0.3, 0.3, 20.5, -0.8, 0.2, 0), dur: 3.2 },
    { at: cue("escova_limpa") - 0.05, a: C(0.12, 0.26, 20.5, -1.4, 0.2, 0), b: C(0.2, 0.26, 20, -1.4, 0.2, 0) },
    { at: cue("end") - 0.05, a: C(0.1, 0.28, 21, -0.8, 0.2, 0), b: C(0.45, 0.28, 21, -0.8, 0.2, 0), dur: 5 },
  ];
  return list.filter((s) => s.at < 900).sort((x, y) => x.at - y.at);
}

export const impactos = (cue: Cue) => [cue("hook_maquina"), cue("corte"), cue("tornos_fecham"), cue("guia_encosta"), cue("disco_corta"), cue("rebarba")];

function camera(t: number, cue: Cue): Cam {
  const L = shots(cue);
  let i = 0;
  for (let k = 0; k < L.length; k++) if (t >= L[k].at) i = k;
  const s = L[i];
  const next = L[i + 1]?.at ?? s.at + 6;
  const fim = t >= fimP2(cue) - 0.05;
  const span = next - s.at;
  const partes = fim ? 1 : Math.max(1, Math.ceil(span / 2.8));
  const sub = Math.min(partes - 1, Math.floor(((t - s.at) / span) * partes));
  const t0 = s.at + (span / partes) * sub;
  const k = easeOut((t - t0) / (s.dur ?? Math.min(2.8, span / partes + 0.6)));
  let c: Cam = { az: mix(s.a.az, s.b.az, k), el: mix(s.a.el, s.b.el, k), dist: mix(s.a.dist, s.b.dist, k), tx: mix(s.a.tx, s.b.tx, k), ty: mix(s.a.ty, s.b.ty, k), tz: mix(s.a.tz, s.b.tz, k) };
  if (sub % 2 === 1) c = { ...c, az: c.az > 1.6 ? c.az + 0.35 : -c.az * 0.9 + 0.12, dist: c.dist * 0.9 };
  const punch = 1 - easeOut((t - t0) / 0.28);
  c.dist *= 1 + 0.09 * punch;
  for (const at of impactos(cue)) {
    const d = t - at;
    if (d >= 0 && d < 0.45) {
      const amp = (1 - d / 0.45) * 0.03;
      c.az += Math.sin(t * 91) * amp;
      c.el += Math.cos(t * 77) * amp * 0.7;
    }
  }
  c.az += Math.sin(t * 0.4) * 0.02;
  return c;
}

// terço de cima livre (padrão do PTK, 13/12): se alguma peça alta subir acima de LIVRE px, a câmera afasta até sair
const LIVRE = 790;
const FOCO_MAX = 1250; // o ponto de corte fica acima da legenda
const CameraRig: React.FC<{ cam: Cam; baixo: number; altos: THREE.Vector3[]; foco: THREE.Vector3[] }> = ({ cam, baixo, altos, foco }) => {
  const { camera: cm, size } = useThree();
  const pc = cm as THREE.PerspectiveCamera;
  if (baixo > 0.5) pc.setViewOffset(size.width, size.height, 0, -baixo * (size.height / 1920), size.width, size.height);
  else pc.clearViewOffset();
  const v = new THREE.Vector3();
  let dist = cam.dist;
  let sobe = 0; // primeiro inclina a câmera para cima (as peças descem na tela); só depois afasta
  for (let it = 0; it < 80; it++) {
    const x = cam.tx + Math.sin(cam.az) * Math.cos(cam.el) * dist;
    const z = cam.tz + Math.cos(cam.az) * Math.cos(cam.el) * dist;
    const y = cam.ty + Math.sin(cam.el) * dist;
    cm.position.set(x, Math.max(-1.9, y), z);
    cm.lookAt(cam.tx, cam.ty + sobe, cam.tz);
    cm.updateProjectionMatrix();
    cm.updateMatrixWorld(true);
    let pior = 1920;
    for (const p of altos) {
      v.copy(p).project(cm);
      if (v.z > 1 || Math.abs(v.x) > 1.05) continue;
      pior = Math.min(pior, (1 - (v.y + 1) / 2) * 1920);
    }
    let fundo = 0;
    for (const p of foco) {
      v.copy(p).project(cm);
      if (v.z > 1 || Math.abs(v.x) > 1.05) continue;
      fundo = Math.max(fundo, (1 - (v.y + 1) / 2) * 1920);
    }
    const alto = pior < LIVRE;
    const baixo2 = fundo > FOCO_MAX;
    if (!alto && !baixo2) break;
    if (alto && baixo2) dist *= 1.04;
    else if (alto) sobe += 0.01 * dist;
    else sobe -= 0.01 * dist;
  }
  return null;
};

const metal = (cor: string, rough = 0.3, met = 0.75) => ({ color: cor, roughness: rough, metalness: met });
const tinta = (cor: string, rough = 0.5) => ({ color: cor, roughness: rough, metalness: 0.15 });

function shadowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  grd.addColorStop(0, "rgba(0,0,0,0.55)");
  grd.addColorStop(0.6, "rgba(0,0,0,0.2)");
  grd.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}
function woodTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = "#4a3a2b";
  g.fillRect(0, 0, 512, 512);
  const r = rng(5);
  for (let i = 0; i < 70; i++) {
    g.strokeStyle = `rgba(${30 + r() * 30},${20 + r() * 20},${12 + r() * 10},${0.25 + r() * 0.3})`;
    g.lineWidth = 1 + r() * 3;
    const y = r() * 512;
    g.beginPath();
    g.moveTo(0, y);
    g.bezierCurveTo(170, y + (r() - 0.5) * 30, 340, y + (r() - 0.5) * 30, 512, y + (r() - 0.5) * 20);
    g.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 3);
  return t;
}

// ---------- chave (lâmina com o perfil dado + ombro + cabeça) ----------
const laminaGeo = (alt: (u: number) => number) => {
  const sh = new THREE.Shape();
  sh.moveTo(0, BLADE_BOT + 0.1);
  sh.lineTo(0.12, BLADE_BOT);
  sh.lineTo(BLADE, BLADE_BOT);
  sh.lineTo(BLADE, PEAK);
  for (let i = 150; i >= 0; i--) {
    const u = (i / 150) * BLADE;
    sh.lineTo(u, alt(u));
  }
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: false });
  g.translate(0, 0, -0.05);
  return g;
};
const Chave: React.FC<{ x: number; z: number; geo: THREE.BufferGeometry; cor: string; cabo: string; emissivo: THREE.Color; met?: number }> = ({ x, z, geo, cor, cabo, emissivo, met = 0.8 }) => {
  const bowG = useMemo(() => {
    const bow = new THREE.Shape();
    bow.absarc(0, 0, 0.62, 0, Math.PI * 2, false);
    const hole = new THREE.Path();
    hole.absarc(0.22, 0, 0.15, 0, Math.PI * 2, true);
    bow.holes.push(hole);
    const g = new THREE.ExtrudeGeometry(bow, { depth: 0.14, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 48 });
    g.translate(BLADE + 0.72, 0.0, -0.07);
    return g;
  }, []);
  return (
    <group position={[x, KY, z]}>
      <mesh geometry={geo}>
        <meshStandardMaterial {...metal(cor, 0.26, met)} emissive={emissivo} />
      </mesh>
      <mesh position={[BLADE + 0.06, -0.02, 0]}>
        <boxGeometry args={[0.14, 0.8, 0.16]} />
        <meshStandardMaterial {...metal(cor, 0.3, 0.75)} />
      </mesh>
      <mesh geometry={bowG}>
        <meshStandardMaterial {...metal(cabo, 0.36, 0.55)} />
      </mesh>
    </group>
  );
};

// ---------- cena ----------
export const Chaveiro3D: React.FC<{ cues: Record<string, number>; modo?: string }> = ({ cues }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const cue: Cue = (k) => cues[k] ?? 999;
  const he = hookEnd(cue);
  const noGancho = t < he;
  const fp = fimP2(cue);
  const m = mecanismo(t, cue);
  const m2 = mecanismo(t + 1 / 30, cue);
  const vel = Math.abs(m2.cx - m.cx) * 30; // velocidade do carrinho (u/s)

  // ---- corte da carcaça: tira a metade da frente (só a carcaça; peças e chaves ficam inteiras) ----
  const cut = noGancho ? 1 : ramp(t, cue("corte"), 1.2);
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, -1), 3), []);
  plane.constant = mix(3, 0.0, cut);
  const clip = useMemo(() => [plane], [plane]);

  // ---- brilhos ----
  const ouro = new THREE.Color("#F1C46B");
  const verm = new THREE.Color("#E8573F");
  const bGuia = Math.max(pulso(t, cue("corte"), 0.25, 1.8, 0.6), pulso(t, cue("guia_encosta") - 0.1, 0.25, 1.6, 0.5), pulso(t, cue("guia_desce"), 0.2, 2.0, 0.6), noGancho ? 0.3 : 0);
  const bJawO = pulso(t, cue("tornos_fecham"), 0.2, 1.4, 0.5);
  const bJawV = pulso(t, cue("chave_virgem") + 0.5, 0.2, 1.4, 0.5);
  const bCarro = Math.max(pulso(t, cue("carrinho_acende"), 0.25, 1.6, 0.5), 0.6 * pulso(t, cue("carrinho_desliza"), 0.2, 1.4, 0.5));
  const bDisco = Math.max(pulso(t, cue("passo_3"), 0.25, 1.4, 0.5), pulso(t, cue("disco_gira"), 0.2, 2.0, 0.5), pulso(t, cue("disco_corta"), 0.15, 1.2, 0.5));
  const bAlt = pulso(t, cue("alturas_iguais"), 0.3, Math.max(1.5, cue("rebarba") - cue("alturas_iguais") - 0.2), 0.4);
  const farpa = ramp(t, cue("rebarba"), 0.4) * (1 - ramp(t, cue("escova_limpa") + 0.4, 1.2));
  const bFarpa = pulso(t, cue("rebarba"), 0.2, 1.8, 0.6);
  const bEscova = pulso(t, cue("escova_limpa"), 0.25, 2.4, 0.6);
  const brilhoCut = pulso(t, cue("disco_corta"), 0.1, 0.8, 0.5);

  // ---- tempos de corte de cada dente (para acender um a um) ----
  const tDente = useMemo(() => {
    const out = TU.map(() => 999);
    const gd = cue("guia_desce");
    if (gd > 900) return out;
    for (let s = gd; s < gd + 12; s += 0.02) {
      const u = uCorte(s, cue);
      TU.forEach((x, i) => {
        if (out[i] > 900 && u < x - 0.04) out[i] = s;
      });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cues]);

  // ---- geometria das chaves ----
  const geoOrig = useMemo(() => laminaGeo(orig), []);
  const ucQ = Math.round(m.uc * 100) / 100;
  const geoCopia = useMemo(() => laminaGeo((u) => virgem(u, ucQ)), [ucQ]);
  const tex = useMemo(() => ({ shadow: shadowTexture(), wood: woodTexture() }), []);

  const tip = m.cx - 1.5; // ponta das chaves no mundo
  const dy = m.gy - (KY + PEAK); // quanto o cabeçote está acima da altura de toque
  const giro = t * 34 * (noGancho ? 1 : m.spin);
  const escovaGiro = t * 26 * ramp(t, fp, 0.6);

  // ---- partículas ----
  const faiscas = useMemo(() => {
    const r = rng(23);
    return Array.from({ length: 70 }, () => ({ a: -0.2 - r() * 1.3, v: 0.6 + r() * 1.3, up: 0.2 + r() * 0.8, s: 0.012 + r() * 0.016, ph: r(), z: (r() - 0.5) * 0.12 }));
  }, []);
  const lascas = useMemo(() => {
    const r = rng(41);
    return Array.from({ length: 26 }, () => ({ x: (r() - 0.5) * 0.4, ph: r(), s: 0.02 + r() * 0.02, rot: r() * 6 }));
  }, []);
  const poeira = useMemo(() => {
    const r = rng(7);
    return Array.from({ length: 90 }, () => ({ p: [r() * 14 - 7, r() * 7 - 1.5, r() * 6 - 3], v: [(r() - 0.5) * 0.08, 0.03 + r() * 0.05, (r() - 0.5) * 0.05], s: 0.01 + r() * 0.014, ph: r() * 6 }));
  }, []);
  const farpas = useMemo(() => {
    const r = rng(77);
    const out: { u: number; zs: number; s: number }[] = [];
    TU.forEach((x) => {
      for (let j = 0; j < 4; j++) out.push({ u: x + (j - 1.5) * 0.06 + (r() - 0.5) * 0.03, zs: j % 2 ? 1 : -1, s: 0.5 + r() * 0.6 });
    });
    return out;
  }, []);
  const contato = m.cortando > 0 || noGancho ? 1 : 0;
  const tirando = Math.max(0, virgem(1.5 - m.cx, 99) - orig(1.5 - m.cx)); // material que o disco tira agora
  const faisca = contato * Math.min(1, vel * 1.2) * (tirando > 0.01 ? 1 : 0.25) + brilhoCut * 0.8;

  const cam = camera(t, cue);
  const baixoPx = 300;
  // pontos mais altos de cada peça (a câmera afasta se algum entrar no terço de cima)
  const topo = KY + PEAK + 2 * DISC_R + 0.3 + dy;
  const altos: THREE.Vector3[] = [];
  for (const x of [-0.3, 0, 0.3, 1.0, 1.9]) for (const z of [-1.9, -0.8, 0, 0.8, 1.3]) altos.push(new THREE.Vector3(x, topo, z));
  for (const x of [-0.75, 0, 0.75]) altos.push(new THREE.Vector3(x, KY + PEAK + DISC_R + Math.sqrt(Math.max(0, DISC_R * DISC_R - x * x)) + dy, ZV));
  const foco = [new THREE.Vector3(cam.tx, cam.ty, cam.tz)]; // o alvo do plano fica acima da legenda
  altos.push(new THREE.Vector3(2.2, COL_TOP, -1.9), new THREE.Vector3(BRUSH_X, BRUSH_Y + BRUSH_R, ZV));

  // correia: caminho fechado em volta das duas polias (plano XY)
  const correia = useMemo(() => {
    const yt = MOTOR_Y - (KY + PEAK + DISC_R);
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 20; i++) { const a = Math.PI / 2 + (i / 20) * Math.PI; pts.push(new THREE.Vector3(Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0)); }
    for (let i = 0; i <= 20; i++) { const a = -Math.PI / 2 + (i / 20) * Math.PI; pts.push(new THREE.Vector3(MOTOR_X + Math.cos(a) * 0.26, yt + Math.sin(a) * 0.26, 0)); }
    const curva = new THREE.CatmullRomCurve3(pts, true);
    return { geo: new THREE.TubeGeometry(curva, 160, 0.035, 8, true), curva };
  }, []);

  return (
    <>
      <CameraRig cam={cam} baixo={baixoPx} altos={altos} foco={foco} />
      <color attach="background" args={["#201d19"]} />
      <hemisphereLight args={["#f4efe6", "#2a2622", 0.9]} />
      <directionalLight position={[4, 9, 7]} intensity={1.7} color="#fff1dc" />
      <directionalLight position={[-6, 4, 5]} intensity={0.6} color="#c9d6e6" />
      <directionalLight position={[-3, 6, -7]} intensity={1.1} color="#dfe6ee" />
      <pointLight position={[0, KY + PEAK + 0.3, ZV + 0.5]} intensity={3.0 * faisca} distance={3.2} decay={2} color="#ffb24a" />
      <pointLight position={[0, m.gy + 0.4, ZO - 0.5]} intensity={1.8 * bGuia} distance={2.6} decay={2} color="#ffc66b" />
      <pointLight position={[BRUSH_X, BRUSH_Y, ZV + 0.6]} intensity={2.0 * bEscova} distance={3} decay={2} color="#ffd27a" />

      {/* bancada de madeira e sombra */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -2.22, 0]}>
        <circleGeometry args={[22, 64]} />
        <meshStandardMaterial map={tex.wood} roughness={0.85} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -2.21, 0]}>
        <planeGeometry args={[12, 6]} />
        <meshBasicMaterial map={tex.shadow} transparent opacity={0.8} depthWrite={false} />
      </mesh>

      {/* ---- base (carcaça em corte) ---- */}
      <mesh position={[0, -1.48, 0]}>
        <boxGeometry args={[9.2, 1.46, 3.4]} />
        <meshStandardMaterial {...tinta("#2f5552", 0.45)} clippingPlanes={clip} side={THREE.FrontSide} />
      </mesh>
      <mesh position={[0, -1.48, 0]}>
        <boxGeometry args={[9.1, 1.4, 3.3]} />
        <meshStandardMaterial color="#1b2524" roughness={0.9} clippingPlanes={clip} side={THREE.BackSide} />
      </mesh>
      {/* fuso que move o carrinho (gira quando ele desliza) */}
      <group position={[0, -1.4, 0]} rotation={[m.cx * 9, 0, 0]}>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.12, 0.12, 8.6, 20]} />
          <meshStandardMaterial {...metal("#b9bcc2", 0.3, 0.85)} emissive={ouro.clone().multiplyScalar(0.4 * bCarro)} />
        </mesh>
        {Array.from({ length: 40 }, (_, i) => (
          <mesh key={`r${i}`} position={[-4.2 + i * 0.215, 0, 0]} rotation={[0, Math.PI / 2, 0.2]}>
            <torusGeometry args={[0.13, 0.025, 6, 16]} />
            <meshStandardMaterial {...metal("#9ea2a8", 0.35, 0.85)} />
          </mesh>
        ))}
      </group>
      {/* trilhos em cima da base */}
      {[-1.0, 1.0].map((z) => (
        <mesh key={`t${z}`} position={[0, -0.68, z]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.07, 0.07, 9.0, 16]} />
          <meshStandardMaterial {...metal("#cfd2d6", 0.25, 0.9)} />
        </mesh>
      ))}

      {/* ---- carrinho com os dois tornos (desliza em X) ---- */}
      <group position={[m.cx, 0, 0]}>
        <mesh position={[0, -0.52, 0]}>
          <boxGeometry args={[5.0, 0.28, 2.6]} />
          <meshStandardMaterial {...tinta("#3c6b67", 0.4)} emissive={ouro.clone().multiplyScalar(0.45 * bCarro)} />
        </mesh>
        {/* porca no fuso (dentro da base) */}
        <mesh position={[0, -1.1, 0]}>
          <boxGeometry args={[0.5, 0.72, 0.42]} />
          <meshStandardMaterial {...metal("#8a8f96", 0.35, 0.8)} emissive={ouro.clone().multiplyScalar(0.5 * bCarro)} />
        </mesh>
        {[
          { z: ZO, k: m.jo, b: bJawO },
          { z: ZV, k: m.jb, b: bJawV },
        ].map((v, i) => {
          const abre = (1 - v.k) * 0.32;
          const em = ouro.clone().multiplyScalar(0.7 * v.b);
          return (
            <group key={`v${i}`} position={[0, 0, v.z]}>
              {/* mordentes do torno */}
              {[-1, 1].map((s) => (
                <mesh key={`j${s}`} position={[0, -0.13, s * (0.14 + abre)]}>
                  <boxGeometry args={[3.5, 0.5, 0.18]} />
                  <meshStandardMaterial {...metal("#7d8289", 0.38, 0.8)} emissive={em} />
                </mesh>
              ))}
              {/* manípulo do torno (gira quando fecha) */}
              <group position={[-1.9, -0.13, (i === 1 ? 1 : -1) * (0.3 + abre)]} rotation={[0, 0, v.k * 5]}>
                <mesh rotation={[Math.PI / 2, 0, 0]}>
                  <cylinderGeometry args={[0.16, 0.16, 0.22, 20]} />
                  <meshStandardMaterial {...tinta("#c9472f", 0.4)} emissive={em} />
                </mesh>
                <mesh position={[0, 0.26, 0]}>
                  <boxGeometry args={[0.07, 0.5, 0.07]} />
                  <meshStandardMaterial {...metal("#cfd2d6", 0.3, 0.85)} />
                </mesh>
              </group>
            </group>
          );
        })}
      </group>

      {/* ---- as duas chaves ---- */}
      <Chave x={tip} z={ZO} geo={geoOrig} cor="#c9a257" cabo="#b38a3e" emissivo={ouro.clone().multiplyScalar(0.25 * Math.max(bJawO, bAlt, bGuia * 0.5))} />
      <Chave x={tip + m.vin * 7} z={ZV} geo={geoCopia} cor="#e6e9ed" cabo="#aeb3ba" met={0.45} emissivo={new THREE.Color("#3a3d42").add(ouro.clone().multiplyScalar(0.3 * Math.max(bJawV, bAlt)))} />
      {/* dentes da cópia acendem quando ficam prontos; na comparação, barras douradas ligam as mesmas alturas */}
      {TU.map((x, i) => {
        const b = Math.max(pulso(t, tDente[i], 0.15, 1.1, 0.6), bAlt);
        return b > 0.01 ? (
          <group key={`d${i}`}>
            <mesh position={[tip + x, KY + BITS[i] + 0.03, ZV + 0.07]}>
              <sphereGeometry args={[0.06, 12, 12]} />
              <meshBasicMaterial color="#F1C46B" transparent opacity={b} />
            </mesh>
            {bAlt > 0.01 && (
              <>
                <mesh position={[tip + x, KY + BITS[i] + 0.03, ZO + 0.07]}>
                  <sphereGeometry args={[0.06, 12, 12]} />
                  <meshBasicMaterial color="#F1C46B" transparent opacity={bAlt} />
                </mesh>
                <mesh position={[tip + x, KY + BITS[i] + 0.03, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1, Math.max(0.001, ramp(t, cue("alturas_iguais") + i * 0.12, 0.4)), 1]}>
                  <cylinderGeometry args={[0.018, 0.018, ZV - ZO, 8]} />
                  <meshBasicMaterial color="#ffd27a" transparent opacity={0.9 * bAlt} blending={THREE.AdditiveBlending} depthWrite={false} />
                </mesh>
              </>
            )}
          </group>
        ) : null;
      })}
      {/* farpinhas de metal na beirada dos dentes da cópia */}
      {farpa > 0.01 &&
        farpas.map((f, i) => (
          <mesh key={`fp${i}`} position={[tip + f.u, KY + virgem(f.u, 0) + 0.02, ZV + f.zs * 0.055]} rotation={[f.zs * 0.9, 0, ((f.u * 7) % 1) - 0.5]} scale={[farpa, farpa * f.s, farpa]}>
            <coneGeometry args={[0.04, 0.22, 5]} />
            <meshStandardMaterial {...metal("#f2f4f6", 0.2, 0.6)} emissive={verm.clone().multiplyScalar(1.4 * bFarpa + 0.35)} />
          </mesh>
        ))}

      {/* ---- coluna fixa ---- */}
      <mesh position={[2.2, (COL_TOP - 0.75) / 2, -1.9]}>
        <boxGeometry args={[0.42, COL_TOP + 0.75, 0.42]} />
        <meshStandardMaterial {...tinta("#2f5552", 0.45)} />
      </mesh>

      {/* ---- cabeçote (sobe e desce): guia atrás, disco na frente, motor e correia ---- */}
      <group position={[0, dy, 0]}>
        {/* braço */}
        <mesh position={[0, ARM_Y + 0.12, -0.5]}>
          <boxGeometry args={[0.5, 0.26, 2.9]} />
          <meshStandardMaterial {...tinta("#3c6b67", 0.4)} />
        </mesh>
        <mesh position={[1.1, ARM_Y + 0.12, -1.9]}>
          <boxGeometry args={[2.4, 0.26, 0.36]} />
          <meshStandardMaterial {...tinta("#3c6b67", 0.4)} />
        </mesh>
        <mesh position={[0.85, ARM_Y + 0.12, 0.75]}>
          <boxGeometry args={[2.2, 0.26, 0.5]} />
          <meshStandardMaterial {...tinta("#3c6b67", 0.4)} />
        </mesh>
        {/* garfo que segura o eixo do disco */}
        <mesh position={[0, (ARM_Y + KY + PEAK + DISC_R) / 2, 1.12]}>
          <boxGeometry args={[0.16, ARM_Y - (KY + PEAK + DISC_R), 0.08]} />
          <meshStandardMaterial {...tinta("#3c6b67", 0.4)} />
        </mesh>
        {/* a guia: haste + ponta de aço */}
        <mesh position={[0, (KY + PEAK + 0.38 + ARM_Y) / 2, ZO]}>
          <cylinderGeometry args={[0.07, 0.07, ARM_Y - (KY + PEAK + 0.38), 16]} />
          <meshStandardMaterial {...metal("#cfd2d6", 0.25, 0.9)} emissive={ouro.clone().multiplyScalar(0.5 * bGuia)} />
        </mesh>
        <mesh position={[0, KY + PEAK + 0.2, ZO]} rotation={[Math.PI, 0, 0]}>
          <coneGeometry args={[0.13, 0.4, 24]} />
          <meshStandardMaterial {...metal("#e6e8eb", 0.2, 0.9)} emissive={ouro.clone().multiplyScalar(0.9 * bGuia)} />
        </mesh>
        {bGuia > 0.01 && (
          <mesh position={[0, KY + PEAK + 0.02, ZO]} rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.14 + 0.04 * Math.sin(t * 8), 0.012, 8, 40]} />
            <meshBasicMaterial color="#ffd27a" transparent opacity={bGuia} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        )}
        {/* disco de corte com dentes (gira em Z) */}
        <group position={[0, KY + PEAK + DISC_R, ZV]} rotation={[0, 0, -giro]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[DISC_R - 0.06, DISC_R - 0.06, 0.07, 64]} />
            <meshStandardMaterial {...metal("#c7ccd2", 0.22, 0.9)} emissive={ouro.clone().multiplyScalar(0.35 * bDisco)} />
          </mesh>
          {Array.from({ length: 30 }, (_, i) => {
            const a = (i / 30) * Math.PI * 2;
            return (
              <mesh key={`dt${i}`} position={[Math.cos(a) * (DISC_R - 0.03), Math.sin(a) * (DISC_R - 0.03), 0]} rotation={[0, 0, a - Math.PI / 2 + 0.35]}>
                <coneGeometry args={[0.05, 0.13, 4]} />
                <meshStandardMaterial {...metal("#e3e6ea", 0.2, 0.9)} emissive={ouro.clone().multiplyScalar(0.7 * bDisco)} />
              </mesh>
            );
          })}
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <cylinderGeometry args={[0.2, 0.2, 0.12, 24]} />
            <meshStandardMaterial {...metal("#6d7279", 0.35, 0.8)} />
          </mesh>
          {/* marcas no disco: dá para ver o giro */}
          {[0, 1, 2].map((k) => (
            <mesh key={`mk${k}`} position={[Math.cos((k * Math.PI * 2) / 3) * 0.32, Math.sin((k * Math.PI * 2) / 3) * 0.32, 0.045]}>
              <boxGeometry args={[0.2, 0.05, 0.01]} />
              <meshBasicMaterial color="#5a5f66" />
            </mesh>
          ))}
        </group>
        {/* eixo do disco + polia */}
        <mesh position={[0, KY + PEAK + DISC_R, ZV + 0.25]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.06, 0.06, 0.5, 12]} />
          <meshStandardMaterial {...metal("#8a8f96", 0.3, 0.85)} />
        </mesh>
        <mesh position={[0, KY + PEAK + DISC_R, 1.28]} rotation={[Math.PI / 2, giro, 0]}>
          <cylinderGeometry args={[0.2, 0.2, 0.1, 24]} />
          <meshStandardMaterial {...metal("#9ea2a8", 0.3, 0.85)} />
        </mesh>
        {/* motor (cilindro, do lado) + polia */}
        <mesh position={[MOTOR_X, MOTOR_Y, 0.7]} rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.36, 0.36, 1.0, 32]} />
          <meshStandardMaterial {...tinta("#4a4f55", 0.45)} emissive={ouro.clone().multiplyScalar(0.25 * bDisco)} />
        </mesh>
        {Array.from({ length: 5 }, (_, i) => (
          <mesh key={`al${i}`} position={[MOTOR_X, MOTOR_Y, 0.3 + i * 0.2]}>
            <torusGeometry args={[0.37, 0.02, 6, 32]} />
            <meshStandardMaterial {...metal("#6d7279", 0.4, 0.7)} />
          </mesh>
        ))}
        <mesh position={[MOTOR_X, (MOTOR_Y + ARM_Y) / 2, 0.75]}>
          <boxGeometry args={[0.3, ARM_Y - MOTOR_Y, 0.3]} />
          <meshStandardMaterial {...tinta("#3c6b67", 0.4)} />
        </mesh>
        <mesh position={[MOTOR_X, MOTOR_Y, 1.28]} rotation={[Math.PI / 2, giro * 0.8, 0]}>
          <cylinderGeometry args={[0.26, 0.26, 0.1, 24]} />
          <meshStandardMaterial {...metal("#9ea2a8", 0.3, 0.85)} />
        </mesh>
        {/* correia e as marcas que correm nela */}
        <group position={[0, KY + PEAK + DISC_R, 1.28]}>
          <mesh geometry={correia.geo}>
            <meshStandardMaterial color="#2b2622" roughness={0.8} emissive={ouro.clone().multiplyScalar(0.25 * bDisco)} />
          </mesh>
          {Array.from({ length: 8 }, (_, i) => {
            const p = correia.curva.getPointAt((((i / 8 - giro * 0.03) % 1) + 1) % 1);
            return (
              <mesh key={`cm${i}`} position={[p.x, p.y, p.z + 0.03]}>
                <sphereGeometry args={[0.035, 8, 8]} />
                <meshBasicMaterial color="#ffd27a" />
              </mesh>
            );
          })}
        </group>
        {/* capa do motor e da correia (carcaça: some no corte) */}
        <mesh position={[MOTOR_X / 2, (KY + PEAK + DISC_R + MOTOR_Y) / 2, 1.3]}>
          <boxGeometry args={[MOTOR_X + 0.8, MOTOR_Y - (KY + PEAK + DISC_R) + 0.75, 0.3]} />
          <meshStandardMaterial {...tinta("#2f5552", 0.45)} clippingPlanes={clip} side={THREE.DoubleSide} />
        </mesh>
        <mesh position={[MOTOR_X, MOTOR_Y, 0.7]}>
          <boxGeometry args={[0.95, 0.95, 1.15]} />
          <meshStandardMaterial {...tinta("#2f5552", 0.45)} clippingPlanes={clip} side={THREE.DoubleSide} />
        </mesh>
      </group>

      {/* ---- escova redonda (fixa, do lado da ponta) ---- */}
      <mesh position={[BRUSH_X, (BRUSH_Y - 0.75) / 2, 1.6]}>
        <boxGeometry args={[0.3, BRUSH_Y + 0.75, 0.3]} />
        <meshStandardMaterial {...tinta("#2f5552", 0.45)} />
      </mesh>
      <mesh position={[BRUSH_X, BRUSH_Y, 1.2]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.07, 0.07, 0.9, 12]} />
        <meshStandardMaterial {...metal("#8a8f96", 0.3, 0.85)} />
      </mesh>
      <group position={[BRUSH_X, BRUSH_Y, ZV]} rotation={[0, 0, escovaGiro]}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <cylinderGeometry args={[0.16, 0.16, 0.34, 20]} />
          <meshStandardMaterial {...tinta("#7a4a2a", 0.6)} />
        </mesh>
        {Array.from({ length: 56 }, (_, i) => {
          const a = (i / 56) * Math.PI * 2;
          const z = ((i % 4) - 1.5) * 0.07;
          return (
            <mesh key={`b${i}`} position={[Math.cos(a) * (BRUSH_R * 0.62), Math.sin(a) * (BRUSH_R * 0.62), z]} rotation={[0, 0, a - Math.PI / 2]}>
              <cylinderGeometry args={[0.014, 0.014, BRUSH_R * 0.75, 4]} />
              <meshStandardMaterial color="#d8c9a6" roughness={0.7} emissive={ouro.clone().multiplyScalar(0.6 * bEscova)} />
            </mesh>
          );
        })}
      </group>
      {bEscova > 0.01 &&
        lascas.slice(0, 16).map((l, i) => {
          const k = (l.ph + t * 1.4) % 1;
          return (
            <mesh key={`bs${i}`} position={[BRUSH_X - 0.3 - k * 1.2, BRUSH_Y - 0.4 + Math.sin(k * 3) * 0.5, ZV + l.x]}>
              <sphereGeometry args={[0.025, 6, 6]} />
              <meshBasicMaterial color="#ffe2a0" transparent opacity={bEscova * (1 - k)} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          );
        })}

      {/* ---- faíscas e lascas onde o disco corta ---- */}
      {faisca > 0.01 &&
        faiscas.map((f, i) => {
          const k = (t * 1.6 + f.ph) % 1;
          const v = f.v * k;
          return (
            <mesh key={`f${i}`} position={[-Math.cos(f.a) * v * 1.4, m.gy + 0.02 + Math.sin(-f.a) * v * 0.6 + f.up * k - 1.4 * k * k, ZV + f.z + k * 0.25]}>
              <sphereGeometry args={[f.s, 6, 6]} />
              <meshBasicMaterial color={k < 0.3 ? "#fff1c2" : "#ffb24a"} transparent opacity={Math.min(1, faisca) * (1 - k)} depthWrite={false} blending={THREE.AdditiveBlending} />
            </mesh>
          );
        })}
      {faisca > 0.01 &&
        lascas.map((l, i) => {
          const k = (t * 0.9 + l.ph) % 1;
          return (
            <mesh key={`l${i}`} position={[l.x + 0.1, m.gy - k * 0.9, ZV + 0.12]} rotation={[l.rot + t * 5, l.rot, 0]}>
              <boxGeometry args={[l.s * 1.6, l.s * 0.4, l.s]} />
              <meshStandardMaterial {...metal("#d9dde2", 0.2, 0.9)} transparent opacity={Math.min(1, faisca) * (1 - k)} />
            </mesh>
          );
        })}

      {poeira.map((p, i) => {
        const x = p.p[0] + p.v[0] * t;
        const y = ((p.p[1] + p.v[1] * t + 1.5) % 7) - 1.5;
        const z = p.p[2] + p.v[2] * t + Math.sin(t * 0.7 + p.ph) * 0.05;
        return (
          <mesh key={`p${i}`} position={[x, y, z]}>
            <sphereGeometry args={[p.s, 6, 6]} />
            <meshBasicMaterial color="#f3dcb4" transparent opacity={0.28} depthWrite={false} />
          </mesh>
        );
      })}
    </>
  );
};
