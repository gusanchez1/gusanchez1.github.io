/** Formato dos textos da interface. Uma chave faltando em um idioma reprova `npm run check`. */
export type Par = [string, string];

export interface Dicionario {
  lang: 'pt-BR' | 'en';
  ogLocale: 'pt_BR' | 'en_US';
  outra: string;
  outraNome: string;
  pular: string;
  nav: { projetos: string; servicos: string; sobre: string; contato: string; curriculo: string; principal: string; abrir: string; fechar: string };
  tema: { escuro: string; claro: string; sistema: string };
  paginas: Record<'home' | 'projetos' | 'servicos' | 'sobre' | 'contato', { titulo: string; descricao: string }>;
  cargo: string;
  hero: { apoio: string; meta: string[]; projetos: string; contato: string; curriculo: string; disponivel: string };
  acoes: { caso: string; aoVivo: string; todos: string; falar: string; repositorio: string };
  secoes: { projetos: string; projetosPagina: string; outros: string; tecnologias: string; servicos: string; sobre: string; formacao: string };
  tipos: Record<'cliente' | 'proprio' | 'estudo' | 'academico', string>;
  estados: Record<'em-producao' | 'em-desenvolvimento' | 'concluido', string>;
  imagemAmpliada: string;
  fecharImagem: string;
  ampliar: string;
  abreNovaAba: string;
  vitrine: string;
  /** Aviso mostrado junto das capturas, conforme o que elas mostram. */
  demonstracao: Record<'site' | 'agendamento' | 'painel' | 'sistema', string>;
  demonstracaoCurta: string;
  demonstracaoCurtaSistema: string;
  telasSeparadas: string;
  semProjetos: string;
  retrato: string;
  previa: string;
  tecnologias: {
    titulo: string;
    grupos: [string, string[]][];
    aplicadasTitulo: string;
    aplicadasNota: string;
    /** [rótulo, id do projeto, âncora no estudo de caso] */
    aplicadas: [string, string, string][];
    aprofundando: string;
  };
  /** O terceiro item são os entregáveis mostrados na página de serviços. */
  servicos: [string, string, string[]][];
  servicosIntro: string;
  /** Serviço que leva a um estudo de caso: índice na lista e id do projeto. */
  servicoComCaso: { indice: number; projeto: string };
  etapasTitulo: string;
  etapas: Par[];
  sobreCurto: string[];
  sobreLink: string;
  sobreLede: string;
  sobreTexto: string[];
  trabalhoTitulo: string;
  trabalhoTexto: string;
  metodoTitulo: string;
  metodo: string[];
  experienciaTitulo: string;
  experiencia: [string, string, string][];
  formacaoTitulo: string;
  formacao: [string, string, string][];
  trajetoriaCurta: [string, string, string][];
  trajetoriaLink: string;
  cvTitulo: string;
  cv: Record<'pt' | 'en', string>;
  contatoTitulo: string;
  contatoTexto: string;
  email: string;
  emailRotulo: string;
  copiar: string;
  copiado: string;
  naoCopiado: string;
  naoCopiadoAjuda: string;
  assuntos: Par[];
  outrosCanais: string;
  fatos: Par[];
  projetosIntro: string;
  rodape: { atualizado: string; navegar: string; local: string };
  caso: {
    migalha: string;
    sumario: string;
    nomes: Record<'problema' | 'solucao' | 'valor' | 'telas' | 'faz' | 'participacao' | 'tecnico' | 'decisoes' | 'evolucao' | 'evidencias' | 'situacao', string>;
    tecnicoBotao: string;
    estudoDeCaso: string;
    baseTecnica: string;
    depoimento: string;
    fim: string;
  };
  naoEncontrada: { titulo: string; texto: string; voltar: string };
}
