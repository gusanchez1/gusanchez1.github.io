import type { APIRoute } from 'astro';
import { rotaCaso, rotas, type Pagina } from '../i18n/rotas.ts';
import { listarProjetos } from '../lib/projetos.ts';
import { absoluto } from '../lib/url.ts';

// Mantém o nome sitemap.xml, que já foi enviado ao Google Search Console.
// Sem <lastmod>: a data do build não é a data em que o conteúdo mudou.
export const GET: APIRoute = async ({ site }) => {
  const pares: [string, string][] = (Object.keys(rotas.pt) as Pagina[]).map((p) => [rotas.pt[p], rotas.en[p]]);
  for (const p of await listarProjetos()) {
    const { pt, en } = p.textos;
    if (pt.caso && en.caso) pares.push([rotaCaso('pt', pt.slug), rotaCaso('en', en.slug)]);
  }
  const urls = pares.flatMap(([pt, en]) => {
    const alternativas = [['pt-BR', pt], ['en', en], ['x-default', pt]]
      .map(([lang, caminho]) => `    <xhtml:link rel="alternate" hreflang="${lang}" href="${absoluto(caminho!, site)}"/>`)
      .join('\n');
    return [pt, en].map((caminho) => `  <url>\n    <loc>${absoluto(caminho, site)}</loc>\n${alternativas}\n  </url>`);
  });
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
