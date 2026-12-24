// Gera as imagens de compartilhamento (1200 × 630) em public/: node ferramentas/og.ts
// Os textos vêm dos dicionários; as fontes, de src/assets/fonts. Nada é baixado.
import { chromium } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { dicionarios } from '../src/i18n/index.ts';
import { idiomas } from '../src/i18n/rotas.ts';

const fonte = (arquivo: string) => `data:font/woff2;base64,${readFileSync(`src/assets/fonts/${arquivo}`).toString('base64')}`;
const navegador = await chromium.launch();
const pagina = await navegador.newPage({ viewport: { width: 1200, height: 630 } });

// A mesma marca do favicon, na versão clara.
const marca = `data:image/svg+xml;base64,${readFileSync('public/favicon.svg').toString('base64')}`;

for (const idioma of idiomas) {
  const t = dicionarios[idioma];
  await pagina.setContent(`<!doctype html><html lang="${t.lang}"><meta charset="utf-8"><style>
    @font-face{font-family:T;font-weight:400 800;src:url(${fonte('bricolage-grotesque.woff2')})}
    @font-face{font-family:C;font-weight:400 700;src:url(${fonte('source-sans-3.woff2')})}
    *{margin:0;box-sizing:border-box}
    body{width:1200px;height:630px;background:#d9e8f8;color:#172438;font-family:C;padding:80px 88px;display:flex;flex-direction:column;border-bottom:16px solid #366aa5}
    .traco{width:96px;height:9px;background:#366aa5}
    .marca{position:absolute;right:88px;top:72px;width:112px;height:112px;border-radius:24px;outline:2px solid #66799a}
    .nome{margin-top:40px;font:600 40px/1.2 T}
    h1{margin-top:12px;font:780 84px/1.05 T;letter-spacing:-.025em;color:#2f5f96;white-space:nowrap}
    .apoio{margin-top:34px;max-width:900px;font-size:34px;line-height:1.4}
    .base{margin-top:auto;padding-top:26px;border-top:2px solid #66799a;display:flex;justify-content:space-between;font-size:27px;font-weight:600}
  </style><div class="traco"></div><img class="marca" src="${marca}" alt=""><p class="nome">Gustavo Avelino Sanchez</p><h1>${t.cargo}.</h1><p class="apoio">${t.hero.apoio}</p><p class="base"><span>${t.hero.meta.join(' · ')}</span></p>`);
  await pagina.evaluate(() => document.fonts.ready);
  await pagina.screenshot({ path: `public/og-image${idioma === 'pt' ? '' : '-en'}.png` });
}
await navegador.close();
console.log('public/og-image.png e public/og-image-en.png gerados');
