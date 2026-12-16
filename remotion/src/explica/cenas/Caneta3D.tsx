// Cena 3D "Sua caneta não solta tinta" (Reels #96, GUT #234). Tudo desenhado em código:
// caneta retrátil gigante em corte (corpo, carga com tinta grossa, furinho de ar, ponta de latão, bolinha de metal,
// molinha e botão), folha de papel e o traço de tinta. A tinta desce, a bolinha gira e molha as costas,
// o traço aparece, a bolinha veda a ponta, o ar entra pelo furinho, a caneta vira de cabeça pra baixo,
// a tinta recua e a bolinha gira seca; no fim, a molinha e o botão acendem (parte 2: o clique).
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

// ---------- medidas da caneta (eixo local Y; a ponta da bolinha fica em y = 0) ----------
const BALL_R = 0.075;
const NIB_Y0 = 0.1;
const NIB_Y1 = 0.72;
const TUBE_R = 0.17;
const INK_R = 0.13;
const TUBE_Y0 = NIB_Y1;
const TUBE_Y1 = 4.6; // topo da carga, onde fica o furinho
const SPRING_Y0 = 1.05;
const SPRING_Y1 = 1.75;
const COLLAR_Y = SPRING_Y1 + 0.03;
const BODY_R = 0.46;
const BODY_Y0 = 0.3;
const CONE_Y1 = 1.45;
const BODY_Y1 = 5.4;
const BTN_Y0 = 5.32;
const BTN_Y1 = 6.05;
const HALF = 3.0; // centro de giro da caneta (y local)
const TILT = -1.12; // a caneta deitada na diagonal, topo para a direita
const FLIP = TILT + Math.PI; // de cabeça pra baixo

// percurso do traço no papel (y = 0); u de 0 a 1
const N_TRACO = 220;
const U_GANCHO = 0.32;
const traco = (u: number) => new THREE.Vector3(-2.2 + 3.6 * u, 0.004, 0.22 * Math.sin(u * 15.0) * (0.6 + 0.4 * Math.sin(u * 4.1)));

// ponto do eixo da caneta (y local) no mundo, dado o centro de giro e o ângulo
const eixo = (c: THREE.Vector3, ang: number, y: number) => new THREE.Vector3(c.x - Math.sin(ang) * (y - HALF), c.y + Math.cos(ang) * (y - HALF), c.z);

function shadowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  grd.addColorStop(0, "rgba(0,0,0,0.45)");
  grd.addColorStop(0.6, "rgba(0,0,0,0.18)");
  grd.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

function paperTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const g = c.getContext("2d")!;
  g.fillStyle = "#efe8da";
  g.fillRect(0, 0, 512, 512);
  g.strokeStyle = "rgba(90,130,190,.35)";
  g.lineWidth = 2;
  for (let y = 40; y < 512; y += 38) {
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(512, y);
    g.stroke();
  }
  g.strokeStyle = "rgba(200,80,70,.4)";
  g.beginPath();
  g.moveTo(70, 0);
  g.lineTo(70, 512);
  g.stroke();
  return new THREE.CanvasTexture(c);
}

// bolinha com listras, para o giro aparecer
function ballTexture() {
  const c = document.createElement("canvas");
  c.width = 256;
  c.height = 128;
  const g = c.getContext("2d")!;
  g.fillStyle = "#d2d5da";
  g.fillRect(0, 0, 256, 128);
  g.fillStyle = "#6f747a";
  for (let x = 0; x < 256; x += 32) g.fillRect(x, 0, 10, 128);
  return new THREE.CanvasTexture(c);
}

// ---------- estado da caneta no instante t (o mesmo para cena e câmera) ----------
type Estado = { centro: THREE.Vector3; ang: number; u: number; escrevendo: boolean; lev: number; vira: number };
function estado(t: number, cue: (k: string) => number): Estado {
  const he = hookEnd(cue);
  const tEscreveFim = Math.max(cue("tinta_papel") + 1.4, cue("esfera_veda") - 0.25);
  const uGancho = U_GANCHO * ramp(t, cue("hook_caneta") - 0.2, Math.max(0.5, he - cue("hook_caneta")));
  const uPapel = mix(U_GANCHO, 1, ramp(t, cue("tinta_papel") - 0.1, tEscreveFim - cue("tinta_papel") + 0.1));
  const u = t < cue("tinta_papel") - 0.1 ? uGancho : uPapel;
  const escrevendo = (t > cue("hook_caneta") - 0.2 && t < he) || (t > cue("tinta_papel") - 0.1 && t < tEscreveFim);
  const p = traco(u);
  const normal = new THREE.Vector3(p.x - HALF * Math.sin(TILT), p.y + HALF * Math.cos(TILT), p.z);
  if (!escrevendo) normal.y += 0.06 * ramp(t, cue("esfera_veda") - 0.2, 0.4);
  const vira = ramp(t, cue("caneta_vira") + 0.1, 1.3);
  const lev = ramp(t, cue("caneta_vira") - 0.1, 0.6);
  const fim = traco(1);
  const virado = new THREE.Vector3(fim.x - HALF * Math.sin(TILT), HALF * Math.cos(TILT) + 0.65, 0);
  const centro = normal.clone().lerp(virado, lev);
  centro.y += 1.5 * Math.sin(Math.PI * vira); // sobe enquanto gira, para não bater na mesa
  return { centro, ang: mix(TILT, FLIP, vira), u, escrevendo, lev, vira };
}

// ---------- câmera de edição (cortes secos ≤ 2,8 s, soco de zoom, tremida) ----------
// alvo = ponto do eixo da caneta (y local) + "acima" em y do mundo: a peça fica no meio-baixo da tela
type Cam = { az: number; el: number; dist: number; y: number; up: number };
type Shot = { at: number; a: Cam; b: Cam; dur?: number };
const C = (az: number, el: number, dist: number, y: number, up: number): Cam => ({ az, el, dist, y, up });
export const hookEnd = (cue: (k: string) => number) => Math.min(cue("hook_caneta") + 2.2, 3.0);

function shots(cue: (k: string) => number): Shot[] {
  const he = hookEnd(cue);
  const list: Shot[] = [
    // gancho: macro na ponta escrevendo, já em corte, puxando para trás
    { at: 0, a: C(0.35, 0.55, 2.6, 0.45, 0.0), b: C(0.25, 0.5, 4.2, 0.7, 0.0), dur: 2.4 },
    // a caneta inteira na folha
    { at: he, a: C(0.55, 0.3, 17.0, HALF, 1.3), b: C(0.42, 0.3, 16.2, HALF, 1.3) },
    { at: he + 1.4, a: C(-0.35, 0.34, 16.5, HALF, 1.25), b: C(-0.22, 0.32, 15.7, HALF, 1.25) },
    { at: cue("corte") - 0.08, a: C(0.2, 0.2, 16.5, HALF, 1.25), b: C(0.08, 0.2, 15.7, HALF, 1.25) },
    // carga com tinta grossa
    { at: cue("tubo_tinta") - 0.08, a: C(0.12, 0.16, 5.4, 2.4, 0.5), b: C(-0.05, 0.16, 4.8, 2.2, 0.45) },
    // a tinta desce pelo tubo
    { at: cue("tinta_desce") - 0.08, a: C(-0.2, 0.22, 6.6, 3.0, 0.6), b: C(-0.05, 0.2, 5.6, 1.6, 0.5) },
    // a bolinha
    { at: cue("esfera_aparece") - 0.08, a: C(0.3, 0.5, 2.6, 0.3, 0.0), b: C(0.2, 0.48, 2.3, 0.28, 0.0) },
    // gira e molha as costas
    { at: cue("esfera_gira") - 0.08, a: C(-0.2, 0.55, 2.5, 0.3, 0.0), b: C(-0.05, 0.5, 2.25, 0.28, 0.0) },
    // o traço no papel
    { at: cue("tinta_papel") - 0.08, a: C(0.5, 0.55, 8.0, 0.8, 1.0), b: C(0.35, 0.5, 7.2, 0.8, 0.9) },
    // tampa a ponta
    { at: cue("esfera_veda") - 0.08, a: C(0.4, 0.45, 2.5, 0.3, 0.0), b: C(0.28, 0.48, 2.25, 0.28, 0.0) },
    // o furinho no topo da carga
    { at: cue("furo_ar") - 0.08, a: C(0.05, 1.15, 3.6, TUBE_Y1 - 0.1, 0.0), b: C(-0.08, 1.1, 3.2, TUBE_Y1 - 0.1, 0.0) },
    { at: cue("furo_ar") + 2.6, a: C(-0.3, 0.2, 8.0, 3.6, 0.65), b: C(-0.2, 0.2, 7.2, 3.4, 0.6) },
    // de cabeça pra baixo: caneta inteira girando
    { at: cue("caneta_vira") - 0.08, a: C(0.3, 0.2, 12.5, HALF, 0.8), b: C(0.15, 0.2, 11.8, HALF, 0.8) },
    { at: cue("caneta_vira") + 2.0, a: C(-0.2, 0.16, 6.4, 1.0, 0.5), b: C(-0.08, 0.16, 5.8, 1.0, 0.45) },
    // a bolinha gira seca
    { at: cue("falha") - 0.08, a: C(0.25, 0.12, 3.4, 0.6, 0.12), b: C(0.12, 0.12, 3.0, 0.6, 0.1) },
    // fim: plano aberto, caneta pequena no meio-baixo da tela (as cartelas ficam em cima)
    { at: cue("parte2") - 0.05, a: C(0.45, 0.3, 11.0, 4.2, 1.9), b: C(0.3, 0.3, 10.2, 4.4, 1.9), dur: 3.2 },
    { at: cue("end") - 0.05, a: C(0.1, 0.3, 12.0, HALF, 2.0), b: C(0.4, 0.3, 12.0, HALF, 2.0), dur: 5 },
  ];
  return list.filter((s) => s.at < 900).sort((x, y) => x.at - y.at);
}

export const impactos = (cue: (k: string) => number) => [cue("hook_caneta") + 0.3, cue("corte"), cue("esfera_aparece"), cue("caneta_vira") + 0.9, cue("falha")];

function camera(t: number, cue: (k: string) => number): Cam {
  const L = shots(cue);
  let i = 0;
  for (let k = 0; k < L.length; k++) if (t >= L[k].at) i = k;
  const s = L[i];
  const next = L[i + 1]?.at ?? s.at + 6;
  const fim = t >= cue("parte2") - 0.05;
  const span = next - s.at;
  const partes = fim ? 1 : Math.max(1, Math.ceil(span / 2.8));
  const sub = Math.min(partes - 1, Math.floor(((t - s.at) / span) * partes));
  const t0 = s.at + (span / partes) * sub;
  const k = easeOut((t - t0) / (s.dur ?? Math.min(2.8, span / partes + 0.6)));
  let c: Cam = { az: mix(s.a.az, s.b.az, k), el: mix(s.a.el, s.b.el, k), dist: mix(s.a.dist, s.b.dist, k), y: mix(s.a.y, s.b.y, k), up: mix(s.a.up, s.b.up, k) };
  if (sub % 2 === 1) c = Math.abs(c.az) > 0.8 ? { ...c, az: c.az + 0.22, dist: c.dist * 0.9 } : { ...c, az: -c.az * 0.9 + 0.12, dist: c.dist * 0.9 };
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

const CameraRig: React.FC<{ cam: Cam; alvo: THREE.Vector3; baixo: number; eixoDir: THREE.Vector3 }> = ({ cam, alvo, baixo, eixoDir }) => {
  const { camera: cm, size } = useThree();
  const x = alvo.x + Math.sin(cam.az) * Math.cos(cam.el) * cam.dist;
  const z = alvo.z + Math.cos(cam.az) * Math.cos(cam.el) * cam.dist;
  const y = alvo.y + Math.sin(cam.el) * cam.dist;
  cm.position.set(x, Math.max(0.15, y), z);
  cm.lookAt(alvo.x, alvo.y, alvo.z);
  // planos de perto: gira a câmera no próprio eixo para a caneta ficar quase deitada na tela (corpo longe dos títulos)
  const perto = clamp01((4.2 - cam.dist) / 0.8);
  if (perto > 0) {
    const v = eixoDir.clone().applyQuaternion(cm.quaternion.clone().invert());
    if (v.x < 0) v.multiplyScalar(-1);
    const a = Math.atan2(v.y, v.x);
    cm.rotateZ((a - 0.02) * perto);
  }
  // empurra a imagem para baixo (px): o terço de cima fica livre para títulos e cartelas
  const pc = cm as THREE.PerspectiveCamera;
  if (baixo > 0.5) pc.setViewOffset(size.width, size.height, 0, -baixo * (size.height / 1920), size.width, size.height);
  else pc.clearViewOffset();
  cm.updateProjectionMatrix();
  return null;
};

const plast = (cor: string, rough = 0.45) => ({ color: cor, roughness: rough, metalness: 0.05 });
const metal = (cor: string, rough = 0.3, met = 0.75) => ({ color: cor, roughness: rough, metalness: met });

// ---------- cena ----------
export const Caneta3D: React.FC<{ cues: Record<string, number>; modo?: string }> = ({ cues }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const cue = (k: string) => cues[k] ?? 999;
  const he = hookEnd(cue);
  const noGancho = t < he;
  const st = estado(t, cue);
  const { centro, ang, u, lev } = st;

  // ---- corte: tira a metade da frente ----
  const cut = noGancho ? 1 : ramp(t, cue("corte"), 1.2);
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, -1), 3), []);
  plane.constant = mix(3, centro.z, cut);
  const clip = useMemo(() => [plane], [plane]);

  // ---- tinta: nível, descida, recuo ----
  const tEscreveFim = Math.max(cue("tinta_papel") + 1.4, cue("esfera_veda") - 0.25);
  const gasto = 0.25 * ramp(t, cue("tinta_papel"), tEscreveFim - cue("tinta_papel") + 0.5);
  const recua = ramp(t, cue("caneta_vira") + 1.2, 2.2);
  const inkLo = mix(TUBE_Y0, TUBE_Y0 + 0.95, recua);
  const inkHi = mix(3.55 - gasto, 3.55 - gasto + 0.95, recua);
  const canalCheio = 1 - ramp(t, cue("caneta_vira") + 1.2, 1.0);
  const brilhoTinta = pulso(t, cue("tubo_tinta"), 0.25, 1.6, 0.6);
  const fluxo = Math.max(noGancho ? 0.6 : 0, ramp(t, cue("tinta_desce"), 0.4) * (1 - ramp(t, cue("esfera_veda"), 0.6)));
  const pasta = Math.sin(t * 3.1) * 0.04 * (brilhoTinta + 0.3);

  // ---- bolinha: giro integrado quadro a quadro ----
  const vel = (s: number) => {
    const e = estado(s, cue).escrevendo;
    return (e ? 9 : 0) + 7 * pulso(s, cue("esfera_gira"), 0.2, 2.2, 0.5) + 10 * pulso(s, cue("falha"), 0.15, 3.5, 0.6);
  };
  let spin = 0;
  for (let f = 0; f < frame; f++) spin += vel(f / fps) / fps;
  const brilhoBola = pulso(t, cue("esfera_aparece"), 0.2, 1.8, 0.5);
  const veda = pulso(t, cue("esfera_veda"), 0.25, 1.8, 0.6);
  const seca = ramp(t, cue("falha"), 0.3) * (1 - ramp(t, cue("parte2") + 0.5, 0.6));
  const tintaNaBola = 1 - ramp(t, cue("caneta_vira") + 1.6, 0.8);

  // ---- molinha e botão (parte 2) ----
  const d = t - cue("mola_clique");
  const aperta = d < 0 ? 0 : Math.max(0, Math.sin(Math.min(d, 2.4) * Math.PI * 1.25)) * Math.exp(-0.25 * d);
  const brilhoMola = Math.min(1, ramp(t, cue("mola_clique") - 0.1, 0.3) + 0.5 * pulso(t, cue("parte2"), 0.4, 1.4, 0.5));
  const springL = (SPRING_Y1 - SPRING_Y0) * (1 - 0.35 * aperta);

  // ---- furinho de ar ----
  const ar = ramp(t, cue("furo_ar"), 0.3) * (1 - ramp(t, cue("caneta_vira"), 0.6));
  const furoBrilho = pulso(t, cue("furo_ar"), 0.2, 2.6, 0.6);

  const tex = useMemo(() => ({ shadow: shadowTexture(), paper: paperTexture(), ball: ballTexture() }), []);
  const springGeo = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 240; i++) {
      const k = i / 240;
      const a = k * Math.PI * 2 * 9;
      pts.push(new THREE.Vector3(Math.cos(a) * 0.25, k, Math.sin(a) * 0.25));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 480, 0.022, 6, false);
  }, []);
  const tracoGeo = useMemo(() => {
    const pts = Array.from({ length: N_TRACO + 1 }, (_, i) => traco(i / N_TRACO));
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), N_TRACO * 2, 0.02, 6, false);
  }, []);
  // o traço aparece até a posição da ponta (6 lados x 6 índices por segmento)
  tracoGeo.setDrawRange(0, Math.floor(u * N_TRACO * 2) * 36);

  // ---- partículas ----
  const poeira = useMemo(() => {
    const r = rng(7);
    return Array.from({ length: 110 }, () => ({ p: [r() * 14 - 5, r() * 7 - 0.5, r() * 5 - 3], v: [(r() - 0.5) * 0.08, 0.03 + r() * 0.05, (r() - 0.5) * 0.05], s: 0.01 + r() * 0.014, ph: r() * 6 }));
  }, []);
  const gotas = useMemo(() => {
    const r = rng(19);
    return Array.from({ length: 46 }, () => ({ a: r() * Math.PI * 2, rr: r() * (INK_R - 0.03), ph: r(), s: 0.018 + r() * 0.016 }));
  }, []);
  const bolhas = useMemo(() => {
    const r = rng(29);
    return Array.from({ length: 22 }, () => ({ ph: r(), dx: (r() - 0.5) * 0.12, s: 0.025 + r() * 0.03 }));
  }, []);
  const respingo = useMemo(() => {
    const r = rng(41);
    return Array.from({ length: 34 }, () => ({ v: [(r() - 0.5) * 0.9, 0.3 + r() * 0.8, (r() - 0.5) * 0.9], s: 0.01 + r() * 0.012 }));
  }, []);

  const cam = camera(t, cue);
  // até as cartelas do fim, a imagem desce 300 px (as cartelas já têm o próprio enquadramento)
  const baixoPx = 300 * (1 - ramp(t, cue("parte2") - 0.05, 0.01));
  const alvo = eixo(centro, ang, cam.y).add(new THREE.Vector3(0, cam.up, 0));
  const ouro = new THREE.Color("#F1C46B");
  const verm = new THREE.Color("#E8573F");
  const azul = new THREE.Color("#1f4fbf");
  const corTinta = azul.clone().lerp(new THREE.Color("#4f86f0"), brilhoTinta * 0.6);
  const pontaMundo = eixo(centro, ang, BALL_R);
  const furoMundo = eixo(centro, ang, TUBE_Y1);
  const inicioPapel = traco(U_GANCHO);

  return (
    <>
      <CameraRig cam={cam} alvo={alvo} baixo={baixoPx} eixoDir={new THREE.Vector3(-Math.sin(ang), Math.cos(ang), 0)} />
      <color attach="background" args={["#211e1a"]} />
      <hemisphereLight args={["#f4efe6", "#2a2622", 0.9]} />
      <directionalLight position={[4, 8, 6]} intensity={1.7} color="#fff1dc" />
      <directionalLight position={[-5, 3, 4]} intensity={0.55} color="#c9d6e6" />
      <directionalLight position={[-3, 5, -6]} intensity={1.0} color="#dfe6ee" />
      <pointLight position={[pontaMundo.x, pontaMundo.y + 0.3, 0.6]} intensity={brilhoBola * 1.6 + veda * 1.2} distance={2.2} decay={2} color="#ffc66b" />
      <pointLight position={[pontaMundo.x, pontaMundo.y + 0.3, 0.6]} intensity={seca * 1.8} distance={2.2} decay={2} color="#ff5a3d" />
      <pointLight position={[furoMundo.x, furoMundo.y + 0.3, 0.8]} intensity={0.6 * ar + furoBrilho * 2.2} distance={3} decay={2} color="#ffd9a0" />

      {/* mesa, folha e o traço */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
        <circleGeometry args={[18, 64]} />
        <meshStandardMaterial color="#4a3b2c" roughness={0.85} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0.06]} position={[0.2, 0.0, 0.1]}>
        <planeGeometry args={[6.2, 4.4]} />
        <meshStandardMaterial map={tex.paper} roughness={0.95} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, -0.45]} position={[centro.x - 0.4, 0.003, centro.z]}>
        <planeGeometry args={[7, 2.2]} />
        <meshBasicMaterial map={tex.shadow} transparent opacity={0.8 * (1 - lev)} depthWrite={false} />
      </mesh>
      <mesh geometry={tracoGeo} scale={[1, 0.25, 1]}>
        <meshStandardMaterial color="#1c3f9e" roughness={0.4} emissive={azul.clone().multiplyScalar(0.25)} />
      </mesh>

      {/* ---- a caneta ---- */}
      <group position={[centro.x, centro.y, centro.z]} rotation={[0, 0, ang]}>
        <group position={[0, -HALF, 0]}>
          {/* corpo: plástico creme por fora, escuro no corte */}
          <mesh position={[0, (BODY_Y0 + CONE_Y1) / 2, 0]}>
            <cylinderGeometry args={[BODY_R, 0.16, CONE_Y1 - BODY_Y0, 64, 1, true]} />
            <meshStandardMaterial {...plast("#e9e2d3")} clippingPlanes={clip} side={THREE.FrontSide} />
          </mesh>
          <mesh position={[0, (BODY_Y0 + CONE_Y1) / 2, 0]}>
            <cylinderGeometry args={[BODY_R - 0.01, 0.15, CONE_Y1 - BODY_Y0, 64, 1, true]} />
            <meshStandardMaterial color="#6f675b" roughness={0.8} clippingPlanes={clip} side={THREE.BackSide} />
          </mesh>
          <mesh position={[0, (CONE_Y1 + BODY_Y1) / 2, 0]}>
            <cylinderGeometry args={[BODY_R, BODY_R, BODY_Y1 - CONE_Y1, 64, 1, true]} />
            <meshStandardMaterial {...plast("#e9e2d3")} clippingPlanes={clip} side={THREE.FrontSide} />
          </mesh>
          <mesh position={[0, (CONE_Y1 + BODY_Y1) / 2, 0]}>
            <cylinderGeometry args={[BODY_R - 0.01, BODY_R - 0.01, BODY_Y1 - CONE_Y1, 64, 1, true]} />
            <meshStandardMaterial color="#6f675b" roughness={0.8} clippingPlanes={clip} side={THREE.BackSide} />
          </mesh>
          {/* faixa azul e clipe (atrás: fica depois do corte) */}
          <mesh position={[0, CONE_Y1 + 0.12, 0]}>
            <cylinderGeometry args={[BODY_R + 0.012, BODY_R + 0.012, 0.18, 64, 1, true]} />
            <meshStandardMaterial {...plast("#2d5bd1", 0.35)} clippingPlanes={clip} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, 4.4, -BODY_R - 0.05]}>
            <boxGeometry args={[0.16, 1.8, 0.06]} />
            <meshStandardMaterial {...metal("#b9bcc2", 0.28, 0.8)} />
          </mesh>
          {/* botão (desce no clique) */}
          <group position={[0, -0.22 * aperta, 0]}>
            <mesh position={[0, (BTN_Y0 + BTN_Y1) / 2, 0]}>
              <cylinderGeometry args={[0.3, 0.32, BTN_Y1 - BTN_Y0, 48]} />
              <meshStandardMaterial {...plast("#2d5bd1", 0.35)} emissive={ouro.clone().multiplyScalar(0.5 * brilhoMola)} clippingPlanes={clip} side={THREE.DoubleSide} />
            </mesh>
            <mesh position={[0, BTN_Y0 - 0.12, 0]}>
              <cylinderGeometry args={[0.2, 0.2, 0.24, 32]} />
              <meshStandardMaterial {...plast("#3a3a3a", 0.5)} emissive={ouro.clone().multiplyScalar(0.4 * brilhoMola)} clippingPlanes={clip} side={THREE.DoubleSide} />
            </mesh>
          </group>

          {/* carga: tubo transparente + tinta azul + furinho (desce um tiquinho no clique) */}
          <group position={[0, -0.18 * aperta, 0]}>
            <mesh position={[0, (TUBE_Y0 + TUBE_Y1) / 2, 0]}>
              <cylinderGeometry args={[TUBE_R, TUBE_R, TUBE_Y1 - TUBE_Y0, 40, 1, true]} />
              <meshStandardMaterial color="#e8eef5" roughness={0.15} transparent opacity={0.35} clippingPlanes={clip} side={THREE.DoubleSide} depthWrite={false} />
            </mesh>
            <mesh position={[0, (inkLo + inkHi) / 2, 0]}>
              <cylinderGeometry args={[INK_R + pasta * 0.3, INK_R, inkHi - inkLo, 40]} />
              <meshStandardMaterial color={corTinta} roughness={0.25} metalness={0.1} emissive={azul.clone().multiplyScalar(0.35 + 0.6 * brilhoTinta)} clippingPlanes={clip} side={THREE.DoubleSide} />
            </mesh>
            {/* topo da tinta: menisco que balança (tinta grossa) */}
            <mesh position={[0, inkHi + pasta, 0]} scale={[1, 0.35, 1]}>
              <sphereGeometry args={[INK_R, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
              <meshStandardMaterial color={corTinta} roughness={0.2} emissive={azul.clone().multiplyScalar(0.35)} clippingPlanes={clip} side={THREE.DoubleSide} />
            </mesh>
            {/* espaço de ar perto da ponta depois de virar (fica vermelho na falha) */}
            {recua > 0.02 && (
              <mesh position={[0, (TUBE_Y0 + inkLo) / 2, 0]}>
                <cylinderGeometry args={[INK_R, INK_R, Math.max(0.01, inkLo - TUBE_Y0), 32]} />
                <meshBasicMaterial color={new THREE.Color("#f6efe4").lerp(verm, seca)} transparent opacity={0.25 + 0.4 * seca} depthWrite={false} clippingPlanes={clip} />
              </mesh>
            )}
            {/* tampinha do topo com o furinho */}
            <mesh position={[0, TUBE_Y1 + 0.03, 0]}>
              <cylinderGeometry args={[TUBE_R + 0.02, TUBE_R + 0.02, 0.06, 40]} />
              <meshStandardMaterial {...plast("#d9d3c6")} clippingPlanes={clip} side={THREE.DoubleSide} />
            </mesh>
            <mesh position={[0, TUBE_Y1 + 0.065, 0]}>
              <cylinderGeometry args={[0.045, 0.045, 0.02, 20]} />
              <meshBasicMaterial color={new THREE.Color("#141210").lerp(ouro, furoBrilho)} />
            </mesh>
            {furoBrilho > 0.01 && (
              <mesh position={[0, TUBE_Y1 + 0.07, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.12 + 0.06 * Math.sin(t * 8), 0.02, 8, 40]} />
                <meshBasicMaterial color="#ffd27a" transparent opacity={furoBrilho} blending={THREE.AdditiveBlending} depthWrite={false} />
              </mesh>
            )}
            {/* gola que segura a molinha */}
            <mesh position={[0, COLLAR_Y, 0]}>
              <cylinderGeometry args={[0.27, 0.27, 0.06, 40]} />
              <meshStandardMaterial {...plast("#bdb6a8")} clippingPlanes={clip} side={THREE.DoubleSide} />
            </mesh>

            {/* ponta de latão com o canal de tinta */}
            <mesh position={[0, (NIB_Y0 + NIB_Y1) / 2, 0]}>
              <cylinderGeometry args={[TUBE_R, 0.075, NIB_Y1 - NIB_Y0, 40, 1, true]} />
              <meshStandardMaterial {...metal("#c9a257", 0.28, 0.75)} emissive={ouro.clone().multiplyScalar(0.25 * brilhoBola)} clippingPlanes={clip} side={THREE.FrontSide} />
            </mesh>
            <mesh position={[0, (NIB_Y0 + NIB_Y1) / 2, 0]}>
              <cylinderGeometry args={[TUBE_R - 0.01, 0.07, NIB_Y1 - NIB_Y0, 40, 1, true]} />
              <meshStandardMaterial color="#8a6c34" roughness={0.6} clippingPlanes={clip} side={THREE.BackSide} />
            </mesh>
            <mesh position={[0, NIB_Y1 - (NIB_Y1 - NIB_Y0) * Math.max(0.01, canalCheio) / 2, 0]} scale={[1, Math.max(0.01, canalCheio), 1]}>
              <cylinderGeometry args={[0.035, 0.035, NIB_Y1 - NIB_Y0, 12]} />
              <meshStandardMaterial color={corTinta} emissive={azul.clone().multiplyScalar(0.4)} />
            </mesh>

            {/* a bolinha: gira; costas molhadas de tinta; aro de vedação */}
            <group position={[0, BALL_R, 0]}>
              <mesh rotation={[0, 0, spin]}>
                <sphereGeometry args={[BALL_R, 32, 24]} />
                <meshStandardMaterial map={tex.ball} {...metal("#d4d7dc", 0.22, 0.85)} emissive={ouro.clone().multiplyScalar(0.6 * brilhoBola).add(verm.clone().multiplyScalar(0.6 * seca))} />
              </mesh>
              {tintaNaBola > 0.02 && (
                <mesh rotation={[0, 0, spin * 0.15]}>
                  <sphereGeometry args={[BALL_R * 1.04, 32, 16, 0, Math.PI * 2, 0, Math.PI * 0.42]} />
                  <meshStandardMaterial color="#1f4fbf" transparent opacity={0.85 * tintaNaBola} roughness={0.2} />
                </mesh>
              )}
              {(brilhoBola > 0.01 || veda > 0.01) && (
                <mesh position={[0, 0.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
                  <torusGeometry args={[BALL_R * (1.05 + 0.5 * brilhoBola), 0.006, 8, 48]} />
                  <meshBasicMaterial color="#ffd27a" transparent opacity={Math.max(brilhoBola, veda)} blending={THREE.AdditiveBlending} depthWrite={false} />
                </mesh>
              )}
            </group>

            {/* gotinhas descendo pela tinta e pelo canal */}
            {fluxo > 0.01 &&
              gotas.map((g, i) => {
                const k = (g.ph + t * 0.35) % 1;
                const y = mix(inkHi - 0.1, NIB_Y0 + 0.05, k);
                const rr = y < NIB_Y1 ? Math.min(g.rr, 0.02) : g.rr;
                return (
                  <mesh key={`g${i}`} position={[Math.cos(g.a) * rr, y, Math.sin(g.a) * rr * 0.4 - 0.02]}>
                    <sphereGeometry args={[g.s, 8, 8]} />
                    <meshBasicMaterial color="#9cc0ff" transparent opacity={0.85 * fluxo} depthWrite={false} blending={THREE.AdditiveBlending} />
                  </mesh>
                );
              })}
            {/* bolhas de ar entrando pelo furinho */}
            {ar > 0.01 &&
              bolhas.map((b, i) => {
                const k = (b.ph + t * 0.45) % 1;
                const y = mix(TUBE_Y1 + 0.3, inkHi + 0.12, k);
                return (
                  <mesh key={`b${i}`} position={[b.dx, y, -0.02]}>
                    <sphereGeometry args={[b.s * (0.6 + 0.4 * k), 10, 10]} />
                    <meshStandardMaterial color="#f7f2e8" emissive="#ffe2b0" emissiveIntensity={0.6} transparent opacity={0.9 * ar * (1 - k * 0.4)} roughness={0.1} />
                  </mesh>
                );
              })}
          </group>

          {/* molinha (comprime no clique) */}
          <mesh geometry={springGeo} position={[0, SPRING_Y0 + 0.02 * aperta, 0]} scale={[1, springL, 1]}>
            <meshStandardMaterial {...metal("#dcd8cf", 0.3, 0.8)} emissive={ouro.clone().multiplyScalar(0.55 * brilhoMola)} clippingPlanes={clip} />
          </mesh>
        </group>
      </group>

      {/* respingo de tinta na folha quando o traço recomeça */}
      {respingo.map((r, i) => {
        const dd = t - cue("tinta_papel") - (i % 6) * 0.02;
        if (dd < 0 || dd > 0.8) return null;
        return (
          <mesh key={`r${i}`} position={[inicioPapel.x + r.v[0] * dd, 0.05 + r.v[1] * dd - 1.4 * dd * dd, inicioPapel.z + r.v[2] * dd]}>
            <sphereGeometry args={[r.s, 6, 6]} />
            <meshBasicMaterial color="#6f9cff" transparent opacity={1 - dd / 0.8} depthWrite={false} blending={THREE.AdditiveBlending} />
          </mesh>
        );
      })}

      {/* faíscas vermelhas na bolinha seca */}
      {seca > 0.01 &&
        respingo.map((r, i) => {
          const dd = ((t - cue("falha")) * 1.2 + (i % 8) * 0.12) % 1;
          return (
            <mesh key={`s${i}`} position={[pontaMundo.x + r.v[0] * dd * 0.35, pontaMundo.y + Math.abs(r.v[1]) * dd * 0.35, pontaMundo.z + 0.1 + Math.abs(r.v[2]) * dd * 0.4]}>
              <sphereGeometry args={[r.s * 0.45, 6, 6]} />
              <meshBasicMaterial color="#ff6a4a" transparent opacity={seca * (1 - dd)} depthWrite={false} blending={THREE.AdditiveBlending} />
            </mesh>
          );
        })}

      {poeira.map((p, i) => {
        const x = p.p[0] + p.v[0] * t;
        const y = ((p.p[1] + p.v[1] * t + 0.5) % 7) - 0.5;
        const z = p.p[2] + p.v[2] * t + Math.sin(t * 0.7 + p.ph) * 0.05;
        return (
          <mesh key={`p${i}`} position={[x, y, z]}>
            <sphereGeometry args={[p.s, 6, 6]} />
            <meshBasicMaterial color="#f3dcb4" transparent opacity={0.3} depthWrite={false} />
          </mesh>
        );
      })}
    </>
  );
};
