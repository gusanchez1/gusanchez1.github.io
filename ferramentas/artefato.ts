/** Leitura do site gerado (dist/), compartilhada pelos testes e pela verificação de liberação. */
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

export function listar(dir: string, prefixo = ''): string[] {
  return readdirSync(join(dir, prefixo), { withFileTypes: true }).flatMap((x) => {
    const caminho = prefixo ? `${prefixo}/${x.name}` : x.name;
    return x.isDirectory() ? listar(dir, caminho) : [caminho];
  });
}

export const sha256 = (arquivo: string) => createHash('sha256').update(readFileSync(arquivo)).digest('hex');
export const ehTexto = (f: string) => /\.(html|css|js|mjs|json|xml|txt|svg|webmanifest)$/i.test(f);
const decodificar = (s: string) => s.replace(/&amp;/g, '&').replace(/&#38;/g, '&');

/** Valores de um atributo em todas as ocorrências. */
export const atributo = (html: string, nome: string) => [...html.matchAll(new RegExp(`\\s${nome}="([^"]*)"`, 'g'))].map((m) => decodificar(m[1]!));
export const meta = (html: string, chave: string) => html.match(new RegExp(`<meta (?:name|property)="${chave}" content="([^"]*)"`))?.[1];

/** Todas as referências a arquivos e páginas em um HTML ou CSS. */
export function referencias(conteudo: string): string[] {
  const semScripts = conteudo.replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, (s) => s.match(/^<script\b[^>]*>/)![0]);
  const simples = [...atributo(semScripts, 'href'), ...atributo(semScripts, 'src')];
  // Um endereço data: tem vírgula e não é arquivo do site.
  const conjuntos = atributo(semScripts, 'srcset').flatMap((s) => s.replace(/data:\S+/g, '').split(',').map((p) => p.trim().split(/\s+/)[0]!).filter(Boolean));
  const css = [...conteudo.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)].map((m) => m[1]!);
  return [...simples, ...conjuntos, ...css];
}

/** Arquivo do dist que responde a um caminho, como o GitHub Pages faria. */
export function arquivoDe(dist: string, caminho: string): string | null {
  const limpo = decodeURIComponent(caminho).replace(/^\//, '');
  const alvo = join(dist, limpo);
  if (existsSync(alvo) && statSync(alvo).isFile()) return alvo;
  const indice = join(alvo, 'index.html');
  return (limpo === '' || limpo.endsWith('/')) && existsSync(indice) ? indice : null;
}

/** Links, arquivos e âncoras internos que não existem. `base` é o BASE_PATH usado no build. */
export function linksQuebrados(dist: string, origem: string, base = '/'): string[] {
  const erros: string[] = [];
  for (const f of listar(dist).filter((x) => /\.(html|css)$/.test(x))) {
    const conteudo = readFileSync(join(dist, f), 'utf8');
    const pagina = new URL(f.replace(/(^|\/)index\.html$/, '$1'), `${origem}${base}`);
    for (const ref of referencias(conteudo)) {
      if (/^(mailto:|data:|tel:)/.test(ref)) continue;
      const url = new URL(ref, pagina);
      if (url.origin !== new URL(origem).origin) continue;
      if (!url.pathname.startsWith(base)) {
        erros.push(`${f}: fora do BASE_PATH: ${ref}`);
        continue;
      }
      const alvo = arquivoDe(dist, url.pathname.slice(base.length));
      if (!alvo) erros.push(`${f}: não existe: ${ref}`);
      else if (url.hash && alvo.endsWith('.html') && !readFileSync(alvo, 'utf8').includes(` id="${decodeURIComponent(url.hash.slice(1))}"`)) erros.push(`${f}: âncora não existe: ${ref}`);
    }
  }
  return erros;
}

/** Conteúdo que nunca pode estar no site. */
export const PROIBIDOS: [string, RegExp][] = [
  ['Instagram', /instagram\.com/i],
  ['link de WhatsApp', /wa\.me\/|api\.whatsapp\.com|chat\.whatsapp/i],
  ['telefone', /\+55[\s.-]*\(?\d{2}\)?[\s.-]*9?\d{4}[\s.-]*\d{4}|\(\d{2}\)\s*9?\d{4}\s*[-.]\s*\d{4}/],
  ['caminho local', /[A-Z]:\\+Users\\|\/c\/Users\/|file:\/\/\/|portfolio-(prototipo|auditoria)/i],
  ['endereço de desenvolvimento', /\blocalhost\b|127\.0\.0\.1/i],
  ['projeto de teste', /FIXTURE-DE-TESTE|Projeto de exemplo|Sample project/i],
  ['controle de protótipo', /data-proto|proto-tema|proto-capa|data-capa=|data-qtd=|Protótipo C/i],
  ['segredo', /mongodb(\+srv)?:\/\/[^\s"'`]*:[^\s"'`]*@|BEGIN [A-Z ]*PRIVATE KEY|\b(sk|ghp|github_pat)[-_][A-Za-z0-9_]{20,}|AKIA[0-9A-Z]{16}/],
];
export const ARQUIVOS_SENSIVEIS = /(^|\/)\.(?!well-known)|\.(map|log|bak|sqlite|db|pem|key|zip|md|ts|astro|docx?|odt|rtf)$/i;
