// Copiar o e-mail: só confirma quando a cópia acontece; se o navegador recusar, diz o que fazer.
async function copiar(texto: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(texto);
    return true;
  } catch {
    const campo = Object.assign(document.createElement('textarea'), { value: texto });
    document.body.append(campo);
    campo.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      /* sem suporte */
    }
    campo.remove();
    return ok;
  }
}

for (const bloco of document.querySelectorAll<HTMLElement>('[data-copiar-bloco]')) {
  const botao = bloco.querySelector<HTMLButtonElement>('[data-copia]')!;
  const rotulo = botao.querySelector('span')!;
  const aviso = bloco.querySelector<HTMLElement>('[data-aviso]')!;
  const endereco = bloco.querySelector<HTMLElement>('[data-endereco]')!;
  const antes = rotulo.textContent;
  let espera: number | undefined;

  botao.addEventListener('click', async () => {
    clearTimeout(espera);
    aviso.textContent = '';
    aviso.classList.add('sr-only');
    const ok = await copiar(botao.dataset.copia!);
    botao.focus();
    rotulo.textContent = (ok ? botao.dataset.ok : botao.dataset.erro)!;
    aviso.textContent = (ok ? botao.dataset.ok : botao.dataset.ajuda)!;
    if (!ok) {
      aviso.classList.remove('sr-only');
      getSelection()?.selectAllChildren(endereco); // deixa o endereço pronto para copiar à mão
    }
    espera = window.setTimeout(() => (rotulo.textContent = antes), ok ? 2000 : 6000);
  });
}
