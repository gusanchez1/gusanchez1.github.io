import { defineConfig } from 'astro/config';
import liberacao from './ferramentas/integracao-liberacao.ts';

// Endereço do site e caminho em que ele é servido. O workflow informa os dois; sem eles, vale o endereço atual.
const site = (process.env.SITE_URL || 'https://gusanchez1.github.io').replace(/\/$/, '');
const base = process.env.BASE_PATH || '/';

export default defineConfig({
  site,
  base,
  trailingSlash: 'always',
  // Mantém o tratamento de espaços do HTML (o padrão do Astro 7 segue as regras do JSX).
  compressHTML: true,
  build: { format: 'directory' },
  devToolbar: { enabled: false },
  integrations: [liberacao()],
});
