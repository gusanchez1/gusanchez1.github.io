import { expect, test, type Page } from '@playwright/test';
import { linksNoTab } from './comum.ts';

const tema = (page: Page) => page.evaluate(() => getComputedStyle(document.documentElement).colorScheme);
const fundo = (page: Page) => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
const CAPTURAS = /\/_astro\/(vitrine|caso|m0\d)-[^/]*\.webp/;
/** Nome da captura sem tamanho nem sufixo do build. */
const nomeDe = (url: string) => url.split('/').pop()!.replace(/-\d+w\..*$/, '');
const CLARO = 'rgb(244, 247, 251)';
const ESCURO = 'rgb(19, 17, 18)';

test.describe('tema', () => {
  test('primeiro acesso segue o sistema e acompanha mudanças · claro e escuro', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/');
    expect(await fundo(page)).toBe(ESCURO);
    expect(await page.evaluate(() => localStorage.getItem('tema'))).toBeNull();
    await page.emulateMedia({ colorScheme: 'light' });
    expect(await fundo(page)).toBe(CLARO);
  });

  test('escolha manual persiste em recarga, navegação, idioma e voltar/avançar; volta ao sistema', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/');
    await page.getByRole('button', { name: 'Mudar para o tema escuro' }).click();
    expect(await fundo(page)).toBe(ESCURO);
    await page.reload();
    expect(await fundo(page)).toBe(ESCURO);
    await page.locator('.nav').getByRole('link', { name: 'Serviços' }).click();
    await expect(page).toHaveURL(/\/servicos\/$/);
    await expect.poll(() => fundo(page)).toBe(ESCURO);
    await page.locator('[data-idioma]').click();
    await expect(page).toHaveURL(/\/en\/services\/$/);
    await expect.poll(() => fundo(page)).toBe(ESCURO);
    await expect(page.getByRole('button', { name: 'Switch to light theme' })).toBeVisible();
    // muda para claro aqui e volta no histórico: a página anterior acompanha
    await page.getByRole('button', { name: 'Switch to light theme' }).click();
    await page.goBack();
    await expect.poll(() => fundo(page)).toBe(CLARO);
    await page.goForward();
    await expect.poll(() => fundo(page)).toBe(CLARO);
    const seguir = page.locator('.rodape [data-seguir]');
    await expect(seguir).toHaveAttribute('aria-pressed', 'false');
    await seguir.click();
    await expect(seguir).toHaveAttribute('aria-pressed', 'true');
    await page.emulateMedia({ colorScheme: 'dark' });
    expect(await fundo(page)).toBe(ESCURO);
  });

  test('tema escolhido já vale quando o corpo da página é criado (sem piscar)', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.addInitScript(() => {
      localStorage.setItem('tema', 'dark');
      new MutationObserver((_, o) => {
        if (!document.body) return;
        (window as unknown as { temaNoCorpo: string }).temaNoCorpo = document.documentElement.dataset.tema ?? 'nenhum';
        o.disconnect();
      }).observe(document, { childList: true, subtree: true });
    });
    await page.goto('/');
    expect(await page.evaluate(() => (window as unknown as { temaNoCorpo: string }).temaNoCorpo)).toBe('dark');
  });

  test('sem armazenamento a página funciona e o botão troca o tema', async ({ page }) => {
    const erros: string[] = [];
    page.on('pageerror', (e) => erros.push(e.message));
    await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get: () => { throw new DOMException('bloqueado', 'SecurityError'); } }));
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/');
    await page.getByRole('button', { name: 'Mudar para o tema escuro' }).click();
    expect(await fundo(page)).toBe(ESCURO);
    expect(await tema(page)).toBe('dark');
    await page.locator('.rodape [data-seguir]').click();
    expect(await fundo(page)).toBe(CLARO);
    expect(erros).toEqual([]);
  });

  test('movimento reduzido desliga animações e transições', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await page.locator('[data-aba]').nth(1).click();
    const movimentos = await page.evaluate(() =>
      [document.querySelector('.vitrine__tela.is-ativa')!, document.querySelector('.botao')!].map((e) => `${getComputedStyle(e).animationName} ${getComputedStyle(e).transitionDuration}`),
    );
    expect(movimentos).toEqual(['none 0s', 'none 0s']);
  });
});

test.describe('menu do celular', () => {
  test.use({ viewport: { width: 390, height: 844 } });
  const abrir = async (page: Page) => {
    await page.goto('/');
    const botao = page.locator('[data-menu]');
    await expect(page.locator('.nav')).toBeHidden();
    await botao.click();
    await expect(botao).toHaveAttribute('aria-expanded', 'true');
    await expect(botao).toHaveAttribute('aria-label', 'Fechar menu');
    await expect(page.locator('.nav')).toBeVisible();
    return botao;
  };
  const fechado = async (page: Page) => {
    await expect(page.locator('[data-menu]')).toHaveAttribute('aria-expanded', 'false');
  };

  test('Esc fecha e devolve o foco ao botão', async ({ page }) => {
    const botao = await abrir(page);
    await page.locator('.nav a').first().focus();
    await page.keyboard.press('Escape');
    await fechado(page);
    await expect(botao).toBeFocused();
  });

  test('toque fora fecha', async ({ page }) => {
    await abrir(page);
    await page.mouse.click(200, 800);
    await fechado(page);
  });

  test('pelo teclado: o foco entra no menu ao abrir, percorre os itens e sai sem armadilha', async ({ page, browserName }) => {
    await page.goto('/');
    await linksNoTab(page, browserName);
    await page.locator('[data-menu]').focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('.nav a').first()).toBeFocused();
    const itens: string[] = [];
    for (let i = 0; i < 20; i++) {
      const dentro = await page.evaluate(() => !!document.activeElement?.closest('[data-topo]'));
      if (!dentro) break;
      itens.push(await page.evaluate(() => (document.activeElement as HTMLElement).textContent?.trim() || (document.activeElement as HTMLElement).ariaLabel || ''));
      await page.keyboard.press('Tab');
    }
    expect(itens.slice(0, 5)).toEqual(['Projetos', 'Serviços', 'Sobre', 'Contato', 'Currículo']);
    await fechado(page);
  });

  test('aberto pelo toque, o Tab seguinte entra no menu', async ({ page, browserName }) => {
    await abrir(page);
    await linksNoTab(page, browserName);
    await page.locator('[data-menu]').focus();
    await page.keyboard.press('Tab');
    await expect(page.locator('.nav a').first()).toBeFocused();
  });

  test('navegar fecha e leva à página', async ({ page }) => {
    await abrir(page);
    await page.locator('.nav').getByRole('link', { name: 'Contato' }).click();
    await expect(page).toHaveURL(/\/contato\/$/);
    await fechado(page);
  });

  test('alargar a janela fecha', async ({ page }) => {
    await abrir(page);
    await page.setViewportSize({ width: 1280, height: 800 });
    await fechado(page);
    await expect(page.locator('.nav')).toBeVisible();
    await expect(page.locator('[data-menu]')).toBeHidden();
  });
});

test.describe('vitrine', () => {
  test('botões trocam a tela, anunciam o estado e funcionam pelo teclado · pt', async ({ page }) => {
    const pedidas: string[] = [];
    page.on('request', (r) => CAPTURAS.test(r.url()) && pedidas.push(nomeDe(r.url())));
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    expect([...new Set(pedidas)], 'só a primeira tela é carregada de início').toEqual(['vitrine-1-site-desktop']);
    const abas = page.locator('[data-aba]');
    await expect(abas).toHaveText(['Site', 'Agendamento', 'Painel', 'Celular']);
    const legendas = [/página inicial/, /Agendamento: só aparecem/, /agenda da semana/, /No celular/];
    for (let i = 0; i < 4; i++) {
      await abas.nth(i).focus();
      await page.keyboard.press(i % 2 ? 'Space' : 'Enter');
      for (let j = 0; j < 4; j++) await expect(abas.nth(j)).toHaveAttribute('aria-pressed', String(i === j));
      const visiveis = page.locator('.vitrine__tela:visible');
      await expect(visiveis).toHaveCount(1);
      await expect(visiveis.locator('figcaption')).toContainText(legendas[i]!);
      await expect(visiveis.locator('figcaption')).toContainText('fictíci');
      // A imagem é carregada sob demanda: cada aba precisa mostrar a sua antes da próxima troca.
      await expect.poll(() => visiveis.locator('img:visible').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
    }
    await expect.poll(() => new Set(pedidas).size).toBe(4);
  });

  test('trocar de aba não desloca os botões nem muda o quadro da imagem · 1280 e 390', async ({ page }) => {
    for (const [width, height] of [[1280, 800], [390, 844]] as const) {
      await page.setViewportSize({ width, height });
      await page.goto('/');
      const medir = () =>
        page.evaluate(() => {
          const q = [...document.querySelectorAll<HTMLElement>('.vitrine__tela.is-ativa .tela__ampliar')].find((e) => e.offsetParent)!.getBoundingClientRect();
          return [Math.round(document.querySelector('.abas')!.getBoundingClientRect().top + scrollY), Math.round(q.width), Math.round(q.height)];
        });
      const inicial = await medir();
      for (let i = 1; i < 4; i++) {
        await page.locator('[data-aba]').nth(i).click();
        expect(await medir(), `aba ${i} em ${width}px`).toEqual(inicial);
      }
    }
  });

  test('celular em pé recebe a versão de celular, com texto e legenda próprios, sem baixar a de computador', async ({ page }) => {
    const pedidas: string[] = [];
    page.on('request', (r) => CAPTURAS.test(r.url()) && pedidas.push(nomeDe(r.url())));
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.locator('[data-aba]').nth(2).click();
    const tela = page.locator('.vitrine__tela.is-ativa');
    await expect(tela.locator('img:visible')).toHaveAttribute('alt', /Agenda do dia/);
    await expect(tela.locator('figcaption')).toContainText('a agenda do dia');
    await expect(tela.locator('figcaption')).not.toContainText('semana', { useInnerText: true });
    await page.waitForLoadState('networkidle');
    expect([...new Set(pedidas)].sort()).toEqual(['vitrine-1-site-mobile', 'vitrine-3-painel-mobile']);
  });

  test('telas individuais abrem uma a uma, com texto próprio, e o foco volta ao link', async ({ page }) => {
    await page.goto('/');
    await page.locator('[data-aba]').nth(3).click();
    const links = page.locator('.vitrine__tela.is-ativa .tela__detalhes a:visible');
    await expect(links).toHaveCount(3);
    for (let i = 0; i < 3; i++) {
      const link = links.nth(i);
      await link.focus();
      await page.keyboard.press('Enter');
      const img = page.locator('[data-zoom] img');
      await expect(img).toHaveAttribute('alt', /celular/);
      await expect.poll(() => img.evaluate((e) => (e as HTMLImageElement).naturalWidth)).toBeGreaterThan(700);
      const caixa = await img.evaluate((e) => ({ l: e.getBoundingClientRect().width, natural: (e as HTMLImageElement).naturalHeight / (e as HTMLImageElement).naturalWidth, razao: e.getBoundingClientRect().height / e.getBoundingClientRect().width }));
      expect(caixa.l).toBeLessThanOrEqual(448);
      expect(Math.abs(caixa.razao - caixa.natural), 'sem distorção').toBeLessThan(0.02);
      await page.keyboard.press('Escape');
      await expect(link).toBeFocused();
      // O evento "close" do diálogo só chega no quadro seguinte e devolve o foco a este link: esperar
      // por ele antes de focar o próximo, ou ele rouba o foco no meio da volta.
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    }
  });

  test('o estudo de caso não repete na galeria a imagem de abertura', async ({ page }) => {
    await page.goto('/projetos/nardelli-barber/');
    const fontes = await page.locator('figure .tela__ampliar:visible img').evaluateAll((l) => l.map((i) => (i as HTMLImageElement).getAttribute('src')));
    expect(new Set(fontes).size).toBe(fontes.length);
    expect(fontes.length).toBe(9); // abertura + 8 telas
    await expect(page.locator('.grupo h3')).toHaveText(['Experiência do cliente', 'Gestão operacional', 'Regras de negócio', 'Gestão comercial', 'Experiência no celular']);
    await expect(page.locator('.telas__aviso')).toContainText('não representam os resultados reais');
  });
});

test.describe('dois projetos', () => {
  for (const [home, lista, caso, outroCaso] of [
    ['/', '/projetos/', '/projetos/pilotagem/', '/en/projects/pilotagem/'],
    ['/en/', '/en/projects/', '/en/projects/pilotagem/', '/projetos/pilotagem/'],
  ] as const) {
    test(`Nardelli segue como destaque único e o Pilotagem é o segundo · ${home}`, async ({ page }) => {
      for (const rota of [home, lista]) {
        await page.goto(rota);
        await expect(page.locator('.palco__grade, .destaque')).toHaveCount(1);
        await expect(page.locator('.palco__grade, .destaque')).toHaveAttribute('id', 'nardelli-barber');
        await expect(page.locator('li.outro')).toHaveCount(1);
        await expect(page.locator(`li.outro#pilotagem a[href="${caso}"]`)).toBeVisible();
      }
    });

    test(`estudo de caso do Pilotagem: sem código, site ou vídeo, com capa e seis telas · ${caso}`, async ({ page }) => {
      await page.goto(caso);
      await expect(page.locator('main a[target="_blank"]')).toHaveCount(0);
      await expect(page.locator('main figure .tela__ampliar:visible img')).toHaveCount(7);
      await expect(page.locator('.grupo h3')).toHaveCount(3);
      await expect(page.locator('#evolucao dt')).toHaveCount(7);
      await expect(page.locator('.telas__aviso')).toContainText(/fictíci|fictional/);
      await page.locator('[data-idioma]').click();
      await expect(page).toHaveURL(new RegExp(`${outroCaso}$`));
    });
  }

  test('a troca de idioma mantém a seção nova', async ({ page }) => {
    await page.goto('/projetos/pilotagem/#evolucao');
    await page.locator('[data-idioma]').click();
    await expect(page).toHaveURL(/\/en\/projects\/pilotagem\/#evolucao$/);
  });

  test('capa: no celular em pé aparece a captura de celular, sem passar do tamanho original', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/projetos/pilotagem/');
    const img = page.locator('.abre figure img:visible');
    await expect(img).toHaveAttribute('src', /visao-geral-celular/);
    expect(await img.evaluate((i) => i.getBoundingClientRect().width)).toBeLessThanOrEqual(390);
  });

  test('ampliação por teclado no Pilotagem: abre, fecha com Esc e devolve o foco', async ({ page }) => {
    await page.goto('/projetos/pilotagem/');
    const link = page.locator('#telas [data-ampliar]:visible').first();
    await link.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-zoom]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-zoom]')).toBeHidden();
    await expect(link).toBeFocused();
  });

  for (const [rota, destino] of [['/', '/projetos/pilotagem/'], ['/en/', '/en/projects/pilotagem/']] as const) {
    test(`competências levam às seções do Pilotagem · ${rota}`, async ({ page }) => {
      await page.goto(rota);
      for (const ancora of ['tecnico', 'evidencias']) {
        const link = page.locator(`.aplicadas a[href="${destino}#${ancora}"]`);
        await expect(link).toHaveCount(1);
      }
      await page.goto(`${destino}#evidencias`);
      await expect(page.locator('#evidencias')).toBeInViewport();
    });
  }
});

test.describe('imagem ampliada', () => {
  test('abre por clique e teclado; Esc, botão e fundo fecham; o foco volta', async ({ page }) => {
    await page.goto('/projetos/nardelli-barber/');
    const link = page.locator('[data-ampliar]:visible').first();
    const dialogo = page.locator('[data-zoom]');
    await link.click();
    await expect(dialogo).toBeVisible();
    await expect(dialogo.locator('img')).toHaveAttribute('alt', /Primeira tela do site/);
    await expect(dialogo.locator('[data-zoom-legenda]')).toContainText('Site próprio, com a identidade da barbearia.');
    await page.keyboard.press('Escape');
    await expect(dialogo).toBeHidden();
    await expect(link).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialogo).toBeVisible();
    await dialogo.getByRole('button', { name: 'Fechar imagem' }).click();
    await expect(dialogo).toBeHidden();
    await expect(link).toBeFocused();
    await link.click();
    await page.mouse.click(4, 4);
    await expect(dialogo).toBeHidden();
  });

  test('em tela estreita amplia de verdade e a imagem rola · 390×844', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/projetos/nardelli-barber/');
    // A agenda semanal só existe em versão de computador: ampliar precisa permitir lê-la.
    const link = page.locator('#telas [data-ampliar]').filter({ has: page.getByAltText(/^Agenda semanal completa/) });
    const antes = await link.locator('img').evaluate((i) => i.getBoundingClientRect().width);
    await link.click();
    const img = page.locator('[data-zoom] img');
    await expect(img).toBeVisible();
    await expect.poll(() => img.evaluate((i) => (i as HTMLImageElement).naturalWidth)).toBeGreaterThan(1000);
    expect(await img.evaluate((i) => i.getBoundingClientRect().width)).toBeGreaterThan(antes * 1.8);
    const area = page.locator('[data-zoom-area]');
    expect(await area.evaluate((a) => a.scrollWidth > a.clientWidth)).toBe(true);
    await area.focus();
    await page.keyboard.press('ArrowRight');
    await expect.poll(() => area.evaluate((a) => a.scrollLeft)).toBeGreaterThan(0);
  });
});

test.describe('copiar e-mail', () => {
  // Substitui as duas vias de cópia antes da página carregar, para controlar o resultado nos três navegadores.
  const simular = (page: Page, funciona: boolean) =>
    page.addInitScript((ok) => {
      const estado = window as unknown as { copiado?: string };
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: (t: string) => (ok ? ((estado.copiado = t), Promise.resolve()) : Promise.reject(new Error('negado'))) },
      });
      document.execCommand = () => false;
    }, funciona);

  for (const [rota, botaoNome, ok, erro, ajuda] of [
    ['/contato/', 'Copiar endereço', 'Endereço copiado', 'Não foi copiado', /Selecione o endereço/],
    ['/en/contact/', 'Copy address', 'Address copied', 'Not copied', /Select it and copy it manually/],
  ] as const) {
    test(`sucesso: confirma, anuncia e copia o endereço · ${rota}`, async ({ page }) => {
      await simular(page, true);
      await page.goto(rota);
      const botao = page.getByRole('button', { name: botaoNome });
      await botao.focus();
      await page.keyboard.press('Enter');
      await expect(page.locator('[data-copia] span')).toHaveText(ok);
      await expect(page.locator('[data-aviso]')).toHaveText(ok);
      expect(await page.evaluate(() => (window as unknown as { copiado?: string }).copiado)).toBe('gustavoavelino07@gmail.com');
      await expect(page.locator('[data-copia] span')).toHaveText(botaoNome, { timeout: 5000 });
    });

    test(`falha: não afirma que copiou, explica e seleciona o endereço · ${rota}`, async ({ page }) => {
      await simular(page, false);
      await page.goto(rota);
      await page.getByRole('button', { name: botaoNome }).click();
      await expect(page.locator('[data-copia] span')).toHaveText(erro);
      await expect(page.locator('[data-aviso]')).toHaveText(ajuda);
      await expect(page.locator('[data-aviso]')).toBeVisible();
      expect(await page.evaluate(() => getSelection()?.toString())).toContain('gustavoavelino07@gmail.com');
      await expect(page.getByText(ok)).toHaveCount(0);
    });
  }
});

test.describe('idioma', () => {
  for (const [de, para] of [
    ['/#projetos', '/en/#projects'],
    ['/#tecnologias', '/en/#skills'],
    ['/en/#education', '/#formacao'],
    ['/en/#about', '/#sobre'],
    ['/#nardelli-barber', '/en/#nardelli-barber'],
    ['/projetos/nardelli-barber/#decisoes', '/en/projects/nardelli-barber/#decisoes'],
    ['/en/about/#cv', '/sobre/#cv'],
    ['/contato/', '/en/contact/'],
  ] as const) {
    test(`troca mantém a página e a seção · ${de} → ${para}`, async ({ page, baseURL }) => {
      await page.goto(de);
      await page.locator('[data-idioma]').click();
      await expect(page).toHaveURL(`${baseURL}${para}`);
    });
  }

  test('o idioma do navegador não redireciona', async ({ browser, baseURL }) => {
    const contexto = await browser.newContext({ locale: 'en-US' });
    const page = await contexto.newPage();
    await page.goto(`${baseURL}/`);
    await page.waitForLoadState('networkidle');
    await expect(page).toHaveURL(`${baseURL}/`);
    await contexto.close();
  });
});

test.describe('sem JavaScript', () => {
  test.use({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });

  test('conteúdo, navegação e imagens continuam disponíveis · home e contato', async ({ page }) => {
    await page.goto('/');
    await expect(page.locator('.nav')).toBeVisible();
    for (const s of ['[data-menu]', '[data-botao-tema]', '.abas', '[data-seguir] >> nth=0', '[data-copia]']) await expect(page.locator(s)).toBeHidden();
    await expect(page.locator('.vitrine__tela')).toHaveCount(4);
    await expect(page.locator('.vitrine__tela:visible')).toHaveCount(4);
    await expect(page.locator('[data-ampliar]:visible').first()).toHaveAttribute('href', /\.webp$/);
    await expect(page.getByRole('link', { name: 'Agenda do dia', exact: true })).toBeVisible();
    await page.locator('.nav').getByRole('link', { name: 'Contato' }).click();
    await expect(page.getByRole('link', { name: 'Enviar e-mail' })).toHaveAttribute('href', /^mailto:/);
    await expect(page.locator('[data-endereco]')).toBeVisible();
    await page.locator('[data-idioma]').click();
    await expect(page).toHaveURL(/\/en\/contact\/$/);
  });

  test('o tema ainda segue o sistema', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto('/');
    expect(await fundo(page)).toBe(ESCURO);
  });
});
