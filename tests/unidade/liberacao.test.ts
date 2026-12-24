import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, test } from 'node:test';
import sharp from 'sharp';
import { pendenciasDasFontes, pendenciasDoArtefato } from '../../ferramentas/liberacao.ts';
import type { Material } from '../../ferramentas/materiais.ts';
import { problemasDoPdf } from '../../ferramentas/pdf.ts';
import { site } from '../../src/data/site.ts';
import { pdfDeTeste } from '../apoio/pdf.ts';

const ORIGEM = 'https://exemplo.invalid';
const criadas: string[] = [];
after(() => criadas.forEach((d) => rmSync(d, { recursive: true, force: true })));

type Arquivos = Record<string, string | Buffer>;
function arvore(arquivos: Arquivos) {
  const raiz = mkdtempSync(join(tmpdir(), 'portfolio-lib-'));
  criadas.push(raiz);
  for (const [caminho, conteudo] of Object.entries(arquivos)) {
    mkdirSync(dirname(join(raiz, caminho)), { recursive: true });
    writeFileSync(join(raiz, caminho), conteudo);
  }
  return raiz;
}

const hash = (c: string | Buffer) => createHash('sha256').update(c).digest('hex');
const aprovado = (caminho: string, conteudo: string | Buffer, tipo: Material['tipo'] = 'captura'): Material => ({
  id: caminho,
  caminho,
  tipo,
  projeto: 'p',
  variante: null,
  largura: null,
  altura: null,
  sha256: hash(conteudo),
  revisao: 'revisado',
  aprovacao: 'aprovado',
  pendencias: [],
  origem: 'teste',
});

const BLOQUEADO = 'captura provisória de exemplo';
const confirmacoes = {
  publicacaoAprovada: true,
  capturasDefinitivasAprovadas: true,
  dadosVisiveisNasCapturasConferidos: true,
  indicadoresFinanceirosAutorizados: true,
  curriculosRevisados: true,
  validacaoEmDispositivoReal: true,
  auditoriaFinal: true,
  workflowRemotoConferido: true,
};

interface Cenario {
  liberacao: any;
  projeto: any;
  materiais: Material[];
  arquivos: Arquivos;
}

/** Repositório mínimo com tudo resolvido; `mudar` estraga uma coisa. */
function fontes(mudar: (c: Cenario) => void = () => {}) {
  const c: Cenario = {
    liberacao: { liberado: true, confirmacoes: { ...confirmacoes }, projetosAutorizados: { p: true } },
    projeto: { publicado: true, imagens: [{ desktop: { fontes: ['../../assets/img/a.webp'] } }] },
    materiais: [aprovado('src/assets/img/a.webp', 'computador')],
    arquivos: { 'src/assets/img/a.webp': 'computador' },
  };
  mudar(c);
  return arvore({
    'liberacao.json': JSON.stringify(c.liberacao),
    'src/content/projetos/p.json': JSON.stringify(c.projeto),
    'ferramentas/materiais.json': JSON.stringify({ materiais: c.materiais }),
    'ferramentas/materiais-bloqueados.json': JSON.stringify([{ sha256: hash('provisorio'), motivo: BLOQUEADO }]),
    ...c.arquivos,
  });
}

test('com tudo resolvido não sobra pendência nas fontes', () => {
  assert.deepEqual(pendenciasDasFontes(fontes()), []);
});

test('cada condição bloqueia sozinha', () => {
  const casos: [RegExp, Parameters<typeof fontes>[0]][] = [
    [/liberação desligada/, (c) => (c.liberacao.liberado = false)],
    [/publicação ainda não foi aprovada/, (c) => (c.liberacao.confirmacoes.publicacaoAprovada = false)],
    [/capturas definitivas/, (c) => (c.liberacao.confirmacoes.capturasDefinitivasAprovadas = false)],
    [/preços e informações comerciais/, (c) => delete c.liberacao.confirmacoes.dadosVisiveisNasCapturasConferidos],
    [/indicadores financeiros/, (c) => {
      c.materiais[0]!.contem = ['indicadores-financeiros'];
      c.liberacao.confirmacoes.indicadoresFinanceirosAutorizados = false;
    }],
    [/currículos não foram revisados/, (c) => (c.liberacao.confirmacoes.curriculosRevisados = 'sim')],
    [/aparelho real/, (c) => (c.liberacao.confirmacoes.validacaoEmDispositivoReal = false)],
    [/auditoria final/, (c) => (c.liberacao.confirmacoes.auditoriaFinal = false)],
    [/workflow remoto/, (c) => (c.liberacao.confirmacoes.workflowRemotoConferido = false)],
    [/autorização para publicar/, (c) => (c.liberacao.projetosAutorizados = {})],
    [/projeto de teste/, (c) => (c.projeto.nome = 'FIXTURE-DE-TESTE')],
  ];
  for (const [esperado, mudar] of casos) {
    const p = pendenciasDasFontes(fontes(mudar));
    assert.equal(p.length, 1, `${esperado}: ${p.join(' | ')}`);
    assert.match(p[0]!, esperado);
  }
});

test('o manifesto reprova arquivo alterado, desconhecido, pendente, não autorizado, ausente ou sem uso', () => {
  const casos: [RegExp, Parameters<typeof fontes>[0]][] = [
    [/alterado depois do registro/, (c) => (c.arquivos['src/assets/img/a.webp'] = 'recomprimido')],
    [/não registrado no manifesto/, (c) => (c.arquivos['src/assets/img/b.webp'] = 'outra')],
    [/não registrado no manifesto/, (c) => (c.arquivos['public/solta.png'] = 'solta')],
    [/material sem aprovação[\s\S]*precos/, (c) => Object.assign(c.materiais[0]!, { aprovacao: 'pendente', pendencias: ['precos'] })],
    [/aprovado sem revisão ou com pendências/, (c) => (c.materiais[0]!.pendencias = ['bairro'])],
    [/aprovado sem revisão ou com pendências/, (c) => (c.materiais[0]!.revisao = 'provisorio')],
    [/não autorizado/, (c) => (c.materiais[0]!.aprovacao = 'nao-autorizado')],
    [/registrado no manifesto, mas não existe/, (c) => c.materiais.push(aprovado('src/assets/img/sumiu.webp', 'x'))],
    [/citado no conteúdo, mas não existe/, (c) => (c.projeto.imagens[0].mobile = { fontes: ['../../assets/img/a-celular.webp'] })],
    [/captura que nenhum projeto usa/, (c) => {
      c.arquivos['src/assets/img/antiga.webp'] = 'antiga';
      c.materiais.push(aprovado('src/assets/img/antiga.webp', 'antiga'));
    }],
    [new RegExp(BLOQUEADO), (c) => {
      c.arquivos['public/x.webp'] = 'provisorio';
      c.materiais.push(aprovado('public/x.webp', 'provisorio', 'foto'));
    }],
  ];
  for (const [esperado, mudar] of casos) assert.match(pendenciasDasFontes(fontes(mudar)).join('\n'), esperado);
});

const pagina = (extra = '', cabeca = '') =>
  `<title>T</title><meta name="description" content="d" /><link rel="canonical" href="${ORIGEM}/" /><meta property="og:image" content="${ORIGEM}/og.png" />${cabeca}<body>${extra}</body>`;

test('o site gerado é conferido de novo, sem depender das marcações', async () => {
  const og = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#000' } }).png().toBuffer();
  const comExif = await sharp(og).jpeg().withExif({ IFD0: { Artist: 'Alguém' } }).toBuffer();
  const cv = pdfDeTeste({ autor: site.nome });
  const raiz = fontes((c) => c.materiais.push(aprovado('public/og.png', og, 'compartilhamento'), aprovado('public/cv.pdf', cv, 'curriculo'), aprovado('public/exif.jpg', comExif, 'foto')));
  const conferir = async (arquivos: Arquivos) => {
    const dist = arvore({ 'index.html': pagina(), 'og.png': og, ...arquivos });
    return (await pendenciasDoArtefato(raiz, dist, ORIGEM)).join('\n');
  };
  assert.equal(await conferir({}), '');
  assert.equal(await conferir({ 'cv.pdf': cv }), '');
  const casos: [RegExp, Arquivos][] = [
    [/prévia privada/, { 'PREVIA-PRIVADA.txt': 'x' }],
    [/não pode ser publicado/, { '.env': 'A=1' }],
    [/não pode ser publicado/, { 'js/app.js.map': '{}' }],
    [new RegExp(BLOQUEADO), { 'img.webp': 'provisorio' }],
    [/nenhum material aprovado/, { 'img.webp': 'desconhecida' }],
    [/EXIF, XMP ou IPTC/, { 'exif.jpg': comExif }],
    [/Instagram/, { 'index.html': pagina('<p>instagram.com/x</p>') }],
    [/WhatsApp/, { 'index.html': pagina('<p>wa.me/5511</p>') }],
    [/telefone/, { 'index.html': pagina('<p>(11) 91234-5678</p>') }],
    [/caminho local/, { 'a.js': 'const p = "C:\\\\Users\\\\x"' }],
    [/endereço de desenvolvimento/, { 'a.js': 'fetch("http://localhost:3000")' }],
    [/segredo/, { 'a.js': 'x="mongodb+srv://u:s@host/db"' }],
    [/controle de protótipo/, { 'index.html': pagina('<div data-capa="b"></div>') }],
    [/aviso de prévia privada/, { 'index.html': pagina('<aside data-previa-privada></aside>') }],
    [/captura provisória/, { 'index.html': pagina('<p>Capturas provisórias</p>') }],
    [/noindex/, { 'index.html': pagina('', '<meta name="robots" content="noindex" />') }],
    [/sem título/, { 'index.html': pagina().replace('<title>T</title>', '') }],
    [/canônico/, { 'index.html': pagina().replace('rel="canonical"', 'rel="x"') }],
    [/imagem de compartilhamento/, { 'index.html': pagina().replace('/og.png', '/outra.png') }],
    [/não existe/, { 'index.html': pagina('<a href="/sumiu/">x</a>') }],
    [/não informa o autor/, { 'cv.pdf': pdfDeTeste() }],
    [/autor gravado no PDF/, { 'cv.pdf': pdfDeTeste({ autor: 'Outra Pessoa' }) }],
  ];
  for (const [esperado, arquivos] of casos) assert.match(await conferir(arquivos), esperado);
});

test('metadados de PDF: lidos de verdade, em qualquer codificação', async () => {
  const ver = async (o: Parameters<typeof pdfDeTeste>[0]) => (await problemasDoPdf(pdfDeTeste(o), site.nome, site.email)).join('\n');
  assert.equal(await ver({ autor: site.nome }), '');
  assert.equal(await ver({ autorUtf16: site.nome }), '');
  assert.equal(await ver({ autor: site.nome, autorXmp: site.nome, texto: site.email }), '');
  assert.match(await ver({}), /não informa o autor/);
  assert.match(await ver({ autorUtf16: 'Outra Pessoa' }), /autor gravado no PDF/);
  assert.match(await ver({ autor: site.nome, autorXmp: 'Outra Pessoa' }), /XMP/);
  assert.match(await ver({ autor: site.nome, texto: 'fale com outra.pessoa@exemplo.com' }), /e-mail que não é o do site/);
  assert.match(await ver({ autor: site.nome, texto: 'Telefone (11) 91234-5678' }), /telefone no texto/);
  assert.match((await problemasDoPdf(Buffer.from('isto não é um PDF'), site.nome, site.email)).join(), /não foi possível ler/);
});

test('dado pessoal, link e idioma no PDF', async () => {
  const ver = async (o: Parameters<typeof pdfDeTeste>[0], idioma?: string) => (await problemasDoPdf(pdfDeTeste({ autor: site.nome, ...o }), site.nome, site.email, idioma)).join('\n');
  // O telefone partido em vários trechos (dois espaços) já passou despercebido uma vez.
  for (const texto of ['(11)  91234-5678', '(11) 91234 - 5678', '11 91234-5678', '11912345678', '+55 11 91234-5678']) assert.match(await ver({ texto }), /telefone/, texto);
  for (const [rotulo, texto] of [['CPF', 'CPF 123.456.789-09'], ['RG', 'RG: 12.345.678-9'], ['CEP', 'Rua X, 01234-000'], ['data de nascimento', 'Data de nascimento: 01/01/2000']] as const) assert.match(await ver({ texto }), new RegExp(rotulo), texto);
  assert.match(await ver({ link: 'https://wa.me/5511912345678' }), /WhatsApp nos links/);
  assert.match(await ver({ link: 'tel:+5511912345678' }), /telefone nos links/);
  assert.match(await ver({ link: 'https://www.instagram.com/x' }), /Instagram nos links/);
  assert.match(await ver({ link: 'mailto:outra.pessoa@exemplo.com' }), /e-mail que não é o do site nos links/);
  assert.equal(await ver({ link: `mailto:${site.email}`, texto: '2016 - 2022; 2024 - dez/2027' }), '');
  assert.equal(await ver({ idioma: 'pt-BR' }, 'pt'), '');
  assert.equal(await ver({ idioma: 'en-US' }, 'en'), '');
  assert.match(await ver({ idioma: 'en-US' }, 'pt'), /idioma declarado/);
  assert.match(await ver({}, 'en'), /idioma declarado/);
});

test('currículo no site: idioma da versão, nada privado, nada editável', async () => {
  const pt = site.curriculos.pt.arquivo;
  const certo = pdfDeTeste({ autor: site.nome, idioma: 'pt-BR' });
  const trocado = pdfDeTeste({ autor: site.nome, idioma: 'en-US' });
  const raiz = fontes((c) => c.materiais.push(aprovado(`public/${pt}`, certo, 'curriculo'), aprovado('public/resume/outro.pdf', trocado, 'curriculo')));
  const og = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#000' } }).png().toBuffer();
  const conferir = async (arquivos: Arquivos, html = '') => (await pendenciasDoArtefato(raiz, arvore({ 'index.html': pagina(html), 'og.png': og, ...arquivos }), ORIGEM)).filter((x) => !x.startsWith('og.png')).join('\n');
  assert.equal(await conferir({ [pt]: certo }), '');
  assert.match(await conferir({ [pt]: trocado }), /idioma declarado/);
  assert.match(await conferir({}, `<a href="/${pt}">CV</a>`), /não existe/);
  assert.match(await conferir({ 'resume/PRIVADO_Curriculo_PT_candidaturas.pdf': certo }), /currículo privado/);
  assert.match(await conferir({ 'resume/Resume_EN_applications.pdf': certo }), /currículo privado/);
  assert.match(await conferir({ 'resume/Curriculo.docx': 'x' }), /não pode ser publicado/);
});

test('autorização sobre indicadores financeiros: exigida só quando há material que dependa dela', () => {
  const sem = (mudar: (c: Cenario) => void = () => {}) =>
    pendenciasDasFontes(fontes((c) => {
      c.liberacao.confirmacoes.indicadoresFinanceirosAutorizados = false;
      mudar(c);
    })).join('\n');
  assert.equal(sem(), '');
  assert.match(sem((c) => (c.materiais[0]!.contem = ['indicadores-financeiros'])), /indicadores financeiros/);
  assert.match(sem((c) => (c.materiais[0]!.id = 'p/caso-10-relatorios')), /indicadores financeiros/);
  assert.equal(sem((c) => (c.materiais[0]!.contem = ['precos', 'bairro'])), '');
});

test('este repositório: fechado enquanto "liberado" for falso; aberto só sem nenhuma pendência', () => {
  const { liberado } = JSON.parse(readFileSync('liberacao.json', 'utf8'));
  const p = pendenciasDasFontes(process.cwd());
  if (liberado === true) assert.deepEqual(p, []);
  else assert.ok(p.join('\n').includes('liberação desligada'));
});
