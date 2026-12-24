/**
 * Verificação de liberação pública. Fica fechada até que cada pendência seja resolvida.
 *   npm run liberacao        lista o que falta
 *   npm run build:publico    gera o site público (falha se algo faltar)
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { site } from '../src/data/site.ts';
import { ARQUIVOS_SENSIVEIS, ehTexto, linksQuebrados, listar, meta, PROIBIDOS, sha256 } from './artefato.ts';
import { arquivosDeMateriais, conferirManifesto, EH_MATERIAL, lerManifesto, semAprovacao, type Material } from './materiais.ts';
import { problemasDoPdf } from './pdf.ts';

const CONFIRMACOES: Record<string, string> = {
  publicacaoAprovada: 'a publicação ainda não foi aprovada',
  capturasDefinitivasAprovadas: 'as capturas definitivas ainda não foram aprovadas',
  dadosVisiveisNasCapturasConferidos: 'preços e informações comerciais visíveis nas capturas não foram confirmados',
  indicadoresFinanceirosAutorizados: 'o cliente ainda não concordou em exibir as telas com indicadores financeiros demonstrativos',
  curriculosRevisados: 'os currículos não foram revisados',
  validacaoEmDispositivoReal: 'falta validar em um aparelho real',
  auditoriaFinal: 'falta a auditoria final',
  workflowRemotoConferido: 'o workflow remoto ainda não foi executado e conferido',
};

/** Nomes usados nas versões para candidaturas, que levam contato privado. */
const CURRICULO_PRIVADO = /privado|private|candidatura|_applications\./i;

const lerJson = (arquivo: string) => JSON.parse(readFileSync(arquivo, 'utf8'));
const bloqueados = (raiz: string): Map<string, string> => new Map(lerJson(join(raiz, 'ferramentas/materiais-bloqueados.json')).map((i: { sha256: string; motivo: string }) => [i.sha256, i.motivo]));

/** Marcado no manifesto ou, por segurança, com nome de relatório financeiro. */
const mostraFinanceiro = (m: Material) => !!m.contem?.includes('indicadores-financeiros') || m.pendencias.includes('indicadores-financeiros') || /relatorio|financ|faturamento/i.test(m.id);

/** O que impede a publicação, olhando o repositório. */
export function pendenciasDasFontes(raiz: string): string[] {
  const p: string[] = [];
  const config = lerJson(join(raiz, 'liberacao.json'));
  if (config.liberado !== true) p.push('liberação desligada (liberacao.json: "liberado")');
  // A autorização sobre indicadores financeiros só é exigida enquanto houver material que dependa dela.
  const haFinanceiro = lerManifesto(raiz).some(mostraFinanceiro);
  for (const [chave, texto] of Object.entries(CONFIRMACOES)) {
    if (chave === 'indicadoresFinanceirosAutorizados' && !haFinanceiro) continue;
    if (config.confirmacoes?.[chave] !== true) p.push(texto);
  }

  const pasta = join(raiz, 'src/content/projetos');
  const conteudo: Record<string, unknown> = {};
  for (const f of readdirSync(pasta).filter((x) => x.endsWith('.json'))) {
    const id = f.replace(/\.json$/, '');
    const projeto = lerJson(join(pasta, f));
    conteudo[id] = projeto;
    if (/FIXTURE-DE-TESTE/.test(JSON.stringify(projeto))) p.push(`${id}: projeto de teste na pasta de conteúdo`);
    if (!projeto.publicado) continue;
    if (config.projetosAutorizados?.[id] !== true) p.push(`${id}: autorização para publicar não confirmada`);
  }

  p.push(...conferirManifesto(raiz, conteudo), ...semAprovacao(raiz));

  const lista = bloqueados(raiz);
  for (const f of arquivosDeMateriais(raiz)) {
    const motivo = lista.get(sha256(join(raiz, f)));
    if (motivo) p.push(`${f}: ${motivo}`);
  }
  return p;
}

/** O que impede a publicação, olhando o site gerado (independente das marcações do repositório). */
export async function pendenciasDoArtefato(raiz: string, dist: string, origem: string, base = '/'): Promise<string[]> {
  const p: string[] = [];
  const lista = bloqueados(raiz);
  const aprovados = new Set(lerManifesto(raiz).filter((m) => m.aprovacao === 'aprovado' && !m.pendencias.length).map((m) => m.sha256));
  const arquivos = listar(dist);
  for (const f of arquivos) {
    if (f === 'PREVIA-PRIVADA.txt') p.push('o artefato é a prévia privada');
    else if (ARQUIVOS_SENSIVEIS.test(f)) p.push(`${f}: tipo de arquivo que não pode ser publicado`);
    const motivo = lista.get(sha256(join(dist, f)));
    if (motivo) p.push(`${f}: ${motivo}`);
    if (EH_MATERIAL.test(f) && !aprovados.has(sha256(join(dist, f)))) p.push(`${f}: não corresponde a nenhum material aprovado no manifesto`);
    if (CURRICULO_PRIVADO.test(f)) p.push(`${f}: currículo privado não pode ir para o site`);
    if (f.endsWith('.pdf')) {
      const idioma = Object.entries(site.curriculos).find(([, cv]) => cv.arquivo === f)?.[0];
      p.push(...(await problemasDoPdf(readFileSync(join(dist, f)), site.nome, site.email, idioma)).map((x) => `${f}: ${x}`));
    }
    if (/\.(png|jpe?g|webp|avif)$/i.test(f)) {
      const meta = await sharp(readFileSync(join(dist, f))).metadata().catch(() => null);
      if (meta?.exif || meta?.xmp || meta?.iptc) p.push(`${f}: imagem com metadados EXIF, XMP ou IPTC`);
    }
    if (!ehTexto(f)) continue;
    const texto = readFileSync(join(dist, f), 'utf8');
    for (const [nome, re] of PROIBIDOS) if (re.test(texto)) p.push(`${f}: ${nome}`);
    if (!f.endsWith('.html')) continue;
    if (/data-previa-privada/.test(texto)) p.push(`${f}: aviso de prévia privada`);
    if (/Capturas provisórias|Provisional screenshots/.test(texto)) p.push(`${f}: texto de captura provisória`);
    if (f === '404.html') continue;
    if (meta(texto, 'robots')?.includes('noindex')) p.push(`${f}: marcada como noindex`);
    if (!/<title>[^<]+<\/title>/.test(texto) || !meta(texto, 'description')) p.push(`${f}: sem título ou descrição`);
    if (!/<link rel="canonical" href="https:\/\/[^"]+"/.test(texto)) p.push(`${f}: canônico ausente ou sem https`);
    const og = meta(texto, 'og:image');
    if (!og || !existsSync(join(dist, new URL(og).pathname.slice(base.length)))) p.push(`${f}: imagem de compartilhamento ausente`);
  }
  p.push(...linksQuebrados(dist, origem, base));
  return p;
}

if (import.meta.url === pathToFileURL(resolve(process.argv[1] ?? '')).href) {
  const pendencias = pendenciasDasFontes(process.cwd());
  if (pendencias.length) {
    console.log(`Liberação pública BLOQUEADA (${pendencias.length}):\n- ${pendencias.join('\n- ')}`);
    process.exit(1);
  }
  console.log('Sem pendências nas fontes. O build público ainda confere o site gerado.');
}
