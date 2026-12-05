// Ponto de entrada só do teste da historinha (GUT #139). Não faz parte do robô.
import React from "react";
import { Composition, registerRoot } from "remotion";
import { Historinha, duracaoTotal, HistorinhaProps } from "./historinha/Historinha";
import props from "./historinha/teste.json";

const p = props as unknown as HistorinhaProps;
const Root: React.FC = () =>
  React.createElement(Composition, { id: "Historinha", component: Historinha, width: 1080, height: 1920, fps: 30,
    durationInFrames: duracaoTotal(p, 30), defaultProps: p });
registerRoot(Root);
