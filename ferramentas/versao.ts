/** Identificador do que foi testado: muda se qualquer arquivo do dist mudar. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { listar } from './artefato.ts';

export function versaoDe(dist: string) {
  const h = createHash('sha1');
  for (const f of listar(dist).sort()) h.update(f).update(readFileSync(join(dist, f)));
  return h.digest('hex').slice(0, 10);
}

if (import.meta.url === pathToFileURL(resolve(process.argv[1] ?? '')).href) console.log(versaoDe(process.argv[2] ?? 'dist'));
