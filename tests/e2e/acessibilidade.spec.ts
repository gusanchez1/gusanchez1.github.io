import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { fontes, PAGINAS, TEMAS, linksNoTab } from './comum.ts';

const axe = async (page: Page) => {
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice']).analyze();
  return r.violations.map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => n.target.join(' ')).join(', ')}`);
};

test.use({ contextOptions: { reducedMotion: 'reduce' } });

for (const tema of TEMAS) {
  for (const [largura, altura] of [[1280, 800], [390, 844]] as const) {
    for (const [idioma, nome, rota] of PAGINAS) {
      test(`axe · ${nome} · ${idioma} · ${tema} · ${largura}×${altura}`, async ({ page }) => {
        await page.emulateMedia({ colorScheme: tema });
        await page.setViewportSize({ width: largura, height: altura });
        await page.goto(rota);
        await fontes(page);
        expect(await axe(page)).toEqual([]);
      });
    }
  }
  test(`axe com menu aberto e com imagem ampliada · pt · ${tema} · 390×844`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: tema });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.locator('[data-menu]').click();
    expect(await axe(page)).toEqual([]);
    await page.keyboard.press('Escape');
    await page.locator('.vitrine__tela.is-ativa [data-ampliar]:visible').click();
    await expect(page.locator('[data-zoom]')).toBeVisible();
    expect(await axe(page)).toEqual([]);
  });

  test(`contraste não textual (bordas, foco, aba selecionada) ≥ 3:1 · home e contato · ${tema}`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: tema });
    await page.goto('/');
    const medir = () =>
      page.evaluate(() => {
        const rgb = (c: string) => c.match(/[\d.]+/g)!.slice(0, 3).map(Number);
        const lum = (c: string) => {
          const [r, g, b] = rgb(c).map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
          return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
        };
        const razao = (a: string, b: string) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
        const fundo = (e: Element | null): string => {
          for (; e; e = e.parentElement) {
            const c = getComputedStyle(e).backgroundColor;
            if (c !== 'rgba(0, 0, 0, 0)' && c !== 'transparent') return c;
          }
          return getComputedStyle(document.body).backgroundColor;
        };
        const itens: [string, number][] = [];
        for (const b of document.querySelectorAll('.botao--secundario, .seguir')) if (b.getClientRects().length) itens.push([`borda ${b.textContent?.trim()}`, razao(getComputedStyle(b).borderTopColor, fundo(b.parentElement))]);
        for (const b of document.querySelectorAll('.botao--primario')) if (b.getClientRects().length) itens.push([`preenchimento ${b.textContent?.trim()}`, razao(getComputedStyle(b).backgroundColor, fundo(b.parentElement))]);
        const aba = document.querySelector('.abas button[aria-pressed="true"]');
        if (aba) itens.push(['aba selecionada', razao(getComputedStyle(aba).borderBottomColor, fundo(aba.parentElement))]);
        const foco = getComputedStyle(document.documentElement).getPropertyValue('--accent-text').trim();
        const sonda = document.body.appendChild(Object.assign(document.createElement('i'), { style: `color:${foco}` }));
        const corFoco = getComputedStyle(sonda).color;
        sonda.remove();
        for (const s of ['.topo', '.hero, .pagina-topo', '.palco, .faixa', '.chamada']) {
          const e = document.querySelector(s);
          if (e) itens.push([`foco sobre ${s}`, razao(corFoco, fundo(e))]);
        }
        return itens;
      });
    for (const rota of ['/', '/contato/']) {
      await page.goto(rota);
      const baixos = (await medir()).filter(([, r]) => r < 3).map(([n, r]) => `${n}: ${r.toFixed(2)}`);
      expect(baixos, rota).toEqual([]);
    }
  });
}

test('teclado: pular para o conteúdo, foco visível em tudo e nomes em todos os controles · 12 páginas', async ({ page, browserName }) => {
  test.setTimeout(180_000);
  for (const [idioma, nome, rota] of PAGINAS) {
    await page.goto(rota);
    await fontes(page);
    await linksNoTab(page, browserName);
    await page.keyboard.press('Tab');
    await expect(page.locator('.pular'), `${nome} ${idioma}`).toBeFocused();
    const problemas: string[] = [];
    const vistos = new Set<string>();
    for (let i = 0; i < 80; i++) {
      // A rolagem até o elemento focado pode terminar um instante depois da tecla (WebKit).
      await page
        .waitForFunction(() => { const r = document.activeElement!.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }, null, { timeout: 2000 })
        .catch(() => {});
      const f = await page.evaluate(() => {
        const e = document.activeElement as HTMLElement | null;
        if (!e || e === document.body) return null;
        const s = getComputedStyle(e);
        const r = e.getBoundingClientRect();
        return {
          chave: e.outerHTML.slice(0, 120),
          semContorno: s.outlineStyle === 'none' || parseFloat(s.outlineWidth) < 2,
          nome: (e.getAttribute('aria-label') || e.textContent || e.querySelector('img')?.alt || '').trim(),
          fora: r.bottom <= 0 || r.top >= innerHeight,
        };
      });
      if (!f || vistos.has(f.chave)) break;
      vistos.add(f.chave);
      if (f.semContorno) problemas.push(`sem contorno de foco: ${f.chave}`);
      if (!f.nome) problemas.push(`sem nome: ${f.chave}`);
      if (f.fora) problemas.push(`foco fora da tela: ${f.chave}`);
      await page.keyboard.press('Tab');
    }
    expect(problemas, `${nome} ${idioma}`).toEqual([]);
    expect(vistos.size, `${nome} ${idioma}`).toBeGreaterThan(8);
  }
});

test('alvos de toque de pelo menos 24×24 (WCAG 2.5.8) · 12 páginas · 390×844', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [idioma, nome, rota] of PAGINAS) {
    await page.goto(rota);
    const pequenos = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('a, button, [tabindex="0"]')]
        .filter((e) => {
          const r = e.getBoundingClientRect();
          // links dentro de uma frase e o "pular" (fora da tela até receber foco) são exceções
          return r.width > 0 && !e.classList.contains('pular') && !e.closest('p:not(.palco__todos) > a.fraseado') && (r.width < 24 || r.height < 24);
        })
        .map((e) => `${e.outerHTML.slice(0, 80)} ${Math.round(e.getBoundingClientRect().width)}×${Math.round(e.getBoundingClientRect().height)}`),
    );
    expect(pequenos, `${nome} ${idioma}`).toEqual([]);
  }
});
