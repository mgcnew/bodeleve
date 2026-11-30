# DESIGN_SYSTEM — Bodeleve

Status: aprovado (D10, D11), auditado na Etapa 7, renovado em 2026-11-18 (D18) e reajustado em 2026-11-28 (D23: claro e leve, acento vivo). Tokens em código: `design/tokens.css`. Os cinco quadros estão na página "Etapa 2 · Design system" do canvas Bodeleve.

## Direção

Atualizada em 2026-11-28 (D23): **claro e leve, com um acento vivo**. O verde pesado saiu das faixas e dos blocos grandes; sobram neutros quentes, branco e um acento vermelho-alaranjado nas ações. Referência de acabamento: Linear e Stripe (painel), iFood e Shopify (loja), como em D18.

- **Celular e computador usam a mesma ideia**: barra de topo branca com linha fina, cartões brancos, fundo `#FAFAF8`. A cor mora no acento (botões, destino ativo, contador da sacola), nos selos pequenos e no destaque da loja (cor de feira, amarelo suave).
- **Verde só em detalhes**: selo "Feito na casa", estados de sucesso e "em estoque". Não é mais a cor da marca.
- Movimento curto e barato (120 e 200 ms). Troca de página da loja: fade de 140 ms, sem deslocar; páginas já vistas voltam na hora, sem esqueleto.

Não existe logotipo oficial. A marca aparece só como a palavra "Bodeleve" em texto.

## Tokens de cor

Fonte: `design/tokens.css`. Razões de contraste medidas no par em que são usados.

| Token | Hex | Uso |
|---|---|---|
| `cor.primaria` | #D63A12 | Acento: ação principal, destino ativo, contador (4,69 : 1 com branco) |
| `cor.primaria.pressionado` | #B72F0A | Hover e toque |
| `cor.primaria.suave` | #FFF1EB | Item ativo, foco, opção escolhida |
| `cor.primaria.texto` / `.sobre.suave` | #C2340F / #B72F0A | Acento usado como texto (5,4 : 1 e 5,6 : 1) |
| `cor.grafite` | #16181D | Poucos blocos escuros (total do PDV), selo Marca Bodeleve |
| `cor.verde.selo` | #1B6B43 | Selo "Feito na casa" |
| `cor.feira` | #FFF0C7 | Destaque da loja (herói), só preenchimento; texto tinta |
| `cor.amarelo` / `cor.laranja` | #F6C343 / #E8590C | Só preenchimento |
| `fundo.loja` / `fundo.operacao` | #FAFAF8 / #F7F7F5 | Fundos de página |
| `fundo.suave` | #F0F0EC | Campo desligado, esqueleto |
| `superficie` | #FFFFFF | Cartões, folhas, barras |
| `linha` / `linha.forte` | #ECECE7 / #D6D6CF | Divisores / bordas de campo e botão secundário |
| `texto` / `texto.secundario` | #16181D / #5C6168 | 16,99 : 1 / 5,97 : 1 sobre o fundo |

| Semântico | Texto | Fundo | Uso |
|---|---|---|---|
| sucesso | #0B6236 | #E1F3E8 | Em estoque, pago, pronto, entregue |
| atenção | #8A5A00 | #FFF1CC | Estoque baixo, vence em breve |
| erro | #B3173A | #FDE6EA | Sem estoque, vencido, atrasado (sempre com ícone ou texto) |
| informação | #1D5FA8 | #E3EEFA | Novo, em produção, em rota |

Regras: amarelo e laranja de preenchimento nunca são texto; erro nunca é a cor do acento (carmim, com ícone); cor nunca é o único sinal (destino ativo = pílula + peso).

## Tema escuro

Escolhido em Configurações > Aparência (claro, escuro ou automático); fica no aparelho e o padrão é claro. `lib/theme.ts` põe `data-theme` na raiz; os valores escuros estão no fim de `design/tokens.css`. Texto sobre preenchimento colorido usa `--branco` (igual nos dois temas); o acento como texto usa `--cor-primaria-texto` (#FF8A63 no escuro) e `--cor-primaria-sobre-suave`. Fundo `#0F1115`, superfície `#16181D`, texto `#ECEEF1`.

## Tipografia

Geist (títulos e interface, 400 a 700), via Google Fonts. Títulos com espaçamento -0.015em e `text-wrap: balance`.

| Token | Tamanho / linha · peso |
|---|---|
| `titulo.xl` | 32 / 38 · 700 (30 / 36 no computador) |
| `titulo.l` | 26 / 32 · 700 (24 / 30 no computador) |
| `titulo.m` | 21 / 28 · 650 |
| `titulo.s` | 18 / 26 · 600 |
| `corpo` | 16 / 24 · 400 |
| `apoio` | 14 / 20 · 400 |
| `legenda` | 12 / 16 · 600, caixa alta |
| `valor` | 22 / 28 · 600, números tabulares |

Todo preço, saldo e valor usa números tabulares.

## Forma e profundidade

- Espaçamento: 4 · 8 · 12 · 16 · 24 · 32 · 48.
- Raios: celular 10 (campos) · 16 (botões, cartões) · 24 (folhas); computador 8 · 12 · 16; pílulas totais.
- Sombras: `sombra-1` (botões e controle segmentado), `sombra-2` (hover de cartão, menus), `sombra-3` (folhas e janelas). Sem sombra dura.
- Toque: mínimo 44 px; botões comuns 48 px; ação principal de rodapé, PDV e entregas 56 px.
- Ícones: 24 no conjunto, traço 1,75 px, grade 24 px; sem emoji.

## Ações e listas (computador)

- **Gestão tem barra superior** (a partir de 768 px) só com a busca "Buscar ou ir para…" (Ctrl/⌘ K). **As ações da tela ficam na linha do título, à direita**, a partir de 1024 px (`Bar` e `PageHeader` aceitam `action`), alinhadas com a borda direita do conteúdo. No celular e no tablet continuam no corpo ou no rodapé fixo. Formulários mantêm o botão de salvar no rodapé. O título fica sobre o fundo, sem faixa, a partir de 1024 px.
- **Listas paginadas** em 20 por página (`components/Pagination`): "21–40 de 87", Anterior e Próxima; some quando cabe numa página; a busca ou o filtro voltam à página 1.
- Espaçamento do computador: conteúdo com 24 px de margem e 16 px entre blocos; cabeçalho de 72 px.

## Densidade no computador (D24)

Gestão e PDV, em telas de 1024 px ou mais com mouse (`pointer: fine`), ligam `data-densidade="compacta"` na raiz: texto 14 px, títulos menores, controles de 32 (campo), 36 (botão) e 40 px (ação principal), linhas de lista de 44 px, listas de cartões em grade e telas de tarefa com largura de 880 px (cabeçalho com a mesma largura). Listas de produtos e estoque viram linhas de tabela (nome, selos e detalhe lado a lado). Celular, tablet, telas de toque (`pointer: coarse`) e a loja ficam como antes: o alvo de toque de 44 px continua valendo onde há dedo.

Como funciona: os tokens da escala estão no fim de `design/tokens.css`; cada módulo CSS tem, no fim, um bloco `@media (min-width: 1024px) and (pointer: fine)` com `:global([data-densidade='compacta'])`.

## Largura de trabalho no computador (D27)

A partir de 1024 px a gestão usa a largura da tela, até 1440 px. Cada tela escolhe o arranjo com `useMediaQuery('(min-width: 1024px)')`, e o celular fica como está:

- **Lista** (clientes, contas, lançamentos, fichas, entregadores, relatórios): largura toda. Lista com várias informações por linha vira tabela (`.table`, `.tHead`, `.tRow`, colunas em `--cols`).
- **Quadro** (entregas): uma coluna por etapa (`.board`, `.boardCol`) e o painel de apoio à direita.
- **Ficha** (produto, cliente, fornecedor, compra, ficha técnica, ordem de produção): `.split` (ou `DeskSplit` em `ui/shared/OpsBits.tsx`), com conteúdo à esquerda e resumo e ações à direita (`.splitSide`, fixo ao rolar e com rolagem própria quando passa da altura da janela). As ações do rodapé vão para a coluna da direita, e o rodapé fixo some.
- **Formulário e tarefa** (fornecedor, compra, ajuste, configurações): coluna `.narrow` de 880 px. O rodapé fixo fica alinhado a ela e tem fundo, para não ficar sobre o texto.

## Movimento

`--dur-1` 120 ms (cor, borda, escala do botão) · `--dur-2` 200 ms (entrada de tela, folha, cartão) · `--ease-saida` exponencial. Entrada de tela: opacidade e 6 px, uma vez por rota. Esqueleto: faixa de brilho só com `transform`. Hover só onde existe ponteiro (`@media (hover: hover)`).

## Carregamento

Com o Supabase, cada ambiente mostra um esqueleto no formato da tela (painel, lista ou detalhe) até a primeira busca terminar (`services/firstLoad.ts`); sem internet, libera após 8 s. Sem Supabase (dados de exemplo) a tela nasce pronta. A loja mantém esqueleto por tela.

## Teclado (computador)

- Gestão: `Ctrl/⌘ + K` ou `/` abre "Buscar ou ir para"; `G` e uma letra vai ao módulo (`I` início, `P` pedidos, `E` estoque, `F` financeiro, `C` compras, `O` produção, `U` produtos, `L` clientes, `D` entregas, `R` relatórios).
- PDV: `/` ou `F2` busca produto; `F4` vai cobrar.

## Componentes

| Grupo | Componentes | Estados cobertos |
|---|---|---|
| Base | Botão (principal, secundário, discreto, destrutivo, só ícone) · campo de texto · busca · seletor de quantidade · campo de peso com atalhos · controle segmentado · opção única · caixa de seleção · liga/desliga · etiqueta de status · selo de origem | Padrão, pressionado, foco, erro, desabilitado, carregando |
| Navegação | Barra inferior (4 ambientes) · barra de sacola · barra superior · abas · segmentos · bottom sheet · modal · aviso temporário · menu lateral (≥ 768 px) | Ativo / inativo |
| Loja | Cartão de produto · item na sacola · resumo de valores | — |
| PDV | Bloco de favorito · linha da venda · forma de pagamento · fechamento de caixa | Estoque baixo no bloco; selecionado |
| Gestão | Indicador · saldos de estoque (físico, reservado, disponível, projetado) · lote e validade · lançamento financeiro · linha do tempo do pedido | Atenção, erro, concluído / atual / futuro |
| Entregas | Cartão de entrega · etapa da entrega · código de confirmação | Próprio / parceiro |
| Estados | Vazio · esqueleto de carregamento · falha ao carregar · faixas de aviso · erro no campo | — |

## Regras de uso

- Uma ação principal (acento) por tela.
- Rótulo de campo sempre visível acima; mensagem de erro diz como corrigir.
- Bottom sheet só para escolhas curtas ligadas à tela; confirmação crítica vai em modal ou tela cheia.
- Barra inferior some em checkout, pagamento e entrega em rota.
- Carregamento de tela usa esqueleto no formato do conteúdo; ação em andamento mostra indicador no próprio botão.
- Selos de origem: "Marca Bodeleve" (grafite) e "Feito na casa" (verde) aparecem na loja; "Revenda" só na gestão.

## Responsivo

| Faixa | Loja | Gestão | PDV | Entregas |
|---|---|---|---|---|
| < 768 px (celular) | Barra inferior de 4 abas, grade de 2 colunas | Barra inferior de 5 abas | Barra de 3 abas, grade de 2 colunas | Barra de 3 abas |
| 768–1023 px (tablet) | Grade de 3 colunas | Menu lateral recolhível | Grade de 4 colunas + sacola fixa à direita (referência `Resp-PDV-Tablet`) | Igual ao celular |
| ≥ 1024 px (computador) | Topo com seções, busca e sacola; grade de 4 colunas; checkout em coluna de até 560 px (`Resp-Loja-Desktop`) | Menu lateral fixo com os 12 módulos em 4 grupos, busca Ctrl+K; cartões em grade (`Resp-Gestao-Desktop`) | Navegação em coluna à esquerda + grade + sacola à direita | Coluna centralizada de até 560 px (a partir de 768 px) |

Folhas (bottom sheets) viram janelas centrais a partir de 768 px.

## Pendências

- Aprovação de P-J a P-P.
- Logotipo oficial.
- Fotografia própria: até lá, marcador `[FOTO DO PRODUTO]`.
- Tema escuro: não previsto; decidir na auditoria (Etapa 7) se faz sentido para Entregas à noite.
- Passada visual no canvas (A1 em AUDIT.md): os quadros não foram renderizados para conferência; alturas foram estimadas.
