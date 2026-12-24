/** Confere o site gerado. DIST, BASE_PATH e SITE_URL permitem apontar para outra pasta ou outro endereço. */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { HtmlValidate } from 'html-validate';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { problemasDoPdf } from '../../ferramentas/pdf.ts';
import { ARQUIVOS_SENSIVEIS, atributo, ehTexto, linksQuebrados, listar, meta, PROIBIDOS, referencias, sha256 } from '../../ferramentas/artefato.ts';
import { EH_MATERIAL, lerManifesto } from '../../ferramentas/materiais.ts';
import { site } from '../../src/data/site.ts';
import { ancoras, rotas, type Idioma, type Pagina } from '../../src/i18n/rotas.ts';

const DIST = process.env.DIST || 'dist';
const BASE = process.env.BASE_PATH || '/';
const ORIGEM = new URL(process.env.SITE_URL || 'https://gusanchez1.github.io').origin;
const PUBLICO = process.env.PORTFOLIO_PUBLICO === '1';

const ler = (f: string) => readFileSync(join(DIST, f), 'utf8');
// Os estudos de caso e os links de cada projeto vêm do próprio conteúdo: um projeto novo não exige mudar este teste.
const PROJETOS = readdirSync('src/content/projetos')
  .filter((f) => f.endsWith('.json'))
  .map((f) => JSON.parse(readFileSync(join('src/content/projetos', f), 'utf8')))
  .filter((p) => p.publicado);
const caso = (p: { textos: Record<Idioma, { slug: string }> }, i: Idioma) => `${rotas[i].projetos}${p.textos[i].slug}/`;
const PAGINAS = (['pt', 'en'] as const).flatMap((idioma) => {
  const outro = idioma === 'pt' ? 'en' : 'pt';
  return [
    ...(Object.keys(rotas[idioma]) as Pagina[]).map((p) => ({ idioma, nome: p as string, rota: rotas[idioma][p], par: rotas[outro][p] })),
    ...PROJETOS.filter((p) => p.textos[idioma].caso).map((p) => ({ idioma, nome: 'caso', rota: caso(p, idioma), par: caso(p, outro) })),
  ];
});
const arquivo = (rota: string) => `${rota}index.html`;
const endereco = (rota: string) => `${ORIGEM}${BASE}${rota}`;

test('todas as páginas e a 404 existem, e não sobra página', () => {
  const esperadas = [...PAGINAS.map((p) => arquivo(p.rota)), '404.html'].sort();
  assert.deepEqual(listar(DIST).filter((f) => f.endsWith('.html')).sort(), esperadas);
});

test('idioma, um único h1, ids sem repetição e landmarks', () => {
  for (const p of PAGINAS) {
    const h = ler(arquivo(p.rota));
    assert.match(h, new RegExp(`<html lang="${p.idioma === 'pt' ? 'pt-BR' : 'en'}"`), p.rota);
    assert.equal(h.match(/<h1[\s>]/g)?.length, 1, `h1 em /${p.rota}`);
    const ids = atributo(h.replace(/<script\b[\s\S]*?<\/script>/g, ''), 'id');
    assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), [], `ids repetidos em /${p.rota}`);
    for (const marco of ['<header', '<main', '<footer', 'href="#conteudo"']) assert.ok(h.includes(marco), `${marco} em /${p.rota}`);
  }
});

test('título e descrição únicos; canônico, hreflang e x-default corretos', () => {
  const titulos: string[] = [];
  const descricoes: string[] = [];
  for (const p of PAGINAS) {
    const h = ler(arquivo(p.rota));
    titulos.push(h.match(/<title>([^<]+)<\/title>/)![1]!);
    descricoes.push(meta(h, 'description')!);
    assert.ok(h.includes(`<link rel="canonical" href="${endereco(p.rota)}"`), `canônico /${p.rota}`);
    const pt = p.idioma === 'pt' ? p.rota : p.par;
    const en = p.idioma === 'en' ? p.rota : p.par;
    for (const [lang, rota] of [['pt-BR', pt], ['en', en], ['x-default', pt]] as const) assert.ok(h.includes(`<link rel="alternate" hreflang="${lang}" href="${endereco(rota)}"`), `hreflang ${lang} em /${p.rota}`);
  }
  assert.equal(new Set(titulos).size, titulos.length, 'títulos repetidos');
  // O estudo de caso usa o resumo do projeto; as demais descrições são próprias.
  assert.equal(new Set(descricoes).size, descricoes.length, 'descrições repetidas');
});

test('Open Graph e cartão de compartilhamento, com imagem de 1200 × 630', () => {
  for (const p of PAGINAS) {
    const h = ler(arquivo(p.rota));
    for (const chave of ['og:type', 'og:title', 'og:description', 'og:url', 'og:image', 'og:image:alt', 'og:locale', 'twitter:card', 'twitter:image']) assert.ok(meta(h, chave), `${chave} em /${p.rota}`);
    const nome = p.idioma === 'pt' ? 'og-image.png' : 'og-image-en.png';
    assert.equal(meta(h, 'og:image'), endereco(nome));
    const png = readFileSync(join(DIST, nome));
    assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1200, 630], nome);
  }
});

test('JSON-LD Person só com o que está confirmado; verificação do Google na página inicial', () => {
  for (const idioma of ['pt', 'en'] as const) {
    const h = ler(arquivo(rotas[idioma].home));
    const dados = JSON.parse(h.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1]!);
    assert.equal(dados['@type'], 'Person');
    assert.deepEqual(dados.sameAs, [site.github, site.linkedin]);
    for (const chave of ['telephone', 'email', 'alumniOf', 'hasCredential', 'knowsAbout']) assert.equal(dados[chave], undefined, chave);
    assert.ok(existsSync(join(DIST, new URL(dados.image).pathname.slice(BASE.length))));
  }
  const comVerificacao = PAGINAS.filter((p) => ler(arquivo(p.rota)).includes('google-site-verification'));
  assert.deepEqual(comVerificacao.map((p) => p.rota), ['']);
});

test('âncoras antigas e novas presentes nas páginas iniciais e em Sobre', () => {
  for (const idioma of ['pt', 'en'] as const) {
    const home = ler(arquivo(rotas[idioma].home));
    for (const id of [...Object.values(ancoras[idioma]), 'nardelli-barber', 'conteudo']) assert.ok(home.includes(` id="${id}"`), `#${id} (${idioma})`);
    const sobre = ler(arquivo(rotas[idioma].sobre));
    for (const id of ['experiencia', 'cv']) assert.ok(sobre.includes(` id="${id}"`), `#${id} (${idioma})`);
  }
});

test('nenhum link, arquivo ou âncora interna quebrada', () => {
  assert.deepEqual(linksQuebrados(DIST, ORIGEM, BASE), []);
});

test('toda imagem tem largura, altura e texto alternativo', () => {
  for (const p of PAGINAS) {
    for (const [img] of ler(arquivo(p.rota)).matchAll(/<img\b[^>]*>/g)) {
      for (const a of ['width', 'height', 'alt', 'src']) assert.match(img, new RegExp(`\\s${a}="[^"]+"`), `${a} em /${p.rota}: ${img.slice(0, 80)}`);
    }
  }
});

test('nenhum recurso de terceiros é carregado', () => {
  for (const f of listar(DIST).filter((x) => /\.(html|css)$/.test(x))) {
    const c = ler(f);
    const carregados = [
      ...[...c.matchAll(/<(?:img|script|source|iframe|video|audio)\b[^>]*\ssrc="([^"]+)"/g)].map((m) => m[1]!),
      ...[...c.matchAll(/<link\b[^>]*rel="(?:stylesheet|preload|modulepreload|icon|apple-touch-icon|preconnect|dns-prefetch)"[^>]*>/g)].flatMap((m) => atributo(m[0], 'href')),
      ...[...c.matchAll(/url\(\s*['"]?([^'")]+)/g)].map((m) => m[1]!),
      ...[...c.matchAll(/@import\s+['"]([^'"]+)/g)].map((m) => m[1]!),
    ];
    assert.deepEqual(carregados.filter((u) => /^(https?:)?\/\//.test(u)), [], f);
  }
  for (const f of listar(DIST).filter((x) => x.endsWith('.js'))) assert.doesNotMatch(ler(f), /\bfetch\(|XMLHttpRequest|sendBeacon/, f);
});

test('links externos só para os destinos aprovados', () => {
  const permitidos = [site.github, site.linkedin, ...PROJETOS.flatMap((p) => [p.site, p.repositorio, p.video?.url]).filter(Boolean)];
  for (const p of PAGINAS) {
    const externos = referencias(ler(arquivo(p.rota))).filter((u) => /^https?:/.test(u) && !u.startsWith(ORIGEM));
    assert.deepEqual(externos.filter((u) => !permitidos.includes(u)), [], p.rota);
    for (const [a] of ler(arquivo(p.rota)).matchAll(/<a\b[^>]*target="_blank"[^>]*>/g)) assert.match(a, /rel="noopener noreferrer"/);
  }
});

test('currículos: do idioma certo, com autor e sem dado pessoal', async () => {
  const TITULOS = { pt: /Formação[\s\S]*Idiomas/, en: /Education[\s\S]*Languages/ };
  for (const idioma of ['pt', 'en'] as const) {
    const dados = readFileSync(join(DIST, site.curriculos[idioma].arquivo));
    assert.deepEqual(await problemasDoPdf(dados, site.nome, site.email, idioma), [], idioma);
    const tarefa = getDocument({ data: new Uint8Array(dados), verbosity: 0 });
    const doc = await tarefa.promise;
    const itens = (await (await doc.getPage(1)).getTextContent()).items.filter((x) => 'str' in x) as { str: string; hasEOL: boolean }[];
    assert.match(itens.map((x) => x.str + (x.hasEOL ? '\n' : '')).join(''), TITULOS[idioma], idioma);
    assert.equal(doc.numPages, 1, idioma);
    await tarefa.destroy();
  }
});

test('formação nas páginas: conclusão prevista nos dois idiomas, sem o semestre atual', () => {
  for (const [idioma, ...trechos] of [['pt', 'Previsão: dez. 2027', 'Bacharelado em Ciência da Computação'], ['en', 'Expected Dec 2027', 'Bachelor’s Degree in Computer Science']] as const) {
    for (const rota of [rotas[idioma].home, rotas[idioma].sobre]) for (const t of trechos) assert.ok(ler(arquivo(rota)).includes(t), `${idioma} ${rota}: ${t}`);
  }
  for (const p of PAGINAS) assert.doesNotMatch(ler(arquivo(p.rota)), /\d\s*(º|st|nd|rd|th)\s+(semestre|semester)/i, p.rota);
});

test('currículos publicados sem alteração, nos endereços e nomes de download de antes', () => {
  assert.deepEqual(Object.values(site.curriculos).map((cv) => cv.arquivo), ['resume/gustavo-avelino-sanchez-pt.pdf', 'resume/gustavo-avelino-sanchez-en.pdf']);
  for (const cv of Object.values(site.curriculos)) assert.equal(sha256(join(DIST, cv.arquivo)), sha256(join('public', cv.arquivo)));
  for (const idioma of ['pt', 'en'] as const) {
    const sobre = ler(arquivo(rotas[idioma].sobre));
    for (const cv of Object.values(site.curriculos)) assert.ok(sobre.includes(`href="${BASE}${cv.arquivo}" download="${cv.baixarComo}"`), `${cv.baixarComo} (${idioma})`);
    assert.ok(ler(arquivo(rotas[idioma].home)).includes(`download="${site.curriculos[idioma].baixarComo}"`));
  }
});

test('sitemap lista exatamente as páginas; robots coerente com o tipo de build', () => {
  const mapa = ler('sitemap.xml');
  const locs = [...mapa.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]).sort();
  assert.deepEqual(locs, PAGINAS.map((p) => endereco(p.rota)).sort());
  assert.match(ler('robots.txt'), PUBLICO ? /Allow: \/\s+Sitemap: https:\/\// : /Disallow: \//);
});

test('a prévia privada se identifica; o build público não tem marcas de prévia', () => {
  assert.equal(existsSync(join(DIST, 'PREVIA-PRIVADA.txt')), !PUBLICO);
  for (const p of PAGINAS) {
    const h = ler(arquivo(p.rota));
    assert.equal(h.includes('data-previa-privada'), !PUBLICO, p.rota);
    assert.equal(meta(h, 'robots')?.includes('noindex') ?? false, !PUBLICO, p.rota);
  }
  assert.equal(meta(ler('404.html'), 'robots')?.includes('noindex'), true);
});

test('nada proibido ou sensível no artefato', () => {
  for (const f of listar(DIST)) {
    if (f !== 'PREVIA-PRIVADA.txt') assert.doesNotMatch(f, ARQUIVOS_SENSIVEIS);
    if (!ehTexto(f)) continue;
    for (const [nome, re] of PROIBIDOS) assert.doesNotMatch(ler(f), re, `${nome} em ${f}`);
  }
});

test('toda imagem, fonte e PDF do site é, byte a byte, um material do manifesto', () => {
  const registrados = new Set(lerManifesto('.').map((m) => m.sha256));
  const desconhecidos = listar(DIST).filter((f) => EH_MATERIAL.test(f) && !registrados.has(sha256(join(DIST, f))));
  assert.deepEqual(desconhecidos, []);
});

test('endereço antigo de captura só responde quando o substituto está aprovado', () => {
  for (const m of lerManifesto('.')) {
    for (const url of m.urlsAntigas ?? []) {
      const aprovado = m.aprovacao === 'aprovado';
      assert.equal(existsSync(join(DIST, url)), aprovado, url);
      if (aprovado) assert.equal(sha256(join(DIST, url)), m.sha256, url);
    }
  }
});

test('capturas de demonstração aparecem com o aviso de dados fictícios', () => {
  for (const p of PAGINAS.filter((x) => ['home', 'projetos', 'caso'].includes(x.nome))) {
    const h = ler(arquivo(p.rota));
    assert.match(h, p.idioma === 'pt' ? /fictíci/i : /fictional/i, p.rota);
    for (const [figura] of h.matchAll(/<figure\b[\s\S]*?<\/figure>/g)) if (figura.includes('<img') && figura.includes('data-ampliar')) assert.match(figura, /tela__aviso/, p.rota);
  }
});

test('HTML válido', async () => {
  const validador = new HtmlValidate({
    extends: ['html-validate:recommended'],
    rules: {
      // Estilo de escrita do gerador, não validade.
      'doctype-style': 'off',
      'void-style': 'off',
      'attribute-boolean-style': 'off',
      'no-inline-style': 'off',
      'no-trailing-whitespace': 'off',
      'long-title': 'off',
      'tel-non-breaking': 'off',
      'no-redundant-role': 'off',
      'prefer-native-element': 'off',
    },
  });
  const erros: string[] = [];
  for (const f of listar(DIST).filter((x) => x.endsWith('.html'))) {
    const r = await validador.validateString(ler(f));
    erros.push(...r.results.flatMap((x) => x.messages.map((m) => `${f}:${m.line}:${m.column} ${m.ruleId}: ${m.message}`)));
  }
  assert.deepEqual(erros, []);
});
