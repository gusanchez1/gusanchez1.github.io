# Portfólio · Gustavo Avelino Sanchez

Site pessoal de Gustavo Avelino Sanchez, desenvolvedor Full Stack e estudante de Ciência da Computação (FAM), em São Paulo.

- **Português:** https://gusanchez1.github.io/
- **Inglês:** https://gusanchez1.github.io/en/

Feito com **Astro, TypeScript e CSS puro**. O resultado é um site estático: sem back-end, banco de dados, formulário, rastreadores ou pedidos a outros domínios. O pouco JavaScript no navegador cuida do tema, do menu, da vitrine, da imagem ampliada, do botão de copiar o e-mail e da troca de idioma. Sem JavaScript, o conteúdo e a navegação continuam funcionando.

## Rodando no computador

Requer Node.js 22.23.4 ou mais novo (recomendado: 24).

```bash
npm ci
npm run dev        # desenvolvimento, em http://localhost:4321
npm run build      # gera dist/ (prévia privada, veja "Publicação")
npm run preview    # serve dist/ como ficaria no ar
```

## Páginas

| Português | Inglês |
| --- | --- |
| `/` | `/en/` |
| `/projetos/` | `/en/projects/` |
| `/projetos/<projeto>/` | `/en/projects/<projeto>/` |
| `/servicos/` | `/en/services/` |
| `/sobre/` | `/en/about/` |
| `/contato/` | `/en/contact/` |

Existem também a página 404, o `sitemap.xml` e o `robots.txt`. As âncoras da versão anterior (`#sobre`, `#tecnologias`, `#projetos`, `#formacao`, `#contato`, `#nardelli-barber` e as equivalentes em inglês) continuam na página inicial.

## Estrutura

```
src/
  content/projetos/   um arquivo JSON por projeto (textos nos dois idiomas)
  content/            formato dos projetos e regras do conjunto
  i18n/               textos das páginas (pt.ts, en.ts), rotas e âncoras
  data/site.ts        e-mail, GitHub, LinkedIn, currículos
  views/              uma por tipo de página, usada pelos dois idiomas
  components/ layouts/ scripts/ styles/ assets/
public/               arquivos servidos como estão (currículos, foto, favicons, imagens de compartilhamento)
ferramentas/          liberação, manifesto de materiais, controles negativos, cenários, ícones
tests/                unidade, site gerado (dist) e navegador (e2e)
```

## Atualizando o conteúdo

**Textos das páginas:** edite `src/i18n/pt.ts` e `src/i18n/en.ts` (inglês americano). Os dois precisam ter a mesma forma; `npm run check` e `npm test` avisam quando não têm.

**Novo projeto:** crie `src/content/projetos/<id>.json`, copiando o formato do Nardelli Barber. Regras:

- `publicado: false` mantém o projeto fora do site.
- Exatamente um projeto publicado tem `destaque: true`; os demais seguem a `ordem`.
- `tipo` é `cliente`, `proprio`, `estudo` ou `academico`; o estudo de caso aceita a seção opcional `evolucao`, para comparar versões.
- Só `resumo` e `slug` são obrigatórios em `textos`. O que faltar não aparece.
- A página de estudo de caso só existe quando há `textos.<idioma>.caso`, nos dois idiomas.
- Para autorizar a publicação, inclua o `<id>` em `projetosAutorizados`, em `liberacao.json`.

**Imagens de projeto:** coloque os arquivos já nos tamanhos finais em `src/assets/img/<projeto>/` (o site publica exatamente esses bytes, sem recomprimir) e liste em `imagens`:

- `desktop` é obrigatório: `fontes` (do menor para o maior), `alt` e `legenda` nos dois idiomas.
- `mobile` é a versão para celular em pé, com `alt` próprio; sem ela, o celular recebe a de computador.
- `completa` é a imagem aberta ao ampliar, quando for diferente da maior fonte.
- `aba` faz a imagem aparecer nos botões da vitrine; `capa` marca a abertura do estudo de caso; `grupo` a coloca em um bloco da seção de telas.
- `demonstracao` (`site`, `agendamento`, `painel` ou `sistema`) mostra junto o aviso de dados fictícios.
- `detalhes` lista telas individuais de uma composição, abertas uma a uma.

Depois, registre os arquivos no manifesto (abaixo).

Capturas de sistemas administrativos devem usar **somente dados fictícios**, em um ambiente separado do de produção, nunca no painel real de um cliente. Não mostre dados ou fotos de clientes sem autorização.

**Tecnologias:** `tecnologias` em `pt.ts` e `en.ts`. Não há níveis nem porcentagens. A lista aprovada também está em `tests/unidade/conteudo.test.ts`; atualize os três juntos.

**Currículos:** substitua os PDFs em `public/resume/` mantendo os nomes. Eles são públicos: não inclua telefone nem endereço.

**Foto:** `node ferramentas/foto.ts <arquivo da foto nova>` gera os dois tamanhos em `public/images/`, com os mesmos nomes e sem metadados. Confira o enquadramento.

**Imagens de compartilhamento e ícones:** depois de mudar nome, cargo ou apresentação, rode `node ferramentas/og.ts`. O favicon é `public/favicon.svg`; `node ferramentas/favicon.ts` gera o `.ico` e o ícone do iPhone a partir dele.

## Manifesto de materiais

`ferramentas/materiais.json` registra cada imagem, fonte e PDF do projeto com o seu SHA-256, se foi revisado e se foi aprovado. A publicação só aceita arquivos registrados, aprovados e sem pendências.

```bash
npm run manifesto              # mostra o que é novo, mudou ou sumiu
npm run manifesto -- --gravar  # registra; o que é novo ou mudou fica "pendente"
```

Aprovar é sempre manual: depois de olhar o arquivo, troque `revisao` para `revisado`, `aprovacao` para `aprovado` e esvazie `pendencias`. O manifesto guarda só dados técnicos; autorizações e conversas ficam fora do repositório.

Um material com `urlsAntigas` passa a responder também nesses endereços, e só depois de aprovado.

**Atenção:** o bloqueio de publicação não impede que um arquivo seja visto se for enviado para um repositório público. Não faça commit nem push de capturas ainda pendentes para um repositório público.

## Testes

```bash
npm run check            # tipos
npm test                 # conteúdo, traduções e regras de liberação
npm run build && npm run test:dist   # páginas, links, âncoras, metadados, HTML e conteúdo proibido
npx playwright install   # uma vez
npm run test:e2e         # Chromium, Firefox e WebKit, com axe-core
npm run test:negativo    # quebra o projeto em cópias descartáveis e exige que os testes reprovem
npm run test:quantidade  # layout com 1 a 8 projetos, em cópias descartáveis
```

O WebKit dos testes não é o Safari: não substitui uma conferência em aparelhos reais.

## Publicação

O build comum é uma **prévia privada**: tem aviso na página, `noindex` e um arquivo `PREVIA-PRIVADA.txt`.

```bash
npm run liberacao      # lista o que ainda impede a publicação
npm run build:publico  # gera o site público; falha se houver qualquer pendência
```

A publicação começa **desligada** (`liberacao.json`). Para ligar, é preciso resolver cada item e marcar as confirmações. As confirmações não bastam sozinhas: o build público também confere cada imagem e PDF contra o manifesto de materiais, lê os metadados dos PDFs (o autor precisa estar preenchido com o nome do site) e examina o site gerado.

O workflow `.github/workflows/deploy.yml` testa todo pull request e push na `main`. **Push e merge não publicam.** Para publicar, com `liberado: true` na `main`: **Actions → Verificar e publicar → Run workflow**, marque **publicar** e informe o SHA completo do commit autorizado (se for outro, a publicação falha). Sem isso, o site que já está no ar não muda.

Ordem recomendada: pull request (roda os testes sem publicar) → conferir o resultado e marcar `workflowRemotoConferido` no mesmo pull request → merge → publicar pelo disparo manual.

Em **Settings → Pages**, a origem precisa ser **GitHub Actions**.

**Voltar atrás:** reverta o commit ou o merge que introduziu o problema (`git revert`), envie para a `main` e publique pelo mesmo disparo manual, com o SHA novo. Se o revert remover o próprio workflow (voltando à versão em React, commit `8a4c37c`), o workflow antigo publica sozinho no push.

### Google Search Console e domínio

A verificação do Search Console é a tag `google-site-verification` da página inicial em português (o valor está em `src/data/site.ts`); não a remova. O mapa do site fica em `/sitemap.xml`.

Para usar um domínio próprio, configure-o em **Settings → Pages → Custom domain** e publique de novo: o workflow informa o endereço ao build, sem mudança de código.

## Acessibilidade, privacidade e licenças

A meta é a WCAG 2.2 AA: navegação por teclado, foco visível, temas claro e escuro, respeito a "reduzir movimento" e verificação automática com axe-core. A verificação automática não cobre tudo.

O site não usa cookies nem rastreadores. Só guarda no navegador a escolha de tema, quando a pessoa a faz.

Fontes: Bricolage Grotesque e Source Sans 3, licença SIL OFL (cópias em `src/assets/fonts/`).
