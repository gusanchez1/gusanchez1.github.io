import { expect, test } from '@playwright/test';
import { fontes, PAGINAS, sobras } from './comum.ts';

for (const [idioma, nome, rota] of PAGINAS) {
  test(`carga sem erros, sem falhas e sem terceiros · ${nome} · ${idioma}`, async ({ page, baseURL }) => {
    const erros: string[] = [];
    page.on('console', (m) => m.type() === 'error' && erros.push(m.text()));
    page.on('pageerror', (e) => erros.push(e.message));
    page.on('requestfailed', (r) => erros.push(`falhou: ${r.url()}`));
    page.on('response', (r) => r.status() >= 400 && erros.push(`${r.status()}: ${r.url()}`));
    page.on('request', (r) => !r.url().startsWith(baseURL!) && !r.url().startsWith('data:') && erros.push(`terceiro: ${r.url()}`));
    await page.goto(rota);
    await fontes(page);
    await page.waitForLoadState('networkidle');
    expect(erros).toEqual([]);
    await expect(page.locator('h1')).toHaveCount(1);
  });
}

const RESOLUCOES = [
  [320, 640], [375, 667], [390, 844], [768, 1024], [1024, 768], [1280, 800], [1440, 900], [1920, 1080], [2560, 1440],
  // deitados: celulares e tablets
  [640, 360], [844, 390], [932, 430], [1024, 600], [1180, 820],
] as const;

for (const [largura, altura] of RESOLUCOES) {
  test(`sem rolagem horizontal nas 12 páginas · ${largura}×${altura}`, async ({ page }) => {
    await page.setViewportSize({ width: largura, height: altura });
    const achados: string[] = [];
    for (const [idioma, nome, rota] of PAGINAS) {
      await page.goto(rota);
      await fontes(page);
      achados.push(...(await sobras(page)).map((s) => `${nome} ${idioma}: ${s}`));
    }
    expect(achados).toEqual([]);
  });
}

// Fonte padrão do navegador em 32px: textos e pontos de quebra em "em" acompanham, como na configuração do usuário.
// Chromium: protocolo de depuração. Firefox: preferência do próprio navegador. O WebKit não tem como mudar o padrão;
// nele o texto é ampliado pela raiz, sem mover os pontos de quebra, o que é mais apertado que a situação real.
for (const [largura, altura] of [[320, 640], [390, 844], [768, 1024], [1440, 900]] as const) {
  test(`texto a 200% sem rolagem horizontal · ${largura}×${altura}`, async ({ page, browserName, playwright, baseURL }) => {
    const viewport = { width: largura, height: altura };
    const firefox = browserName === 'firefox' ? await playwright.firefox.launch({ firefoxUserPrefs: { 'font.size.variable.x-western': 32 } }) : null;
    const alvo = firefox ? await firefox.newPage({ baseURL, viewport }) : page;
    try {
      if (browserName === 'chromium') {
        const sessao = await alvo.context().newCDPSession(alvo);
        await sessao.send('Page.enable');
        await sessao.send('Page.setFontSizes', { fontSizes: { standard: 32, fixed: 26 } });
      }
      await alvo.setViewportSize(viewport);
      const achados: string[] = [];
      for (const [idioma, nome, rota] of PAGINAS) {
        await alvo.goto(rota);
        if (browserName === 'webkit') await alvo.addStyleTag({ content: 'html { font-size: 200% }' });
        await fontes(alvo);
        expect(await alvo.evaluate(() => getComputedStyle(document.documentElement).fontSize)).toBe('32px');
        achados.push(...(await sobras(alvo)).map((s) => `${nome} ${idioma}: ${s}`));
      }
      expect(achados).toEqual([]);
    } finally {
      await firefox?.close();
    }
  });
}

test('primeira dobra: título e ações visíveis; captura aparece no celular comum · home', async ({ page, browserName }, info) => {
  // Os mínimos foram medidos no Chromium; nos outros motores a métrica da fonte muda 1 a 2 pontos.
  const folga = browserName === 'chromium' ? 0 : 2;
  const medidas: Record<string, unknown>[] = [];
  for (const [w, h] of [[320, 640], [375, 667], [390, 844], [768, 1024], [1024, 768], [1280, 800], [1440, 900]] as const) {
    await page.setViewportSize({ width: w, height: h });
    for (const rota of ['/', '/en/']) {
      await page.goto(rota);
      await fontes(page);
      const m = await page.evaluate(() => {
        const acao = document.querySelector('.hero .botao--primario')!.getBoundingClientRect();
        const img = [...document.querySelectorAll<HTMLElement>('.vitrine__tela .tela__ampliar')].find((e) => e.offsetParent)!.getBoundingClientRect();
        return { acaoFim: Math.round(acao.bottom), capturaTopo: Math.round(img.top), visivel: Math.round(Math.max(0, Math.min(1, (innerHeight - img.top) / img.height)) * 100) };
      });
      medidas.push({ rota, resolucao: `${w}×${h}`, ...m });
      expect(m.acaoFim, `${rota} ${w}×${h}`).toBeLessThanOrEqual(h);
      // Em tela larga, os mínimos do protótipo C aprovado (percentual visível da captura).
      // Em celular em pé a captura agora é vertical (4:5) e não precisa caber inteira: basta começar na primeira dobra.
      const minimo = ({ '390×844': 45, '768×1024': 96, '1024×768': 97, '1280×800': 85, '1440×900': 100 } as Record<string, number>)[`${w}×${h}`];
      if (minimo) expect(m.visivel, `${rota} ${w}×${h}`).toBeGreaterThanOrEqual(minimo - folga);
    }
  }
  await info.attach('primeira-dobra.json', { body: JSON.stringify(medidas), contentType: 'application/json' });
});

test('endereço inexistente mostra a página 404 nos dois idiomas', async ({ page }) => {
  const r = await page.goto('/nao-existe/');
  expect(r?.status()).toBe(404);
  await expect(page.locator('h1')).toHaveText('Página não encontrada');
  await page.getByRole('link', { name: 'Go to the home page' }).click();
  await expect(page).toHaveURL(/\/en\/$/);
});
