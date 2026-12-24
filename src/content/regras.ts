/** Regras que valem para o conjunto dos projetos. Uma violação interrompe o build. */
interface ProjetoBase {
  id: string;
  publicado: boolean;
  destaque: boolean;
  imagens: { id: string; grupo?: string; capa?: boolean }[];
  textos: { pt: { slug: string; caso?: { telas?: { id: string }[] } }; en: { slug: string; caso?: { telas?: { id: string }[] } } };
}

/** Compara a forma de dois valores: mesmas chaves e listas do mesmo tamanho. */
export function diferencas(a: unknown, b: unknown, caminho = ''): string[] {
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return [`${caminho}: listas diferentes`];
    return a.flatMap((item, i) => diferencas(item, b[i], `${caminho}[${i}]`));
  }
  if (a && typeof a === 'object') {
    if (!b || typeof b !== 'object') return [`${caminho}: ausente no outro idioma`];
    const chaves = new Set([...Object.keys(a), ...Object.keys(b)]);
    return [...chaves].flatMap((k) => diferencas((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], caminho ? `${caminho}.${k}` : k));
  }
  return typeof a === typeof b ? [] : [`${caminho || 'valor'}: ausente em um idioma`];
}

export function validarProjetos(todos: ProjetoBase[]): string[] {
  const erros: string[] = [];
  const publicados = todos.filter((p) => p.publicado);
  const destaques = publicados.filter((p) => p.destaque).length;
  if (publicados.length && destaques !== 1) erros.push(`é preciso exatamente um projeto em destaque (há ${destaques})`);
  for (const idioma of ['pt', 'en'] as const) {
    const slugs = publicados.map((p) => p.textos[idioma].slug);
    for (const s of new Set(slugs.filter((s, i) => slugs.indexOf(s) !== i))) erros.push(`slug repetido (${idioma}): ${s}`);
  }
  for (const p of publicados) {
    erros.push(...diferencas(p.textos.pt, p.textos.en).map((d) => `${p.id}: ${d}`));
    const ids = p.imagens.map((i) => i.id);
    if (new Set(ids).size !== ids.length) erros.push(`${p.id}: imagens com id repetido`);
    if (p.imagens.filter((i) => i.capa).length > 1) erros.push(`${p.id}: mais de uma imagem de capa`);
    const grupos = new Set((p.textos.pt.caso?.telas ?? []).map((g) => g.id));
    for (const i of p.imagens) if (i.grupo && !grupos.has(i.grupo)) erros.push(`${p.id}: imagem "${i.id}" aponta para o grupo "${i.grupo}", que o estudo de caso não descreve`);
    const gruposEn = (p.textos.en.caso?.telas ?? []).map((g) => g.id);
    if (gruposEn.join() !== [...grupos].join()) erros.push(`${p.id}: os blocos de telas precisam ter os mesmos ids nos dois idiomas`);
  }
  return erros;
}
