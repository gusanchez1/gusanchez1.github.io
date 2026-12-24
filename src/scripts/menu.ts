// Menu do celular: fecha com Esc, toque fora, ao navegar, quando o foco sai do cabeçalho e ao alargar a janela.
const topo = document.querySelector<HTMLElement>('[data-topo]');
const botao = document.querySelector<HTMLButtonElement>('[data-menu]');

if (topo && botao) {
  const aberto = () => topo.classList.contains('is-aberto');
  const abrir = (sim: boolean) => {
    topo.classList.toggle('is-aberto', sim);
    botao.setAttribute('aria-expanded', String(sim));
    botao.setAttribute('aria-label', (sim ? botao.dataset.fechar : botao.dataset.abrir) ?? '');
  };
  const primeiro = topo.querySelector<HTMLElement>('nav a');
  // O menu vem antes do botão no HTML. Aberto pelo teclado (ou leitor de tela), o foco entra direto nele;
  // aberto com mouse ou toque, só o primeiro Tab seguinte leva para dentro. Depois disso a ordem é a natural.
  let levarAoMenu = false;
  botao.addEventListener('click', (ev) => {
    abrir(!aberto());
    levarAoMenu = aberto() && ev.detail > 0;
    if (aberto() && ev.detail === 0) primeiro?.focus();
  });
  botao.addEventListener('keydown', (ev) => {
    if (ev.key === 'Tab' && !ev.shiftKey && aberto() && levarAoMenu) {
      ev.preventDefault();
      primeiro?.focus();
    }
    if (ev.key === 'Tab') levarAoMenu = false;
  });
  topo.querySelector('nav')?.addEventListener('focusin', () => (levarAoMenu = false));
  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && aberto()) {
      abrir(false);
      botao.focus();
    }
  });
  document.addEventListener('pointerdown', (ev) => {
    if (aberto() && !topo.contains(ev.target as Node)) abrir(false);
  });
  topo.addEventListener('focusout', (ev) => {
    const destino = ev.relatedTarget as Node | null;
    if (aberto() && destino && !topo.contains(destino)) abrir(false);
  });
  for (const a of topo.querySelectorAll('nav a')) a.addEventListener('click', () => abrir(false));
  // Se a janela alargar (ou o aparelho girar), o menu não pode ficar "expandido" sem botão.
  addEventListener('resize', () => {
    if (aberto() && !botao.checkVisibility()) abrir(false);
  });
}
