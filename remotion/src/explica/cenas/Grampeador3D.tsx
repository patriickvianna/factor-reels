// Cena 3D "Quem dobra o grampo é a chapinha de baixo" (Reels #109, GUT #234). Tudo desenhado em código:
// um grampeador de mesa em corte (a frente da carcaça e do canal some), com o pente de grampos, a mola que
// empurra a fileira, a plaquinha de metal (impulsor) que desce com o grampo da ponta, um maço de folhas e a
// bigorna (a chapinha de baixo). A bigorna tem dois lados: sulcos que entortam as pontas pra dentro (trancam
// as folhas) e, girando meia volta no pino do meio, sulcos que dobram as pontas pra fora (o grampo sai fácil).
// O erro: tirar o grampo dobrado pra dentro costuma rasgar o papel.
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
// o grampeador corre no eixo x: dobradiça atrás (x = -3.4), cabeça na frente (x = 0, em cima da bigorna)
const HX = -3.4; // dobradiça
const HY = 0.62;
const BRACO = 3.75; // comprimento do braço (local)
const XF = 3.4; // grampo da ponta (x local no braço) = x 0 no mundo com o braço abaixado
const ANG = 0.13; // ângulo do braço levantado
const L = 0.18; // perna do grampo
const W = 0.25; // meia largura do grampo (z das pernas)
const COROA = 0.016; // espessura da coroa
const Y_BIG = 0.025; // topo da bigorna
const Y_PAP = 0.085; // topo do maço de folhas
const PIV = -0.2; // pino da bigorna (x)
// alturas da coroa (embaixo) em cada etapa
const Y_CANAL = -0.32 + HY + L; // no canal, com o braço abaixado
const Y_SOBRE = 0.29; // plaquinha desceu: pontas logo acima do papel
const Y_TOCA = Y_BIG + 0.005 + L; // pontas encostam na bigorna
const Y_FIM = Y_PAP + 0.002; // coroa deitada no papel

type Cue = (k: string) => number;
export const hookEnd = (cue: Cue) => Math.min(cue("hook_grampeador") + 2.2, 3.0);
// início das cartelas do fim: cue "parte2" ou, sem ele, o começo da penúltima linha (um pouco antes de "fora")
export const fimP2 = (cue: Cue) => Math.min(cue("parte2"), cue("pontas_fora") - 1.35);
// a 2ª metade da história (folha nova, bigorna livre) começa um pouco antes do "gira"
export const reinicio = (cue: Cue) => cue("bigorna_gira") - 2.5;
export const problema = (cue: Cue) => cue("papel_rasga") - 2.6;

// títulos: cada um entra no seu cue e fica TITULO_DUR s; com título na tela, a câmera deixa o terço de cima livre
export const TITULO_DUR = 1.4;
export const inicios = (cue: Cue) => [0.12, cue("erro_promessa"), cue("passo_1"), cue("passo_2"), cue("pontas_furam"), cue("bigorna_acende"), cue("bigorna_dobra"), cue("pontas_trancam"), cue("papel_rasga"), cue("bigorna_gira")];
export const janelas = (cue: Cue) => {
  const ini = inicios(cue);
  const f = fimP2(cue) - 0.15;
  return ini.map((de, i) => [de, Math.min(ini[i + 1] ?? 999, de + TITULO_DUR, f)] as [number, number]).filter(([de, ate]) => de < 900 && ate > de);
};
const comTitulo = (t: number, cue: Cue) => t >= fimP2(cue) - 0.1 || janelas(cue).some(([de, ate]) => t >= de - 0.08 && t < ate + 0.08);

// ---------- estado no instante t ----------
function grampo(t: number, cue: Cue) {
  const h = cue("hook_grampeador");
  const re = reinicio(cue);
  const fo = cue("pontas_fora");
  if (t < cue("passo_1") - 0.05) {
    // gancho: o grampo já está entrando e as pontas se dobram pra dentro
    const desce = ramp(t, h - 0.4, 0.5) * (1 - ramp(t, h + 2.2, 0.6));
    let y = mix(Y_CANAL, Y_TOCA, ramp(t, h + 0.05, 0.7));
    y = mix(y, Y_FIM, ramp(t, h + 0.8, 0.8));
    return { ciclo: 0, desce, papel: 1, y, dobra: ramp(t, h + 0.8, 0.8), dir: 1, puxa: 0, rasga: 0 };
  }
  if (t < re) {
    const desce = ramp(t, cue("passo_2") - 0.1, 0.9) * (1 - ramp(t, problema(cue) + 0.2, 0.7));
    let y = mix(Y_CANAL, Y_SOBRE, ramp(t, cue("plaquinha_desce") - 0.05, 1.0));
    y = mix(y, Y_TOCA, ramp(t, cue("pontas_furam") - 0.05, 0.55));
    y = mix(y, Y_FIM, ramp(t, cue("bigorna_dobra"), 2.0));
    const dobra = ramp(t, cue("bigorna_dobra"), 2.0);
    const puxa = ramp(t, cue("papel_rasga") - 0.1, 1.1);
    return { ciclo: 1, desce, papel: 1, y, dobra, dir: 1, puxa, rasga: puxa };
  }
  // 2ª metade: folha nova entra depois do giro; aperto rápido; pontas pra fora; o grampo sai fácil
  const desce = ramp(t, fo - 0.95, 0.5) * (1 - ramp(t, fo + 1.0, 0.5));
  let y = mix(Y_CANAL, Y_TOCA, ramp(t, fo - 0.45, 0.5));
  y = mix(y, Y_FIM, ramp(t, fo + 0.05, 0.75));
  const dobra = ramp(t, fo + 0.05, 0.75) * (1 - 0.45 * ramp(t, fo + 1.8, 0.9));
  const puxa = ramp(t, fo + 1.8, 0.9);
  const papel = ramp(t, cue("bigorna_gira") + 1.3, 0.8);
  return { ciclo: 2, desce, papel, y, dobra, dir: -1, puxa, rasga: 0 };
}

export function estado(t: number, cue: Cue) {
  const g = grampo(t, cue);
  // braço: abaixado (0) ou levantado (ANG)
  const ang = ANG * (1 - g.desce);
  // fileira de grampos: depois do passo 1 ela fica atrás (folga) e a mola empurra até a frente
  const folga = t >= cue("passo_1") - 0.05 && t < cue("passo_2") ? 0.16 * (1 - ramp(t, cue("mola_empurra") - 0.05, 0.9)) : 0;
  // a bigorna gira meia volta no pino do meio
  const giro = Math.PI * ramp(t, cue("bigorna_gira") - 0.05, 1.25);
  // papel mais transparente quando a conversa é a bigorna (pra ver as pontas dobrando)
  const vidro = Math.max(
    pulso(t, cue("hook_grampeador") + 0.6, 0.3, 2.4, 0.5),
    pulso(t, cue("bigorna_acende") - 0.15, 0.3, cue("pontas_trancam") + 1.8 - cue("bigorna_acende"), 0.5),
    pulso(t, cue("pontas_fora") - 0.2, 0.3, 1.6, 0.5),
  );
  // destaques
  const bAperta = pulso(t, cue("hook_grampeador") + 1.3, 0.25, 1.0, 0.4); // "a parte que você aperta"
  const bChapa = Math.max(pulso(t, cue("hook_grampeador") + 2.6, 0.25, 1.4, 0.5), pulso(t, cue("bigorna_acende") - 0.1, 0.25, 1.8, 0.5));
  const bProm = pulso(t, cue("erro_promessa") - 0.1, 0.25, 1.8, 0.5);
  const bMola = pulso(t, cue("mola_empurra") - 0.1, 0.2, 1.8, 0.5);
  const bPlaca = pulso(t, cue("plaquinha_desce") - 0.1, 0.2, 2.2, 0.5);
  const bFura = pulso(t, cue("pontas_furam") - 0.1, 0.2, 1.8, 0.5);
  const bSulco = pulso(t, cue("bigorna_dobra") - 0.1, 0.2, 2.2, 0.5);
  const bTranca = pulso(t, cue("pontas_trancam") - 0.1, 0.2, 1.8, 0.5);
  const bRasga = pulso(t, cue("papel_rasga") - 0.1, 0.2, 1.8, 0.5);
  const bGira = pulso(t, cue("bigorna_gira") - 0.1, 0.2, 1.8, 0.5);
  const bFora = pulso(t, cue("pontas_fora") - 0.1, 0.2, 3.2, 0.5);
  return { ...g, ang, folga, giro, vidro, bAperta, bChapa, bProm, bMola, bPlaca, bFura, bSulco, bTranca, bRasga, bGira, bFora };
}

// ponto do braço (coordenadas locais) no mundo
const noMundo = (lx: number, ly: number, ang: number) =>
  new THREE.Vector3(HX + lx * Math.cos(ang) - ly * Math.sin(ang), HY + lx * Math.sin(ang) + ly * Math.cos(ang), 0);

// ---------- câmera ----------
type Cam = { az: number; el: number; dist: number; tx: number; ty: number; tz: number };
type Shot = { at: number; a: Cam; b: Cam; dur?: number };
const C = (az: number, el: number, dist: number, tx: number, ty: number, tz: number): Cam => ({ az, el, dist, tx, ty, tz });

// az = 0: de lado (de +z); az = pi/2: de frente (de +x, onde se vê o "U" do grampo e as pontas dobrando)
function shots(cue: Cue): Shot[] {
  const he = hookEnd(cue);
  const fp = fimP2(cue);
  const fo = cue("pontas_fora");
  const list: Shot[] = [
    { at: 0, a: C(1.2, 0.3, 2.9, 0, 0.22, 0), b: C(1.1, 0.27, 2.6, 0, 0.2, 0), dur: he },
    { at: he, a: C(0.55, 0.38, 4.6, -0.7, 0.4, 0), b: C(0.65, 0.36, 4.2, -0.7, 0.4, 0) },
    { at: cue("erro_promessa") - 0.08, a: C(0.95, 0.95, 3.0, -0.3, 0.05, 0), b: C(0.85, 0.93, 2.7, -0.3, 0.05, 0) },
    { at: cue("passo_1") - 0.08, a: C(0.35, 0.32, 7.2, -1.6, 0.6, 0), b: C(0.25, 0.3, 6.7, -1.6, 0.6, 0) },
    { at: cue("mola_empurra") - 0.08, a: C(0.3, 0.2, 4.6, -1.0, 0.62, 0), b: C(0.2, 0.18, 4.2, -0.8, 0.62, 0) },
    { at: cue("passo_2") - 0.08, a: C(0.65, 0.3, 5.2, -1.0, 0.45, 0), b: C(0.75, 0.28, 4.8, -0.9, 0.45, 0) },
    { at: cue("plaquinha_desce") - 0.08, a: C(1.15, 0.2, 2.7, 0, 0.32, 0), b: C(1.25, 0.18, 2.4, 0, 0.3, 0) },
    { at: cue("pontas_furam") - 0.08, a: C(1.42, 0.14, 2.1, 0, 0.14, 0), b: C(1.5, 0.12, 1.9, 0, 0.13, 0) },
    { at: cue("bigorna_acende") - 0.08, a: C(1.0, 0.62, 2.6, -0.1, 0.05, 0), b: C(1.1, 0.58, 2.4, -0.1, 0.05, 0) },
    { at: cue("bigorna_dobra") - 0.08, a: C(1.45, 0.5, 2.0, 0, 0.05, 0), b: C(1.38, 0.47, 1.8, 0, 0.05, 0) },
    { at: cue("pontas_trancam") - 0.08, a: C(1.25, 0.28, 2.2, 0, 0.1, 0), b: C(1.15, 0.26, 2.0, 0, 0.1, 0) },
    { at: problema(cue) - 0.08, a: C(0.6, 0.35, 4.6, -0.8, 0.4, 0), b: C(0.7, 0.33, 4.2, -0.7, 0.4, 0) },
    { at: cue("papel_rasga") - 0.08, a: C(1.2, 0.32, 2.3, 0, 0.2, 0), b: C(1.3, 0.3, 2.1, 0, 0.22, 0) },
    { at: reinicio(cue) - 0.05, a: C(0.95, 1.0, 3.0, -0.2, 0.0, 0), b: C(0.85, 0.98, 2.7, -0.2, 0.0, 0) },
    { at: cue("bigorna_gira") - 0.08, a: C(0.6, 1.1, 2.6, -0.2, 0.0, 0), b: C(0.9, 1.05, 2.4, -0.2, 0.0, 0) },
    { at: fp - 0.05, a: C(1.35, 0.3, 3.6, 0, 0.25, 0), b: C(1.45, 0.28, 3.4, 0, 0.25, 0) },
    { at: fo - 0.08, a: C(1.57, 0.22, 3.2, 0, 0.22, 0), b: C(1.5, 0.21, 3.0, 0, 0.22, 0) },
    { at: fo + 1.7, a: C(1.45, 0.24, 3.1, 0, 0.28, 0), b: C(1.38, 0.23, 2.9, 0, 0.3, 0) },
    { at: cue("end") - 0.05, a: C(0.6, 0.42, 5.4, -1.0, 0.4, 0), b: C(1.35, 0.42, 5.4, -1.0, 0.4, 0), dur: 5 },
  ];
  return list.filter((s) => s.at < 900).sort((p, q) => p.at - q.at);
}

export const impactos = (cue: Cue) => [cue("hook_grampeador") + 0.75, cue("pontas_furam") + 0.5, cue("bigorna_dobra") + 2.0, cue("pontas_trancam"), cue("papel_rasga") + 0.4, cue("bigorna_gira") + 1.2, cue("pontas_fora")];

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
  // com título: um pouco mais longe (o grampeador fica do meio da tela para baixo)
  if (livre) c.dist = t >= fimP2(cue) - 0.1 ? Math.max(c.dist, 2.4) : Math.max(c.dist * 1.15, 3.0);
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
function ruido(base: [number, number, number], seed: number, fibras = false) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const r = rng(seed);
  g.fillStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
  g.fillRect(0, 0, 256, 256);
  if (fibras) {
    for (let i = 0; i < 256; i += 2) {
      g.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.05})`;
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

// mola: hélice de comprimento 1 no eixo x (escalada pelo tamanho da mola no instante)
function molaGeo() {
  const pts: THREE.Vector3[] = [];
  const voltas = 16;
  for (let i = 0; i <= voltas * 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    pts.push(new THREE.Vector3(i / (voltas * 24), Math.sin(a) * 0.07, Math.cos(a) * 0.07));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), voltas * 24, 0.011, 6, false);
}

const OURO = new THREE.Color("#F1C46B");
const VERM = new THREE.Color("#E8573F");
const AZUL = new THREE.Color("#7fc4ff");
const ACO = new THREE.Color("#b8bdc4");
const ACO2 = new THREE.Color("#8d939a");
const CARC = new THREE.Color("#b5352d");

// uma perna do grampo: reta da coroa até perto da bigorna e, embaixo, a ponta que se dobra (2 segmentos = curva)
const Perna: React.FC<{ z: number; yc: number; dobra: number; dir: number; em: THREE.Color; emI: number }> = ({ z, yc, dobra, dir, em, emI }) => {
  const lado = z > 0 ? 1 : -1;
  const yPiv = Y_BIG + 0.006;
  const reta = Math.max(0.001, Math.min(L, yc - yPiv));
  const resto = L - reta;
  // ângulo de dobra: para dentro (dir 1) a ponta vai pro meio; para fora (dir -1) vai pra borda
  const th = dobra * (Math.PI / 2) * 0.96 * dir * lado;
  const mat = <meshStandardMaterial color="#e4e8ee" metalness={0.75} roughness={0.2} emissive={em} emissiveIntensity={0.12 + emI} />;
  return (
    <group position={[0, 0, z]}>
      <mesh position={[0, yc - reta / 2, 0]}>
        <boxGeometry args={[0.034, reta, 0.026]} />
        {mat}
      </mesh>
      {resto > 0.002 && (
        <group position={[0, yc - reta, 0]} rotation={[th * 0.5, 0, 0]}>
          <mesh position={[0, -resto / 4, 0]}>
            <boxGeometry args={[0.034, resto / 2 + 0.01, 0.026]} />
            {mat}
          </mesh>
          <group position={[0, -resto / 2, 0]} rotation={[th * 0.5, 0, 0]}>
            <mesh position={[0, -resto / 4, 0]}>
              <boxGeometry args={[0.034, resto / 2 + 0.01, 0.026]} />
              {mat}
            </mesh>
          </group>
        </group>
      )}
    </group>
  );
};

// grampo inteiro (coroa + duas pernas) com a coroa embaixo em yc
const Grampo3D: React.FC<{ yc: number; dobra: number; dir: number; em: THREE.Color; emI: number }> = ({ yc, dobra, dir, em, emI }) => (
  <group>
    <mesh position={[0, yc + COROA / 2, 0]}>
      <boxGeometry args={[0.034, COROA, 2 * W + 0.026]} />
      <meshStandardMaterial color={ACO} metalness={0.9} roughness={0.22} emissive={em} emissiveIntensity={emI} />
    </mesh>
    <Perna z={W} yc={yc} dobra={dobra} dir={dir} em={em} emI={emI} />
    <Perna z={-W} yc={yc} dobra={dobra} dir={dir} em={em} emI={emI} />
  </group>
);

// ---------- cena ----------
export const Grampeador3D: React.FC<{ cues: Record<string, number>; modo?: string }> = ({ cues }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const cue: Cue = (k) => cues[k] ?? 999;
  const e = estado(t, cue);

  const tex = useMemo(() => {
    const mesa = ruido([58, 42, 30], 3, true);
    mesa.repeat.set(5, 5);
    const papel = ruido([238, 233, 222], 5);
    papel.repeat.set(2, 2);
    const plastico = ruido([150, 60, 55], 8);
    return { mesa, papel, plastico };
  }, []);
  const geo = useMemo(() => ({ mola: molaGeo() }), []);
  const faiscas = useMemo(() => {
    const r = rng(31);
    return Array.from({ length: 18 }, () => ({ dx: (r() - 0.5) * 0.25, dz: (r() - 0.5) * 0.2, vy: 0.4 + r() * 0.6, ph: r(), s: 0.01 + r() * 0.01 }));
  }, []);
  const poeira = useMemo(() => {
    const r = rng(9);
    return Array.from({ length: 30 }, () => ({ p: [r() * 8 - 5, 0.3 + r() * 2.5, r() * 4 - 2], v: [(r() - 0.5) * 0.04, 0.01 + r() * 0.02, (r() - 0.5) * 0.03], s: 0.006 + r() * 0.008, ph: r() * 6 }));
  }, []);

  const { cam, livre } = camera(t, cue);
  const a = e.ang;

  // grampo da ponta: no braço (sem descer) ou no mundo (descendo / no papel / sendo puxado)
  const noBraco = e.y >= Y_CANAL - 1e-3 && e.puxa < 0.001;
  const yPuxa = e.y + e.puxa * 0.42;

  // pontos altos (braço levantado, dobradiça) para manter o terço de cima livre
  const altos = [noMundo(XF + 0.12, 0.16, a), noMundo(XF - 0.6, 0.16, a), noMundo(2.4, 0.16, a), noMundo(1.2, 0.16, a), noMundo(0.2, 0.16, a), new THREE.Vector3(HX, HY + 0.1, 0.3), noMundo(XF - 0.3, -0.32, a), noMundo(2.8, -0.32, a), noMundo(2.0, -0.32, a), noMundo(1.2, -0.32, a)];
  if (e.puxa > 0.05) altos.push(new THREE.Vector3(0, yPuxa + 0.05, 0));
  const foco = [new THREE.Vector3(0, Y_BIG, 0.3)];

  // cores
  const emGrampo = e.rasga > 0.1 ? VERM : OURO;
  const emGrampoI = 0.9 * Math.max(e.bFura, e.bTranca, e.bSulco, e.bFora * 0.8, e.bPlaca * 0.4) + 0.8 * e.bRasga;
  const opPapel = mix(0.6, 0.07, e.vidro) * (e.ciclo === 2 ? e.papel : 1);

  // a fileira de grampos no canal (x local), atrás do grampo da ponta
  const fileira: React.ReactNode[] = [];
  const NF = 46;
  for (let i = 1; i <= NF; i++) {
    const lx = XF - i * 0.042 - e.folga;
    fileira.push(
      <group key={`fl${i}`} position={[lx, -0.32, 0]}>
        <mesh position={[0, L + COROA / 2, 0]}>
          <boxGeometry args={[0.034, COROA, 2 * W + 0.018]} />
          <meshStandardMaterial color={ACO} metalness={0.9} roughness={0.25} emissive={OURO} emissiveIntensity={0.35 * e.bMola} />
        </mesh>
        {[W, -W].map((z) => (
          <mesh key={z} position={[0, L / 2, z]}>
            <boxGeometry args={[0.034, L, 0.018]} />
            <meshStandardMaterial color={ACO} metalness={0.9} roughness={0.25} emissive={OURO} emissiveIntensity={0.35 * e.bMola} />
          </mesh>
        ))}
      </group>,
    );
  }
  const xTras = XF - NF * 0.042 - e.folga - 0.05; // fim da fileira (onde encosta o empurrador)
  const xMolaIni = 0.55;
  const molaLen = Math.max(0.2, xTras - 0.1 - xMolaIni);

  // plaquinha (impulsor): desce junto com a coroa enquanto o grampo é empurrado
  const plaqLocalRest = -0.32 + L + COROA; // base da plaquinha parada (em cima do grampo da ponta)
  const coroaTopo = e.y + COROA;
  const empurra = noBraco ? 0 : e.desce;
  const plaqDesce = empurra * Math.max(0, plaqLocalRest - (coroaTopo - HY));

  // sulcos da bigorna: lado A (pra dentro, sob o grampo) e lado B (pra fora), cada um com setas da direção
  const sulcos = (lx: number, dentro: boolean, brilho: number, cor: THREE.Color) =>
    [W, -W].map((z) => {
      const lado = z > 0 ? 1 : -1;
      const s = dentro ? 1 : -1;
      const zc = z - s * lado * 0.06;
      return (
        <group key={`sc${lx}${z}`}>
          <mesh position={[lx, Y_BIG - 0.002, zc]}>
            <boxGeometry args={[0.07, 0.008, 0.15]} />
            <meshStandardMaterial color="#3a3d42" metalness={0.7} roughness={0.4} emissive={cor} emissiveIntensity={brilho} />
          </mesh>
          <mesh position={[lx, Y_BIG + 0.004, zc - s * lado * 0.05]} rotation={[-s * lado * Math.PI / 2, 0, 0]}>
            <coneGeometry args={[0.03, 0.05, 3]} />
            <meshBasicMaterial color={cor} transparent opacity={0.25 + 0.75 * clamp01(brilho)} />
          </mesh>
        </group>
      );
    });

  const brilhoA = 1.2 * Math.max(e.bChapa, e.bSulco, e.bTranca * 0.6);
  const brilhoB = 1.4 * Math.max(e.bProm, e.bGira, e.bFora);
  const corB = e.bProm > 0.2 && e.bGira < 0.1 && e.bFora < 0.1 ? VERM : AZUL;
  const rasgo = e.rasga;

  return (
    <>
      <CameraRig cam={cam} baixo={300} altos={altos} foco={foco} ativo={livre} />
      <color attach="background" args={["#171513"]} />
      <ambientLight intensity={0.35} color="#fff3e6" />
      <hemisphereLight args={["#f4efe6", "#3a3430", 1.25]} />
      <directionalLight position={[4, 8, 5]} intensity={2.1} color="#fff1dc" />
      <spotLight position={[1.6, 2.2, 1.2]} angle={0.5} penumbra={0.6} intensity={6} distance={6} decay={1.5} color="#ffe2b8" />
      <directionalLight position={[-6, 4, 4]} intensity={0.55} color="#c9d6e6" />
      <directionalLight position={[3, 3, -6]} intensity={0.4} color="#dfe6ee" />
      <pointLight position={[0.6, 0.8, 0.6]} intensity={0.9 + 1.2 * Math.max(brilhoA, e.bFura, e.bFora)} distance={3} decay={2} color="#ffd59a" />
      <pointLight position={[0.6, 0.8, 0.6]} intensity={1.4 * Math.max(e.bRasga, e.bAperta * 0.6)} distance={3} decay={2} color="#ff6a50" />

      {/* mesa */}
      <mesh position={[0, -0.22, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[24, 16]} />
        <meshStandardMaterial map={tex.mesa} roughness={0.85} />
      </mesh>

      {/* base do grampeador */}
      <mesh position={[-1.5, -0.11, 0]}>
        <boxGeometry args={[4.5, 0.22, 1.0]} />
        <meshStandardMaterial map={tex.plastico} color="#ffffff" roughness={0.5} />
      </mesh>
      {/* chapa de metal da base, onde a bigorna fica presa */}
      <mesh position={[-0.4, 0.004, 0]}>
        <boxGeometry args={[1.6, 0.008, 0.9]} />
        <meshStandardMaterial color={ACO2} metalness={0.85} roughness={0.35} />
      </mesh>

      {/* dobradiça */}
      {[0.3, -0.3].map((z) => (
        <mesh key={`dh${z}`} position={[HX, HY / 2, z]}>
          <boxGeometry args={[0.32, HY + 0.1, 0.06]} />
          <meshStandardMaterial color="#ffffff" roughness={0.5} map={tex.plastico} />
        </mesh>
      ))}
      <mesh position={[HX, HY, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.05, 0.05, 0.7, 16]} />
        <meshStandardMaterial color={ACO} metalness={0.9} roughness={0.25} />
      </mesh>

      {/* bigorna: gira meia volta no pino do meio (lado A embaixo do grampo; lado B do outro lado do pino) */}
      <group position={[PIV, 0, 0]} rotation={[0, e.giro, 0]}>
        <mesh position={[0, Y_BIG / 2 + 0.004, 0]}>
          <boxGeometry args={[0.95, Y_BIG - 0.004, 0.78]} />
          <meshStandardMaterial color="#c7ccd2" metalness={0.92} roughness={0.18} emissive={OURO} emissiveIntensity={0.45 * e.bChapa + 0.3 * e.bGira} />
        </mesh>
        {sulcos(-PIV, true, brilhoA, OURO)}
        {sulcos(PIV, false, brilhoB, corB)}
        {/* pino do meio */}
        <mesh position={[0, Y_BIG + 0.006, 0]}>
          <cylinderGeometry args={[0.05, 0.05, 0.014, 20]} />
          <meshStandardMaterial color="#8a7a55" metalness={0.9} roughness={0.25} emissive={OURO} emissiveIntensity={1.2 * e.bGira} />
        </mesh>
      </group>
      {/* anel dourado no pino durante o giro */}
      {e.bGira > 0.05 && (
        <mesh position={[PIV, Y_BIG + 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={1 + 0.6 * ((t * 1.1) % 1)}>
          <ringGeometry args={[0.42, 0.47, 48]} />
          <meshBasicMaterial color="#F1C46B" transparent opacity={e.bGira * (1 - ((t * 1.1) % 1))} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      )}
      {/* promessa: anel vermelho no lado que quase ninguém usa */}
      {e.bProm > 0.05 && (
        <mesh position={[2 * PIV, Y_BIG + 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} scale={0.8 + 0.6 * ((t * 0.9) % 1)}>
          <ringGeometry args={[0.3, 0.35, 40]} />
          <meshBasicMaterial color="#E8573F" transparent opacity={e.bProm * (1 - ((t * 0.9) % 1))} side={THREE.DoubleSide} blending={THREE.AdditiveBlending} depthWrite={false} />
        </mesh>
      )}

      {/* maço de folhas (5 folhas) */}
      {(e.ciclo < 2 || e.papel > 0.01) && (
        <group position={[e.ciclo === 2 ? mix(1.6, 0, easeOut(e.papel)) : 0, 0, 0]}>
          {[0, 1, 2, 3, 4].map((i) => (
            <mesh key={`fh${i}`} position={[0.22 + (i % 2) * 0.012, Y_BIG + 0.006 + i * 0.0108, (i - 2) * 0.008]}>
              <boxGeometry args={[0.95, 0.009, 1.6]} />
              <meshStandardMaterial map={tex.papel} color="#f3eee4" roughness={0.9} transparent opacity={opPapel} depthWrite={false} />
            </mesh>
          ))}
        </group>
      )}

      {/* furos e rasgo do papel (vermelho) */}
      {rasgo > 0.02 &&
        [W, -W].map((z) => (
          <group key={`rg${z}`}>
            <mesh position={[0, Y_PAP + 0.004, z]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.03, 0.09 * rasgo + 0.03, 7]} />
              <meshBasicMaterial color="#E8573F" transparent opacity={0.9 * rasgo} side={THREE.DoubleSide} />
            </mesh>
            {/* lasca do papel presa na ponta, subindo junto */}
            <mesh position={[0, mix(Y_PAP, yPuxa - 0.02, rasgo), z - (z > 0 ? 1 : -1) * 0.05]} rotation={[(z > 0 ? -1 : 1) * 0.9 * rasgo, 0, 0]}>
              <boxGeometry args={[0.16, 0.006, 0.14]} />
              <meshStandardMaterial color="#f3eee4" roughness={0.9} emissive={VERM} emissiveIntensity={0.5 * e.bRasga} />
            </mesh>
          </group>
        ))}

      {/* grampo da ponta, no mundo (descendo, no papel ou sendo puxado) */}
      {!noBraco && <Grampo3D yc={yPuxa} dobra={e.dobra} dir={e.dir} em={emGrampo} emI={emGrampoI} />}

      {/* braço (a parte que você aperta), com o canal, a fileira, a mola e a plaquinha */}
      <group position={[HX, HY, 0]} rotation={[0, 0, a]}>
        {/* carcaça de cima: transparente (corte) */}
        <mesh position={[XF / 2 + 0.06, 0.05, 0]}>
          <boxGeometry args={[XF + 0.12, 0.22, 0.66]} />
          <meshStandardMaterial color={CARC} roughness={0.5} transparent opacity={0.22} depthWrite={false} emissive={VERM} emissiveIntensity={0.9 * e.bAperta} />
        </mesh>
        {/* contorno da carcaça cortada */}
        {[0.16, -0.06].map((y) => (
          <mesh key={`ct${y}`} position={[XF / 2 + 0.06, y, 0.33]}>
            <boxGeometry args={[XF + 0.12, 0.01, 0.01]} />
            <meshBasicMaterial color={e.bAperta > 0.1 ? "#E8573F" : "#F1C46B"} transparent opacity={0.55 + 0.45 * e.bAperta} />
          </mesh>
        ))}
        {/* canal: parede de trás e teto (a parede da frente foi cortada) */}
        <mesh position={[1.95, -0.19, -0.29]}>
          <boxGeometry args={[3.0, 0.26, 0.02]} />
          <meshStandardMaterial color={ACO2} metalness={0.85} roughness={0.35} />
        </mesh>
        <mesh position={[1.95, -0.07, 0]}>
          <boxGeometry args={[3.0, 0.02, 0.6]} />
          <meshStandardMaterial color={ACO2} metalness={0.85} roughness={0.35} transparent opacity={0.85} />
        </mesh>
        {fileira}
        {/* grampo da ponta, ainda no canal */}
        {noBraco && !(e.folga > 0.001) && (
          <group position={[XF, -0.32, 0]}>
            <Grampo3D yc={L} dobra={0} dir={1} em={OURO} emI={0.6 * e.bPlaca} />
          </group>
        )}
        {/* empurrador e mola */}
        <mesh position={[xTras - 0.05, -0.2, 0]}>
          <boxGeometry args={[0.1, 0.16, 0.42]} />
          <meshStandardMaterial color="#3d4248" metalness={0.8} roughness={0.35} emissive={OURO} emissiveIntensity={0.8 * e.bMola} />
        </mesh>
        <mesh geometry={geo.mola} position={[xMolaIni, -0.2, 0]} scale={[molaLen, 1, 1]}>
          <meshStandardMaterial color="#d9dde2" metalness={0.9} roughness={0.2} emissive={OURO} emissiveIntensity={1.3 * e.bMola} />
        </mesh>
        {/* plaquinha de metal (impulsor) */}
        <mesh position={[XF, plaqLocalRest + 0.14 - plaqDesce, 0]}>
          <boxGeometry args={[0.012, 0.28, 0.5]} />
          <meshStandardMaterial color="#d9dde2" metalness={0.6} roughness={0.25} transparent opacity={0.1 + 0.5 * e.bPlaca} depthWrite={false} emissive={OURO} emissiveIntensity={1.4 * e.bPlaca} />
        </mesh>
      </group>

      {/* setas douradas da mola empurrando a fileira */}
      {e.bMola > 0.05 &&
        [0, 1, 2].map((i) => {
          const k = (t * 1.2 + i / 3) % 1;
          const p = noMundo(mix(xTras - 0.6, xTras + 0.2, k), 0.3, a);
          return (
            <mesh key={`sm${i}`} position={[p.x, p.y, 0.4]} rotation={[0, 0, -Math.PI / 2 + a]}>
              <coneGeometry args={[0.06, 0.16, 4]} />
              <meshBasicMaterial color="#F1C46B" transparent opacity={e.bMola * Math.sin(k * Math.PI)} />
            </mesh>
          );
        })}

      {/* faíscas douradas quando as pontas batem, dobram e quando o grampo sai fácil */}
      {(e.bFura > 0.05 || e.bSulco > 0.05 || e.bFora > 0.05) &&
        faiscas.map((p, i) => {
          const k = (t * 1.6 + p.ph) % 1;
          const z0 = i % 2 ? W : -W;
          const on = Math.max(e.bFura, e.bSulco, e.bFora);
          return (
            <mesh key={`fs${i}`} position={[p.dx * k, Y_BIG + 0.03 + p.vy * k * (1 - 0.6 * k) * 0.3, z0 + p.dz * k]}>
              <sphereGeometry args={[p.s, 6, 6]} />
              <meshBasicMaterial color="#ffd27a" transparent opacity={on * (1 - k)} blending={THREE.AdditiveBlending} depthWrite={false} />
            </mesh>
          );
        })}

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
