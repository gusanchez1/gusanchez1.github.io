import { getCollection, type CollectionEntry } from 'astro:content';
import { validarProjetos } from '../content/regras.ts';

export type Projeto = CollectionEntry<'projetos'>['data'] & { id: string };
export type Imagem = Projeto['imagens'][number];

/** Projetos publicados: o destaque primeiro, depois pela ordem. Erros de conteúdo interrompem o build. */
export async function listarProjetos(): Promise<Projeto[]> {
  const todos = (await getCollection('projetos')).map((e) => ({ id: e.id, ...e.data }));
  const erros = validarProjetos(todos);
  if (erros.length) throw new Error(`Conteúdo de projetos inválido:\n- ${erros.join('\n- ')}`);
  return todos.filter((p) => p.publicado).sort((a, b) => Number(b.destaque) - Number(a.destaque) || a.ordem - b.ordem);
}

/** Imagem de abertura: a marcada como capa ou, sem marcação, a primeira. */
export const capaDe = (p: Projeto): Imagem | undefined => p.imagens.find((i) => i.capa) ?? p.imagens[0];

/**
 * Seção de telas do estudo de caso: os blocos descritos no texto, sem repetir a capa.
 * Sem blocos, todas as imagens menos a capa. Bloco sem imagem não aparece.
 */
export function blocosDeTelas(p: Projeto, idioma: 'pt' | 'en') {
  const capa = capaDe(p);
  const demais = p.imagens.filter((i) => i !== capa);
  const descritos = p.textos[idioma].caso?.telas;
  if (descritos) return descritos.map((g) => ({ ...g, imagens: demais.filter((i) => i.grupo === g.id) })).filter((g) => g.imagens.length);
  return demais.length ? [{ id: 'todas', titulo: '', texto: '', imagens: demais }] : [];
}

export const temTelas = (p: Projeto, idioma: 'pt' | 'en') => blocosDeTelas(p, idioma).length > 0;

/** Vitrine: as imagens com aba; um projeto sem abas mostra só a capa; sem imagens, nada. */
export function vitrineDe(p: Projeto): Imagem[] {
  const comAba = p.imagens.filter((i) => i.aba);
  if (comAba.length) return comAba;
  const capa = capaDe(p);
  return capa ? [capa] : [];
}
