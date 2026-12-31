/**
 * Testa o layout com 1, 2, 3, 4, 5, 6 e 8 projetos de conteúdo variado, e o projeto em destaque sem abas,
 * sem versão de celular, sem capturas ou despublicado. Sempre numa cópia descartável.
 * Os projetos extras são inventados (FIXTURE-DE-TESTE) e nunca entram no site de verdade.
 *   npm run test:quantidade                       só as verificações
 *   CAPTURAS=<pasta> npm run test:quantidade      também grava imagens (mantenha fora do repositório)
 */
import { chromium, firefox, webkit } from '@playwright/test';
import { spawn } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { linksQuebrados } from './artefato.ts';
import { criarCopia } from './copia.ts';
import { versaoDe } from './versao.ts';

const QUANTIDADES = [1, 2, 3, 4, 5, 6, 8];
const PORTA = 4327;
const linhas: string[] = [];
let falhas = 0;

const modelo = JSON.parse(readFileSync('tests/fixtures/projeto-fixture.json', 'utf8'));
const ESTADOS = ['concluido', 'em-desenvolvimento', 'em-producao'];
/** Variações: com abas e versão de celular, sem imagem, uma imagem só e um nome bem longo. */
function fixture(n: number) {
  const f = structuredClone(modelo);
  f.ordem = 100 + n;
  f.estado = ESTADOS[n % 3];
  f.nome = n === 3 ? 'Projeto de exemplo com um nome bem comprido para testar quebras de linha FIXTURE-DE-TESTE' : `Projeto de exemplo ${n} FIXTURE-DE-TESTE`;
  if (n % 3 === 2) f.imagens = [];
  if (n % 3 === 1) {
    const base = f.imagens[0];
    const celular = { ...base.desktop, fontes: ['../../assets/img/nardelli/vitrine-1-site-mobile-390w.webp'] };
    f.imagens = [
      { ...base, aba: { pt: 'Primeira', en: 'First' }, mobile: celular },
      { ...base, id: 'segunda', aba: { pt: 'Segunda', en: 'Second' } },
    ];
  }
  for (const i of ['pt', 'en']) f.textos[i].slug += `-${n}`;
  return f;
}

const DESTAQUE = 'src/content/projetos/nardelli-barber.json';
type Ajuste = (p: any) => void;
const CENARIOS: { nome: string; quantidade: number; destaque?: Ajuste }[] = [
  ...QUANTIDADES.map((quantidade) => ({ nome: String(quantidade), quantidade })),
  { nome: 'destaque com imagens, sem abas', quantidade: 3, destaque: (p) => p.imagens.forEach((i: any) => delete i.aba) },
  { nome: 'destaque com uma imagem, sem versão de celular', quantidade: 3, destaque: (p) => (p.imagens = [{ ...p.imagens[0], mobile: undefined, detalhes: undefined, grupo: undefined }]) },
  { nome: 'destaque sem nenhuma captura liberada', quantidade: 3, destaque: (p) => (p.imagens = []) },
  { nome: 'nenhum projeto publicado', quantidade: 0, destaque: (p) => (p.publicado = false) },
];

for (const { nome, quantidade, destaque } of CENARIOS) {
  const c = criarCopia();
  let servidor: ReturnType<typeof spawn> | undefined;
  try {
    // A contagem parte só do projeto em destaque: os outros projetos reais saem da cópia.
    for (const f of readdirSync(join(c.dir, 'src/content/projetos'))) if (!DESTAQUE.endsWith(`/${f}`)) rmSync(join(c.dir, 'src/content/projetos', f));
    for (let n = 1; n < quantidade; n++) writeFileSync(join(c.dir, `src/content/projetos/fixture-${n}.json`), JSON.stringify(fixture(n)));
    if (destaque) {
      const dados = JSON.parse(readFileSync(join(c.dir, DESTAQUE), 'utf8'));
      destaque(dados);
      writeFileSync(join(c.dir, DESTAQUE), JSON.stringify(dados));
    }
    const b = c.build();
    if (!b.ok) throw new Error(b.saida.slice(-800));
    const quebrados = linksQuebrados(c.dist, 'https://gusanchez1.github.io');
    if (quebrados.length) {
      falhas++;
      linhas.push(`| FALHOU | ${nome} | links | ${quebrados.slice(0, 3).join('; ')} |`);
    }
    servidor = spawn(process.execPath, ['node_modules/astro/bin/astro.mjs', 'preview', '--port', String(PORTA)], { cwd: c.dir, stdio: 'ignore', env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' } });
    const base = `http://localhost:${PORTA}`;
    for (let i = 0; ; i++) {
      if (await fetch(base).then((r) => r.ok, () => false)) break;
      if (i > 60) throw new Error('o preview não respondeu');
      await new Promise((r) => setTimeout(r, 500));
    }
    for (const motor of [chromium, firefox, webkit]) {
      const navegador = await motor.launch();
      const problemas: string[] = [];
      try {
        for (const [largura, altura] of [[320, 640], [390, 844], [768, 1024], [1440, 900], [2560, 1440]] as const) {
          const page = await navegador.newPage({ viewport: { width: largura, height: altura }, reducedMotion: 'reduce' });
          for (const rota of ['/', '/projetos/', '/en/', '/en/projects/']) {
            await page.goto(base + rota);
            await page.evaluate(() => document.fonts.ready.then(() => true));
            const r = await page.evaluate(() => ({
              sobra: document.documentElement.scrollWidth - document.documentElement.clientWidth,
              h1: document.querySelectorAll('h1').length,
              cartoes: document.querySelectorAll('li.outro').length,
              destaques: document.querySelectorAll('.destaque, .palco__grade').length,
              ampliar: document.querySelectorAll('[data-ampliar]').length,
              vazios: [...document.querySelectorAll('figure, .galeria, .abas')].filter((e) => !e.querySelector('img, button, [role]')).length,
              secaoVazia: [...document.querySelectorAll('.outros')].filter((e) => !e.querySelector('li')).length,
              imagensQuebradas: [...document.images].filter((i) => i.complete && !i.naturalWidth && i.getAttribute('src')).length,
            }));
            const onde = `${rota} ${largura}px`;
            if (r.sobra > 0) problemas.push(`${onde}: sobra ${r.sobra}px`);
            if (r.h1 !== 1) problemas.push(`${onde}: ${r.h1} h1`);
            if (r.destaques !== Math.min(quantidade, 1)) problemas.push(`${onde}: ${r.destaques} destaques`);
            if (r.cartoes !== Math.max(quantidade - 1, 0)) problemas.push(`${onde}: ${r.cartoes} cartões, esperados ${quantidade - 1}`);
            if (!quantidade && r.ampliar) problemas.push(`${onde}: sobraram imagens sem projeto`);
            if (r.vazios) problemas.push(`${onde}: ${r.vazios} bloco(s) vazio(s)`);
            if (r.secaoVazia || r.imagensQuebradas) problemas.push(`${onde}: seção vazia ou imagem quebrada`);
            if (process.env.CAPTURAS && motor === chromium && rota === '/projetos/' && (largura === 390 || largura === 1440)) {
              mkdirSync(process.env.CAPTURAS, { recursive: true });
              await page.locator('img').evaluateAll((l) => l.forEach((i) => ((i as HTMLImageElement).loading = 'eager')));
              await page.waitForLoadState('networkidle');
              await page.screenshot({ path: join(process.env.CAPTURAS, `projetos-${quantidade}-${largura}.png`), fullPage: true });
            }
          }
          await page.close();
        }
      } finally {
        await navegador.close();
      }
      if (problemas.length) falhas++;
      linhas.push(`| ${problemas.length ? 'FALHOU' : 'ok'} | ${nome} | ${motor.name()} | ${problemas.slice(0, 4).join('; ') || '320, 390, 768, 1440 e 2560 px; início e projetos; pt e en'} |`);
      console.log(linhas.at(-1));
    }
  } finally {
    servidor?.kill();
    await new Promise((r) => setTimeout(r, 500));
    c.remover();
  }
}

mkdirSync('resultados', { recursive: true });
writeFileSync('resultados/quantidade-de-projetos.md', `# Cenários de quantidade de projetos\n\n- Versão do dist atual: \`${versaoDe('dist')}\`\n- Executado em: ${new Date().toISOString()}\n- Tema: o do sistema (claro). Projetos extras inventados, só em cópias descartáveis.\n- Falhas: ${falhas}\n\n| Resultado | Projetos | Navegador | Detalhe |\n| --- | --- | --- | --- |\n${linhas.join('\n')}\n`);
if (falhas) process.exit(1);
