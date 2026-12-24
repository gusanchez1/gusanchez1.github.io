/**
 * Leitura de verdade dos PDFs (pdf.js, da Mozilla): metadados Info e XMP, idioma, texto, links, anexos e scripts.
 * Limites: procura padrões conhecidos de dado pessoal; não reconhece um endereço escrito por extenso,
 * um número escrito de outra forma nem texto que só exista como imagem. A leitura humana continua necessária.
 */
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { PROIBIDOS } from './artefato.ts';

/** Dados que um currículo público não leva. Só valem para PDF: no site gerado dariam falso positivo. */
const DADOS_PESSOAIS: [string, RegExp][] = [
  ['telefone', /\btel:|\b\d{2}[\s.-]+9\d{4}[\s.-]?\d{4}\b|\b\d{2}9\d{8}\b/i],
  ['CPF', /\b\d{3}\.\d{3}\.\d{3}-\d{2}\b|\bCPF\b/],
  ['RG', /\bRG\b\s*:?\s*\d/],
  ['CEP', /\b\d{5}-\d{3}\b/],
  ['data de nascimento', /data de nascimento|date of birth|nascid[oa] em \d/i],
];

const textoDe = (v: unknown): string[] => (typeof v === 'string' ? [v] : v instanceof Date ? [] : v && typeof v === 'object' ? Object.values(v).flatMap(textoDe) : []);

/**
 * Problemas de um PDF que será publicado. `nome` é o autor esperado; `email`, o único endereço permitido;
 * `idioma` ('pt' ou 'en'), o idioma que o arquivo precisa declarar.
 */
export async function problemasDoPdf(dados: Uint8Array, nome: string, email: string, idioma?: string): Promise<string[]> {
  const p: string[] = [];
  const tarefa = getDocument({ data: new Uint8Array(dados), verbosity: 0, useSystemFonts: true });
  try {
    const doc = await tarefa.promise;
    const { info, metadata } = (await doc.getMetadata()) as { info: Record<string, unknown>; metadata: (Iterable<[string, unknown]> & { get(n: string): unknown }) | null };
    const autor = typeof info.Author === 'string' ? info.Author.trim() : '';
    if (!autor) p.push('o PDF não informa o autor nos metadados');
    else if (autor !== nome) p.push('o autor gravado no PDF não é o nome do site');
    const xmp = textoDe(metadata?.get('dc:creator')).map((s) => s.trim()).filter(Boolean);
    if (xmp.some((s) => s !== nome)) p.push('o autor nos metadados XMP do PDF não é o nome do site');
    if (idioma && !String(info.Language ?? '').toLowerCase().startsWith(idioma)) p.push(`o idioma declarado no PDF não é o desta versão (${idioma})`);

    const metadados = [...textoDe(info), ...(metadata ? textoDe([...metadata]) : [])].join('\n');
    // O texto é conferido de duas formas, porque um número pode vir partido em vários trechos.
    let texto = '';
    let espacado = '';
    const links: string[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const pagina = await doc.getPage(i);
      const itens = (await pagina.getTextContent()).items.filter((x) => 'str' in x) as { str: string; hasEOL: boolean }[];
      texto += itens.map((x) => x.str + (x.hasEOL ? '\n' : '')).join('') + '\n';
      espacado += itens.map((x) => x.str).join(' ') + '\n';
      for (const a of (await pagina.getAnnotations()) as { url?: string; unsafeUrl?: string }[]) links.push(...[a.url ?? a.unsafeUrl ?? ''].filter(Boolean));
    }
    const achados = new Set<string>();
    // Na versão espaçada um endereço pode sair partido, então o e-mail é conferido só na reconstruída.
    for (const [onde, alvo, comEmail] of [['nos metadados', metadados, true], ['no texto', texto, true], ['no texto', espacado, false], ['nos links', links.join('\n'), true]] as const) {
      for (const [rotulo, re] of [...PROIBIDOS, ...DADOS_PESSOAIS]) if (re.test(alvo)) achados.add(`${rotulo} ${onde} do PDF`);
      const outros = (alvo.match(/[\w.+-]+@[\w-]+\.[\w.-]*\w/g) ?? []).filter((e) => e.toLowerCase() !== email.toLowerCase());
      if (comEmail && outros.length) achados.add(`e-mail que não é o do site ${onde} do PDF`);
    }
    p.push(...achados);
    if (await doc.getAttachments()) p.push('o PDF tem arquivos anexados');
    if (await doc.getJSActions()) p.push('o PDF tem JavaScript');
  } catch {
    p.push('não foi possível ler o PDF para conferir os metadados');
  } finally {
    await tarefa.destroy();
  }
  return p;
}
