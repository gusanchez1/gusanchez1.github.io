/** Dados públicos usados no site inteiro. Para mudar um link, basta alterar aqui. */
export const site = {
  nome: 'Gustavo Avelino Sanchez',
  marca: 'Gustavo Sanchez',
  email: 'gustavoavelino07@gmail.com',
  github: 'https://github.com/gusanchez1',
  linkedin: 'https://www.linkedin.com/in/gustavo-avelino-sanchez-5a799aa1/',
  /**
   * Foto profissional: um só lugar (public/images/). Para trocar: node ferramentas/foto.ts <arquivo novo>,
   * que regrava os dois tamanhos com os mesmos nomes (endereços já divulgados) e pede nova aprovação.
   */
  foto: {
    pequena: { arquivo: 'images/gustavo-avelino-sanchez-400.webp', largura: 400, altura: 500 },
    grande: { arquivo: 'images/gustavo-avelino-sanchez.webp', largura: 800, altura: 1000 },
  },
  /** Meta do Google Search Console. Sem ela, o site deixa de estar verificado. */
  verificacaoGoogle: 'sedWKj5b7Y3Ln8h-al8k8ajz68zahZl3z_JAsVNsvt4',
  /** Currículos em public/resume/. `baixarComo` é o nome do arquivo salvo por quem baixa. */
  curriculos: {
    pt: { arquivo: 'resume/gustavo-avelino-sanchez-pt.pdf', baixarComo: 'Gustavo_Avelino_Sanchez_Curriculo_PT.pdf', lang: 'pt-BR' },
    en: { arquivo: 'resume/gustavo-avelino-sanchez-en.pdf', baixarComo: 'Gustavo_Avelino_Sanchez_Resume_EN.pdf', lang: 'en' },
  },
} as const;
