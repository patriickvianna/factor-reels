// Temas prontos do modelo cinema (GUT #234). Tema novo: criar temas/<chave>.tsx (+ a cena 3D) e registrar aqui.
// A chave é a mesma da tabela reel_cenas no Supabase.
import { airfryer } from "./airfryer";
import { caneta } from "./caneta";
import { caneta_clique } from "./caneta_clique";
import { chaveiro } from "./chaveiro";
import { descarga } from "./descarga";
import { fechadura } from "./fechadura";
import { geladeira } from "./geladeira";
import { microondas } from "./microondas";
import { panela } from "./panela";
import { chuveiro } from "./chuveiro";
import { ferro } from "./ferro";
import { aspirador } from "./aspirador";
import { garrafa } from "./garrafa";
import { ziper } from "./ziper";
import { grampeador } from "./grampeador";
import { ventilador } from "./ventilador";
import { pipoca } from "./pipoca";
import { liquidificador } from "./liquidificador";
import { cafeteira } from "./cafeteira";
import { torradeira } from "./torradeira";
import { arportatil } from "./arportatil";
import type { TemaCinema } from "./tipo";

export const TEMAS: Record<string, TemaCinema> = { airfryer, caneta, caneta_clique, chaveiro, descarga, fechadura, geladeira, microondas, panela, chuveiro, ferro, aspirador, garrafa, ziper, grampeador, ventilador, pipoca, liquidificador, cafeteira, torradeira, arportatil };
export type { TemaCinema };
