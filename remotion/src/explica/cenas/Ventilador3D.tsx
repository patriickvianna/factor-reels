// Cena 3D "Seu ventilador não esfria o ar" (Reels #110, GUT #234). Tudo desenhado em código:
// um ventilador de coluna em corte (a grade da frente e metade da carcaça do motor somem): o motor com as
// bobinas de cobre girando o eixo, a hélice de 6 pás inclinadas empurrando o ar (riscos azuis) até um braço.
// Em volta da pele, a camada de ar quente e úmido (névoa laranja) é levada pelo vento e as gotinhas de suor
// evaporam em vapor; a pele esfria (azul) e o termômetro do quarto fica parado. O erro: o mesmo ventilador
// num quarto vazio, o medidor de energia correndo (vermelho) e o motor soltando um pouco de calor.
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
// o ventilador sopra no eixo +x; o cubo da hélice fica em (XH, HY, 0); o braço fica em x = AX
const HY = 1.25; // altura do eixo
const R = 0.6; // raio das pás
const RG = 0.7; // raio da grade
const XH = 0.12; // x do cubo
const AX = 2.35; // x do braço
const AR = 0.13; // raio do braço
const AL = 1.0; // comprimento do braço (no eixo z)
const MX = [-1.75, 0.32, -0.35] as const; // medidor de energia (no chão, atrás e à esquerda)

type Cue = (k: string) => number;
export const hookEnd = (cue: Cue) => Math.min(cue("hook_ventilador") + 2.2, 3.0);
// início das cartelas do fim: cue "parte2" ou, sem ele, o começo da penúltima linha (um pouco antes de "gasta")
export const fimP2 = (cue: Cue) => Math.min(cue("parte2"), cue("energia_gasta") - 2.6);

// títulos: cada um entra no seu cue e fica TITULO_DUR s; com título na tela, a câmera deixa o terço de cima livre
export const TITULO_DUR = 1.4;
export const inicios = (cue: Cue) => [0.12, cue("erro_promessa"), cue("passo_1"), cue("pas_inclinadas"), cue("passo_2"), cue("passo_3"), cue("pele_esfria"), cue("erro_revela")];
export const janelas = (cue: Cue) => {
  const ini = inicios(cue);
  const f = fimP2(cue) - 0.15;
  return ini.map((de, i) => [de, Math.min(ini[i + 1] ?? 999, de + TITULO_DUR, f)] as [number, number]).filter(([de, ate]) => de < 900 && ate > de);
};
const comTitulo = (t: number, cue: Cue) => t >= fimP2(cue) - 0.1 || janelas(cue).some(([de, ate]) => t >= de - 0.08 && t < ate + 0.08);

// ---------- estado no instante t ----------
// velocidade da hélice (0 a 1): girando desde o gancho; no "Primeiro" cai um pouco e o motor puxa de novo
const nivel = (t: number, cue: Cue) => 1 - 0.5 * ramp(t, cue("passo_1") - 0.05, 0.4) + 0.5 * ramp(t, cue("motor_gira"), 1.1);
const W_MAX = 8.5; // rad/s (uma volta e pouco por segundo: a 30 quadros fica legível)
function anguloHelice(t: number, cue: Cue) {
  const dt = 1 / 60;
  let a = 0;
  for (let s = 0; s < t; s += dt) a += W_MAX * nivel(s, cue) * Math.min(dt, t - s);
  return a;
}

export function estado(t: number, cue: Cue) {
  const v = nivel(t, cue);
  const rev = cue("erro_revela");
  // o braço some no quarto vazio
  const pessoa = 1 - ramp(t, rev + 0.1, 0.8);
  // camada de ar quente e úmido em volta da pele: grossa no começo, o vento leva a partir de "camada"
  const camada = (1 - 0.8 * ramp(t, cue("camada_sai"), 1.6)) * pessoa;
  // suor: gotas encolhem e soltam vapor a partir de "evapora"
  const suor = 1 - 0.85 * ramp(t, cue("suor_evapora"), 2.2);
  const vapor = ramp(t, cue("suor_evapora") - 0.1, 0.4) * pessoa;
  // pele esfria (laranja -> azul)
  const frio = ramp(t, cue("suor_evapora") + 0.6, 1.8) * pessoa;
  // energia correndo à toa e motor soltando calor
  const energia = ramp(t, cue("energia_gasta") - 0.1, 0.5);
  const quente = ramp(t, cue("motor_esquenta") - 0.1, 0.8);
  // destaques
  const bHook = pulso(t, cue("hook_ventilador") + 0.3, 0.3, 2.2, 0.5);
  const bProm = pulso(t, cue("erro_promessa") - 0.1, 0.25, 2.0, 0.5);
  const bMotor = Math.max(pulso(t, cue("motor_gira") - 0.1, 0.2, 1.8, 0.5), 0.8 * quente);
  const bPas = pulso(t, cue("pas_inclinadas") - 0.1, 0.2, 2.0, 0.5);
  const bAr = pulso(t, cue("ar_empurrado") - 0.1, 0.2, 2.2, 0.6);
  const bCamada = pulso(t, cue("camada_sai") - 0.1, 0.2, 2.0, 0.5);
  const bSuor = pulso(t, cue("suor_evapora") - 0.1, 0.2, 2.2, 0.5);
  const bPele = pulso(t, cue("pele_esfria") - 0.1, 0.2, 1.8, 0.5);
  const bVazio = pulso(t, rev - 0.1, 0.25, 2.4, 0.5);
  const bTermo = Math.max(bHook, pulso(t, cue("pele_esfria") + 0.3, 0.25, 1.6, 0.5));
  const bGasto = pulso(t, cue("energia_gasta") - 0.1, 0.25, 2.4, 0.5);
  return { v, pessoa, camada, suor, vapor, frio, energia, quente, bHook, bProm, bMotor, bPas, bAr, bCamada, bSuor, bPele, bVazio, bTermo, bGasto };
}

// ---------- câmera ----------
type Cam = { az: number; el: number; dist: number; tx: number; ty: number; tz: number };
type Shot = { at: number; a: Cam; b: Cam; dur?: number };
const C = (az: number, el: number, dist: number, tx: number, ty: number, tz: number): Cam => ({ az, el, dist, tx, ty, tz });

// az = 0: de lado (de +z, o vento corre da esquerda pra direita); az > 0: da frente; az < 0: por trás do ventilador
function shots(cue: Cue): Shot[] {
  const he = hookEnd(cue);
  const fp = fimP2(cue);
  const list: Shot[] = [
    { at: 0, a: C(0.95, 0.16, 3.6, 0.9, 1.2, 0), b: C(0.85, 0.15, 3.2, 0.9, 1.2, 0), dur: he },
    { at: he, a: C(-0.8, 0.24, 5.6, 0.55, 1.05, 0), b: C(-0.72, 0.23, 5.2, 0.6, 1.05, 0) },
    { at: cue("erro_promessa") - 0.08, a: C(0.35, 0.32, 2.5, MX[0], 0.45, MX[2]), b: C(0.25, 0.3, 2.2, MX[0], 0.45, MX[2]) },
    { at: cue("passo_1") - 0.08, a: C(0.12, 0.16, 2.6, -0.4, 1.2, 0), b: C(0.22, 0.15, 2.3, -0.4, 1.2, 0) },
    { at: cue("motor_gira") - 0.08, a: C(0.4, 0.12, 2.0, -0.42, 1.22, 0), b: C(0.5, 0.11, 1.8, -0.42, 1.22, 0) },
    { at: cue("pas_inclinadas") - 0.08, a: C(1.15, 0.3, 2.3, 0.1, 1.28, 0), b: C(1.25, 0.28, 2.0, 0.1, 1.28, 0) },
    { at: cue("ar_empurrado") - 0.08, a: C(-0.95, 0.2, 5.0, 1.15, 1.15, 0), b: C(-1.05, 0.19, 4.6, 1.2, 1.15, 0) },
    { at: cue("passo_2") - 0.08, a: C(1.0, 0.22, 3.8, 1.5, 1.2, 0), b: C(1.1, 0.21, 3.5, 1.6, 1.2, 0) },
    { at: cue("camada_sai") - 0.08, a: C(1.25, 0.2, 3.5, AX - 0.2, HY, 0.15), b: C(1.33, 0.19, 3.2, AX - 0.2, HY, 0.15) },
    { at: cue("passo_3") - 0.08, a: C(1.15, 0.3, 3.3, AX - 0.1, HY + 0.05, 0.15), b: C(1.25, 0.29, 3.0, AX - 0.1, HY + 0.05, 0.15) },
    { at: cue("suor_evapora") - 0.08, a: C(1.45, 0.32, 2.9, AX, HY + 0.1, 0.1), b: C(1.38, 0.31, 2.65, AX, HY + 0.1, 0.1) },
    { at: cue("pele_esfria") - 0.08, a: C(1.2, 0.26, 3.6, AX - 0.4, 1.15, 0), b: C(1.1, 0.25, 3.3, AX - 0.4, 1.15, 0) },
    { at: cue("erro_revela") - 0.08, a: C(-0.9, 0.3, 6.2, 0.7, 1.0, 0), b: C(-0.8, 0.29, 5.8, 0.7, 1.0, 0) },
    { at: fp - 0.05, a: C(-0.3, 0.3, 5.6, 0.0, 0.85, 0), b: C(-0.2, 0.29, 5.3, 0.0, 0.85, 0) },
    { at: cue("energia_gasta") - 0.08, a: C(0.4, 0.3, 2.9, MX[0], 0.45, MX[2]), b: C(0.3, 0.29, 2.6, MX[0], 0.45, MX[2]) },
    { at: cue("motor_esquenta") - 0.08, a: C(0.3, 0.22, 2.6, -0.4, 1.2, 0), b: C(0.4, 0.21, 2.4, -0.4, 1.2, 0) },
    { at: cue("end") - 0.05, a: C(-0.9, 0.34, 6.2, 0.5, 1.0, 0), b: C(0.2, 0.34, 6.2, 0.5, 1.0, 0), dur: 5 },
  ];
  return list.filter((s) => s.at < 900).sort((p, q) => p.at - q.at);
}

export const impactos = (cue: Cue) => [cue("hook_ventilador") + 0.1, cue("motor_gira") + 0.2, cue("camada_sai") + 0.3, cue("erro_revela") + 0.3, cue("energia_gasta")];

function escolhe(L0: Shot[], t: number): { c: Cam; t0: number } {
  let i = 0;
  for (let k = 0; k < L0.length; k++) if (t >= L0[k].at) i = k;
  const s = L0[i];
  const next = L0[i + 1]?.at ?? s.at + 6;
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
  const r = escolhe(shots(cue), t);
  const c = r.c;
  // com título: um pouco mais longe (o ventilador fica do meio da tela para baixo)
  if (livre) c.dist = t >= fimP2(cue) - 0.1 ? Math.max(c.dist, 3.2) : Math.max(c.dist * 1.15, 3.0);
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

// ---------- texturas e peças ----------
function ruido(base: [number, number, number], seed: number, tabuas = false) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const r = rng(seed);
  g.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
  g.fillRect(0, 0, 256, 256);
  if (tabuas) {
    for (let i = 0; i < 256; i += 32) {
      g.fillStyle = "rgba(0,0,0,.18)";
      g.fillRect(0, i, 256, 2);
    }
    for (let i = 0; i < 256; i += 2) {
      g.fillStyle = `rgba(0,0,0,${0.02 + r() * 0.05})`;
      g.fillRect(0, i, 256, 1);
    }
  }
  for (let k = 0; k < 1200; k++) {
    g.fillStyle = `rgba(${r() < 0.5 ? "255,255,255" : "0,0,0"},${0.03 + r() * 0.05})`;
    g.fillRect(r() * 256, r() * 256, 1 + r() * 3, 1);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// pá: casca fina em forma de gota no plano xy local (o raio é o eixo y), girada depois no próprio raio
function paGeo() {
  const s = new THREE.Shape();
  s.moveTo(-0.05, 0);
  s.bezierCurveTo(-0.16, 0.2, -0.2, 0.45, -0.1, R);
  s.bezierCurveTo(0.02, R + 0.04, 0.17, 0.5, 0.15, 0.25);
  s.bezierCurveTo(0.12, 0.12, 0.06, 0.03, 0.05, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.012, bevelEnabled: false, curveSegments: 18 });
  g.translate(0, 0, -0.006);
  return g;
}

const OURO = new THREE.Color("#F1C46B");
const VERM = new THREE.Color("#E8573F");
const AZUL = new THREE.Color("#7fc4ff");
const COBRE = new THREE.Color("#c8783e");
const PELE = new THREE.Color("#c98d67");
const LARANJA = new THREE.Color("#ff9a55");

// grade: anéis concêntricos + raios, num plano x
const Grade: React.FC<{ x: number; op: number; brilho: number }> = ({ x, op, brilho }) => (
  <group position={[x, HY, 0]} rotation={[0, Math.PI / 2, 0]}>
    {[0.22, 0.38, 0.54, RG].map((r) => (
      <mesh key={`an${r}`}>
        <torusGeometry args={[r, r === RG ? 0.014 : 0.006, 6, 64]} />
        <meshStandardMaterial color="#d7dbe0" metalness={0.8} roughness={0.3} transparent opacity={op} depthWrite={false} emissive={OURO} emissiveIntensity={brilho} />
      </mesh>
    ))}
    {Array.from({ length: 18 }, (_, i) => (
      <mesh key={`ra${i}`} rotation={[0, 0, (i / 18) * Math.PI * 2]}>
        <boxGeometry args={[0.006, 2 * RG, 0.006]} />
        <meshStandardMaterial color="#d7dbe0" metalness={0.8} roughness={0.3} transparent opacity={op * 0.8} depthWrite={false} />
      </mesh>
    ))}
  </group>
);

// ---------- cena ----------
export const Ventilador3D: React.FC<{ cues: Record<string, number>; modo?: string }> = ({ cues }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const cue: Cue = (k) => cues[k] ?? 999;
  const e = estado(t, cue);
  const ang = anguloHelice(t, cue);

  const tex = useMemo(() => {
    const piso = ruido([92, 66, 44], 3, true);
    piso.repeat.set(6, 6);
    const parede = ruido([196, 186, 170], 7);
    parede.repeat.set(4, 2);
    const plastico = ruido([60, 62, 66], 11);
    return { piso, parede, plastico };
  }, []);
  const geo = useMemo(() => ({ pa: paGeo() }), []);
  // riscos de ar: saem da hélice e correm até o braço (e passam por ele)
  const ar = useMemo(() => {
    const r = rng(21);
    return Array.from({ length: 90 }, () => {
      const a = r() * Math.PI * 2;
      const rr = Math.sqrt(r()) * R * 0.95;
      return { y: Math.cos(a) * rr, z: Math.sin(a) * rr, ph: r(), len: 0.12 + r() * 0.16, vel: 0.8 + r() * 0.5 };
    });
  }, []);
  const gotas = useMemo(() => {
    const r = rng(5);
    return Array.from({ length: 16 }, () => ({ a: -0.3 + r() * 1.9, z: (r() - 0.5) * AL * 0.85, s: 0.018 + r() * 0.014, ph: r() }));
  }, []);
  const vapores = useMemo(() => {
    const r = rng(13);
    return Array.from({ length: 26 }, () => ({ z: (r() - 0.5) * AL * 0.8, dx: (r() - 0.2) * 0.4, ph: r(), s: 0.014 + r() * 0.014 }));
  }, []);
  const poeira = useMemo(() => {
    const r = rng(9);
    return Array.from({ length: 30 }, () => ({ p: [r() * 6 - 2.5, 0.3 + r() * 2.2, r() * 3 - 1.8], v: [(r() - 0.5) * 0.04, 0.01 + r() * 0.02, (r() - 0.5) * 0.03], s: 0.006 + r() * 0.008, ph: r() * 6 }));
  }, []);

  const { cam, livre } = camera(t, cue);

  // pontos altos (topo da grade, do motor, do termômetro, do medidor e do braço) para manter o terço de cima livre
  const altos = [
    new THREE.Vector3(XH, HY + RG, 0), new THREE.Vector3(XH, HY + RG * 0.7, RG * 0.7), new THREE.Vector3(XH, HY + RG * 0.7, -RG * 0.7),
    new THREE.Vector3(-0.12, HY + RG, 0), new THREE.Vector3(-0.42, HY + 0.32, 0), new THREE.Vector3(1.5, 1.48, -2.45),
    new THREE.Vector3(MX[0], MX[1] + 0.05, MX[2]),
  ];
  if (e.pessoa > 0.05) altos.push(new THREE.Vector3(AX, HY + AR + 0.06, AL / 2), new THREE.Vector3(AX, HY + AR + 0.06, -AL / 2), new THREE.Vector3(AX, HY + AR + 0.45 * e.vapor, 0));
  if (e.quente > 0.05) altos.push(new THREE.Vector3(-0.42, HY + 0.75, 0));
  const foco = [new THREE.Vector3(-0.25, 0, 0.5)];

  // cores do braço: quente (laranja) -> fresco (azul)
  const emPele = new THREE.Color("#ff8a4c").lerp(AZUL, e.frio);
  const emPeleI = 0.18 + 0.35 * Math.max(e.bPele, e.bSuor * 0.5) + 0.2 * e.frio;
  const forcaAr = clamp01(e.v) * (0.55 + 0.45 * e.bAr);
  const termoY = 0.98; // a coluna do termômetro quase não muda
  const corMotor = new THREE.Color().copy(COBRE).lerp(VERM, e.quente);
  const gasto = Math.max(e.energia, e.bProm);
  const giroMedidor = 0.6 * t + 4 * Math.max(0, t - (cue("erro_promessa") - 0.1)) * (t < cue("passo_1") ? 1 : 0) + 4 * Math.max(0, t - (cue("energia_gasta") - 0.1));

  return (
    <>
      <CameraRig cam={cam} baixo={300} altos={altos} foco={foco} ativo={livre} />
      <color attach="background" args={["#171513"]} />
      <fog attach="fog" args={["#171513", 9, 18]} />
      <ambientLight intensity={0.35} color="#fff3e6" />
      <hemisphereLight args={["#f4efe6", "#3a3430", 1.2]} />
      <directionalLight position={[4, 8, 5]} intensity={2.0} color="#fff1dc" />
      <spotLight position={[1.4, 3.2, 2.0]} angle={0.6} penumbra={0.6} intensity={7} distance={8} decay={1.5} color="#ffe2b8" />
      <directionalLight position={[-6, 4, 4]} intensity={0.55} color="#c9d6e6" />
      <directionalLight position={[3, 3, -6]} intensity={0.4} color="#dfe6ee" />
      <pointLight position={[-0.4, HY + 0.4, 0.5]} intensity={1.6 * e.bMotor} distance={2.5} decay={2} color={e.quente > 0.3 ? "#ff6a40" : "#ffc27a"} />
      <pointLight position={[AX - 0.4, HY + 0.3, 0.5]} intensity={(0.8 + 1.2 * Math.max(e.bCamada, e.bSuor)) * e.pessoa} distance={2.5} decay={2} color={e.frio > 0.5 ? "#9fd4ff" : "#ffb070"} />
      <pointLight position={[MX[0], MX[1] + 0.5, MX[2] + 0.5]} intensity={1.8 * gasto} distance={2.2} decay={2} color="#ff5a40" />

      {/* piso de tábuas e parede do quarto */}
      <mesh position={[0.5, 0, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[24, 16]} />
        <meshStandardMaterial map={tex.piso} roughness={0.85} />
      </mesh>
      <mesh position={[0.5, 3, -2.5]}>
        <planeGeometry args={[24, 6]} />
        <meshStandardMaterial map={tex.parede} roughness={0.95} />
      </mesh>

      {/* termômetro do quarto na parede: a coluna fica parada */}
      <group position={[1.5, 0, -2.46]}>
        <mesh position={[0, 1.0, 0]}>
          <boxGeometry args={[0.16, 0.95, 0.03]} />
          <meshStandardMaterial color="#efe9de" roughness={0.6} emissive={OURO} emissiveIntensity={0.35 * e.bTermo} />
        </mesh>
        <mesh position={[0, 1.0, 0.025]}>
          <cylinderGeometry args={[0.018, 0.018, 0.8, 12]} />
          <meshStandardMaterial color="#ffffff" transparent opacity={0.5} />
        </mesh>
        <mesh position={[0, 0.6 + (termoY - 0.6) / 2, 0.03]}>
          <cylinderGeometry args={[0.011, 0.011, termoY - 0.6, 10]} />
          <meshStandardMaterial color="#d7362a" emissive={VERM} emissiveIntensity={0.4 + 0.6 * e.bTermo} />
        </mesh>
        <mesh position={[0, 0.6, 0.03]}>
          <sphereGeometry args={[0.03, 14, 14]} />
          <meshStandardMaterial color="#d7362a" emissive={VERM} emissiveIntensity={0.4 + 0.6 * e.bTermo} />
        </mesh>
        {[0.7, 0.8, 0.9, 1.0, 1.1, 1.2, 1.3].map((y) => (
          <mesh key={`mk${y}`} position={[0.045, y, 0.02]}>
            <boxGeometry args={[0.03, 0.006, 0.004]} />
            <meshBasicMaterial color="#5a544c" />
          </mesh>
        ))}
        {/* traço dourado no nível: "quase não muda" */}
        <mesh position={[-0.06, termoY, 0.035]}>
          <boxGeometry args={[0.1, 0.012, 0.004]} />
          <meshBasicMaterial color="#F1C46B" transparent opacity={0.3 + 0.7 * e.bTermo} />
        </mesh>
      </group>

      {/* base e haste do ventilador de coluna */}
      <mesh position={[-0.25, 0.03, 0]}>
        <cylinderGeometry args={[0.5, 0.55, 0.06, 40]} />
        <meshStandardMaterial map={tex.plastico} color="#ffffff" roughness={0.45} />
      </mesh>
      <mesh position={[-0.25, 0.53, 0]}>
        <cylinderGeometry args={[0.045, 0.05, 0.96, 20]} />
        <meshStandardMaterial color="#cfd3d8" metalness={0.85} roughness={0.25} />
      </mesh>
      <mesh position={[-0.3, HY - 0.2, 0]}>
        <boxGeometry args={[0.16, 0.24, 0.14]} />
        <meshStandardMaterial map={tex.plastico} color="#ffffff" roughness={0.45} />
      </mesh>

      {/* motor em corte: carcaça meio transparente, bobinas de cobre, rotor e eixo */}
      <group position={[0, HY, 0]}>
        <mesh position={[-0.42, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.27, 0.3, 0.55, 40, 1, true]} />
          <meshStandardMaterial color="#3a3c40" roughness={0.45} transparent opacity={0.22} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
        {/* contorno do corte */}
        {[-0.69, -0.15].map((x) => (
          <mesh key={`co${x}`} position={[x, 0, 0]} rotation={[0, Math.PI / 2, 0]}>
            <torusGeometry args={[x < -0.5 ? 0.3 : 0.27, 0.008, 6, 48]} />
            <meshBasicMaterial color={e.quente > 0.3 ? "#E8573F" : "#F1C46B"} transparent opacity={0.6} />
          </mesh>
        ))}
        {/* bobinas (estator) */}
        {Array.from({ length: 6 }, (_, i) => {
          const a = (i / 6) * Math.PI * 2;
          return (
            <mesh key={`bo${i}`} position={[-0.42, Math.cos(a) * 0.18, Math.sin(a) * 0.18]} rotation={[-a, 0, 0]}>
              <boxGeometry args={[0.3, 0.06, 0.1]} />
              <meshStandardMaterial color={corMotor} metalness={0.7} roughness={0.35} emissive={e.quente > 0.3 ? VERM : OURO} emissiveIntensity={1.3 * e.bMotor} />
            </mesh>
          );
        })}
        {/* rotor que gira com o eixo */}
        <group rotation={[ang, 0, 0]}>
          <mesh position={[-0.42, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.1, 0.1, 0.3, 12]} />
            <meshStandardMaterial color="#8d939a" metalness={0.9} roughness={0.3} emissive={OURO} emissiveIntensity={0.6 * e.bMotor} />
          </mesh>
          {[0, 1, 2, 3].map((i) => (
            <mesh key={`rt${i}`} position={[-0.42, 0, 0]} rotation={[(i / 4) * Math.PI, 0, 0]}>
              <boxGeometry args={[0.31, 0.205, 0.02]} />
              <meshStandardMaterial color="#6d7278" metalness={0.9} roughness={0.3} />
            </mesh>
          ))}
          <mesh position={[-0.25, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.022, 0.022, 0.8, 12]} />
            <meshStandardMaterial color="#d9dde2" metalness={0.95} roughness={0.15} />
          </mesh>
        </group>
        {/* calor do motor (no fim): ondas laranja subindo */}
        {e.quente > 0.02 &&
          [0, 1, 2].map((i) => {
            const k = (t * 0.7 + i / 3) % 1;
            return (
              <mesh key={`qm${i}`} position={[-0.42, 0.32 + k * 0.4, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={0.6 + k * 0.8}>
                <ringGeometry args={[0.16, 0.19, 32]} />
                <meshBasicMaterial color="#ff7a45" transparent opacity={e.quente * (1 - k) * 0.8} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} />
              </mesh>
            );
          })}
      </group>

      {/* grade de trás inteira; a da frente quase some no corte */}
      <Grade x={-0.12} op={0.85} brilho={0} />
      <Grade x={0.36} op={0.12} brilho={0.2 * e.bHook} />

      {/* hélice: cubo + 6 pás inclinadas girando no eixo x */}
      <group position={[XH, HY, 0]} rotation={[ang, 0, 0]}>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[0.09, 0.11, 0.12, 24]} />
          <meshStandardMaterial color="#e9e9e6" roughness={0.35} />
        </mesh>
        {Array.from({ length: 6 }, (_, i) => (
          <group key={`pa${i}`} rotation={[(i / 6) * Math.PI * 2, 0, 0]}>
            {/* a pá sai no raio (eixo y) com a face virada pro eixo x e é girada no próprio raio: a inclinação */}
            <group rotation={[0, Math.PI / 2 - 0.55, 0]}>
              <mesh geometry={geo.pa} position={[0, 0.07, 0]}>
                <meshStandardMaterial color="#cfe4f2" roughness={0.3} metalness={0.1} transparent opacity={0.9} side={THREE.DoubleSide} emissive={OURO} emissiveIntensity={1.2 * e.bPas} />
              </mesh>
            </group>
          </group>
        ))}
      </group>
      {/* setas douradas: as pás inclinadas empurram o ar pra frente */}
      {e.bPas > 0.05 &&
        [0, 1, 2].map((i) => {
          const k = (t * 1.3 + i / 3) % 1;
          return (
            <mesh key={`sp${i}`} position={[XH + 0.2 + k * 0.5, HY + 0.32 - i * 0.32, 0.25]} rotation={[0, 0, -Math.PI / 2]}>
              <coneGeometry args={[0.05, 0.14, 4]} />
              <meshBasicMaterial color="#F1C46B" transparent opacity={e.bPas * Math.sin(k * Math.PI)} />
            </mesh>
          );
        })}

      {/* riscos de ar: correm da hélice até o braço e desviam em volta dele */}
      {ar.map((p, i) => {
        const k = (t * 0.55 * p.vel + p.ph) % 1;
        const x = mix(XH + 0.3, AX + 0.9, k);
        const abre = 1 + 0.35 * k;
        let y = p.y * abre;
        const perto = Math.exp(-Math.pow((x - AX) / 0.3, 2)) * e.pessoa;
        if (Math.abs(y) < AR + 0.12) y += Math.sign(y || 1) * (AR + 0.12 - Math.abs(y)) * perto;
        const op = forcaAr * Math.sin(k * Math.PI) * 0.75;
        if (op < 0.02) return null;
        // depois do braço, o ar leva o calor (laranja) enquanto a camada sai
        const passou = clamp01((x - (AX - 0.1)) / 0.4) * clamp01(e.camada + 0.3) * e.pessoa;
        return (
          <mesh key={`ar${i}`} position={[x, HY + y, p.z * abre]}>
            <boxGeometry args={[p.len * (0.6 + 0.6 * e.v), 0.008, 0.008]} />
            <meshBasicMaterial color={AZUL.clone().lerp(LARANJA, passou)} transparent opacity={op} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        );
      })}

      {/* o braço (pele em close), com a camada de ar quente e úmido, o suor e o vapor */}
      {e.pessoa > 0.01 && (
        <group position={[AX, HY, 0]}>
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <capsuleGeometry args={[AR, AL, 8, 24]} />
            <meshStandardMaterial color={PELE} roughness={0.55} transparent={e.pessoa < 0.99} opacity={e.pessoa} emissive={emPele} emissiveIntensity={emPeleI} />
          </mesh>
          {/* mão (palma pra baixo, dedos seguindo o braço) */}
          <group position={[0, -0.02, AL / 2 + AR + 0.08]}>
            <mesh>
              <boxGeometry args={[0.24, 0.07, 0.22]} />
              <meshStandardMaterial color={PELE} roughness={0.55} transparent={e.pessoa < 0.99} opacity={e.pessoa} emissive={emPele} emissiveIntensity={emPeleI} />
            </mesh>
            {[-0.084, -0.028, 0.028, 0.084].map((x, i) => (
              <mesh key={`dd${i}`} position={[x, -0.005, 0.18 - Math.abs(x) * 0.4]} rotation={[Math.PI / 2 + 0.12, 0, 0]}>
                <capsuleGeometry args={[0.026, 0.13 - Math.abs(x) * 0.25, 4, 10]} />
                <meshStandardMaterial color={PELE} roughness={0.55} transparent={e.pessoa < 0.99} opacity={e.pessoa} emissive={emPele} emissiveIntensity={emPeleI} />
              </mesh>
            ))}
            <mesh position={[-0.15, -0.01, 0.02]} rotation={[Math.PI / 2, 0, 0.7]}>
              <capsuleGeometry args={[0.03, 0.1, 4, 10]} />
              <meshStandardMaterial color={PELE} roughness={0.55} transparent={e.pessoa < 0.99} opacity={e.pessoa} emissive={emPele} emissiveIntensity={emPeleI} />
            </mesh>
          </group>
          {/* camada de ar quente e úmido: névoa laranja que o vento leva */}
          <mesh rotation={[Math.PI / 2, 0, 0]} position={[0.04 * (1 - e.camada), 0, 0]}>
            <capsuleGeometry args={[AR + 0.025 + 0.08 * e.camada, AL, 8, 24]} />
            <meshBasicMaterial color="#ff9a55" transparent opacity={(0.1 + 0.25 * e.bCamada) * e.camada + 0.05 * e.bHook} depthWrite={false} blending={THREE.AdditiveBlending} />
          </mesh>
          {/* fiapos da camada sendo arrancados pelo vento */}
          {e.bCamada > 0.05 &&
            [0, 1, 2, 3, 4, 5].map((i) => {
              const k = (t * 0.9 + i / 6) % 1;
              return (
                <mesh key={`fc${i}`} position={[0.15 + k * 0.7, ((i % 3) - 1) * 0.12, (i - 2.5) * 0.22]}>
                  <sphereGeometry args={[0.022 + 0.02 * k, 10, 10]} />
                  <meshBasicMaterial color="#ffa060" transparent opacity={e.bCamada * (1 - k) * 0.6} blending={THREE.AdditiveBlending} depthWrite={false} />
                </mesh>
              );
            })}
          {/* gotas de suor (na metade de cima e do lado do vento) */}
          {gotas.map((g, i) => {
            const s = g.s * e.suor;
            if (s < 0.002) return null;
            const a = Math.PI / 2 + g.a; // a partir do topo, indo pro lado do ventilador (-x)
            return (
              <mesh key={`go${i}`} position={[Math.cos(a) * (AR + 0.004), Math.sin(a) * (AR + 0.004), g.z]}>
                <sphereGeometry args={[s, 10, 10]} />
                <meshStandardMaterial color="#e8f4ff" metalness={0.2} roughness={0.05} transparent opacity={0.85 * e.pessoa} emissive={AZUL} emissiveIntensity={0.4 + 1.0 * e.bSuor} />
              </mesh>
            );
          })}
          {/* vapor subindo das gotas (o suor evapora e leva o calor) */}
          {e.vapor > 0.02 &&
            vapores.map((p, i) => {
              const k = (t * 0.6 + p.ph) % 1;
              return (
                <mesh key={`vp${i}`} position={[0.05 + p.dx * k + 0.25 * k, AR + 0.02 + k * 0.45, p.z]}>
                  <sphereGeometry args={[p.s * (0.6 + k), 8, 8]} />
                  <meshBasicMaterial color="#f4f8ff" transparent opacity={e.vapor * (1 - k) * 0.45} depthWrite={false} />
                </mesh>
              );
            })}
        </group>
      )}
      {/* quarto vazio: anel vermelho onde estava a pessoa */}
      {e.bVazio > 0.05 && (
        <mesh position={[AX, HY, 0]} rotation={[0, Math.PI / 2, 0]} scale={0.8 + 0.5 * ((t * 0.9) % 1)}>
          <ringGeometry args={[0.42, 0.47, 48]} />
          <meshBasicMaterial color="#E8573F" transparent opacity={e.bVazio * (1 - ((t * 0.9) % 1))} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      )}

      {/* fio do ventilador até o medidor de energia */}
      <mesh position={[(MX[0] - 0.25) / 2, 0.015, MX[2] / 2]} rotation={[0, -Math.atan2(MX[2], MX[0] + 0.25), Math.PI / 2]}>
        <cylinderGeometry args={[0.012, 0.012, Math.hypot(MX[0] + 0.25, MX[2]), 8]} />
        <meshStandardMaterial color="#1c1d20" roughness={0.6} />
      </mesh>
      {/* pulsos de energia correndo pelo fio (vermelho = gastando à toa) */}
      {Math.max(gasto, e.bMotor * 0.5) > 0.05 &&
        [0, 1, 2, 3, 4].map((i) => {
          const k = (t * 0.8 + i / 5) % 1;
          const on = Math.max(gasto, e.bMotor * 0.5);
          return (
            <mesh key={`pe${i}`} position={[mix(MX[0], -0.25, k), 0.03, mix(MX[2], 0, k)]}>
              <sphereGeometry args={[0.028, 10, 10]} />
              <meshBasicMaterial color={gasto > 0.3 ? "#ff5a40" : "#ffd27a"} transparent opacity={on * Math.sin(k * Math.PI)} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          );
        })}
      <group position={[MX[0], 0, MX[2]]}>
        <mesh position={[0, MX[1] / 2 + 0.02, 0]}>
          <boxGeometry args={[0.42, MX[1] + 0.04, 0.2]} />
          <meshStandardMaterial color="#d9d6cf" roughness={0.5} emissive={VERM} emissiveIntensity={0.25 * gasto} />
        </mesh>
        {/* mostrador */}
        <mesh position={[0, MX[1] * 0.6, 0.101]}>
          <circleGeometry args={[0.13, 40]} />
          <meshStandardMaterial color="#f6f2ea" roughness={0.4} />
        </mesh>
        {/* ponteiro que corre mais rápido quando a energia é gasta à toa */}
        <mesh position={[0, MX[1] * 0.6, 0.104]} rotation={[0, 0, -giroMedidor]}>
          <boxGeometry args={[0.012, 0.22, 0.004]} />
          <meshBasicMaterial color="#E8573F" />
        </mesh>
        {/* promessa / erro: anel vermelho no medidor */}
        {Math.max(e.bProm, e.bGasto) > 0.05 && (
          <mesh position={[0, MX[1] * 0.6, 0.11]} scale={0.8 + 0.6 * ((t * 0.9) % 1)}>
            <ringGeometry args={[0.2, 0.24, 40]} />
            <meshBasicMaterial color="#E8573F" transparent opacity={Math.max(e.bProm, e.bGasto) * (1 - ((t * 0.9) % 1))} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        )}
      </group>

      {poeira.map((p, i) => {
        const x = p.p[0] + p.v[0] * t;
        const y = 0.3 + ((p.p[1] + p.v[1] * t) % 2.2);
        const z = p.p[2] + p.v[2] * t + Math.sin(t * 0.7 + p.ph) * 0.05;
        return (
          <mesh key={`po${i}`} position={[x, y, z]}>
            <sphereGeometry args={[p.s, 6, 6]} />
            <meshBasicMaterial color="#f3dcb4" transparent opacity={0.14} depthWrite={false} />
          </mesh>
        );
      })}
    </>
  );
};
