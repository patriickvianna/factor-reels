// Cena 3D "O clique da caneta" (Reels #97, parte 2 do #96, GUT #234). Tudo desenhado em código:
// caneta retrátil gigante em corte, deitada na diagonal: botão, tubinho empurrador com dentes, peça giratória com dentes
// e 4 ressaltos, anel interno com trilhos inclinados e degraus de duas alturas (alto e fundo), carga com tinta azul,
// molinha em volta da carga e a ponta. O botão desce, o tubinho empurra a carga, a mola aperta, os dentes escorregam
// no trilho e a peça gira; no 1º clique ela trava no degrau alto (ponta pra fora), no 2º cai no degrau fundo, a mola
// solta a força e a ponta volta pra dentro. Cada movimento começa no instante da palavra que o dispara (props.cues).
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

// ---------- medidas (eixo local Y; com a ponta recolhida, a bolinha fica em y = TIP0) ----------
const BALL_R = 0.06;
const TIP0 = 0.58; // bolinha recolhida, dentro do cone
const NIB_H = 0.55;
const TUBE_R = 0.15;
const INK_R = 0.115;
const CARGA_TOPO = 4.6; // topo da carga (onde a peça giratória se apoia)
const BODY_R = 0.5;
const BODY_Y0 = 0.4; // boca do cone
const CONE_Y1 = 1.45; // fim do cone: degrau onde a mola se apoia
const BODY_Y1 = 7.0;
const GOLA0 = 2.65; // gola da carga (segura a mola por cima), recolhida
const ROT_Y0 = 4.6;
const ROT_Y1 = 5.25;
const ROT_R = 0.34;
const LUG_TOPO = 5.33; // topo dos ressaltos da peça com a ponta recolhida
const FUNDO = 5.35; // teto do degrau fundo
const ALTO = 4.95; // teto do degrau alto
const ANEL_Y1 = 6.05; // topo do anel dos trilhos
const PLUNGER_Y0 = 5.38;
const BTN_Y0 = 6.95;
const BTN_Y1 = 7.6;
const D_PRESS = 0.58; // quanto a carga desce com o botão no fundo
const D_HOLD = 0.4; // quanto fica descida presa no degrau alto
const PASSO = Math.PI / 4; // um clique = 45°
const HALF = 3.6; // centro de giro (y local)
const ANG = -1.12; // caneta na diagonal, topo para a direita
const CENTRO = new THREE.Vector3(0.6, 2.25, 0);

// ponto do eixo da caneta (y local) no mundo
const eixo = (y: number, z = 0) => new THREE.Vector3(CENTRO.x - Math.sin(ANG) * (y - HALF), CENTRO.y + Math.cos(ANG) * (y - HALF), CENTRO.z + z);

function shadowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  grd.addColorStop(0, "rgba(0,0,0,0.5)");
  grd.addColorStop(0.6, "rgba(0,0,0,0.18)");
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
  const r = rng(3);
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

// ---------- mecanismo no instante t ----------
// o = quanto a carga (e a peça giratória) desceu; ob = quanto o botão desceu; rot = giro da peça
type Mec = { o: number; ob: number; rot: number };
type Clique = { aperta: number; gira1: number; solta: number; gira2: number; presa: boolean };
function mecanismo(t: number, cue: (k: string) => number, he: number): Mec {
  const cliques: Clique[] = [];
  if (t < he) {
    // gancho: dois cliques rápidos (sai, entra), já em movimento
    const h = cue("hook_clique");
    cliques.push({ aperta: 0.05, gira1: 0.1, solta: 0.55, gira2: 0.6, presa: true });
    cliques.push({ aperta: h - 0.3, gira1: h - 0.25, solta: h + 0.15, gira2: h + 0.2, presa: false });
  } else {
    cliques.push({ aperta: cue("botao_desce"), gira1: cue("peca_gira"), solta: cue("trava_fora"), gira2: cue("trava_fora") + 0.05, presa: true });
    cliques.push({ aperta: cue("peca_gira_2") - 0.2, gira1: cue("peca_gira_2"), solta: cue("mola_solta"), gira2: cue("mola_solta") + 0.05, presa: false });
  }
  let o = 0;
  let ob = 0;
  let rot = 0;
  for (const c of cliques) {
    const a = ramp(t, c.aperta, 0.45);
    o = mix(o, D_PRESS, a);
    ob = mix(ob, D_PRESS, a);
    const s = ramp(t, c.solta, c.presa ? 0.35 : 0.5);
    o = mix(o, c.presa ? D_HOLD : 0, s);
    ob = mix(ob, c.presa ? 0.14 : 0, ramp(t, c.solta, 0.3));
    rot += PASSO * 0.5 * ramp(t, c.gira1, 0.5) + PASSO * 0.5 * ramp(t, c.gira2, 0.35);
  }
  return { o, ob, rot };
}

// ---------- câmera de edição (cortes secos ≤ 2,8 s, soco de zoom, tremida) ----------
type Cam = { az: number; el: number; dist: number; y: number; up: number };
type Shot = { at: number; a: Cam; b: Cam; dur?: number };
const C = (az: number, el: number, dist: number, y: number, up: number): Cam => ({ az, el, dist, y, up });
export const hookEnd = (cue: (k: string) => number) => Math.min(cue("hook_clique") + 1.5, 3.0);
// início das cartelas do fim: cue "parte2" ou, sem ele, o começo da penúltima linha ("Aí a mola solta...")
export const fimP2 = (cue: (k: string) => number) => Math.min(cue("parte2"), cue("mola_solta") - 0.7);

function shots(cue: (k: string) => number): Shot[] {
  const he = hookEnd(cue);
  const list: Shot[] = [
    // gancho: a parte de cima já em corte, o botão clica e a peça gira
    { at: 0, a: C(0.3, 0.3, 5.27, 5.5, 0.0), b: C(0.18, 0.28, 6.51, 5.3, 0.0), dur: he },
    // a caneta inteira
    { at: he, a: C(0.5, 0.25, 26.0, HALF, -0.8), b: C(0.38, 0.25, 24.5, HALF, -0.8) },
    { at: cue("corte") - 0.08, a: C(0.12, 0.2, 25.0, HALF, -0.8), b: C(0.02, 0.2, 23.6, HALF, -0.8) },
    // passo 1: o botão empurra o tubinho
    { at: cue("passo_1") - 0.08, a: C(0.3, 0.3, 5.58, 6.3, 0.05), b: C(0.18, 0.28, 4.96, 6.1, 0.05) },
    // a carga desce
    { at: cue("carga_desce") - 0.08, a: C(-0.25, 0.18, 6.82, 3.3, 0.05), b: C(-0.1, 0.18, 6.2, 3.0, 0.05) },
    // a mola aperta
    { at: cue("mola_aperta") - 0.08, a: C(0.6, 0.3, 5.0, 1.95, 0.05), b: C(0.45, 0.28, 4.5, 1.9, 0.05) },
    // passo 2: trilhos e dentes
    { at: cue("passo_2") - 0.08, a: C(0.05, 0.45, 5.27, 5.2, 0.05), b: C(-0.08, 0.42, 4.65, 5.2, 0.05) },
    { at: cue("peca_dentes") - 0.05, a: C(-0.35, 0.5, 4.5, 5.1, 0.05), b: C(-0.25, 0.48, 4.03, 5.1, 0.05) },
    // os dentes escorregam e a peça gira
    { at: cue("dentes_deslizam") - 0.08, a: C(0.3, 0.6, 4.34, 5.05, 0.05), b: C(0.18, 0.55, 3.88, 5.05, 0.05) },
    // trava no degrau alto
    { at: cue("trava_fora") - 0.08, a: C(-0.15, 0.35, 4.96, 5.0, 0.05), b: C(-0.05, 0.35, 4.5, 5.0, 0.05) },
    // a ponta fica pra fora
    { at: cue("ponta_sai") - 0.08, a: C(0.45, 0.25, 4.65, 0.7, 0.05), b: C(0.3, 0.22, 4.19, 0.6, 0.05) },
    // passo 3: o clique seguinte
    { at: cue("passo_3") - 0.08, a: C(-0.3, 0.3, 5.89, 6.0, 0.05), b: C(-0.18, 0.3, 5.27, 5.8, 0.05) },
    { at: cue("peca_gira_2") - 0.05, a: C(0.25, 0.55, 4.5, 5.1, 0.05), b: C(0.12, 0.5, 4.03, 5.1, 0.05) },
    // o detalhe: o degrau mais fundo
    { at: cue("degrau_fundo") - 0.08, a: C(0.0, 0.4, 4.65, 5.15, 0.05), b: C(-0.12, 0.4, 4.19, 5.15, 0.05) },
    // a mola solta e a ponta entra (plano aberto, cartela em cima)
    { at: fimP2(cue) - 0.05, a: C(0.4, 0.28, 26.0, HALF, 0.6), b: C(0.3, 0.28, 24.5, HALF, 0.6) },
    { at: cue("ponta_entra") - 0.05, a: C(-0.3, 0.3, 25.0, HALF, 0.6), b: C(-0.2, 0.3, 23.8, HALF, 0.6) },
    // fim
    { at: cue("end") - 0.05, a: C(0.1, 0.3, 27.0, HALF, 0.7), b: C(0.45, 0.3, 27.0, HALF, 0.7), dur: 5 },
  ];
  return list.filter((s) => s.at < 900).sort((x, y) => x.at - y.at);
}

export const impactos = (cue: (k: string) => number) => [cue("hook_clique"), cue("corte"), cue("botao_desce"), cue("trava_fora"), cue("degrau_fundo"), cue("mola_solta")];

function camera(t: number, cue: (k: string) => number): Cam {
  const L = shots(cue);
  let i = 0;
  for (let k = 0; k < L.length; k++) if (t >= L[k].at) i = k;
  const s = L[i];
  const next = L[i + 1]?.at ?? s.at + 6;
  const fim = t >= cue("end") - 0.05;
  const span = next - s.at;
  const partes = 1; // câmera contínua na tomada inteira (GUT #328: o recomeço a cada 2,8 s fazia a câmera pular)
  const sub = Math.min(partes - 1, Math.floor(((t - s.at) / span) * partes));
  const t0 = s.at + (span / partes) * sub;
  const k = easeOut((t - t0) / (s.dur ?? span + 0.6));
  let c: Cam = { az: mix(s.a.az, s.b.az, k), el: mix(s.a.el, s.b.el, k), dist: mix(s.a.dist, s.b.dist, k), y: mix(s.a.y, s.b.y, k), up: mix(s.a.up, s.b.up, k) };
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
  return c;
}

const EIXO_DIR = new THREE.Vector3(-Math.sin(ANG), Math.cos(ANG), 0);
const CameraRig: React.FC<{ cam: Cam; alvo: THREE.Vector3; baixo: number }> = ({ cam, alvo, baixo }) => {
  const { camera: cm, size } = useThree();
  const x = alvo.x + Math.sin(cam.az) * Math.cos(cam.el) * cam.dist;
  const z = alvo.z + Math.cos(cam.az) * Math.cos(cam.el) * cam.dist;
  const y = alvo.y + Math.sin(cam.el) * cam.dist;
  cm.position.set(x, Math.max(0.25, y), z);
  cm.lookAt(alvo.x, alvo.y, alvo.z);
  // planos de perto: gira a câmera no próprio eixo para a caneta ficar deitada na tela (corpo longe dos títulos)
  const perto = clamp01((8.0 - cam.dist) / 0.8);
  if (perto > 0) {
    const v = EIXO_DIR.clone().applyQuaternion(cm.quaternion.clone().invert());
    if (v.x < 0) v.multiplyScalar(-1);
    const a = Math.atan2(v.y, v.x);
    cm.rotateZ((a - 0.02) * perto);
  }
  const pc = cm as THREE.PerspectiveCamera;
  if (baixo > 0.5) pc.setViewOffset(size.width, size.height, 0, -baixo * (size.height / 1920), size.width, size.height);
  else pc.clearViewOffset();
  cm.updateProjectionMatrix();
  return null;
};

const plast = (cor: string, rough = 0.45) => ({ color: cor, roughness: rough, metalness: 0.05 });
const metal = (cor: string, rough = 0.3, met = 0.75) => ({ color: cor, roughness: rough, metalness: met });

// dente em cunha (serra): ponta para cima (y+) ou para baixo
const Dente: React.FC<{ ang: number; r: number; y: number; baixo?: boolean; cor: string; brilho: THREE.Color; clip: THREE.Plane[] }> = ({ ang, r, y, baixo, cor, brilho, clip }) => (
  <group rotation={[0, -ang, 0]}>
    <mesh position={[0, y, -r]} rotation={[baixo ? Math.PI : 0, 0, 0]}>
      <coneGeometry args={[0.085, 0.14, 4]} />
      <meshStandardMaterial {...plast(cor, 0.4)} emissive={brilho} clippingPlanes={clip} side={THREE.DoubleSide} />
    </mesh>
  </group>
);

// ---------- cena ----------
export const CanetaClique3D: React.FC<{ cues: Record<string, number>; modo?: string }> = ({ cues }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const cue = (k: string) => cues[k] ?? 999;
  const he = hookEnd(cue);
  const noGancho = t < he;
  const { o, ob, rot } = mecanismo(t, cue, he);

  // ---- corte: tira a metade da frente ----
  const cut = noGancho ? 1 : ramp(t, cue("corte"), 1.2);
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, -1), 3), []);
  plane.constant = mix(3, CENTRO.z, cut);
  const clip = useMemo(() => [plane], [plane]);

  // ---- brilhos ----
  const ouro = new THREE.Color("#F1C46B");
  const verm = new THREE.Color("#E8573F");
  const azul = new THREE.Color("#1f4fbf");
  const bBotao = Math.max(pulso(t, cue("botao_desce") - 0.1, 0.2, 1.2, 0.5), pulso(t, cue("passo_3"), 0.2, 1.2, 0.5), noGancho ? 0.5 : 0);
  const bCarga = pulso(t, cue("carga_desce"), 0.25, 1.4, 0.5);
  const bMola = Math.max(pulso(t, cue("mola_aperta"), 0.25, 1.6, 0.5), pulso(t, cue("mola_solta"), 0.2, 1.6, 0.6));
  const bTrilho = pulso(t, cue("trilhos_acendem"), 0.3, Math.max(1.2, cue("trava_fora") - cue("trilhos_acendem") + 0.6), 0.5);
  const bDentes = Math.max(pulso(t, cue("peca_dentes"), 0.25, 2.0, 0.5), pulso(t, cue("peca_gira_2"), 0.2, 1.4, 0.5), noGancho ? 0.35 : 0);
  const bAlto = pulso(t, cue("trava_fora"), 0.2, 1.8, 0.5);
  const bFundo = pulso(t, cue("degrau_fundo"), 0.2, Math.max(1.5, cue("mola_solta") - cue("degrau_fundo") + 1.2), 0.6);
  const bPonta = Math.max(pulso(t, cue("ponta_sai"), 0.2, 1.4, 0.5), pulso(t, cue("ponta_entra"), 0.2, 1.4, 0.5));
  const desliza = Math.max(pulso(t, cue("dentes_deslizam"), 0.15, 1.2, 0.4), pulso(t, cue("peca_gira_2"), 0.15, 0.9, 0.4), noGancho ? 0.6 * pulso(t, cue("hook_clique") - 0.3, 0.1, 0.5, 0.3) : 0);

  // posições que dependem do clique
  const tipY = TIP0 - o;
  const gola = GOLA0 - o;
  const springL = gola - CONE_Y1 - 0.03;

  const tex = useMemo(() => ({ shadow: shadowTexture(), wood: woodTexture() }), []);
  const springGeo = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 240; i++) {
      const k = i / 240;
      const a = k * Math.PI * 2 * 8;
      pts.push(new THREE.Vector3(Math.cos(a) * 0.24, k, Math.sin(a) * 0.24));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 480, 0.034, 8, false);
  }, []);

  // ---- partículas ----
  const poeira = useMemo(() => {
    const r = rng(7);
    return Array.from({ length: 110 }, () => ({ p: [r() * 14 - 6, r() * 7 - 0.5, r() * 5 - 3], v: [(r() - 0.5) * 0.08, 0.03 + r() * 0.05, (r() - 0.5) * 0.05], s: 0.01 + r() * 0.014, ph: r() * 6 }));
  }, []);
  const faiscas = useMemo(() => {
    const r = rng(23);
    return Array.from({ length: 40 }, () => ({ a: r() * Math.PI * 2, v: 0.25 + r() * 0.5, up: (r() - 0.3) * 0.4, s: 0.012 + r() * 0.014, ph: r() }));
  }, []);
  const gotas = useMemo(() => {
    const r = rng(19);
    return Array.from({ length: 30 }, () => ({ a: r() * Math.PI * 2, rr: r() * (INK_R - 0.03), ph: r(), s: 0.016 + r() * 0.014 }));
  }, []);

  const cam = camera(t, cue);
  const baixoPx = 300 * (1 - ramp(t, fimP2(cue) - 0.05, 0.01));
  const alvo = eixo(cam.y).add(new THREE.Vector3(0, cam.up, 0));
  const pontaMundo = eixo(tipY);
  const pecaMundo = eixo(ROT_Y1 - o);
  const corTinta = azul.clone().lerp(new THREE.Color("#4f86f0"), bCarga * 0.6);

  // anel dos trilhos: 8 degraus alternando fundo (0°, 90°...) e alto (45°, 135°...)
  const degraus = Array.from({ length: 8 }, (_, k) => ({ ang: k * PASSO, fundo: k % 2 === 0 }));

  return (
    <>
      <CameraRig cam={cam} alvo={alvo} baixo={baixoPx} />
      <color attach="background" args={["#211e1a"]} />
      <hemisphereLight args={["#f4efe6", "#2a2622", 0.9]} />
      <directionalLight position={[4, 8, 6]} intensity={1.7} color="#fff1dc" />
      <directionalLight position={[-5, 3, 4]} intensity={0.55} color="#c9d6e6" />
      <directionalLight position={[-3, 5, -6]} intensity={1.0} color="#dfe6ee" />
      <pointLight position={[pecaMundo.x, pecaMundo.y + 0.2, 0.7]} intensity={1.4 * Math.max(bTrilho, bDentes) + 1.8 * bAlto} distance={2.6} decay={2} color="#ffc66b" />
      <pointLight position={[pecaMundo.x, pecaMundo.y + 0.2, 0.7]} intensity={2.0 * bFundo} distance={2.6} decay={2} color="#ff6a4a" />
      <pointLight position={[pontaMundo.x, pontaMundo.y + 0.2, 0.6]} intensity={1.6 * bPonta} distance={2.2} decay={2} color="#ffc66b" />

      {/* mesa de madeira e sombra */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
        <circleGeometry args={[20, 64]} />
        <meshStandardMaterial map={tex.wood} roughness={0.85} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, -0.45]} position={[CENTRO.x - 0.2, 0.003, 0]}>
        <planeGeometry args={[8, 2.4]} />
        <meshBasicMaterial map={tex.shadow} transparent opacity={0.7} depthWrite={false} />
      </mesh>

      {/* ---- a caneta ---- */}
      <group position={[CENTRO.x, CENTRO.y, CENTRO.z]} rotation={[0, 0, ANG]}>
        <group position={[0, -HALF, 0]}>
          {/* corpo: plástico creme por fora, escuro no corte */}
          <mesh position={[0, (BODY_Y0 + CONE_Y1) / 2, 0]}>
            <cylinderGeometry args={[BODY_R, 0.17, CONE_Y1 - BODY_Y0, 64, 1, true]} />
            <meshStandardMaterial {...plast("#e9e2d3")} clippingPlanes={clip} side={THREE.FrontSide} />
          </mesh>
          <mesh position={[0, (BODY_Y0 + CONE_Y1) / 2, 0]}>
            <cylinderGeometry args={[BODY_R - 0.01, 0.16, CONE_Y1 - BODY_Y0, 64, 1, true]} />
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
          {/* boca de cima do corpo e degrau interno onde a mola se apoia */}
          <mesh position={[0, BODY_Y1, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.31, BODY_R, 48]} />
            <meshStandardMaterial {...plast("#d6cfbf")} clippingPlanes={clip} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, CONE_Y1, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.19, BODY_R - 0.01, 48]} />
            <meshStandardMaterial {...plast("#bdb6a8")} emissive={ouro.clone().multiplyScalar(0.3 * bMola)} clippingPlanes={clip} side={THREE.DoubleSide} />
          </mesh>
          {/* faixa azul e clipe (atrás: fica depois do corte) */}
          <mesh position={[0, CONE_Y1 + 0.12, 0]}>
            <cylinderGeometry args={[BODY_R + 0.012, BODY_R + 0.012, 0.18, 64, 1, true]} />
            <meshStandardMaterial {...plast("#2d5bd1", 0.35)} clippingPlanes={clip} side={THREE.DoubleSide} />
          </mesh>
          <mesh position={[0, 5.9, -BODY_R - 0.05]}>
            <boxGeometry args={[0.16, 1.9, 0.06]} />
            <meshStandardMaterial {...metal("#b9bcc2", 0.28, 0.8)} />
          </mesh>

          {/* anel interno: trilhos inclinados e degraus (alto e fundo) moldados na parede */}
          {degraus.map((d, k) => {
            const teto = d.fundo ? FUNDO : ALTO;
            const brilho = ouro.clone().multiplyScalar(0.55 * bTrilho + (d.fundo ? 0 : 0.9 * bAlto)).add(verm.clone().multiplyScalar(d.fundo ? 0.9 * bFundo : 0));
            return (
              <group key={`d${k}`} rotation={[0, -d.ang, 0]}>
                {/* material acima do degrau: o teto onde o ressalto para */}
                <mesh position={[0, (teto + ANEL_Y1) / 2 + 0.01, -0.44]}>
                  <boxGeometry args={[0.15, ANEL_Y1 - teto, 0.1]} />
                  <meshStandardMaterial {...plast(d.fundo ? "#8d8576" : "#a39a89", 0.6)} emissive={brilho} clippingPlanes={clip} side={THREE.DoubleSide} />
                </mesh>
                {/* trilho inclinado que leva ao próximo degrau */}
                <group rotation={[0, -PASSO / 2, 0]}>
                  <mesh position={[0, d.fundo ? (FUNDO + ALTO) / 2 - 0.02 : ALTO + 0.15, -0.445]} rotation={[0, 0, d.fundo ? 0.75 : -0.75]}>
                    <boxGeometry args={[0.3, 0.06, 0.09]} />
                    <meshStandardMaterial {...plast("#9a917f", 0.55)} emissive={ouro.clone().multiplyScalar(0.8 * bTrilho)} clippingPlanes={clip} side={THREE.DoubleSide} />
                  </mesh>
                </group>
              </group>
            );
          })}
          {/* faixa do anel por cima */}
          <mesh position={[0, ANEL_Y1 + 0.04, 0]}>
            <cylinderGeometry args={[BODY_R - 0.012, BODY_R - 0.012, 0.08, 48, 1, true]} />
            <meshStandardMaterial {...plast("#8d8576")} emissive={ouro.clone().multiplyScalar(0.3 * bTrilho)} clippingPlanes={clip} side={THREE.BackSide} />
          </mesh>

          {/* botão + tubinho empurrador com dentes (desce no clique) */}
          <group position={[0, -ob, 0]}>
            <mesh position={[0, (BTN_Y0 + BTN_Y1) / 2, 0]}>
              <cylinderGeometry args={[0.3, 0.32, BTN_Y1 - BTN_Y0, 48]} />
              <meshStandardMaterial {...plast("#2d5bd1", 0.35)} emissive={ouro.clone().multiplyScalar(0.55 * bBotao)} clippingPlanes={clip} side={THREE.DoubleSide} />
            </mesh>
            <mesh position={[0, (PLUNGER_Y0 + 0.1 + BTN_Y0) / 2, 0]}>
              <cylinderGeometry args={[0.26, 0.26, BTN_Y0 - PLUNGER_Y0 - 0.1, 40]} />
              <meshStandardMaterial {...plast("#3c63c9", 0.4)} emissive={ouro.clone().multiplyScalar(0.35 * bBotao)} clippingPlanes={clip} side={THREE.DoubleSide} />
            </mesh>
            {Array.from({ length: 8 }, (_, k) => (
              <Dente key={`pd${k}`} ang={k * PASSO + PASSO / 2} r={0.2} y={PLUNGER_Y0 + 0.03} baixo cor="#3c63c9" brilho={ouro.clone().multiplyScalar(0.7 * bDentes)} clip={clip} />
            ))}
          </group>

          {/* peça giratória: corpo, dentes em cima e 4 ressaltos que correm nos trilhos */}
          <group position={[0, -o, 0]} rotation={[0, -rot, 0]}>
            <mesh position={[0, (ROT_Y0 + ROT_Y1) / 2, 0]}>
              <cylinderGeometry args={[ROT_R, ROT_R, ROT_Y1 - ROT_Y0, 48]} />
              <meshStandardMaterial {...plast("#e0b04a", 0.4)} emissive={ouro.clone().multiplyScalar(0.35 * bDentes + 0.2 * bTrilho)} clippingPlanes={clip} side={THREE.DoubleSide} />
            </mesh>
            {Array.from({ length: 8 }, (_, k) => (
              <Dente key={`rd${k}`} ang={k * PASSO} r={0.2} y={ROT_Y1 + 0.06} cor="#e0b04a" brilho={ouro.clone().multiplyScalar(0.8 * bDentes)} clip={clip} />
            ))}
            {[0, 1, 2, 3].map((j) => (
              <group key={`l${j}`} rotation={[0, -j * (Math.PI / 2), 0]}>
                <mesh position={[0, LUG_TOPO - 0.13, -0.41]}>
                  <boxGeometry args={[0.13, 0.26, 0.12]} />
                  <meshStandardMaterial {...plast("#f0c25c", 0.35)} emissive={ouro.clone().multiplyScalar(0.5 * bAlto + 0.4 * bDentes).add(verm.clone().multiplyScalar(0.6 * bFundo))} clippingPlanes={clip} side={THREE.DoubleSide} />
                </mesh>
              </group>
            ))}
          </group>

          {/* carga: tubo transparente + tinta azul + gola + ponta (desce junto com a peça) */}
          <group position={[0, -o, 0]}>
            <mesh position={[0, (TIP0 + NIB_H + CARGA_TOPO) / 2, 0]}>
              <cylinderGeometry args={[TUBE_R, TUBE_R, CARGA_TOPO - TIP0 - NIB_H, 40, 1, true]} />
              <meshStandardMaterial color="#e8eef5" roughness={0.15} transparent opacity={0.35} clippingPlanes={clip} side={THREE.DoubleSide} depthWrite={false} />
            </mesh>
            <mesh position={[0, (TIP0 + NIB_H + 3.8) / 2, 0]}>
              <cylinderGeometry args={[INK_R, INK_R, 3.8 - TIP0 - NIB_H, 40]} />
              <meshStandardMaterial color={corTinta} roughness={0.25} metalness={0.1} emissive={azul.clone().multiplyScalar(0.35 + 0.6 * bCarga)} clippingPlanes={clip} side={THREE.DoubleSide} />
            </mesh>
            <mesh position={[0, CARGA_TOPO + 0.03, 0]}>
              <cylinderGeometry args={[TUBE_R + 0.03, TUBE_R + 0.03, 0.06, 40]} />
              <meshStandardMaterial {...plast("#d9d3c6")} clippingPlanes={clip} side={THREE.DoubleSide} />
            </mesh>
            <mesh position={[0, GOLA0, 0]}>
              <cylinderGeometry args={[0.28, 0.28, 0.07, 40]} />
              <meshStandardMaterial {...plast("#bdb6a8")} emissive={ouro.clone().multiplyScalar(0.4 * bMola)} clippingPlanes={clip} side={THREE.DoubleSide} />
            </mesh>
            {/* ponta de latão e bolinha */}
            <mesh position={[0, TIP0 + NIB_H / 2, 0]}>
              <cylinderGeometry args={[TUBE_R, 0.06, NIB_H, 40, 1, true]} />
              <meshStandardMaterial {...metal("#c9a257", 0.28, 0.75)} emissive={ouro.clone().multiplyScalar(0.45 * bPonta)} clippingPlanes={clip} side={THREE.DoubleSide} />
            </mesh>
            <mesh position={[0, TIP0, 0]}>
              <sphereGeometry args={[BALL_R, 24, 16]} />
              <meshStandardMaterial {...metal("#d4d7dc", 0.22, 0.85)} emissive={ouro.clone().multiplyScalar(0.6 * bPonta)} />
            </mesh>
            {bPonta > 0.01 && (
              <mesh position={[0, TIP0 + 0.02, 0]} rotation={[Math.PI / 2, 0, 0]}>
                <torusGeometry args={[0.12 + 0.05 * Math.sin(t * 8), 0.01, 8, 40]} />
                <meshBasicMaterial color="#ffd27a" transparent opacity={bPonta} blending={THREE.AdditiveBlending} depthWrite={false} />
              </mesh>
            )}
            {/* a tinta acende e escorre quando a carga desce */}
            {bCarga > 0.01 &&
              gotas.map((g, i) => {
                const kk = (g.ph + t * 0.5) % 1;
                const y = mix(3.7, TIP0 + NIB_H + 0.05, kk);
                return (
                  <mesh key={`g${i}`} position={[Math.cos(g.a) * g.rr, y, Math.sin(g.a) * g.rr * 0.4 - 0.02]}>
                    <sphereGeometry args={[g.s, 8, 8]} />
                    <meshBasicMaterial color="#9cc0ff" transparent opacity={0.85 * bCarga} depthWrite={false} blending={THREE.AdditiveBlending} />
                  </mesh>
                );
              })}
          </group>

          {/* molinha entre o degrau do cone e a gola (aperta quando a carga desce) */}
          <mesh geometry={springGeo} position={[0, CONE_Y1 + 0.01, 0]} scale={[1, Math.max(0.05, springL), 1]}>
            <meshStandardMaterial {...metal("#e6e1d6", 0.25, 0.6)} emissive={ouro.clone().multiplyScalar(0.15 + 0.85 * bMola)} clippingPlanes={clip} side={THREE.DoubleSide} />
          </mesh>
        </group>
      </group>

      {/* faíscas douradas onde os dentes escorregam */}
      {desliza > 0.01 &&
        faiscas.map((f, i) => {
          const dd = (t * 1.3 + f.ph) % 1;
          const p = eixo(ROT_Y1 - o + 0.08, -0.15);
          return (
            <mesh key={`f${i}`} position={[p.x + Math.cos(f.a) * f.v * dd * 0.6, p.y + Math.sin(f.a) * f.v * dd * 0.6 + f.up * dd, p.z + 0.05 + dd * 0.1]}>
              <sphereGeometry args={[f.s, 6, 6]} />
              <meshBasicMaterial color={bFundo > 0.3 ? "#ff7a55" : "#ffd27a"} transparent opacity={desliza * (1 - dd)} depthWrite={false} blending={THREE.AdditiveBlending} />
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
