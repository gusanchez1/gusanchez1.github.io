// A troca de idioma leva à página equivalente e mantém a seção.
import { mapaAncoras } from '../i18n/rotas.ts';

for (const link of document.querySelectorAll<HTMLAnchorElement>('[data-idioma]')) {
  const atualizar = () => {
    const atual = location.hash.slice(1);
    link.hash = mapaAncoras[atual] ?? atual;
  };
  // Atualiza antes de qualquer forma de acionar o link, inclusive "abrir em nova aba".
  for (const evento of ['click', 'auxclick', 'contextmenu', 'focus', 'pointerenter']) link.addEventListener(evento, atualizar);
  addEventListener('hashchange', atualizar);
  atualizar();
}
