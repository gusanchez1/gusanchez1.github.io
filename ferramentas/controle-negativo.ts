/**
 * Controles negativos: quebra uma coisa de cada vez numa cópia descartável e exige que o teste certo reprove.
 * Um controle só vale se a mesma verificação passar na cópia intacta.
 *   npm run test:negativo
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { site } from '../src/data/site.ts';
import { pdfDeTeste } from '../tests/apoio/pdf.ts';
import { criarCopia } from './copia.ts';
import { atualizar, gravar } from './manifesto.ts';
import { lerManifesto, type Material } from './materiais.ts';
import { versaoDe } from './versao.ts';

type Copia = ReturnType<typeof criarCopia>;
interface Controle {
  nome: string;
  quebrar: (c: Copia) => void | Promise<void>;
  /** Devolve a saída da verificação e se ela passou. */
  verificar: (c: Copia) => { ok: boolean; saida: string };
  /** Trecho que a falha precisa conter, para não valer uma falha por outro motivo. */
  esperado: RegExp;
  /** Parte do estado "tudo aprovado", em que o build público passaria se nada fosse quebrado. */
  aprovado?: boolean;
}

const testesDoSite = (c: Copia) => c.rodar(['--test', 'tests/dist/site.test.ts']);
const testesUnidade = (c: Copia) => c.rodar(['--test', 'tests/unidade/conteudo.test.ts']);
const comBuild = (depois: (c: Copia) => { ok: boolean; saida: string }) => (c: Copia) => {
  const b = c.build();
  return b.ok ? depois(c) : b;
};
/** Testes de navegador (Chromium) contra o dist da cópia, executados pelo projeto original. */
const navegador = (filtro: string) =>
  comBuild((c) => {
    const r = spawnSync(process.execPath, ['node_modules/@playwright/test/cli.js', 'test', '--project=chromium', '--grep', filtro], { encoding: 'utf8', timeout: 240_000, env: { ...process.env, DIST: c.dist, PORTA: '4329' } });
    return { ok: r.status === 0, saida: `${r.stdout}\n${r.stderr}`.replace(/\x1b\[[0-9;]*m/g, '') };
  });

const IMG = 'src/assets/img/nardelli';
const publico = (c: Copia) => c.build({ PORTFOLIO_PUBLICO: '1' });
const quadrado = () => sharp({ create: { width: 8, height: 8, channels: 3, background: '#d9e8f8' } }).png().toBuffer();

const CONTROLES: Controle[] = [
  {
    nome: 'link interno quebrado',
    quebrar: (c) => c.editar('src/components/Rodape.astro', '</footer>', '<a href="/nao-existe/">x</a></footer>'),
    verificar: comBuild(testesDoSite),
    esperado: /não existe: \/nao-existe\//,
  },
  {
    nome: 'chave de tradução faltando',
    quebrar: (c) => c.editar('src/i18n/en.ts', /\n\s+estudoDeCaso: 'Case study',/, ''),
    verificar: testesUnidade,
    esperado: /estudoDeCaso/,
  },
  {
    nome: 'âncora antiga removida',
    quebrar: (c) => c.editar('src/views/Home.astro', /id=\{a\.tecnologias\}/, ''),
    verificar: comBuild(testesDoSite),
    esperado: /#tecnologias|âncora não existe/,
  },
  {
    nome: 'imagem ausente',
    quebrar: (c) => rmSync(join(c.dir, `${IMG}/vitrine-3-painel-desktop-960w.webp`)),
    verificar: (c) => c.build(),
    esperado: /vitrine-3-painel-desktop-960w/,
  },
  {
    nome: 'contraste insuficiente',
    quebrar: (c) => c.editar('src/styles/tokens.css', /--muted: #4a5a72/i, '--muted: #9aa8bc'),
    verificar: navegador('axe · home · pt · light · 1280'),
    esperado: /color-contrast/,
  },
  {
    nome: 'controle sem nome acessível',
    quebrar: (c) => c.editar('src/components/DialogoImagem.astro', ' aria-label={t.fecharImagem}', ''),
    verificar: navegador('axe com menu aberto e com imagem ampliada · pt · light'),
    esperado: /button-name/,
  },
  {
    nome: 'projeto de teste dentro do build',
    quebrar: (c) => {
      const fixture = JSON.parse(readFileSync(join(c.dir, 'tests/fixtures/projeto-fixture.json'), 'utf8'));
      writeFileSync(join(c.dir, 'src/content/projetos/fixture.json'), JSON.stringify(fixture));
    },
    verificar: comBuild(testesDoSite),
    esperado: /FIXTURE-DE-TESTE|projeto de teste/,
  },
  {
    nome: 'cópia falha e a página afirma que copiou',
    quebrar: (c) => c.editar('src/scripts/copiar.ts', 'const ok = await copiar(botao.dataset.copia!);', 'await copiar(botao.dataset.copia!);\n    const ok = true;'),
    verificar: navegador('falha: não afirma que copiou'),
    esperado: /Não foi copiado|Not copied/,
  },
  {
    nome: 'metadado ausente (canônico)',
    quebrar: (c) => c.editar('src/layouts/Base.astro', /<link rel="canonical"[^>]*\/>/, ''),
    verificar: comBuild(testesDoSite),
    esperado: /canônico/,
  },
  {
    nome: 'material pendente tentando passar pela liberação',
    // Todas as marcações ligadas, mas os currículos sem aprovação.
    quebrar: (c) => {
      ligarMarcacoes(c);
      mudarMateriais(c, (m) => m.tipo === 'curriculo' && Object.assign(m, PENDENTE));
    },
    verificar: publico,
    esperado: /material sem aprovação: gustavo-avelino-sanchez-pt/,
  },
  {
    nome: 'build público direto, com a chave de liberação desligada',
    quebrar: (c) => {
      ligarMarcacoes(c);
      c.editar('liberacao.json', '"liberado": true', '"liberado": false');
    },
    verificar: publico,
    esperado: /Liberação pública bloqueada[\s\S]*liberação desligada/,
  },
  {
    nome: 'arquivo aprovado e depois alterado',
    aprovado: true,
    quebrar: async (c) => {
      const f = join(c.dir, `${IMG}/caso-05-agenda-semana-960w.webp`);
      writeFileSync(f, await sharp(readFileSync(f)).webp({ quality: 60 }).toBuffer());
    },
    verificar: publico,
    esperado: /caso-05-agenda-semana-960w\.webp: arquivo alterado depois do registro/,
  },
  {
    nome: 'imagem não registrada no manifesto',
    aprovado: true,
    quebrar: async (c) => writeFileSync(join(c.dir, 'public/solta.png'), await quadrado()),
    verificar: publico,
    esperado: /public\/solta\.png: arquivo não registrado/,
  },
  {
    nome: 'imagem provisória na pasta pública',
    aprovado: true,
    quebrar: async (c) => {
      writeFileSync(join(c.dir, 'public/provisoria.png'), await quadrado());
      gravar(c.dir, (await atualizar(c.dir)).materiais);
    },
    verificar: publico,
    esperado: /material sem aprovação: provisoria/,
  },
  {
    nome: 'material com aprovação pendente',
    aprovado: true,
    quebrar: (c) => mudarMateriais(c, (m) => m.caminho.includes('caso-08-horarios-fixos') && Object.assign(m, { aprovacao: 'pendente', pendencias: ['precos'] })),
    verificar: publico,
    esperado: /material sem aprovação: nardelli\/caso-08-horarios-fixos[^\n]*precos/,
  },
  {
    nome: 'versão de celular ausente',
    aprovado: true,
    quebrar: (c) => rmSync(join(c.dir, `${IMG}/vitrine-3-painel-mobile-780w.webp`)),
    verificar: publico,
    esperado: /vitrine-3-painel-mobile-780w/,
  },
  {
    nome: 'endereço antigo apontando para material sem aprovação',
    quebrar: (c) => mudarMateriais(c, (m) => Object.assign(m, m.urlsAntigas ? (m.caminho.includes('painel') ? PENDENTE : { revisao: 'revisado', aprovacao: 'aprovado', pendencias: [] }) : {})),
    // O painel segue pendente: o endereço antigo dele não pode responder. Os aprovados respondem.
    verificar: comBuild((c) => {
      const antigos = lerManifesto(c.dir).flatMap((m) => (m.urlsAntigas ?? []).map((url) => ({ url, aprovado: m.aprovacao === 'aprovado', existe: existsSync(join(c.dist, url)) })));
      const certo = antigos.length === 4 && antigos.every((a) => a.existe === a.aprovado) && antigos.some((a) => !a.aprovado);
      return { ok: !certo, saida: certo ? 'endereço do painel ausente; os 3 aprovados presentes' : JSON.stringify(antigos) };
    }),
    esperado: /endereço do painel ausente; os 3 aprovados presentes/,
  },
  {
    nome: 'PDF sem autor',
    aprovado: true,
    quebrar: (c) => trocarPdfs(c, {}),
    verificar: publico,
    esperado: /o PDF não informa o autor/,
  },
  {
    nome: 'PDF com autor incorreto',
    aprovado: true,
    quebrar: (c) => trocarPdfs(c, { autor: 'Outra Pessoa' }),
    verificar: publico,
    esperado: /o autor gravado no PDF não é o nome do site/,
  },
  {
    nome: 'currículo com o idioma trocado',
    aprovado: true,
    quebrar: (c) => trocarPdfs(c, { autor: site.nome, idioma: 'en-US' }),
    verificar: publico,
    esperado: /gustavo-avelino-sanchez-pt\.pdf: o idioma declarado no PDF não é o desta versão/,
  },
  {
    nome: 'currículo com telefone',
    aprovado: true,
    quebrar: (c) => trocarPdfs(c, { autor: site.nome, texto: '(11)  91234-5678' }),
    verificar: publico,
    esperado: /telefone no texto do PDF/,
  },
  {
    nome: 'link de currículo quebrado',
    quebrar: (c) => rmSync(join(c.dir, 'public', site.curriculos.pt.arquivo)),
    verificar: comBuild(testesDoSite),
    esperado: /não existe: \/resume\/gustavo-avelino-sanchez-pt\.pdf/,
  },
  {
    nome: 'currículo não registrado no manifesto',
    aprovado: true,
    quebrar: (c) => writeFileSync(join(c.dir, 'public/resume/outra-versao.pdf'), pdfDeTeste({ autor: site.nome })),
    verificar: publico,
    esperado: /public\/resume\/outra-versao\.pdf: arquivo não registrado/,
  },
  {
    nome: 'currículo alterado depois de aprovado',
    aprovado: true,
    quebrar: (c) => writeFileSync(join(c.dir, 'public', site.curriculos.en.arquivo), pdfDeTeste({ autor: site.nome, idioma: 'en-US', texto: 'outra versão' })),
    verificar: publico,
    esperado: /gustavo-avelino-sanchez-en\.pdf: arquivo alterado depois do registro/,
  },
  {
    nome: 'currículo privado dentro do site, mesmo registrado e aprovado',
    aprovado: true,
    quebrar: async (c) => {
      writeFileSync(join(c.dir, 'public/resume/PRIVADO_Curriculo_PT_candidaturas.pdf'), pdfDeTeste({ autor: site.nome, texto: '(11) 91234-5678' }));
      gravar(c.dir, (await atualizar(c.dir)).materiais);
      mudarMateriais(c, (m) => Object.assign(m, { revisao: 'revisado', aprovacao: 'aprovado', pendencias: [] }));
    },
    verificar: publico,
    esperado: /PRIVADO_Curriculo_PT_candidaturas\.pdf: currículo privado não pode ir para o site/,
  },
  {
    nome: 'material financeiro dos dois projetos presente sem autorização',
    aprovado: true,
    quebrar: (c) => c.editar('liberacao.json', '"indicadoresFinanceirosAutorizados": true', '"indicadoresFinanceirosAutorizados": false'),
    verificar: publico,
    esperado: /indicadores financeiros/,
  },
  {
    nome: 'financeiro só no Nardelli, sem autorização',
    aprovado: true,
    quebrar: (c) => {
      semAutorizacaoFinanceira(c);
      retirarPilotagem(c);
    },
    verificar: publico,
    esperado: /indicadores financeiros/,
  },
  {
    nome: 'financeiro só no Pilotagem, sem autorização',
    aprovado: true,
    quebrar: (c) => {
      semAutorizacaoFinanceira(c);
      retirarFinanceiroDoNardelli(c);
    },
    verificar: publico,
    esperado: /indicadores financeiros/,
  },
  {
    nome: 'material financeiro retirado: a falta da autorização não bloqueia',
    aprovado: true,
    quebrar: (c) => {
      semAutorizacaoFinanceira(c);
      retirarFinanceiroDoNardelli(c);
      retirarPilotagem(c);
    },
    verificar: (c) => {
      const b = publico(c);
      return { ok: !b.ok, saida: b.ok ? 'build público aceito sem o material financeiro' : b.saida };
    },
    esperado: /build público aceito sem o material financeiro/,
  },
  ...['nardelli-barber', 'pilotagem'].map((id): Controle => ({
    nome: `projeto sem autorização: ${id}`,
    aprovado: true,
    quebrar: (c) => c.editar('liberacao.json', `"${id}": true`, `"${id}": false`),
    verificar: publico,
    esperado: new RegExp(`${id}: autorização para publicar não confirmada`),
  })),
  {
    nome: 'imagem do Pilotagem ausente',
    aprovado: true,
    quebrar: (c) => rmSync(join(c.dir, 'src/assets/img/pilotagem/venda-pacote-960w.webp')),
    verificar: publico,
    esperado: /venda-pacote-960w/,
  },
  {
    nome: 'material do Pilotagem com aprovação pendente',
    aprovado: true,
    quebrar: (c) => mudarMateriais(c, (m) => m.id === 'pilotagem/auditoria' && Object.assign(m, PENDENTE)),
    verificar: publico,
    esperado: /material sem aprovação: pilotagem\/auditoria/,
  },
  {
    nome: 'artefato público sem autorização final',
    aprovado: true,
    quebrar: (c) => c.editar('liberacao.json', '"publicacaoAprovada": true', '"publicacaoAprovada": false'),
    verificar: publico,
    esperado: /a publicação ainda não foi aprovada/,
  },
];

const PENDENTE = { aprovacao: 'pendente' as const, pendencias: ['aprovacao-final'] };

function ligarMarcacoes(c: Copia) {
  const arquivo = join(c.dir, 'liberacao.json');
  const config = JSON.parse(readFileSync(arquivo, 'utf8'));
  config.liberado = true;
  for (const k of Object.keys(config.confirmacoes)) config.confirmacoes[k] = true;
  for (const k of Object.keys(config.projetosAutorizados)) config.projetosAutorizados[k] = true;
  writeFileSync(arquivo, JSON.stringify(config, null, 2));
}

function semAutorizacaoFinanceira(c: Copia) {
  c.editar('liberacao.json', '"indicadoresFinanceirosAutorizados": true', '"indicadoresFinanceirosAutorizados": false');
}

function retirarMateriais(c: Copia, sai: (m: Material) => boolean) {
  const materiais = lerManifesto(c.dir);
  for (const m of materiais.filter(sai)) rmSync(join(c.dir, m.caminho));
  gravar(c.dir, materiais.filter((m) => !sai(m)));
}

function retirarFinanceiroDoNardelli(c: Copia) {
  const arquivo = join(c.dir, 'src/content/projetos/nardelli-barber.json');
  const projeto = JSON.parse(readFileSync(arquivo, 'utf8'));
  projeto.imagens = projeto.imagens.filter((i: { id: string }) => i.id !== 'relatorios');
  writeFileSync(arquivo, JSON.stringify(projeto, null, 2));
  retirarMateriais(c, (m) => m.id.startsWith('nardelli/') && m.id.includes('relatorios'));
}

function retirarPilotagem(c: Copia) {
  rmSync(join(c.dir, 'src/content/projetos/pilotagem.json'));
  retirarMateriais(c, (m) => m.projeto === 'pilotagem');
}

function mudarMateriais(c: Copia, mudar: (m: Material) => unknown) {
  const materiais = lerManifesto(c.dir);
  materiais.forEach(mudar);
  gravar(c.dir, materiais);
}

/** Troca os currículos da cópia por PDFs de teste e registra o novo conteúdo como aprovado. */
async function trocarPdfs(c: Copia, opcoes: Parameters<typeof pdfDeTeste>[0]) {
  for (const f of readdirSync(join(c.dir, 'public/resume'))) writeFileSync(join(c.dir, 'public/resume', f), pdfDeTeste({ idioma: f.includes('-en') ? 'en-US' : 'pt-BR', ...opcoes }));
  gravar(c.dir, (await atualizar(c.dir)).materiais);
  mudarMateriais(c, (m) => Object.assign(m, { revisao: 'revisado', aprovacao: 'aprovado', pendencias: [] }));
}

/** Simula o dia da liberação, só dentro da cópia: tudo aprovado e marcado, com os currículos de verdade. */
function aprovarTudo(c: Copia) {
  ligarMarcacoes(c);
  mudarMateriais(c, (m) => Object.assign(m, { revisao: 'revisado', aprovacao: 'aprovado', pendencias: [] }));
}

/** Controle positivo: com tudo aprovado, o build público precisa passar e atender os endereços antigos. */
async function controlePositivo() {
  const c = criarCopia();
  try {
    aprovarTudo(c);
    const b = publico(c);
    if (!b.ok) return { ok: false, detalhe: b.saida.slice(-1500) };
    const t = c.rodar(['--test', 'tests/dist/site.test.ts'], { PORTFOLIO_PUBLICO: '1' });
    return { ok: t.ok, detalhe: t.ok ? 'build público gerado e aprovado nos testes do site' : t.saida.slice(-2500) };
  } finally {
    c.remover();
  }
}

const linhas: string[] = [];
let falhas = 0;
const registrar = (ok: boolean, nome: string, detalhe: string) => {
  if (!ok) falhas++;
  const linha = `| ${ok ? 'ok' : 'FALHOU'} | ${nome} | ${detalhe.replace(/\|/g, '/').replace(/\s+/g, ' ').slice(0, 220)} |`;
  linhas.push(linha);
  console.log(linha);
};

// Cópia intacta: as verificações usadas abaixo precisam passar nela.
const intacta = criarCopia();
try {
  const b = intacta.build();
  registrar(b.ok, 'base: cópia intacta gera o site', b.ok ? 'build concluído' : b.saida.slice(-500));
  for (const [nome, r] of [['base: testes do site', testesDoSite(intacta)], ['base: testes de conteúdo', testesUnidade(intacta)]] as const) registrar(r.ok, nome, r.ok ? 'passam' : r.saida.slice(-800));
  for (const filtro of ['axe · home · pt · light · 1280', 'axe com menu aberto e com imagem ampliada · pt · light', 'falha: não afirma que copiou']) {
    const r = navegador(filtro)(intacta);
    registrar(r.ok, `base: navegador "${filtro}"`, r.ok ? 'passa' : r.saida.slice(-800));
  }
} finally {
  intacta.remover();
}

for (const controle of CONTROLES) {
  const c = criarCopia();
  try {
    if (controle.aprovado) aprovarTudo(c);
    await controle.quebrar(c);
    const r = controle.verificar(c);
    const achou = r.saida.match(controle.esperado);
    registrar(!r.ok && !!achou, controle.nome, !r.ok && achou ? `reprovado como esperado: ${achou[0]}` : `NÃO reprovou pelo motivo esperado: ${r.saida.slice(-600)}`);
  } finally {
    c.remover();
  }
}

const positivo = await controlePositivo();
registrar(positivo.ok, 'controle positivo: liberação abre quando tudo é resolvido', positivo.detalhe);

mkdirSync('resultados', { recursive: true });
writeFileSync('resultados/controles-negativos.md', `# Controles negativos\n\n- Versão do dist atual: \`${versaoDe('dist')}\`\n- Executado em: ${new Date().toISOString()}\n- Falhas: ${falhas}\n\n| Resultado | Controle | Detalhe |\n| --- | --- | --- |\n${linhas.join('\n')}\n`);
if (falhas) process.exit(1);
