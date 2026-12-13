// Contrato de um tema do modelo cinema (GUT #234). O Cenógrafo cria um arquivo destes por tema.
import type React from "react";
import type { Bloco } from "../kit";
import type { ExplicaProps } from "../types";

export type TemaCinema = {
  /** cena 3D em código (Three.js via @remotion/three); cada movimento começa no cue da palavra que o dispara */
  Cena: React.FC<{ cues: Record<string, number>; modo?: string }>;
  /** 6 a 10 títulos animados no terço de cima, sem quebrar linha */
  titulos: (p: ExplicaProps) => Bloco[];
  /** conteúdo das duas cartelas do fim (parte 2 e próximo tema) */
  fim: { parte2: React.ReactNode; proximo: React.ReactNode };
  /** instantes dos cortes de plano (flash de montagem) */
  cortes: (cues: Record<string, number>) => number[];
  /** alfinete do segredo: aparece na promessa e some na revelação */
  alfinete: (cues: Record<string, number>) => { de: number; ate: number; rotulo: string };
};
