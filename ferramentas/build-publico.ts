// Gera o site para publicação. A integração de liberação (astro.config.ts) confere tudo e interrompe se faltar algo.
import { spawnSync } from 'node:child_process';

const { status } = spawnSync(process.execPath, ['node_modules/astro/bin/astro.mjs', 'build'], {
  stdio: 'inherit',
  env: { ...process.env, PORTFOLIO_PUBLICO: '1', ASTRO_TELEMETRY_DISABLED: '1' },
});
process.exit(status ?? 1);
