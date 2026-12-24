/** Cópia descartável do projeto, para testar falhas e cenários sem tocar nos arquivos de verdade. */
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, rmdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';

const FORA = new Set(['node_modules', 'dist', '.git', '.astro', 'test-results', 'playwright-report', 'resultados']);

export function criarCopia(raiz = process.cwd()) {
  const dir = mkdtempSync(join(process.env.PORTFOLIO_TMP || tmpdir(), 'portfolio-copia-'));
  cpSync(raiz, dir, { recursive: true, filter: (origem) => !FORA.has(relative(raiz, origem).split(sep)[0]!) });
  // Ligação (junction) para as dependências instaladas; o cache do Astro fica dentro da cópia.
  symlinkSync(join(raiz, 'node_modules'), join(dir, 'node_modules'), 'junction');
  const editar = (arquivo: string, de: string | RegExp, para: string) => {
    const antes = readFileSync(join(dir, arquivo), 'utf8');
    const depois = antes.replace(de, para);
    if (depois === antes) throw new Error(`cópia: nada mudou em ${arquivo} (${de})`);
    writeFileSync(join(dir, arquivo), depois);
  };
  editar('astro.config.ts', 'defineConfig({', "defineConfig({\n  cacheDir: './.cache-astro',\n  vite: { cacheDir: './.cache-vite' },");

  const rodar = (args: string[], env: Record<string, string> = {}) => {
    const r = spawnSync(process.execPath, args, { cwd: dir, encoding: 'utf8', timeout: 300_000, env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1', PORTFOLIO_PUBLICO: '', ...env } });
    return { ok: r.status === 0, saida: `${r.stdout}\n${r.stderr}`.replace(/\x1b\[[0-9;]*m/g, '') };
  };
  return {
    dir,
    dist: join(dir, 'dist'),
    editar,
    rodar,
    build: (env: Record<string, string> = {}) => rodar(['node_modules/astro/bin/astro.mjs', 'build'], env),
    remover() {
      rmdirSync(join(dir, 'node_modules')); // remove só a ligação, nunca o conteúdo
      rmSync(dir, { recursive: true, force: true });
    },
  };
}
