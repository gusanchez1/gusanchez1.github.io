import { z } from 'astro/zod';

/**
 * Formato de um projeto (um arquivo JSON em src/content/projetos/).
 * `imagem` é o validador de arquivos do Astro (no build) ou um texto (nos testes).
 */
export function criarEsquema<T extends z.ZodType>(imagem: () => T) {
  const texto = z.string().trim().min(1);
  const textos = z.array(texto).min(1);
  const bilingue = z.strictObject({ pt: texto, en: texto });
  const itens = z.array(z.strictObject({ titulo: texto, texto })).min(1);
  const no = z.strictObject({ nome: texto, tec: texto, desc: texto });
  const identificador = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'use letras minúsculas, números e hífens');

  /** Arquivos já prontos, do menor para o maior. O site publica exatamente esses bytes, sem recomprimir. */
  const fontes = z.array(imagem()).min(1);
  const variante = z.strictObject({
    fontes,
    alt: bilingue,
    /** Sem legenda própria, a versão de celular usa a do computador. */
    legenda: bilingue.optional(),
    /** Captura completa aberta ao ampliar; sem ela, abre a maior das fontes. */
    completa: imagem().optional(),
  });

  const caso = z.strictObject({
    ficha: z.array(z.tuple([texto, texto])).min(1),
    problema: texto.optional(),
    solucao: texto.optional(),
    ganhos: textos.optional(),
    notaCapturas: texto.optional(),
    /** Blocos da seção de telas; cada imagem aponta para um deles em `grupo`. */
    telas: z.array(z.strictObject({ id: identificador, titulo: texto, texto })).min(1).optional(),
    funcionalidades: z.array(z.strictObject({ titulo: texto, itens: textos })).min(1).optional(),
    participacao: textos.optional(),
    arquitetura: z
      .strictObject({
        rotulo: texto,
        cliente: texto,
        aplicacao: texto,
        nos: z.array(no).min(1),
        chamada: texto,
        api: z.strictObject({ nome: texto, tec: texto, itens }),
        acesso: texto,
        banco: z.strictObject({ nome: texto, desc: texto }),
        nota: texto,
      })
      .optional(),
    decisoes: itens.optional(),
    evidencias: itens.optional(),
    /** Comparação entre versões do mesmo projeto. */
    evolucao: itens.optional(),
    situacao: textos.optional(),
  });

  const porIdioma = z.strictObject({
    slug: identificador,
    resumo: texto,
    chamada: texto.optional(),
    beneficios: textos.optional(),
    /** Aviso ao lado do link do site (ex.: sistema em uso real). */
    aviso: texto.optional(),
    depoimento: z.strictObject({ texto, autor: texto }).optional(),
    caso: caso.optional(),
  });

  return z.strictObject({
    publicado: z.boolean(),
    ordem: z.number().int(),
    destaque: z.boolean(),
    nome: texto,
    tipo: z.enum(['cliente', 'proprio', 'estudo', 'academico']),
    estado: z.enum(['em-producao', 'em-desenvolvimento', 'concluido']),
    tecnologias: textos.optional(),
    site: z.url({ protocol: /^https$/ }).optional(),
    repositorio: z.url({ protocol: /^https$/ }).optional(),
    video: z.strictObject({ url: z.url({ protocol: /^https$/ }), rotulo: bilingue }).optional(),
    imagens: z
      .array(
        z.strictObject({
          id: identificador,
          /** Rótulo do botão na vitrine; quem tem rótulo entra na vitrine. */
          aba: bilingue.optional(),
          /** Imagem de abertura do estudo de caso e da listagem. Sem marcação, a primeira. */
          capa: z.boolean().optional(),
          /** Bloco da seção de telas do estudo de caso. */
          grupo: identificador.optional(),
          /** Captura feita em ambiente demonstrativo: o tipo escolhe o aviso mostrado junto dela. */
          demonstracao: z.enum(['site', 'agendamento', 'painel', 'sistema']).optional(),
          desktop: variante.extend({ legenda: bilingue }),
          mobile: variante.optional(),
          /** Telas individuais de uma composição, abertas uma a uma. */
          detalhes: z.array(z.strictObject({ rotulo: bilingue, alt: bilingue, arquivo: imagem() })).min(1).optional(),
        }),
      )
      .default([]),
    textos: z.strictObject({ pt: porIdioma, en: porIdioma }),
  });
}
