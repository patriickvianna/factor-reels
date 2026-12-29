// Cena 3D "Cada grão de pipoca é uma panela de pressão" (Reels #111, GUT #234). Tudo desenhado em código:
// uma panela em corte no fogão, com grãos de milho de pipoca no fundo (alguns estouram o tempo todo).
// O grão principal, gigante, abre em corte: a casca dura (pericarpo), o amido e as gotinhas de água.
// O fogo aquece, a água vira vapor (bolhas) que empurra a casca por dentro (setas douradas), o termômetro
// sobe até a marca de 180 °C, a casca rompe em lascas e o amido se espalha, cresce e endurece em pipoca.
// O erro: um grão com uma trinca vermelha na casca, o vapor vazando fino por ela, e um grão seco com poucas gotas.
// Cada movimento começa no instante da palavra que o dispara (props.cues).
import React, { useMemo } from "react";
import { useThree } from "@react-three/fiber";
import { useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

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
const PR = 3.1; // raio da panela
const PH = 0.5; // altura da parede da panela
const FUNDO = 0.06; // fundo da panela (y)
const A = [-0.9, 0, 0.1] as const; // grão principal
const AS = 1.0; // escala do grão principal (altura ~1)
const AY = FUNDO + 0.56 * AS; // centro do grão principal
const B = [1.35, 0, 0.75] as const; // grão com trinca
const BS = 0.62;
const BY = FUNDO + 0.56 * BS;
const Cg = [1.75, 0, -1.05] as const; // grão seco
const CS = 0.62;
const CY = FUNDO + 0.56 * CS;
const TH = [0.15, 0, -0.75] as const; // termômetro

type Cue = (k: string) => number;
export const hookEnd = (cue: Cue) => Math.min(cue("hook_pipoca") + 2.2, 3.0);
// início das cartelas do fim: cue "parte2" ou, sem ele, o começo da penúltima linha (um pouco antes de "seco")
export const fimP2 = (cue: Cue) => Math.min(cue("parte2"), cue("grao_seco") - 0.45);

// títulos: cada um entra no seu cue e fica TITULO_DUR s; com título na tela, a câmera deixa o terço de cima livre
export const TITULO_DUR = 1.4;
export const inicios = (cue: Cue) => [0.12, cue("erro_promessa"), cue("casca_acende"), cue("agua_acende"), cue("passo_1"), cue("passo_2"), cue("pipoca_cresce"), cue("erro_revela")];
export const janelas = (cue: Cue) => {
  const ini = inicios(cue);
  const f = fimP2(cue) - 0.15;
  return ini.map((de, i) => [de, Math.min(ini[i + 1] ?? 999, de + TITULO_DUR, f)] as [number, number]).filter(([de, ate]) => de < 900 && ate > de);
};
const comTitulo = (t: number, cue: Cue) => t >= fimP2(cue) - 0.1 || janelas(cue).some(([de, ate]) => t >= de - 0.08 && t < ate + 0.08);

// ---------- estado no instante t ----------
export function estado(t: number, cue: Cue) {
  const rompe = cue("casca_rompe");
  const corte = ramp(t, cue("corte") - 0.05, 0.6); // a metade da frente some
  const fogo = 0.45 + 0.55 * ramp(t, cue("passo_1") - 0.1, 0.8);
  const calor = ramp(t, cue("passo_1"), Math.max(0.6, rompe - cue("passo_1") + 0.1)); // 0 a 1 até romper
  const vapor = ramp(t, cue("vapor_forma") - 0.1, 1.2) * (1 - ramp(t, rompe, 0.15));
  const pressao = ramp(t, cue("passo_2") - 0.1, Math.max(0.5, rompe - cue("passo_2"))) * (1 - ramp(t, rompe, 0.15));
  const estouro = ramp(t, rompe, 0.35); // a casca some e viram lascas
  const cresce = 0.4 * easeOut((t - rompe) / 0.35) * (t > rompe ? 1 : 0) + 0.6 * ramp(t, cue("pipoca_cresce") - 0.05, 1.5);
  const duro = ramp(t, cue("pipoca_endurece") - 0.05, 1.2);
  const rev = cue("erro_revela");
  const trinca = ramp(t, rev - 0.05, 0.6);
  const escapa = ramp(t, cue("vapor_escapa") - 0.1, 0.5);
  const seco = ramp(t, cue("grao_seco") - 0.15, 0.6);
  const bHook = pulso(t, cue("hook_pipoca") + 0.2, 0.3, 2.2, 0.5);
  const bProm = pulso(t, cue("erro_promessa") - 0.1, 0.25, 2.0, 0.5);
  const bCasca = pulso(t, cue("casca_acende") - 0.1, 0.2, 1.8, 0.5);
  const bAmido = pulso(t, cue("amido_acende") - 0.1, 0.2, 1.6, 0.5);
  const bAgua = pulso(t, cue("agua_acende") - 0.1, 0.2, 2.0, 0.5);
  const bVapor = pulso(t, cue("vapor_forma") - 0.1, 0.2, 1.8, 0.5);
  const bPress = pulso(t, cue("passo_2") - 0.1, 0.2, 2.2, 0.4);
  const bFlash = pulso(t, rompe - 0.02, 0.06, 0.12, 0.5);
  const bCresce = pulso(t, cue("pipoca_cresce") - 0.1, 0.2, 1.6, 0.5);
  const bDuro = pulso(t, cue("pipoca_endurece") - 0.1, 0.2, 1.6, 0.5);
  const bTrinca = pulso(t, rev - 0.1, 0.25, 2.4, 0.5);
  const bEscapa = pulso(t, cue("vapor_escapa") - 0.1, 0.25, 2.2, 0.5);
  const bSeco = pulso(t, cue("grao_seco") - 0.1, 0.25, 2.4, 0.5);
  return { corte, fogo, calor, vapor, pressao, estouro, cresce, duro, trinca, escapa, seco, bHook, bProm, bCasca, bAmido, bAgua, bVapor, bPress, bFlash, bCresce, bDuro, bTrinca, bEscapa, bSeco };
}

// ---------- câmera ----------
type Cam = { az: number; el: number; dist: number; tx: number; ty: number; tz: number };
type Shot = { at: number; a: Cam; b: Cam; dur?: number };
const LONGE = 1.7; // a lente é fechada (fov 34): todos os planos ficam mais longe
const C = (az: number, el: number, dist: number, tx: number, ty: number, tz: number): Cam => ({ az, el, dist: dist * LONGE, tx, ty, tz });

function shots(cue: Cue): Shot[] {
  const he = hookEnd(cue);
  const fp = fimP2(cue);
  const list: Shot[] = [
    { at: 0, a: C(0.45, 0.2, 2.9, A[0] + 0.2, AY, A[2]), b: C(0.3, 0.19, 2.6, A[0] + 0.2, AY, A[2]), dur: he },
    { at: he, a: C(-0.45, 0.5, 6.6, 0.2, 0.35, 0), b: C(-0.35, 0.48, 6.2, 0.2, 0.35, 0) },
    { at: cue("erro_promessa") - 0.08, a: C(0.7, 0.4, 3.6, (B[0] + Cg[0]) / 2, 0.3, (B[2] + Cg[2]) / 2), b: C(0.8, 0.38, 3.3, (B[0] + Cg[0]) / 2, 0.3, (B[2] + Cg[2]) / 2) },
    { at: cue("corte") - 0.08, a: C(0.25, 0.16, 2.5, A[0], AY, A[2]), b: C(0.12, 0.15, 2.25, A[0], AY, A[2]) },
    { at: cue("casca_acende") - 0.08, a: C(0.4, 0.12, 2.0, A[0], AY, A[2]), b: C(0.5, 0.11, 1.85, A[0], AY, A[2]) },
    { at: cue("amido_acende") - 0.08, a: C(-0.2, 0.12, 1.75, A[0], AY, A[2]), b: C(-0.1, 0.11, 1.6, A[0], AY, A[2]) },
    { at: cue("agua_acende") - 0.08, a: C(0.12, 0.06, 1.6, A[0], AY - 0.05, A[2]), b: C(0.02, 0.05, 1.48, A[0], AY - 0.05, A[2]) },
    { at: cue("passo_1") - 0.08, a: C(0.45, 0.02, 3.4, A[0] + 0.3, 0.25, A[2]), b: C(0.55, 0.03, 3.1, A[0] + 0.3, 0.25, A[2]) },
    { at: cue("vapor_forma") - 0.08, a: C(0.05, 0.1, 1.75, A[0], AY, A[2]), b: C(-0.05, 0.1, 1.6, A[0], AY, A[2]) },
    { at: cue("passo_2") - 0.08, a: C(0.55, 0.18, 2.9, (A[0] + TH[0]) / 2, 0.6, 0), b: C(0.65, 0.17, 2.65, (A[0] + TH[0]) / 2, 0.6, 0) },
    { at: cue("casca_rompe") - 0.08, a: C(-0.3, 0.22, 3.0, A[0], AY + 0.15, A[2]), b: C(-0.38, 0.21, 2.8, A[0], AY + 0.15, A[2]) },
    { at: cue("passo_3") - 0.08, a: C(0.3, 0.25, 3.3, A[0], AY + 0.25, A[2]), b: C(0.4, 0.24, 3.1, A[0], AY + 0.25, A[2]) },
    { at: cue("pipoca_cresce") - 0.08, a: C(0.75, 0.3, 4.0, A[0], AY + 0.3, A[2]), b: C(0.65, 0.29, 3.7, A[0], AY + 0.3, A[2]) },
    { at: cue("pipoca_endurece") - 0.08, a: C(-0.45, 0.3, 3.4, A[0], AY + 0.35, A[2]), b: C(-0.35, 0.29, 3.15, A[0], AY + 0.35, A[2]) },
    { at: cue("erro_revela") - 0.08, a: C(0.2, 0.2, 2.3, B[0], BY, B[2]), b: C(0.1, 0.19, 2.1, B[0], BY, B[2]) },
    { at: cue("vapor_escapa") - 0.08, a: C(0.65, 0.16, 1.95, B[0], BY + 0.1, B[2]), b: C(0.72, 0.15, 1.8, B[0], BY + 0.1, B[2]) },
    { at: fp - 0.05, a: C(0.3, 0.32, 3.4, Cg[0], CY, Cg[2]), b: C(0.2, 0.31, 3.2, Cg[0], CY, Cg[2]) },
    { at: cue("grao_seco") - 0.08, a: C(0.12, 0.25, 2.6, Cg[0], CY, Cg[2]), b: C(0.02, 0.24, 2.45, Cg[0], CY, Cg[2]) },
    { at: cue("end") - 0.05, a: C(-0.7, 0.5, 6.6, 0.2, 0.35, 0), b: C(0.3, 0.5, 6.6, 0.2, 0.35, 0), dur: 5 },
  ];
  return list.filter((s) => s.at < 900).sort((p, q) => p.at - q.at);
}

export const impactos = (cue: Cue) => [cue("hook_pipoca") + 0.6, cue("casca_rompe"), cue("pipoca_cresce") + 0.1, cue("erro_revela") + 0.3];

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
  let tm = 0;
  for (const [de, ate] of janelas(cue)) for (const x of [de - 0.08, ate + 0.08]) if (x <= t) tm = Math.max(tm, x);
  const r = escolhe(shots(cue), t);
  const c = r.c;
  // com título: um pouco mais longe (a cena fica do meio da tela para baixo)
  if (livre) c.dist = t >= fimP2(cue) - 0.1 ? Math.max(c.dist, 5.0) : Math.max(c.dist * 1.15, 4.0);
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

// ---------- geometrias ----------
// perfil do grão (raio, altura), altura total ~1, centro em y = 0: ponta fina embaixo, cabeça larga e redonda em cima
const PERFIL: [number, number][] = [[0.0, -0.53], [0.06, -0.5], [0.15, -0.38], [0.25, -0.2], [0.34, 0.0], [0.39, 0.14], [0.385, 0.28], [0.33, 0.4], [0.22, 0.48], [0.1, 0.525], [0.0, 0.535]];
const perfilPts = () => new THREE.SplineCurve(PERFIL.map(([r, y]) => new THREE.Vector2(r, y))).getPoints(48).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y));
const raioEm = (y: number) => {
  for (let i = 0; i < PERFIL.length - 1; i++) {
    const [r0, y0] = PERFIL[i];
    const [r1, y1] = PERFIL[i + 1];
    if (y >= y0 && y <= y1) return mix(r0, r1, (y - y0) / (y1 - y0));
  }
  return 0;
};
function faceShape(esc: number) {
  const pts = perfilPts();
  const s = new THREE.Shape();
  pts.forEach((p, i) => (i === 0 ? s.moveTo(p.x * esc, p.y * esc) : s.lineTo(p.x * esc, p.y * esc)));
  for (let i = pts.length - 1; i >= 0; i--) s.lineTo(-pts[i].x * esc, pts[i].y * esc);
  return new THREE.ShapeGeometry(s, 4);
}
// floco de pipoca: bolota irregular (icosaedro com o raio mexido por senos lentos no espaço)
function flocoGeo(seed: number) {
  const base = new THREE.IcosahedronGeometry(1, 4);
  base.deleteAttribute("normal");
  base.deleteAttribute("uv");
  const g = mergeVertices(base); // vértices unidos: a sombra fica lisa, sem facetas
  const r = rng(seed);
  const f = [1.5 + r() * 2, 2 + r() * 2, 1.7 + r() * 2];
  const ph = [r() * 6, r() * 6, r() * 6];
  const p = g.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = 1 + 0.16 * Math.sin(v.x * f[0] + ph[0]) * Math.cos(v.y * f[1] + ph[1]) + 0.1 * Math.sin(v.z * f[2] + ph[2]) + 0.05 * Math.sin((v.x + v.y) * 7);
    v.multiplyScalar(k);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

const OURO = new THREE.Color("#F1C46B");
const VERM = new THREE.Color("#E8573F");
const AZUL = new THREE.Color("#7fc4ff");
const CASCA = new THREE.Color("#e4a33a");
const AMIDO = new THREE.Color("#f3ead2");
const MILHO = new THREE.Color("#f0c24a");

type Geos = { tras: THREE.LatheGeometry; frente: THREE.LatheGeometry; inteiro: THREE.LatheGeometry; face: THREE.ShapeGeometry; faceIn: THREE.ShapeGeometry; lascas: THREE.LatheGeometry[]; flocos: THREE.BufferGeometry[] };
type Ponto = { x: number; y: number; s: number; ph: number };

// pontos do amido e da água na face do corte (dentro do perfil interno)
function pontosFace(seed: number, n: number, minR: number, maxR: number) {
  const r = rng(seed);
  const out: Ponto[] = [];
  while (out.length < n) {
    const y = -0.32 + r() * 0.78;
    const x = (r() * 2 - 1) * raioEm(y) * 0.72;
    out.push({ x, y, s: minR + r() * (maxR - minR), ph: r() });
  }
  return out;
}

// grão em corte (ou inteiro), com amido, gotas, vapor e setas da pressão
const Grao: React.FC<{
  g: Geos; pos: readonly [number, number, number]; esc: number; t: number; corte: number; casca: number; amido: number; agua: number;
  gotas: Ponto[]; graos: Ponto[]; vapor: number; pressao: number; some?: number; seco?: number; tom?: THREE.Color;
}> = ({ g, pos, esc, t, corte, casca, amido, agua, gotas, graos, vapor, pressao, some = 0, seco = 0, tom }) => {
  const vis = 1 - some;
  if (vis <= 0.01) return null;
  const cor = tom ?? CASCA;
  return (
    <group position={[pos[0], pos[1], pos[2]]} scale={esc * (1 + 0.04 * pressao * (0.5 + 0.5 * Math.sin(t * 7)))}>
      {/* metade de trás da casca (sempre) e a da frente (some no corte) */}
      <mesh geometry={g.tras}>
        <meshStandardMaterial color={cor} roughness={0.28} metalness={0.05} side={THREE.DoubleSide} transparent={vis < 0.99} opacity={vis} emissive={OURO} emissiveIntensity={0.8 * casca} />
      </mesh>
      {corte < 0.99 && (
        <mesh geometry={g.frente}>
          <meshStandardMaterial color={cor} roughness={0.28} metalness={0.05} side={THREE.DoubleSide} transparent opacity={(1 - corte) * vis} depthWrite={corte < 0.5} emissive={OURO} emissiveIntensity={0.8 * casca} />
        </mesh>
      )}
      {corte > 0.01 && (
        <>
          {/* face do corte: anel da casca grossa e o miolo de amido */}
          <mesh geometry={g.face} position={[0, 0, 0.002]}>
            <meshStandardMaterial color={cor} roughness={0.5} transparent opacity={corte * vis} emissive={OURO} emissiveIntensity={1.1 * casca} side={THREE.DoubleSide} />
          </mesh>
          <mesh geometry={g.faceIn} position={[0, 0.01, 0.006]}>
            <meshStandardMaterial color={AMIDO} roughness={0.7} transparent opacity={corte * vis} emissive={new THREE.Color("#fff2cc")} emissiveIntensity={0.15 + 0.6 * amido} side={THREE.DoubleSide} />
          </mesh>
          {/* gérmen (a semente) na ponta de baixo */}
          <mesh position={[0, -0.3, 0.01]} scale={[0.09, 0.15, 0.02]}>
            <sphereGeometry args={[1, 20, 14]} />
            <meshStandardMaterial color={MILHO} roughness={0.6} transparent opacity={corte * vis} />
          </mesh>
          {/* grânulos de amido */}
          {graos.map((p, i) => (
            <mesh key={`am${i}`} position={[p.x, p.y, 0.012]}>
              <sphereGeometry args={[p.s, 8, 8]} />
              <meshStandardMaterial color="#fffaf0" roughness={0.5} transparent opacity={corte * vis} emissive={OURO} emissiveIntensity={0.7 * amido} />
            </mesh>
          ))}
          {/* gotinhas de água que viram bolhas de vapor */}
          {gotas.map((p, i) => {
            const v = vapor * (0.7 + 0.3 * Math.sin(t * 5 + p.ph * 6));
            const s = p.s * (1 - 0.6 * seco) * (1 + 2.2 * v);
            const corG = AZUL.clone().lerp(new THREE.Color("#ffffff"), clamp01(vapor * 1.4));
            return (
              <mesh key={`ag${i}`} position={[p.x, p.y + 0.02 * v * Math.sin(t * 3 + p.ph * 5), 0.03]}>
                <sphereGeometry args={[s, 12, 12]} />
                <meshStandardMaterial color={corG} roughness={0.05} metalness={0.1} transparent opacity={(0.85 - 0.35 * vapor) * corte * vis} emissive={vapor > 0.3 ? new THREE.Color("#ffffff") : AZUL} emissiveIntensity={0.4 + 1.2 * agua + 0.5 * vapor} depthWrite={false} />
              </mesh>
            );
          })}
          {/* setas douradas: o vapor empurra a casca por dentro */}
          {pressao > 0.03 &&
            Array.from({ length: 10 }, (_, i) => {
              const y = -0.25 + (i % 5) * 0.16;
              const lado = i < 5 ? 1 : -1;
              const rr = raioEm(y) * 0.78;
              const k = 0.5 + 0.5 * Math.sin(t * 6 + i);
              return (
                <mesh key={`pr${i}`} position={[lado * (rr - 0.04 + 0.02 * k), y, 0.05]} rotation={[0, 0, -lado * Math.PI / 2]}>
                  <coneGeometry args={[0.03, 0.08, 4]} />
                  <meshBasicMaterial color="#F1C46B" transparent opacity={pressao * (0.55 + 0.45 * k) * vis} />
                </mesh>
              );
            })}
        </>
      )}
    </group>
  );
};

// ---------- cena ----------
export const Pipoca3D: React.FC<{ cues: Record<string, number>; modo?: string }> = ({ cues }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const cue: Cue = (k) => cues[k] ?? 999;
  const e = estado(t, cue);

  const geo = useMemo<Geos>(() => {
    const pts = perfilPts();
    const lascas = Array.from({ length: 6 }, (_, i) => new THREE.LatheGeometry(pts, 8, (i / 6) * Math.PI * 2, Math.PI / 3));
    return {
      tras: new THREE.LatheGeometry(pts, 40, Math.PI / 2, Math.PI),
      frente: new THREE.LatheGeometry(pts, 40, -Math.PI / 2, Math.PI),
      inteiro: new THREE.LatheGeometry(pts, 32),
      face: faceShape(1),
      faceIn: faceShape(0.84),
      lascas,
      flocos: [11, 23, 37, 41, 53, 67, 71].map((s) => flocoGeo(s)),
    };
  }, []);
  const graosA = useMemo(() => pontosFace(3, 60, 0.018, 0.03), []);
  const gotasA = useMemo(() => pontosFace(7, 16, 0.022, 0.034), []);
  const graosC = useMemo(() => pontosFace(13, 50, 0.018, 0.03), []);
  const gotasC = useMemo(() => pontosFace(17, 3, 0.02, 0.026), []);
  // os blocos do floco grande (em volta do centro)
  const blocos = useMemo(() => {
    const r = rng(29);
    return Array.from({ length: 9 }, (_, i) => {
      const a = r() * Math.PI * 2;
      const el = (r() - 0.35) * 1.6;
      const d = i === 0 ? 0 : 0.32 + r() * 0.12;
      return { p: [Math.cos(a) * Math.cos(el) * d, Math.sin(el) * d, Math.sin(a) * Math.cos(el) * d], s: i === 0 ? 0.36 : 0.22 + r() * 0.12, gi: i % 7, rot: [r() * 6, r() * 6, r() * 6] };
    });
  }, []);
  // grãos pequenos no fundo da panela; muitos estouram ao longo do vídeo
  const miudos = useMemo(() => {
    const r = rng(41);
    const lista: { x: number; z: number; rot: number; ph: number; pop: number }[] = [];
    let guard = 0;
    while (lista.length < 22 && guard++ < 2000) {
      const a = r() * Math.PI * 2;
      const d = 0.6 + r() * (PR - 0.9);
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d * 0.9;
      const perto = (p: readonly [number, number, number], m: number) => Math.hypot(x - p[0], z - p[2]) < m;
      if (perto(A, 0.9) || perto(B, 0.6) || perto(Cg, 0.6) || perto(TH, 0.4)) continue;
      lista.push({ x, z, rot: r() * 6, ph: r() * 6, pop: r() });
    }
    return lista;
  }, []);
  const chamas = useMemo(() => {
    const r = rng(5);
    return Array.from({ length: 28 }, (_, i) => ({ a: (i / 28) * Math.PI * 2, d: 1.05 + (i % 2) * 0.45, ph: r() * 6 }));
  }, []);
  const vaporPanela = useMemo(() => {
    const r = rng(19);
    return Array.from({ length: 24 }, () => ({ x: (r() * 2 - 1) * PR * 0.8, z: (r() * 2 - 1) * PR * 0.6, ph: r(), s: 0.05 + r() * 0.06 }));
  }, []);
  const vazamento = useMemo(() => {
    const r = rng(31);
    return Array.from({ length: 16 }, () => ({ ph: r(), dx: (r() - 0.5) * 0.25, s: 0.03 + r() * 0.03 }));
  }, []);
  // a trinca: caminho em zigue-zague na frente da casca do grão B
  const trincaGeo = useMemo(() => {
    const ys = [0.3, 0.2, 0.12, 0.02, -0.08, -0.18];
    const fs = [0.12, -0.05, 0.1, -0.08, 0.06, -0.04];
    const pts = ys.map((y, i) => {
      const rr = raioEm(y) * 1.012;
      return new THREE.Vector3(Math.sin(fs[i]) * rr, y, Math.cos(fs[i]) * rr);
    });
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.012, 6, false);
  }, []);

  const { cam, livre } = camera(t, cue);

  // instantes em que os grãos pequenos estouram: espalhados entre o gancho e a revelação do erro
  const t1 = cue("hook_pipoca") + 0.5;
  const t2 = Math.min(cue("erro_revela") - 0.5, 60);
  const tamPip = 0.35 + 0.55 * e.cresce;

  // pontos altos (topo dos grãos, da pipoca, do termômetro) para manter o terço de cima livre
  const altos = [
    new THREE.Vector3(A[0], AY + 0.55 * AS, A[2]), new THREE.Vector3(TH[0], FUNDO + 1.25, TH[2]), new THREE.Vector3(B[0], BY + 0.34, B[2]), new THREE.Vector3(Cg[0], CY + 0.34, Cg[2]),
    new THREE.Vector3(0, FUNDO + PH + 0.02, -PR),
  ];
  if (e.estouro > 0.05) altos.push(new THREE.Vector3(A[0], AY + 0.1 + tamPip * 0.62, A[2]), new THREE.Vector3(A[0] + tamPip * 0.5, AY + 0.1 + tamPip * 0.4, A[2]));
  if (e.escapa > 0.05) altos.push(new THREE.Vector3(B[0] + 0.1, BY + 0.75 * BS + 0.3, B[2] + 0.3));
  const foco = [new THREE.Vector3(0, FUNDO, 0.6)];

  const nivelTermo = 0.18 + 0.9 * e.calor; // de 0.18 até a marca de 180 °C (1.08)

  return (
    <>
      <CameraRig cam={cam} baixo={300} altos={altos} foco={foco} ativo={livre} />
      <color attach="background" args={["#161311"]} />
      <fog attach="fog" args={["#161311", 9, 18]} />
      <ambientLight intensity={0.35} color="#fff3e6" />
      <hemisphereLight args={["#f4efe6", "#3a3430", 1.1]} />
      <directionalLight position={[4, 8, 5]} intensity={2.0} color="#fff1dc" />
      <spotLight position={[A[0] + 0.6, 3.2, 2.2]} angle={0.6} penumbra={0.6} intensity={7} distance={8} decay={1.5} color="#ffe2b8" />
      <directionalLight position={[-6, 4, 4]} intensity={0.5} color="#c9d6e6" />
      <directionalLight position={[3, 3, -6]} intensity={0.4} color="#dfe6ee" />
      {/* luz do fogo embaixo e o clarão do estouro */}
      <pointLight position={[0, -0.05, 0.4]} intensity={2.2 * e.fogo} distance={4} decay={2} color="#ff8a3a" />
      <pointLight position={[A[0], AY + 0.2, A[2] + 0.6]} intensity={2.5 * e.bFlash + 0.6 * Math.max(e.bCresce, e.bDuro)} distance={1.4} decay={2} color="#fff0c8" />
      <pointLight position={[B[0], BY + 0.2, B[2] + 0.6]} intensity={1.6 * Math.max(e.bTrinca, e.bEscapa)} distance={2.2} decay={2} color="#ff5a40" />
      <pointLight position={[Cg[0], CY + 0.2, Cg[2] + 0.6]} intensity={1.6 * e.bSeco} distance={2.2} decay={2} color="#ff5a40" />

      {/* fogão: tampo escuro, grelha e as chamas */}
      <mesh position={[0, -0.26, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[20, 14]} />
        <meshStandardMaterial color="#1d1b1a" roughness={0.4} metalness={0.5} />
      </mesh>
      {[-1.6, 0, 1.6].map((x) => (
        <mesh key={`gr${x}`} position={[x, -0.04, 0]}>
          <boxGeometry args={[0.06, 0.04, 3.6]} />
          <meshStandardMaterial color="#2a2826" roughness={0.6} metalness={0.6} />
        </mesh>
      ))}
      {chamas.map((c, i) => {
        const h = (0.16 + 0.12 * e.fogo) * (0.85 + 0.15 * Math.sin(t * 9 + c.ph));
        return (
          <group key={`ch${i}`} position={[Math.cos(c.a) * c.d, -0.2 + h / 2, Math.sin(c.a) * c.d]}>
            <mesh>
              <coneGeometry args={[0.05, h, 8]} />
              <meshBasicMaterial color="#4f8dff" transparent opacity={0.55 * e.fogo} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
            <mesh position={[0, 0.02, 0]}>
              <coneGeometry args={[0.025, h * 0.6, 6]} />
              <meshBasicMaterial color="#ffb25a" transparent opacity={0.6 * e.fogo} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          </group>
        );
      })}

      {/* panela em corte: fundo inteiro, só a metade de trás da parede */}
      <mesh position={[0, FUNDO / 2 - 0.01, 0]}>
        <cylinderGeometry args={[PR, PR, FUNDO, 64]} />
        <meshStandardMaterial color="#4f5155" metalness={0.55} roughness={0.62} emissive={new THREE.Color("#ff6a2a")} emissiveIntensity={0.05 * e.fogo} />
      </mesh>
      <mesh position={[0, FUNDO + PH / 2, 0]}>
        <cylinderGeometry args={[PR, PR, PH, 64, 1, true, Math.PI / 2, Math.PI]} />
        <meshStandardMaterial color="#6c6f74" metalness={0.85} roughness={0.3} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, FUNDO + PH, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <torusGeometry args={[PR, 0.025, 8, 64, Math.PI]} />
        <meshStandardMaterial color="#9a9da2" metalness={0.9} roughness={0.25} />
      </mesh>
      {/* contorno dourado do corte da panela */}
      <mesh position={[0, FUNDO + 0.005, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry args={[PR - 0.02, PR + 0.01, 64]} />
        <meshBasicMaterial color="#F1C46B" transparent opacity={0.35} />
      </mesh>

      {/* termômetro de cozinha em pé na panela: a coluna sobe até a marca de 180 °C */}
      <group position={[TH[0], FUNDO, TH[2]]}>
        <mesh position={[0, 0.65, 0]}>
          <cylinderGeometry args={[0.045, 0.045, 1.2, 16]} />
          <meshStandardMaterial color="#ffffff" transparent opacity={0.3} roughness={0.05} depthWrite={false} />
        </mesh>
        <mesh position={[0, 0.08, 0]}>
          <sphereGeometry args={[0.07, 16, 16]} />
          <meshStandardMaterial color="#d7362a" emissive={VERM} emissiveIntensity={0.5 + 0.8 * e.bPress} />
        </mesh>
        <mesh position={[0, 0.08 + nivelTermo / 2, 0]}>
          <cylinderGeometry args={[0.022, 0.022, nivelTermo, 12]} />
          <meshStandardMaterial color="#d7362a" emissive={VERM} emissiveIntensity={0.5 + 0.8 * e.bPress} />
        </mesh>
        {[0.3, 0.45, 0.6, 0.75, 0.9, 1.05].map((y) => (
          <mesh key={`tk${y}`} position={[0.05, y, 0]}>
            <boxGeometry args={[0.04, 0.008, 0.008]} />
            <meshBasicMaterial color="#d9d2c4" />
          </mesh>
        ))}
        {/* marca dourada dos 180 °C */}
        <mesh position={[0, 1.16, 0]} rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[0.06, 0.008, 6, 24]} />
          <meshBasicMaterial color="#F1C46B" transparent opacity={0.35 + 0.65 * Math.max(e.bPress, e.bFlash)} />
        </mesh>
      </group>

      {/* grãos pequenos no fundo: tremem com o calor e estouram um a um */}
      {miudos.map((m, i) => {
        const tp = mix(t1, t2, (i + m.pop * 0.6) / miudos.length);
        const estourou = t >= tp && i % 5 !== 4; // um em cada cinco fica sem estourar
        const treme = 0.008 * (0.5 + e.fogo) * Math.sin(t * 13 + m.ph);
        if (!estourou)
          return (
            <mesh key={`mi${i}`} geometry={geo.inteiro} position={[m.x + treme, FUNDO + 0.14, m.z]} rotation={[Math.PI / 2 - 0.2, m.rot, 0]} scale={0.26}>
              <meshStandardMaterial color={CASCA} roughness={0.3} />
            </mesh>
          );
        const d = t - tp;
        const salto = Math.max(0, 1.6 * d - 5.9 * d * d); // pulo curto e cai
        const k = easeOut(d / 0.25);
        return (
          <group key={`mi${i}`} position={[m.x, FUNDO + 0.16 + salto, m.z]} rotation={[m.rot, m.rot * 0.7, 0]}>
            <mesh geometry={geo.flocos[i % 7]} scale={0.17 * (0.3 + 0.7 * k)}>
              <meshStandardMaterial color="#f7ecd2" roughness={0.75} />
            </mesh>
            <mesh geometry={geo.flocos[(i + 3) % 7]} position={[0.12, 0.05, 0.03]} scale={0.12 * (0.3 + 0.7 * k)}>
              <meshStandardMaterial color="#f7ecd2" roughness={0.75} />
            </mesh>
            {d < 0.3 && (
              <mesh scale={0.1 + d * 1.4}>
                <sphereGeometry args={[1, 12, 12]} />
                <meshBasicMaterial color="#fff4d6" transparent opacity={0.6 * (1 - d / 0.3)} blending={THREE.AdditiveBlending} depthWrite={false} />
              </mesh>
            )}
          </group>
        );
      })}

      {/* vapor leve subindo da panela quente */}
      {vaporPanela.map((p, i) => {
        const k = (t * 0.25 + p.ph) % 1;
        return (
          <mesh key={`vp${i}`} position={[p.x + 0.1 * Math.sin(t * 0.8 + i), FUNDO + 0.2 + k * 1.2, p.z]}>
            <sphereGeometry args={[p.s * (0.6 + k), 8, 8]} />
            <meshBasicMaterial color="#f4f1ea" transparent opacity={0.08 * e.fogo * Math.sin(k * Math.PI)} depthWrite={false} />
          </mesh>
        );
      })}

      {/* o grão principal (em corte), até a casca romper */}
      <Grao g={geo} pos={[A[0], AY, A[2]]} esc={AS} t={t} corte={e.corte} casca={Math.max(e.bCasca, 0.4 * e.bHook)} amido={e.bAmido} agua={e.bAgua} gotas={gotasA} graos={graosA}
        vapor={Math.max(e.vapor, 0.35 * e.bHook)} pressao={e.pressao} some={e.estouro} />
      {/* lascas da casca voando quando ela rompe; depois ficam embaixo da pipoca */}
      {e.estouro > 0.01 &&
        geo.lascas.map((lg, i) => {
          const d = t - cue("casca_rompe");
          const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
          const voo = easeOut(d / 0.6);
          const cai = ramp(t, cue("casca_rompe") + 0.3, 0.8);
          const dist = 0.25 + 0.45 * voo;
          return (
            <mesh key={`la${i}`} geometry={lg} position={[A[0] + Math.sin(a) * dist, mix(AY, FUNDO + 0.12, cai) + 0.25 * Math.sin(voo * Math.PI), A[2] + Math.cos(a) * dist]}
              rotation={[0.9 * voo * (i % 2 ? 1 : -1), 0.6 * voo, mix(0, 1.3, cai) * (i % 2 ? 1 : -1)]} scale={AS * 0.92}>
              <meshStandardMaterial color={CASCA} roughness={0.3} side={THREE.DoubleSide} emissive={OURO} emissiveIntensity={0.6 * e.bFlash} />
            </mesh>
          );
        })}
      {/* a pipoca: o amido se espalha, cresce e endurece */}
      {e.estouro > 0.01 && (
        <group position={[A[0], AY + 0.1 + 0.25 * tamPip, A[2]]} rotation={[0.25, t * 0.15, 0.1]} scale={tamPip}>
          {blocos.map((b, i) => (
            <mesh key={`bl${i}`} geometry={geo.flocos[b.gi]} position={[b.p[0], b.p[1], b.p[2]]} rotation={[b.rot[0], b.rot[1], b.rot[2]]} scale={b.s}>
              <meshStandardMaterial
                color={new THREE.Color("#fff4dc").lerp(new THREE.Color("#f2dcaa"), e.duro)}
                roughness={mix(0.18, 0.85, e.duro)}
                metalness={0.02}
                transparent={e.duro < 0.98}
                opacity={mix(0.88, 1, e.duro)}
                emissive={OURO}
                emissiveIntensity={0.08 + 0.5 * Math.max(e.bCresce * 0.6, e.bDuro) + 0.8 * e.bFlash}
              />
            </mesh>
          ))}
        </group>
      )}
      {/* clarão do estouro */}
      {e.bFlash > 0.02 && (
        <mesh position={[A[0], AY, A[2]]} scale={0.4 + 1.4 * e.estouro}>
          <sphereGeometry args={[1, 20, 20]} />
          <meshBasicMaterial color="#fff2cc" transparent opacity={0.45 * e.bFlash} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      )}

      {/* o grão com trinca: inteiro, a trinca acende vermelha e o vapor vaza fino */}
      <group position={[B[0], BY, B[2]]} rotation={[0, -0.25, 0.08]} scale={BS}>
        <mesh geometry={geo.inteiro}>
          <meshStandardMaterial color={CASCA} roughness={0.3} emissive={VERM} emissiveIntensity={0.25 * e.bTrinca + 0.3 * e.bProm} />
        </mesh>
        <mesh geometry={trincaGeo}>
          <meshBasicMaterial color="#ff4a30" transparent opacity={e.trinca} />
        </mesh>
        {e.escapa > 0.02 &&
          vazamento.map((p, i) => {
            const k = (t * 0.9 + p.ph) % 1;
            return (
              <mesh key={`vz${i}`} position={[p.dx * k, 0.08 + k * 0.9, raioEm(0.08) + 0.05 + k * 0.5]}>
                <sphereGeometry args={[p.s * (0.5 + 1.5 * k), 8, 8]} />
                <meshBasicMaterial color="#ffffff" transparent opacity={0.6 * e.escapa * (1 - k)} depthWrite={false} />
              </mesh>
            );
          })}
        {Math.max(e.bTrinca, e.bProm) > 0.05 && (
          <mesh position={[0, 0.05, 0.42]} scale={0.8 + 0.5 * ((t * 0.9) % 1)}>
            <ringGeometry args={[0.52, 0.57, 48]} />
            <meshBasicMaterial color="#E8573F" transparent opacity={Math.max(e.bTrinca, e.bProm) * (1 - ((t * 0.9) % 1))} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} />
          </mesh>
        )}
      </group>

      {/* o grão seco: em corte desde o começo, com poucas gotas e quase nenhum vapor */}
      <Grao g={geo} pos={[Cg[0], CY, Cg[2]]} esc={CS} t={t} corte={1} casca={0.3 * e.bSeco} amido={0} agua={e.bSeco} gotas={gotasC} graos={graosC}
        vapor={0.25 * e.seco} pressao={0} seco={e.seco} tom={new THREE.Color("#c99a52")} />
      {Math.max(e.bSeco, e.bProm) > 0.05 && (
        <mesh position={[Cg[0], CY, Cg[2] + 0.3]} scale={0.8 + 0.5 * ((t * 0.9) % 1)}>
          <ringGeometry args={[0.34, 0.37, 48]} />
          <meshBasicMaterial color="#E8573F" transparent opacity={Math.max(e.bSeco, e.bProm) * (1 - ((t * 0.9) % 1))} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      )}
    </>
  );
};
