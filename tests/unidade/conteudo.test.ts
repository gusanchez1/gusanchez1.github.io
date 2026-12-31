import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { z } from 'astro/zod';
import { arquivosDoConteudo, conferirManifesto } from '../../ferramentas/materiais.ts';
import { criarEsquema } from '../../src/content/esquema.ts';
import { diferencas, validarProjetos } from '../../src/content/regras.ts';
import { site } from '../../src/data/site.ts';
import { dicionarios } from '../../src/i18n/index.ts';
import { ancoras, mapaAncoras, rotas } from '../../src/i18n/rotas.ts';

const PASTA = 'src/content/projetos';
const esquema = criarEsquema(() => z.string());
const brutos = readdirSync(PASTA).filter((f) => f.endsWith('.json')).map((f) => ({ id: f.replace('.json', ''), dados: JSON.parse(readFileSync(join(PASTA, f), 'utf8')) }));
const projetos = () => brutos.map((p) => ({ id: p.id, ...esquema.parse(p.dados) }));

const textos = (v: unknown): string[] => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(textos) : []);
/** Todo valor guardado numa chave "en", em qualquer profundidade (textos alternativos, legendas, rótulos). */
const emIngles = (v: unknown): string[] => (v && typeof v === 'object' ? Object.entries(v).flatMap(([k, x]) => (k === 'en' ? textos(x) : emIngles(x))) : []);
const ingles = () => [...textos(dicionarios.en), ...projetos().flatMap(emIngles)];

test('os dois dicionários têm a mesma forma e nenhum texto vazio', () => {
  assert.deepEqual(diferencas(dicionarios.pt, dicionarios.en), []);
  for (const t of [...textos(dicionarios.pt), ...textos(dicionarios.en)]) assert.notEqual(t.trim(), '');
});

test('o inglês usa a grafia americana', () => {
  const britanicas = /\b\w*(isation|organis|modernis|authoris|optimis|customis)\w*\b|\b(behaviour|colour|modelling|enquir(y|ies)|fortnight\w*|centre|licence|programme|catalogue|analyse|cancell(ed|ing))\w*\b/i;
  const achados = ingles().filter((t) => britanicas.test(t));
  assert.deepEqual(achados, []);
});

test('não há níveis de proficiência', () => {
  const niveis = /\b(intermediári[oa]|avançad[oa]|básic[oa]|intermediate|advanced|beginner|basic level)\b|\d+\s?%/i;
  const tec = [dicionarios.pt.tecnologias, dicionarios.en.tecnologias].flatMap(textos);
  assert.deepEqual(tec.filter((t) => niveis.test(t)), []);
});

test('tecnologias aprovadas, com Postman, iguais nos dois idiomas', () => {
  const nomes = (i: 'pt' | 'en') => dicionarios[i].tecnologias.grupos.flatMap(([, itens]) => itens);
  assert.deepEqual(nomes('pt'), ['HTML5', 'CSS3', 'JavaScript', 'React', 'TypeScript', 'Vite', 'Node.js', 'Express', 'MongoDB', 'Mongoose', 'Git', 'GitHub', 'GitHub Actions', 'Postman', 'Vitest', 'Playwright']);
  assert.deepEqual(nomes('en'), nomes('pt'));
});

test('rotas e âncoras antigas continuam definidas', () => {
  assert.deepEqual(Object.keys(rotas.pt), Object.keys(rotas.en));
  for (const [pt, en] of [['inicio', 'top'], ['sobre', 'about'], ['tecnologias', 'skills'], ['projetos', 'projects'], ['formacao', 'education'], ['contato', 'contact']]) {
    assert.ok(Object.values(ancoras.pt).includes(pt as never), pt);
    assert.ok(Object.values(ancoras.en).includes(en as never), en);
    assert.equal(mapaAncoras[pt!], en);
    assert.equal(mapaAncoras[en!], pt);
  }
});

test('todo projeto segue o esquema, tem imagens existentes e passa nas regras do conjunto', () => {
  const lista = projetos();
  assert.deepEqual(validarProjetos(lista), []);
  for (const p of lista) for (const f of arquivosDoConteudo(p.imagens)) assert.ok(existsSync(f), `${p.id}: ${f}`);
});

test('manifesto de materiais em dia: tudo registrado, sem alteração e sem sobra', () => {
  assert.deepEqual(conferirManifesto(process.cwd(), Object.fromEntries(brutos.map((p) => [p.id, p.dados]))), []);
});

test('a pasta de conteúdo não tem projetos de teste', () => {
  for (const p of brutos) assert.doesNotMatch(JSON.stringify(p), /FIXTURE-DE-TESTE|Projeto de exemplo|Sample project/);
});

test('cada competência aplicada aponta para uma seção que o estudo de caso tem', () => {
  const secoes: Record<string, string> = { tecnico: 'arquitetura', faz: 'funcionalidades', decisoes: 'decisoes', evidencias: 'evidencias', situacao: 'situacao', participacao: 'participacao', telas: 'telas' };
  for (const idioma of ['pt', 'en'] as const) {
    for (const [nome, id, ancora] of dicionarios[idioma].tecnologias.aplicadas) {
      const p = projetos().find((x) => x.id === id);
      assert.ok(p?.textos[idioma].caso, `${nome}: projeto sem estudo de caso`);
      assert.ok(secoes[ancora], `${nome}: âncora desconhecida ${ancora}`);
      if (ancora !== 'telas') assert.ok((p.textos[idioma].caso as Record<string, unknown>)[secoes[ancora]!], `${nome}: seção ausente`);
    }
  }
});

test('toda captura do Nardelli se declara demonstração, e os avisos dizem que os dados são fictícios', () => {
  const nardelli = projetos().find((p) => p.id === 'nardelli-barber')!;
  for (const i of nardelli.imagens) assert.ok(i.demonstracao, i.id);
  for (const aviso of [...Object.values(dicionarios.pt.demonstracao), dicionarios.pt.demonstracaoCurta, dicionarios.pt.demonstracaoCurtaSistema]) assert.match(aviso, /fictíci/i);
  for (const aviso of [...Object.values(dicionarios.en.demonstracao), dicionarios.en.demonstracaoCurta, dicionarios.en.demonstracaoCurtaSistema]) assert.match(aviso, /fiction/i);
});

test('o Pilotagem é o segundo projeto, sem código, site ou vídeo, e toda captura se declara demonstração', () => {
  const p = projetos().find((x) => x.id === 'pilotagem')!;
  assert.equal(p.destaque, false);
  assert.equal(p.tipo, 'academico');
  assert.deepEqual([p.site, p.repositorio, p.video], [undefined, undefined, undefined]);
  for (const i of p.imagens) assert.equal(i.demonstracao, 'sistema', i.id);
});

test('a versão de celular do painel não é descrita como semanal', () => {
  const painel = projetos().find((p) => p.id === 'nardelli-barber')!.imagens.find((i) => i.id === 'painel')!;
  assert.doesNotMatch(JSON.stringify([painel.mobile!.alt, painel.mobile!.legenda]), /semana|week/i);
});

test('arquivos públicos que já eram divulgados continuam no lugar', () => {
  for (const f of [site.curriculos.pt.arquivo, site.curriculos.en.arquivo, 'favicon.ico', 'favicon.svg', 'apple-touch-icon.png', 'og-image.png', 'og-image-en.png', 'images/gustavo-avelino-sanchez.webp', 'images/gustavo-avelino-sanchez-400.webp']) assert.ok(existsSync(join('public', f)), f);
});

// Controles: as regras precisam reprovar o que está errado.
test('regras reprovam dois destaques, slug repetido e tradução faltando', () => {
  const [base] = projetos();
  const dois = [base!, { ...base!, id: 'outro' }];
  const erros = validarProjetos(dois).join('\n');
  assert.match(erros, /exatamente um projeto em destaque/);
  assert.match(erros, /slug repetido/);
  const incompleto = structuredClone(base!);
  delete incompleto.textos.en.chamada;
  assert.match(validarProjetos([incompleto]).join('\n'), /chamada/);
});

test('o esquema reprova texto alternativo faltando, endereço sem https e campo desconhecido', () => {
  const dados = () => structuredClone(brutos[0]!.dados);
  const semAlt = dados();
  delete semAlt.imagens[0].desktop.alt.en;
  assert.equal(esquema.safeParse(semAlt).success, false);
  assert.equal(esquema.safeParse({ ...dados(), site: 'http://exemplo.com' }).success, false);
  assert.equal(esquema.safeParse({ ...dados(), valorCobrado: 1 }).success, false);
});
