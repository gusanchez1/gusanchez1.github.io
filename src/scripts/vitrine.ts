// Botões que escolhem qual tela do projeto aparece.
for (const grupo of document.querySelectorAll('[data-telas]')) {
  const botoes = [...grupo.querySelectorAll<HTMLButtonElement>('[data-aba]')];
  const telas = [...grupo.querySelectorAll('[data-tela]')];
  botoes.forEach((botao, i) =>
    botao.addEventListener('click', () => {
      botoes.forEach((b, j) => b.setAttribute('aria-pressed', String(i === j)));
      telas.forEach((t, j) => t.classList.toggle('is-ativa', i === j));
    }),
  );
}
