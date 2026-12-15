// Temas prontos do modelo cinema (GUT #234). Tema novo: criar temas/<chave>.tsx (+ a cena 3D) e registrar aqui.
// A chave é a mesma da tabela reel_cenas no Supabase.
import { airfryer } from "./airfryer";
import { caneta } from "./caneta";
import { fechadura } from "./fechadura";
import type { TemaCinema } from "./tipo";

export const TEMAS: Record<string, TemaCinema> = { airfryer, caneta, fechadura };
export type { TemaCinema };
