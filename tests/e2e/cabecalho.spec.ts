import { expect, test, type Page } from '@playwright/test';
import { fontes, linksNoTab, PAGINAS } from './comum.ts';

test.use({ contextOptions: { reducedMotion: 'reduce' } });

const barra = (page: Page) => page.locator('[data-topo]').evaluate((e) => e.getBoundingClientRect().toJSON() as { top: number; bottom: number; height: number });
const fim = (page: Page) => page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
const rolagem = (page: Page) => page.evaluate(() => scrollY);

/** O alvo aparece inteiro abaixo da barra (ou a página chegou ao fim e não há como rolar mais). */
const livre = async (page: Page, seletor: string) => {
  await expect
    .poll(async () => {
      const topo = await page.locator(seletor).evaluate((e) => e.getBoundingClientRect().top);
      return topo - (await barra(page)).bottom;
    }, { message: `${seletor} atrás da barra` })
    .toBeGreaterThanOrEqual(-0.5);
};

for (const [largura, altura] of [[320, 640], [390, 844], [768, 1024], [844, 390], [1024, 600], [1440, 900]] as const) {
  test(`barra visível ao fim das páginas, com altura prevista e menor que um quinto da tela · ${largura}×${altura}`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura });
    for (const [, , rota] of PAGINAS) {
      await page.goto(rota);
      await fontes(page);
      await fim(page);
      const b = await barra(page);
      expect(b.top, rota).toBe(0);
      expect(b.height, rota).toBeLessThanOrEqual(altura / 5);
      // O espaço reservado para âncoras e foco precisa cobrir a altura real (a barra não quebrou em duas linhas).
      const reservado = await page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop));
      expect(reservado, rota).toBeGreaterThanOrEqual(b.height);
      expect(await page.evaluate(() => !!document.elementFromPoint(innerWidth / 2, 2)?.closest('[data-topo]')), rota).toBe(true);
    }
  });
}

for (const [largura, altura] of [[390, 844], [1440, 900]] as const) {
  test(`índice, botão de arquitetura e "Ver projetos" param abaixo da barra · ${largura}×${altura}`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura });
    for (const rota of ['/projetos/pilotagem/', '/en/projects/nardelli-barber/']) {
      await page.goto(rota);
      await fontes(page);
      const alvos = await page.locator('.sumario a').evaluateAll((l) => l.map((a) => a.getAttribute('href')!));
      for (const alvo of alvos) {
        await page.locator(`.sumario a[href="${alvo}"]`).click();
        await livre(page, alvo);
      }
      await page.goto(rota);
      await page.locator('.abre a[href="#tecnico"]').click();
      await livre(page, '#tecnico-t');
    }
    for (const [rota, alvo] of [['/', '#pj-t'], ['/en/', '#pj-t']] as const) {
      await page.goto(rota);
      await page.locator('.hero .botao--primario').click();
      await livre(page, alvo);
    }
  });
}

test('links antigos, competências e troca de idioma caem abaixo da barra', async ({ page }) => {
  for (const [rota, alvo] of [
    ['/#projetos', '#projetos'], ['/#tecnologias', '#tecnologias'], ['/#formacao', '#formacao'], ['/#contato', '#contato'],
    ['/#nardelli-barber', '#nardelli-barber'], ['/en/#skills', '#skills'], ['/en/#about', '#about'], ['/sobre/#cv', '#cv'],
  ] as const) {
    await page.goto(rota);
    await fontes(page);
    await livre(page, alvo);
  }
  await page.goto('/');
  await page.locator('.aplicadas a[href="/projetos/pilotagem/#evidencias"]').click();
  await livre(page, '#evidencias');
  await page.locator('[data-idioma]').click();
  await expect(page).toHaveURL(/\/en\/projects\/pilotagem\/#evidencias$/);
  await livre(page, '#evidencias');
});

test('foco pelo teclado não fica sob a barra, voltando a página', async ({ page, browserName }) => {
  // O WebKit de teste não rola até o foco nesta sequência nem sem a barra fixa; não serve para medir isto.
  test.skip(browserName === 'webkit', 'o motor de teste não rola até o foco, com ou sem a barra');
  await page.goto('/projetos/pilotagem/');
  await fontes(page);
  await linksNoTab(page, browserName);
  await page.locator('footer a').first().focus();
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Shift+Tab');
    const coberto = await page.evaluate(() => {
      const e = document.activeElement as HTMLElement;
      if (e.closest('[data-topo], .pular')) return '';
      const r = e.getBoundingClientRect();
      const b = document.querySelector('[data-topo]')!.getBoundingClientRect().bottom;
      // Elemento pequeno precisa estar inteiro à vista; o grande (captura), ao menos em parte (WCAG 2.4.11).
      return (r.height <= 60 ? r.top < b - 0.5 : r.bottom <= b) ? `${e.tagName} ${e.textContent?.trim().slice(0, 30)} ${r.top}` : '';
    });
    expect(coberto).toBe('');
  }
});

test('focar e usar os controles da barra não muda a rolagem', async ({ page }) => {
  await page.goto('/projetos/pilotagem/');
  await page.evaluate(() => scrollTo(0, 2000));
  for (const s of ['[data-topo] .marca', '.nav a >> nth=0', '[data-idioma]', '[data-botao-tema]']) {
    await page.locator(s).focus();
    expect(await rolagem(page), s).toBe(2000);
  }
  await page.keyboard.press('Enter');
  expect(await rolagem(page)).toBe(2000);
});

test('pular para o conteúdo continua à frente da barra e leva ao conteúdo', async ({ page }) => {
  await page.goto('/');
  await page.locator('.pular').focus();
  expect(await page.evaluate(() => { const r = document.activeElement!.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === document.activeElement; })).toBe(true);
  await page.keyboard.press('Enter');
  await expect(page.locator('#conteudo')).toBeFocused();
  await livre(page, '#conteudo');
});

test('menu aberto no meio da página não desloca o conteúdo e cabe na tela', async ({ page }) => {
  for (const [width, height] of [[390, 844], [844, 390]] as const) {
    await page.setViewportSize({ width, height });
    await page.goto('/projetos/pilotagem/');
    await fontes(page);
    await page.evaluate(() => scrollTo(0, 1500));
    const antes = await page.locator('#conteudo').evaluate((e) => e.getBoundingClientRect().top);
    // Clique na posição do botão, como uma pessoa: locator.click() rola a página por conta própria antes de clicar.
    const botao = (await page.locator('[data-menu]').boundingBox())!;
    await page.mouse.click(botao.x + botao.width / 2, botao.y + botao.height / 2);
    await expect(page.locator('.nav')).toBeVisible();
    expect(await rolagem(page)).toBe(1500);
    expect(await page.locator('#conteudo').evaluate((e) => e.getBoundingClientRect().top)).toBe(antes);
    expect(await page.locator('.nav').evaluate((e) => e.getBoundingClientRect().bottom)).toBeLessThanOrEqual(height + 0.5);
    const ultimo = page.locator('[data-seguir]').first();
    await ultimo.scrollIntoViewIfNeeded();
    await expect(ultimo).toBeInViewport();
    expect(await rolagem(page)).toBe(1500);
  }
});

test('ampliação de imagem cobre a barra', async ({ page }) => {
  await page.goto('/projetos/pilotagem/');
  await page.locator('#telas [data-ampliar]:visible').first().click();
  await expect(page.locator('[data-zoom]')).toBeVisible();
  expect(await page.evaluate(() => !document.elementFromPoint(20, 20)?.closest('[data-topo]'))).toBe(true);
});

test('janela muito baixa (ou zoom alto): a barra rola com a página', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 320 });
  await page.goto('/projetos/pilotagem/');
  await fim(page);
  expect((await barra(page)).bottom).toBeLessThan(0);
});

test.describe('sem JavaScript', () => {
  test.use({ javaScriptEnabled: false });
  test('no celular o menu aberto rola com a página; no computador a barra fica', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/projetos/pilotagem/');
    await expect(page.locator('.nav')).toBeVisible();
    await page.keyboard.press('End');
    await expect.poll(async () => (await barra(page)).bottom).toBeLessThan(0);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/projetos/pilotagem/');
    await page.keyboard.press('End');
    await expect.poll(() => rolagem(page)).toBeGreaterThan(500);
    expect((await barra(page)).top).toBe(0);
  });
});
