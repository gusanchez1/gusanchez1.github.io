export const idiomas = ['pt', 'en'] as const;
export type Idioma = (typeof idiomas)[number];
export type Pagina = 'home' | 'projetos' | 'servicos' | 'sobre' | 'contato';

/** Caminho de cada página (sem o BASE_PATH), por idioma. */
export const rotas: Record<Idioma, Record<Pagina, string>> = {
  pt: { home: '', projetos: 'projetos/', servicos: 'servicos/', sobre: 'sobre/', contato: 'contato/' },
  en: { home: 'en/', projetos: 'en/projects/', servicos: 'en/services/', sobre: 'en/about/', contato: 'en/contact/' },
};

export const rotaCaso = (idioma: Idioma, slug: string) => `${rotas[idioma].projetos}${slug}/`;

export const outroIdioma = (idioma: Idioma): Idioma => (idioma === 'pt' ? 'en' : 'pt');

/** Âncoras da página inicial. As antigas continuam valendo (currículos e perfis apontam para elas). */
export const ancoras = {
  pt: { topo: 'inicio', projetos: 'projetos', tecnologias: 'tecnologias', servicos: 'servicos', sobre: 'sobre', formacao: 'formacao', contato: 'contato' },
  en: { topo: 'top', projetos: 'projects', tecnologias: 'skills', servicos: 'services', sobre: 'about', formacao: 'education', contato: 'contact' },
} as const;

/** Usado na troca de idioma: âncora de um idioma → âncora equivalente no outro. */
export const mapaAncoras: Record<string, string> = Object.fromEntries(
  Object.entries(ancoras.pt).flatMap(([chave, pt]) => {
    const en: string = ancoras.en[chave as keyof typeof ancoras.en];
    return (pt as string) === en ? [] : [[pt, en], [en, pt]];
  }),
);
