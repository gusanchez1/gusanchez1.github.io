// Ampliação das capturas. Sem JavaScript, o link abre o arquivo da imagem.
const dialogo = document.querySelector<HTMLDialogElement>('[data-zoom]');

if (dialogo?.showModal) {
  const area = dialogo.querySelector<HTMLElement>('[data-zoom-area]')!;
  const legenda = dialogo.querySelector<HTMLElement>('[data-zoom-legenda]')!;
  let origem: HTMLElement | null = null;

  for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-ampliar]')) {
    link.addEventListener('click', (ev) => {
      if (ev.ctrlKey || ev.metaKey || ev.shiftKey) return; // respeita "abrir em outra aba"
      ev.preventDefault();
      const img = new Image();
      img.src = link.href;
      img.alt = link.dataset.alt ?? link.querySelector('img')?.alt ?? '';
      dialogo.classList.toggle('zoom--retrato', 'retrato' in link.dataset); // captura de celular: não esticar
      area.replaceChildren(img);
      area.scrollTo(0, 0);
      legenda.textContent = link.dataset.legenda ?? '';
      origem = link;
      dialogo.showModal();
    });
  }
  dialogo.addEventListener('click', (ev) => {
    if (ev.target === dialogo) dialogo.close();
  });
  dialogo.addEventListener('close', () => origem?.focus());
}
