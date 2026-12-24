import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { criarEsquema } from './content/esquema.ts';

const projetos = defineCollection({
  loader: glob({ pattern: '*.json', base: './src/content/projetos' }),
  schema: ({ image }) => criarEsquema(image),
});

export const collections = { projetos };
