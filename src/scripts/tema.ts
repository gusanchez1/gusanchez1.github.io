// Tema: segue o sistema até a pessoa escolher. O valor inicial é aplicado no <head>, antes da pintura.
const CHAVE = 'tema';
const raiz = document.documentElement;
const sistema = matchMedia('(prefers-color-scheme: dark)');

const ler = () => {
  try {
    const t = localStorage.getItem(CHAVE);
    return t === 'light' || t === 'dark' ? t : null;
  } catch {
    return undefined; // sem armazenamento: vale o que já está na página
  }
};
const guardar = (valor: string | null) => {
  try {
    if (valor) localStorage.setItem(CHAVE, valor);
    else localStorage.removeItem(CHAVE);
  } catch {
    /* sem armazenamento: a escolha vale só nesta página */
  }
};
const aplicar = (valor: string | null) => {
  if (valor) raiz.dataset.tema = valor;
  else delete raiz.dataset.tema;
  pintar();
};
const escuro = () => (raiz.dataset.tema ? raiz.dataset.tema === 'dark' : sistema.matches);

function pintar() {
  for (const b of document.querySelectorAll<HTMLElement>('[data-botao-tema]')) {
    b.setAttribute('aria-label', (escuro() ? b.dataset.claro : b.dataset.escuro) ?? '');
  }
  for (const b of document.querySelectorAll('[data-seguir]')) b.setAttribute('aria-pressed', String(!raiz.dataset.tema));
  // A cor da barra do navegador acompanha a escolha manual.
  // Só lê o estilo calculado quando há escolha manual: lê-lo em toda carga obrigava a recalcular o layout.
  const fundo = raiz.dataset.tema ? getComputedStyle(raiz).getPropertyValue('--bg').trim() : '';
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    meta.content = fundo || (meta.dataset.padrao ?? meta.content);
  }
}

for (const b of document.querySelectorAll('[data-botao-tema]')) {
  b.addEventListener('click', () => {
    const novo = escuro() ? 'light' : 'dark';
    guardar(novo);
    aplicar(novo);
  });
}
for (const b of document.querySelectorAll('[data-seguir]')) {
  b.addEventListener('click', () => {
    guardar(null);
    aplicar(null);
  });
}
sistema.addEventListener('change', pintar);
// Voltar e avançar (cache do histórico) e outras abas
addEventListener('pageshow', (ev) => {
  const t = ler();
  if (ev.persisted && t !== undefined) aplicar(t);
});
addEventListener('storage', (ev) => {
  if (ev.key === CHAVE || ev.key === null) aplicar(ler() ?? null);
});
pintar();
