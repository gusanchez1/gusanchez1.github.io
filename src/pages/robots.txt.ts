import type { APIRoute } from 'astro';
import { absoluto } from '../lib/url.ts';

export const GET: APIRoute = ({ site }) => {
  // A prévia privada pede para não ser indexada.
  const publico = process.env.PORTFOLIO_PUBLICO === '1';
  const linhas = publico ? ['User-agent: *', 'Allow: /', '', `Sitemap: ${absoluto('sitemap.xml', site)}`] : ['User-agent: *', 'Disallow: /'];
  return new Response(`${linhas.join('\n')}\n`, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
};
