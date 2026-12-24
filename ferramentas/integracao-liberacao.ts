import type { AstroIntegration } from 'astro';
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha256 } from './artefato.ts';
import { pendenciasDasFontes, pendenciasDoArtefato } from './liberacao.ts';
import { lerManifesto } from './materiais.ts';

/** Endereços antigos voltam a responder só quando o material substituto está aprovado. */
function atenderUrlsAntigas(raiz: string, dist: string) {
  for (const m of lerManifesto(raiz)) {
    if (m.aprovacao !== 'aprovado' || m.pendencias.length || !m.urlsAntigas || sha256(join(raiz, m.caminho)) !== m.sha256) continue;
    for (const url of m.urlsAntigas) {
      mkdirSync(dirname(join(dist, url)), { recursive: true });
      copyFileSync(join(raiz, m.caminho), join(dist, url));
    }
  }
}

/**
 * Sem PORTFOLIO_PUBLICO=1, o build é uma prévia privada (noindex, aviso na página e um arquivo marcador).
 * Com PORTFOLIO_PUBLICO=1, o build só termina se não houver nenhuma pendência, chamado de onde for.
 */
export default function liberacao(): AstroIntegration {
  const publico = process.env.PORTFOLIO_PUBLICO === '1';
  let raiz = '';
  let origem = '';
  let base = '/';
  const bloquear = (pendencias: string[]) => new Error(`Liberação pública bloqueada:\n- ${pendencias.join('\n- ')}`);
  return {
    name: 'liberacao',
    hooks: {
      'astro:config:done': ({ config }) => {
        raiz = fileURLToPath(config.root);
        origem = new URL(config.site!).origin;
        base = config.base.endsWith('/') ? config.base : `${config.base}/`;
      },
      'astro:build:start': () => {
        const pendencias = publico ? pendenciasDasFontes(raiz) : [];
        if (pendencias.length) throw bloquear(pendencias);
      },
      'astro:build:done': async ({ dir }) => {
        const dist = fileURLToPath(dir);
        atenderUrlsAntigas(raiz, dist);
        if (!publico) {
          writeFileSync(join(dist, 'PREVIA-PRIVADA.txt'), 'Prévia privada com materiais ainda não aprovados. Não publicar.\n');
          return;
        }
        const pendencias = await pendenciasDoArtefato(raiz, dist, origem, base);
        if (pendencias.length) {
          rmSync(dist, { recursive: true, force: true }); // não sobra um site publicável pela metade
          throw bloquear(pendencias);
        }
      },
    },
  };
}
