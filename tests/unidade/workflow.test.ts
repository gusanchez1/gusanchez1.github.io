// Travas do workflow que não podem sumir sem alguém perceber.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const texto = readFileSync('.github/workflows/deploy.yml', 'utf8').replace(/\r\n/g, '\n');
const inicioPublicar = texto.indexOf('\n  publicar:\n');
const antes = texto.slice(0, inicioPublicar);
const publicar = texto.slice(inicioPublicar);
const condicao = publicar.slice(publicar.indexOf('if: >-'), publicar.indexOf('runs-on:'));

test('workflow: publicar exige disparo manual, pedido explícito, main e liberação', () => {
  assert.ok(inicioPublicar > 0);
  for (const parte of [
    "github.event_name == 'workflow_dispatch' &&",
    'inputs.publicar &&',
    "github.ref == 'refs/heads/main' &&",
    "needs.verificar.outputs.liberado == 'true'",
  ])
    assert.ok(condicao.includes(parte), parte);
  assert.ok(!condicao.includes('||'), 'nenhuma alternativa na condição');
  assert.match(publicar, /"\$COMMIT_AUTORIZADO" != "\$GITHUB_SHA"/);
  assert.ok(publicar.indexOf('npm run build:publico') < publicar.indexOf('upload-pages-artifact'));
});

test('workflow: só o job de publicação escreve no Pages', () => {
  assert.doesNotMatch(antes, /pages: write|id-token: write|contents: write/);
  assert.doesNotMatch(texto, /contents: write|pull_request_target|secrets\./);
});

test('workflow: actions fixadas por commit e checkout sem credenciais gravadas', () => {
  const usos = [...texto.matchAll(/uses: (\S+)/g)].map((m) => m[1]);
  assert.ok(usos.length >= 6);
  for (const u of usos) assert.match(u, /@[0-9a-f]{40}$/, u);
  assert.equal((texto.match(/persist-credentials: false/g) ?? []).length, (texto.match(/actions\/checkout@/g) ?? []).length);
});
