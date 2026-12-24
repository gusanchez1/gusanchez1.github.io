import { en } from './en.ts';
import { pt } from './pt.ts';
import type { Idioma } from './rotas.ts';
import type { Dicionario } from './tipos.ts';

export const dicionarios: Record<Idioma, Dicionario> = { pt, en };
