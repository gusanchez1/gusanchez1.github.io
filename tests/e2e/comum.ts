import type { Page } from '@playwright/test';

export const PAGINAS = [
  ['pt', 'home', '/'],
  ['pt', 'projetos', '/projetos/'],
  ['pt', 'caso', '/projetos/nardelli-barber/'],
  ['pt', 'caso-pilotagem', '/projetos/pilotagem/'],
  ['pt', 'servicos', '/servicos/'],
  ['pt', 'sobre', '/sobre/'],
  ['pt', 'contato', '/contato/'],
  ['en', 'home', '/en/'],
  ['en', 'projetos', '/en/projects/'],
  ['en', 'caso', '/en/projects/nardelli-barber/'],
  ['en', 'caso-pilotagem', '/en/projects/pilotagem/'],
  ['en', 'servicos', '/en/services/'],
  ['en', 'sobre', '/en/about/'],
  ['en', 'contato', '/en/contact/'],
] as const;

export const TEMAS = ['light', 'dark'] as const;

/** Elementos que passam da largura da janela (o que causa rolagem horizontal). */
export const sobras = (page: Page) =>
  page.evaluate(() => {
    const largura = document.documentElement.clientWidth;
    const rola = document.documentElement.scrollWidth - largura;
    const culpados = [...document.querySelectorAll<HTMLElement>('body *')]
      .filter((e) => {
        const r = e.getBoundingClientRect();
        if (!r.width || e.closest('.sr-only, dialog, .pular')) return false;
        return r.right > largura + 1 || r.left < -1;
      })
      .slice(0, 3)
      .map((e) => `${e.tagName.toLowerCase()}.${e.className} "${e.textContent?.trim().slice(0, 30)}"`);
    return rola > 0 || culpados.length ? [`sobra ${rola}px`, ...culpados] : [];
  });

export const fontes = (page: Page) => page.evaluate(() => document.fonts.ready.then(() => true));

/**
 * O WebKit de teste, como o Safari com as opções padrão, só passa por botões com Tab. Colocar os links na sequência
 * reproduz o "acesso total pelo teclado" e permite conferir ordem, foco e nomes nesse motor.
 */
export const linksNoTab = (page: Page, browserName: string) =>
  browserName === 'webkit' ? page.evaluate(() => document.querySelectorAll<HTMLAnchorElement>('a[href]').forEach((a) => (a.tabIndex = 0))) : Promise.resolve();
