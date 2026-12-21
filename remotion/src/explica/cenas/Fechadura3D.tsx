// Cena 3D "Por que a chave errada entra e não gira" (Reels #95, GUT #234). Tudo desenhado em código:
// corpo da fechadura (tambor), miolo que gira, 5 pinos de baixo de tamanhos diferentes, 5 pinos de cima, 5 molas,
// a linha de corte, a chave certa e a chave errada. Os pinos seguem o recorte da chave quadro a quadro.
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

// ---------- medidas (o miolo gira em torno do eixo X; a chave entra pela direita, de +X para -X) ----------
const LEN = 3.2;
const X0 = -LEN / 2;
const X1 = LEN / 2;
const R_BODY = 1.0;
const R_PLUG = 0.6;
const SHEAR = R_PLUG; // linha de corte = topo do miolo
const TOWER_TOP = 1.85;
const CH_TOP = 1.74; // fundo do furo (onde a mola se apoia)
const PIN_R = 0.085;
const DRV_L = 0.5; // pino de cima
const PIN_X = [-1.0, -0.5, 0, 0.5, 1.0];
const KEY_L = [0.42, 0.58, 0.36, 0.52, 0.46]; // pinos de baixo: tamanhos diferentes
const REST = -0.05; // pino de baixo sem chave
const CERTA = KEY_L.map((l) => SHEAR - l); // altura do dente certo para cada pino
export const PINO_ERRADO = 1;
const ERRADA = CERTA.map((h, i) => (i === PINO_ERRADO ? 0.2 : i === 3 ? h - 0.02 : h)); // 2º dente alto demais
const KEY_IN = -1.4; // ponta da chave quando está toda dentro
const KEY_OUT = 7.0; // fora do quadro
const KEY_READY = 1.95; // na boca da fechadura
const BLADE = 3.0;
const BLADE_BOT = -0.38;
const PEAK = 0.3;

// recorte da lâmina: altura do topo da chave na posição u (0 = ponta)
const perfil = (bits: number[]) => {
  const pts: [number, number][] = [[0, -0.22]];
  bits.forEach((h, i) => {
    const u = PIN_X[i] - KEY_IN;
    pts.push([u - 0.25, PEAK], [u - 0.06, h], [u + 0.06, h]);
  });
  const ul = PIN_X[4] - KEY_IN;
  pts.push([ul + 0.25, PEAK], [BLADE, PEAK]);
  return pts;
};
const alturaEm = (pts: [number, number][], u: number) => {
  if (u < 0 || u > BLADE) return -9;
  for (let i = 1; i < pts.length; i++) {
    const [ua, ha] = pts[i - 1];
    const [ub, hb] = pts[i];
    if (u <= ub) return ub === ua ? hb : mix(ha, hb, (u - ua) / (ub - ua));
  }
  return PEAK;
};

function shadowTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(128, 128, 10, 128, 128, 128);
  grd.addColorStop(0, "rgba(0,0,0,0.55)");
  grd.addColorStop(0.6, "rgba(0,0,0,0.22)");
  grd.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(c);
}

// ---------- câmera de edição (cortes secos ≤ 2,8 s, soco de zoom, tremida) ----------
type Cam = { az: number; el: number; dist: number; tx: number; ty: number };
type Shot = { at: number; a: Cam; b: Cam; dur?: number };
const C = (az: number, el: number, dist: number, tx: number, ty: number): Cam => ({ az, el, dist, tx, ty });
export const hookEnd = (cue: (k: string) => number) => Math.min(cue("hook_pinos") + 2.2, 3.0);

function shots(cue: (k: string) => number): Shot[] {
  const he = hookEnd(cue);
  const list: Shot[] = [
    // gancho: macro nos cinco pinos já em corte, puxando para trás
    { at: 0, a: C(0.28, 0.16, 4.0, 0, 0.85), b: C(0.42, 0.24, 6.6, 0.1, 0.55), dur: 2.2 },
    // fechadura inteira, de baixo, a chave errada entrando
    { at: he, a: C(0.8, 0.1, 13.5, 1.6, 0.3), b: C(0.68, 0.14, 12.5, 1.3, 0.3) },
    { at: he + 1.6, a: C(0.3, 0.32, 9.5, 1.0, 0.2), b: C(0.42, 0.26, 10.5, 1.0, 0.25) },
    { at: cue("corte") - 0.08, a: C(0.28, 0.22, 11.4, 0.8, 0.45), b: C(0.2, 0.2, 10.8, 0.7, 0.45) },
    { at: cue("corte_miolo") - 0.08, a: C(-0.38, 0.34, 6.2, 0, 0.1), b: C(-0.22, 0.3, 5.6, 0, 0.1) },
    { at: cue("passo_1") - 0.05, a: C(0.5, 0.1, 6.6, -0.2, 0.2), b: C(0.34, 0.15, 6.0, -0.2, 0.2) },
    { at: cue("passo_2") - 0.08, a: C(0.1, 0.36, 4.4, 0, 1.0), b: C(0.2, 0.3, 4.0, 0, 1.05) },
    { at: cue("molas_empurram") - 0.08, a: C(-0.26, 0.42, 3.8, -0.5, 1.3), b: C(-0.1, 0.38, 3.5, -0.5, 1.3) },
    { at: cue("pinos_tamanhos") - 0.08, a: C(0.3, -0.04, 4.8, 0, 0.3), b: C(0.15, 0.0, 4.4, 0, 0.32) },
    { at: cue("dentes_chave") - 0.08, a: C(0.72, 0.26, 6.2, 2.4, 0.0), b: C(0.52, 0.2, 5.6, 2.3, 0.05) },
    { at: cue("chave_certa") - 0.05, a: C(0.16, 0.15, 9.8, 1.0, 0.35), b: C(0.05, 0.15, 9.0, 0.5, 0.35) },
    { at: cue("linha_corte") - 0.08, a: C(-0.3, 0.12, 4.8, 0, 0.6), b: C(0.22, 0.12, 4.8, 0, 0.6) },
    { at: cue("alinhado") - 0.08, a: C(0.0, 0.26, 6.2, 0, 0.5), b: C(0.1, 0.2, 5.7, 0, 0.42) },
    { at: cue("cilindro_gira") - 0.05, a: C(0.62, 0.34, 7.4, 0.1, 0.3), b: C(0.5, 0.3, 6.8, 0.1, 0.3) },
    { at: cue("chave_errada") - 0.05, a: C(0.2, 0.12, 9.8, 1.3, 0.35), b: C(0.05, 0.15, 9.2, 0.7, 0.35) },
    { at: cue("chave_errada_entra") + 2.3, a: C(0.3, 0.18, 8.0, 1.4, 0.0), b: C(0.2, 0.2, 7.4, 1.4, 0.0) },
    { at: cue("pino_atravessado") - 0.08, a: C(-0.16, 0.2, 3.7, -0.5, 0.64), b: C(0.05, 0.22, 3.4, -0.5, 0.64) },
    { at: cue("cilindro_trava") - 0.05, a: C(0.5, 0.2, 6.2, 0, 0.3), b: C(0.4, 0.22, 5.8, 0, 0.3) },
    // fim: plano aberto, fechadura pequena no meio-baixo da tela (as cartelas ficam em cima)
    { at: cue("parte2") - 0.05, a: C(0.42, 0.24, 15.5, 0.8, 0.85), b: C(0.3, 0.24, 15.0, 0.8, 0.85), dur: 3.2 },
    { at: cue("fechadura_gira_final") - 0.05, a: C(0.12, 0.22, 15.0, 0.8, 0.85), b: C(0.42, 0.22, 15.0, 0.8, 0.85), dur: 5 },
  ];
  return list.filter((s) => s.at < 900).sort((x, y) => x.at - y.at);
}

export const impactos = (cue: (k: string) => number) => [cue("hook_pinos") + 0.35, cue("corte"), cue("cilindro_gira") + 0.75, cue("cilindro_trava")];

function camera(t: number, cue: (k: string) => number): Cam {
  const L = shots(cue);
  let i = 0;
  for (let k = 0; k < L.length; k++) if (t >= L[k].at) i = k;
  const s = L[i];
  const next = L[i + 1]?.at ?? s.at + 6;
  const fim = t >= cue("parte2") - 0.05; // no fim, sem corte espelhado: as cartelas precisam de calma
  const span = next - s.at;
  const partes = 1; // câmera contínua na tomada inteira (GUT #328: o recomeço a cada 2,8 s fazia a câmera pular)
  const sub = Math.min(partes - 1, Math.floor(((t - s.at) / span) * partes));
  const t0 = s.at + (span / partes) * sub;
  const k = easeOut((t - t0) / (s.dur ?? span + 0.6));
  let c: Cam = { az: mix(s.a.az, s.b.az, k), el: mix(s.a.el, s.b.el, k), dist: mix(s.a.dist, s.b.dist, k), tx: mix(s.a.tx, s.b.tx, k), ty: mix(s.a.ty, s.b.ty, k) };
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
  c.az += Math.sin(t * 0.4) * 0.025;
  return c;
}

const CameraRig: React.FC<{ cam: Cam }> = ({ cam }) => {
  const { camera: cm } = useThree();
  const x = cam.tx + Math.sin(cam.az) * Math.cos(cam.el) * cam.dist;
  const z = Math.cos(cam.az) * Math.cos(cam.el) * cam.dist;
  const y = cam.ty + Math.sin(cam.el) * cam.dist;
  cm.position.set(x, y, z);
  cm.lookAt(cam.tx, cam.ty, 0);
  cm.updateProjectionMatrix();
  return null;
};

const metal = (cor: string, rough = 0.32, met = 0.7) => ({ color: cor, roughness: rough, metalness: met });

// ---------- chave (lâmina recortada + ombro + cabeça) ----------
const Chave: React.FC<{ tip: number; bits: number[]; cor: string; cabo: string; brilho: number }> = ({ tip, bits, cor, cabo, brilho }) => {
  const geo = useMemo(() => {
    const pts = perfil(bits);
    const sh = new THREE.Shape();
    sh.moveTo(0, BLADE_BOT + 0.1);
    sh.lineTo(0.12, BLADE_BOT);
    sh.lineTo(BLADE, BLADE_BOT);
    sh.lineTo(BLADE, PEAK);
    for (let i = pts.length - 1; i >= 0; i--) sh.lineTo(pts[i][0], pts[i][1]);
    const blade = new THREE.ExtrudeGeometry(sh, { depth: 0.1, bevelEnabled: false });
    blade.translate(0, 0, -0.05);
    const bow = new THREE.Shape();
    bow.absarc(0, 0, 0.62, 0, Math.PI * 2, false);
    const hole = new THREE.Path();
    hole.absarc(0.22, 0, 0.15, 0, Math.PI * 2, true);
    bow.holes.push(hole);
    const bowG = new THREE.ExtrudeGeometry(bow, { depth: 0.14, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 3, curveSegments: 48 });
    bowG.translate(BLADE + 0.72, 0.0, -0.07);
    return { blade, bowG };
  }, [bits]);
  if (tip > KEY_OUT - 0.5) return null;
  const em = new THREE.Color(cor).multiplyScalar(0.35 * brilho);
  return (
    <group position={[tip, 0, 0]}>
      <mesh geometry={geo.blade}>
        <meshStandardMaterial {...metal(cor, 0.28, 0.75)} emissive={em} />
      </mesh>
      <mesh position={[BLADE + 0.06, -0.02, 0]}>
        <boxGeometry args={[0.14, 0.8, 0.16]} />
        <meshStandardMaterial {...metal(cor, 0.3, 0.75)} />
      </mesh>
      <mesh geometry={geo.bowG}>
        <meshStandardMaterial {...metal(cabo, 0.38, 0.5)} />
      </mesh>
      {brilho > 0.01 &&
        bits.map((h, i) => (
          <mesh key={i} position={[PIN_X[i] - KEY_IN, h + 0.02, 0.06]}>
            <sphereGeometry args={[0.045, 12, 12]} />
            <meshBasicMaterial color="#F1C46B" transparent opacity={brilho} />
          </mesh>
        ))}
    </group>
  );
};

// ---------- cena ----------
export const Fechadura3D: React.FC<{ cues: Record<string, number>; modo?: string }> = ({ cues }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const cue = (k: string) => cues[k] ?? 999;
  const he = hookEnd(cue);
  const noGancho = t < he;

  // corte: tira a metade da frente (z > 0)
  const cut = noGancho ? 1 : ramp(t, cue("corte"), 1.2);
  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, -1), 3), []);
  plane.constant = mix(3, 0.0, cut);
  const clip = useMemo(() => [plane], [plane]);

  // ---- chaves ----
  const tErrIn2 = Math.max(cue("chave_errada_entra") + 0.25, cue("chave_errada") + 0.95);
  let tipErr: number;
  if (t < cue("chave_errada_entra")) {
    const a = ramp(t, he + 0.2, 1.0) * (1 - ramp(t, cue("corte_miolo") - 0.25, 0.7));
    tipErr = mix(KEY_OUT, KEY_IN, a);
  } else tipErr = mix(KEY_OUT, KEY_IN, ramp(t, tErrIn2, 1.0));
  const prontaCerta = ramp(t, cue("dentes_chave") - 0.3, 0.9);
  const dentroCerta = ramp(t, cue("chave_certa") - 0.05, 1.1);
  const foraCerta = ramp(t, cue("chave_errada") + 0.3, 0.6);
  const tipCerta = foraCerta > 0 ? mix(KEY_IN, KEY_OUT, foraCerta) : mix(mix(KEY_OUT, KEY_READY, prontaCerta), KEY_IN, dentroCerta);
  const brilhoDentes = ramp(t, cue("dentes_chave"), 0.4) * (1 - ramp(t, cue("chave_certa") + 0.8, 0.5));
  const pCerta = useMemo(() => perfil(CERTA), []);
  const pErrada = useMemo(() => perfil(ERRADA), []);

  // ---- giro do miolo ----
  const tremido = (at: number, amp: number, dur = 0.9) => {
    const d = t - at;
    return d >= 0 && d < dur ? Math.sin(d * 16) * amp * (1 - d / dur) : 0;
  };
  const gira = 1.25 * ramp(t, cue("cilindro_gira"), 0.8) * (1 - ramp(t, cue("chave_errada"), 0.4));
  const ang = gira + tremido(he + 1.55, 0.04) + tremido(cue("cilindro_tenta"), 0.035) + tremido(cue("cilindro_trava"), 0.04);

  // ---- pinos: seguem o recorte da chave que estiver no canal ----
  const pinos = PIN_X.map((x, i) => {
    let bot = REST;
    if (noGancho) {
      const pop = ramp(t, cue("hook_pinos") + i * 0.12, 0.25) * (1 - ramp(t, cue("hook_pinos") + 1.35 + i * 0.05, 0.3));
      bot = mix(REST, CERTA[i], pop);
    }
    const d = t - cue("molas_empurram") - i * 0.07; // as molas empurram: os pinos quicam um depois do outro
    if (d > 0 && d < 2.2) bot += 0.14 * Math.max(0, Math.cos(d * 9)) * Math.exp(-2.4 * d);
    bot = Math.max(bot, alturaEm(pCerta, x - tipCerta), alturaEm(pErrada, x - tipErr));
    return { x, bot, top: bot + KEY_L[i] };
  });
  const brilhoMiolo = ramp(t, cue("corte_miolo"), 0.3) * (1 - ramp(t, cue("corte_miolo") + 1.2, 0.5));
  const sobeDrivers = ramp(t, cue("pinos_aparecem"), 0.3) * (1 - ramp(t, cue("pinos_aparecem") + 1.3, 0.5));
  const brilhoTam = (i: number) => {
    const a = cue("pinos_tamanhos") + i * 0.16;
    return ramp(t, a, 0.2) * (1 - ramp(t, a + 0.9, 0.4));
  };
  const brilhoMola = ramp(t, cue("molas_empurram"), 0.2) * (1 - ramp(t, cue("molas_empurram") + 1.6, 0.5));
  const linha = ramp(t, cue("linha_corte"), 0.9);
  const alinhado = ramp(t, cue("alinhado"), 0.2) * (1 - ramp(t, cue("alinhado") + 1.2, 0.6));
  const erro = ramp(t, cue("pino_atravessado"), 0.3);
  const travaFlash = ramp(t, cue("cilindro_trava"), 0.12) * (1 - ramp(t, cue("cilindro_trava") + 0.6, 0.5));
  const onda = (i: number) =>
    Math.max(
      ramp(t, cue("pergunta") + i * 0.12, 0.25) * (1 - ramp(t, cue("pergunta") + 0.6 + i * 0.12, 0.4)),
      ramp(t, cue("fechadura_gira_final") + i * 0.12, 0.25) * (1 - ramp(t, cue("fechadura_gira_final") + 0.6 + i * 0.12, 0.4)),
    );
  const laminaGlow = ramp(t, cue("chave_errada_entra") + 2.2, 0.4) * (1 - ramp(t, cue("chave_errada_entra") + 4.6, 0.5));

  const tex = useMemo(() => ({ shadow: shadowTexture() }), []);
  const mola = useMemo(() => {
    const pts: THREE.Vector3[] = [];
    for (let i = 0; i <= 200; i++) {
      const k = i / 200;
      const a = k * Math.PI * 2 * 8;
      pts.push(new THREE.Vector3(Math.cos(a) * 0.072, k, Math.sin(a) * 0.072));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 400, 0.014, 6, false);
  }, []);

  // ---- partículas ----
  const poeira = useMemo(() => {
    const r = rng(11);
    return Array.from({ length: 110 }, () => ({ p: [r() * 10 - 4.5, r() * 4.5 - 1.2, r() * 4 - 2.6], v: [(r() - 0.5) * 0.08, 0.03 + r() * 0.05, (r() - 0.5) * 0.05], s: 0.008 + r() * 0.012, ph: r() * 6 }));
  }, []);
  const faiscas = useMemo(() => {
    const r = rng(23);
    return Array.from({ length: 70 }, () => ({ x: (r() - 0.5) * 2.6, v: [(r() - 0.5) * 1.4, 0.6 + r() * 1.4, 0.2 + r() * 0.9], s: 0.012 + r() * 0.016 }));
  }, []);
  const faiscasVermelhas = useMemo(() => {
    const r = rng(31);
    return Array.from({ length: 40 }, () => ({ v: [(r() - 0.5) * 1.6, 0.4 + r() * 1.3, 0.2 + r() * 1.0], s: 0.012 + r() * 0.016 }));
  }, []);

  const cam = camera(t, cue);
  const ouro = new THREE.Color("#F1C46B");
  const verm = new THREE.Color("#E8573F");
  const corLinha = ouro.clone().lerp(verm, Math.max(erro, travaFlash));

  return (
    <>
      <CameraRig cam={cam} />
      <color attach="background" args={["#211e1a"]} />
      <directionalLight position={[-3, 4, -6]} intensity={1.4} color="#dfe6ee" />
      <hemisphereLight args={["#f4efe6", "#2a2622", 0.85]} />
      <directionalLight position={[4, 6, 6]} intensity={1.7} color="#fff1dc" />
      <directionalLight position={[-6, 2, 3]} intensity={0.5} color="#c9d6e6" />
      <pointLight position={[0, SHEAR + 0.4, 1.2]} intensity={(linha * 0.8 + alinhado * 2.2) * (1 - erro * 0.4)} distance={4} decay={2} color="#ffc66b" />
      <pointLight position={[PIN_X[PINO_ERRADO], SHEAR + 0.3, 1.0]} intensity={erro * 1.6 + travaFlash * 2.5} distance={3} decay={2} color="#ff5a3d" />

      {/* chão e suporte */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.3, -1.39, 0]}>
        <planeGeometry args={[7, 4.2]} />
        <meshBasicMaterial map={tex.shadow} transparent depthWrite={false} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.4, 0]}>
        <circleGeometry args={[14, 64]} />
        <meshStandardMaterial color="#3f3a33" roughness={0.9} />
      </mesh>
      <mesh position={[0, -1.22, -0.1]}>
        <boxGeometry args={[2.4, 0.36, 1.3]} />
        <meshStandardMaterial color="#2b2824" roughness={0.6} />
      </mesh>

      {/* ---- corpo: níquel acetinado por fora, cinza no corte ---- */}
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[R_BODY, R_BODY, LEN, 96]} />
        <meshStandardMaterial {...metal("#a9a59d", 0.34, 0.65)} clippingPlanes={clip} side={THREE.FrontSide} />
      </mesh>
      <mesh rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[R_BODY, R_BODY, LEN, 96]} />
        <meshStandardMaterial color="#6d6962" roughness={0.75} clippingPlanes={clip} side={THREE.BackSide} />
      </mesh>
      <mesh position={[0, (0.3 + TOWER_TOP) / 2, 0]}>
        <boxGeometry args={[LEN, TOWER_TOP - 0.3, 1.0]} />
        <meshStandardMaterial {...metal("#a9a59d", 0.34, 0.65)} clippingPlanes={clip} side={THREE.FrontSide} />
      </mesh>
      <mesh position={[0, (0.3 + TOWER_TOP) / 2, 0]}>
        <boxGeometry args={[LEN, TOWER_TOP - 0.3, 1.0]} />
        <meshStandardMaterial color="#6d6962" roughness={0.75} clippingPlanes={clip} side={THREE.BackSide} />
      </mesh>
      {PIN_X.map((x, i) => (
        <mesh key={`f${i}`} position={[x, (SHEAR + CH_TOP) / 2, -0.004]}>
          <cylinderGeometry args={[PIN_R + 0.02, PIN_R + 0.02, CH_TOP - SHEAR, 24, 1, true, Math.PI / 2, Math.PI]} />
          <meshStandardMaterial color="#25221f" roughness={0.9} side={THREE.DoubleSide} />
        </mesh>
      ))}
      <mesh position={[X1 + 0.05, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
        <cylinderGeometry args={[1.32, 1.36, 0.1, 96, 1]} />
        <meshStandardMaterial {...metal("#3a3632", 0.4, 0.5)} clippingPlanes={clip} />
      </mesh>

      {/* ---- miolo (latão): gira junto com a chave e os pinos de baixo ---- */}
      <group rotation={[ang, 0, 0]}>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[R_PLUG - 0.012, R_PLUG - 0.012, LEN + 0.04, 96]} />
          <meshStandardMaterial {...metal("#c9a257", 0.3, 0.72)} emissive={new THREE.Color("#7a5a1c").multiplyScalar(brilhoMiolo)} clippingPlanes={clip} side={THREE.FrontSide} />
        </mesh>
        <mesh rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[R_PLUG - 0.012, R_PLUG - 0.012, LEN + 0.04, 96]} />
          <meshStandardMaterial color="#9c7a3e" roughness={0.6} emissive={new THREE.Color("#7a5a1c").multiplyScalar(brilhoMiolo * 0.8)} clippingPlanes={clip} side={THREE.BackSide} />
        </mesh>
        <mesh position={[X1 + 0.12, 0, 0]} rotation={[0, 0, Math.PI / 2]}>
          <cylinderGeometry args={[R_PLUG + 0.06, R_PLUG + 0.06, 0.08, 96]} />
          <meshStandardMaterial {...metal("#d1ab62", 0.28, 0.75)} clippingPlanes={clip} />
        </mesh>
        {/* boca da chave (acende em "formato da lâmina") */}
        <mesh position={[X1 + 0.165, -0.04, 0]}>
          <boxGeometry args={[0.012, 0.72, 0.13]} />
          <meshBasicMaterial color={new THREE.Color("#120f0c").lerp(ouro, laminaGlow * 0.85)} />
        </mesh>
        <mesh position={[0, (BLADE_BOT - 0.04 + 0.33) / 2, -0.04]}>
          <boxGeometry args={[LEN + 0.02, 0.33 - BLADE_BOT + 0.04, 0.07]} />
          <meshStandardMaterial color={new THREE.Color("#1f1b16").lerp(ouro, laminaGlow * 0.5)} roughness={0.9} />
        </mesh>
        {PIN_X.map((x, i) => (
          <mesh key={`c${i}`} position={[x, (0.3 + SHEAR) / 2, -0.004]}>
            <cylinderGeometry args={[PIN_R + 0.02, PIN_R + 0.02, SHEAR - 0.3, 24, 1, true, Math.PI / 2, Math.PI]} />
            <meshStandardMaterial color="#2a241c" roughness={0.9} side={THREE.DoubleSide} />
          </mesh>
        ))}
        {/* pinos de baixo */}
        {pinos.map((p, i) => {
          const g = brilhoTam(i) + onda(i) * 0.7 + alinhado * 0.8;
          const red = i === PINO_ERRADO ? erro * (0.75 + 0.25 * Math.sin(t * 12)) : 0;
          const cor = new THREE.Color("#d6b063").lerp(verm, red * 0.8).getStyle();
          const em = ouro.clone().multiplyScalar(0.45 * g).add(verm.clone().multiplyScalar(0.6 * red));
          const sx = 1 + 0.18 * brilhoTam(i);
          return (
            <group key={`k${i}`} position={[p.x, (p.bot + p.top) / 2, 0]} scale={[sx, 1, sx]}>
              <mesh>
                <cylinderGeometry args={[PIN_R, PIN_R, KEY_L[i] - 0.06, 28]} />
                <meshStandardMaterial {...metal(cor, 0.28, 0.75)} emissive={em} />
              </mesh>
              <mesh position={[0, -KEY_L[i] / 2 + 0.0, 0]} rotation={[Math.PI, 0, 0]}>
                <coneGeometry args={[PIN_R, 0.06, 28]} />
                <meshStandardMaterial {...metal(cor, 0.28, 0.75)} emissive={em} />
              </mesh>
            </group>
          );
        })}
        <Chave tip={tipCerta} bits={CERTA} cor="#d9b45f" cabo="#c79a45" brilho={brilhoDentes} />
        <Chave tip={tipErr} bits={ERRADA} cor="#9a9ca0" cabo="#8a3b2e" brilho={0} />
      </group>

      {/* pinos de cima (aço) e molas: ficam no corpo */}
      {pinos.map((p, i) => {
        const bot = gira > 0.02 ? Math.max(SHEAR, p.top) : p.top;
        const topo = bot + DRV_L;
        const molaL = Math.max(0.12, CH_TOP - topo);
        const g = sobeDrivers + onda(i) * 0.5;
        return (
          <group key={`d${i}`}>
            <mesh position={[p.x, bot + DRV_L / 2, 0]}>
              <cylinderGeometry args={[PIN_R, PIN_R, DRV_L - 0.02, 28]} />
              <meshStandardMaterial {...metal("#c3c2be", 0.25, 0.8)} emissive={new THREE.Color("#e9e4d8").multiplyScalar(0.35 * g)} />
            </mesh>
            <mesh geometry={mola} position={[p.x, topo, 0]} scale={[1, molaL, 1]}>
              <meshStandardMaterial {...metal("#dcd8cf", 0.3, 0.8)} emissive={new THREE.Color("#ffd27a").multiplyScalar(0.3 * brilhoMola)} />
            </mesh>
          </group>
        );
      })}

      {/* linha de corte: risca dourada que cresce da esquerda; fica vermelha no erro */}
      {linha > 0 && (
        <group position={[X0 - 0.15, SHEAR, 0.13]} scale={[Math.max(0.001, linha), 1, 1]}>
          <mesh position={[(LEN + 0.3) / 2, 0, 0]}>
            <boxGeometry args={[LEN + 0.3, 0.018, 0.004]} />
            <meshBasicMaterial color={corLinha} />
          </mesh>
          <mesh position={[(LEN + 0.3) / 2, 0, 0]}>
            <boxGeometry args={[LEN + 0.3, 0.09, 0.002]} />
            <meshBasicMaterial color={corLinha} transparent opacity={0.28 + alinhado * 0.4 + travaFlash * 0.4} depthWrite={false} blending={THREE.AdditiveBlending} />
          </mesh>
        </group>
      )}

      {poeira.map((d, i) => {
        const x = d.p[0] + d.v[0] * t;
        const y = ((d.p[1] + d.v[1] * t + 1.2) % 4.5) - 1.2;
        const z = d.p[2] + d.v[2] * t + Math.sin(t * 0.7 + d.ph) * 0.05;
        return (
          <mesh key={`p${i}`} position={[x, y, z]}>
            <sphereGeometry args={[d.s, 6, 6]} />
            <meshBasicMaterial color="#f3dcb4" transparent opacity={0.32} depthWrite={false} />
          </mesh>
        );
      })}
      {faiscas.map((f, i) => {
        const d = t - cue("alinhado") - (i % 10) * 0.01;
        if (d < 0 || d > 1.0) return null;
        return (
          <mesh key={`s${i}`} position={[f.x + f.v[0] * d, SHEAR + f.v[1] * d - 1.6 * d * d, 0.15 + f.v[2] * d]}>
            <sphereGeometry args={[f.s, 6, 6]} />
            <meshBasicMaterial color="#ffd27a" transparent opacity={1 - d} depthWrite={false} blending={THREE.AdditiveBlending} />
          </mesh>
        );
      })}
      {faiscasVermelhas.map((f, i) => {
        const d = t - cue("cilindro_trava");
        if (d < 0 || d > 0.9) return null;
        return (
          <mesh key={`r${i}`} position={[PIN_X[PINO_ERRADO] + f.v[0] * d, SHEAR + f.v[1] * d - 1.8 * d * d, 0.15 + f.v[2] * d]}>
            <sphereGeometry args={[f.s, 6, 6]} />
            <meshBasicMaterial color="#ff6a4a" transparent opacity={1 - d / 0.9} depthWrite={false} blending={THREE.AdditiveBlending} />
          </mesh>
        );
      })}
    </>
  );
};
