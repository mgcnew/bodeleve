# IMPLEMENTATION — estado da implementação

Os quatro ambientes estão implementados em `app/` (React + Vite + TypeScript). **A gestão, o PDV, o app do entregador e a loja já falam com o Supabase** (login, pedidos, estoque, compras, produção, financeiro, entregas, produtos, clientes e caixa); sem `app/.env.local` o app roda com dados de exemplo no aparelho. Faltam o convite por e-mail e as configurações de loja, pagamentos e nota fiscal. Este documento diz o que existe, o que é simulado e o que depende de você.

## Telas

| Ambiente | Rota | Telas | Situação |
|---|---|---|---|
| Loja online | `/` | 18 | Completa, com checkout sem conta |
| Gestão | `/gestao` | 36 | Completa |
| PDV | `/pdv` | 12 (em 9 quadros) | Completo |
| Entregas | `/entregas` | 9 | Completo |

## Como entrar para testar

- **Gestão e PDV com o Supabase ligado**: `/gestao/entrar` com o usuário de teste de desenvolvimento (papel gestor), cujo e-mail e senha ficam só no seu `app/.env.local` (`VITE_DEV_STAFF_EMAIL` e `VITE_DEV_STAFF_PASSWORD`) e preenchem o formulário no modo dev. Sem o Supabase, qualquer e-mail com `@` e senha de 4+ caracteres entra como dono.
- **Entregas**: com o Supabase, `/entregas/entrar` com o entregador de teste (e-mail e senha em `VITE_DEV_COURIER_EMAIL` e `VITE_DEV_COURIER_PASSWORD` no `app/.env.local`, vinculado ao Bruno pelo celular). Atenção: o login do entregador e o da gestão usam a mesma sessão do navegador, então entrar em um sai do outro (em celulares diferentes não acontece). Sem o Supabase: celular cadastrado — Bruno `(00) 90000-0300`, Carlos `(00) 90000-0310`, Diego `(00) 90000-0301` (parceiro) — e qualquer código de 4 números.
- **Cancelar venda no PDV**: com o Supabase, a senha numérica do gestor (a de teste está em `VITE_DEV_MANAGER_PIN` no `app/.env.local`); sem ele, qualquer senha numérica de 4 ou mais dígitos.

Para voltar aos dados de exemplo, apague as chaves `bodeleve.*` do `localStorage` do navegador.

## Como os dados estão organizados

`app/src/lib/store.ts` cria um estado compartilhado e persistido no aparelho. Cada `*Store` faz o papel de uma ou mais tabelas de `DATA_MODEL_DRAFT.md`:

| Store | Arquivo | Vira no Supabase |
|---|---|---|
| `itemsStore` | `services/gestao/backoffice.ts` | `products` (item de estoque e produto de venda ainda são o mesmo registro) |
| `stockStore` (lotes e movimentações) | idem | `product_lots`, `stock_movements`. O saldo **não é coluna**: deriva dos movimentos (`services/gestao/stock.ts`) |
| `suppliersStore`, `purchasesStore` | idem | `suppliers`, `purchase_orders` (+ itens e recebimentos) |
| `recipesStore`, `productionStore` | idem | `recipes`, `production_orders` (+ consumos) |
| `accountsStore`, `ledgerStore`, `entriesStore` | idem | `financial_accounts`, lançamentos, `financial_entries` |
| `staffOrdersStore` | `services/gestao/orders.ts` | `orders` + `order_items` (a loja, o balcão e a gestão leem o **mesmo** pedido) |
| `categoriesStore`, `customersStore`, `couriersStore`, `teamStore`, `establishmentStore` | `services/gestao/people.ts` | `categories`, `customers`, `couriers`, `memberships`, `establishments` |
| `salesStore`, `cashStore`, `cartStore` | `services/pdv.ts` | `orders` (channel pos), `payments`, `cash_sessions`, `cash_movements` |
| `courierSessionStore`, `deliveryLogStore` | `services/entregas.ts` | `deliveries` e sessão do entregador |
| pedidos e sacola da loja | `services/orders.ts`, `ui/loja/state/*` | `orders` (guest) e carrinho no aparelho |

As telas só falam com `services/` e `domain/`; para ligar o banco troca-se a implementação dos serviços, sem mexer nas telas.

## O que já se encadeia (testado)

Pedido feito na loja → aparece em Novos na gestão → aceite, conferência item a item e "pronto" → atribuição a entregador → app do entregador (aceite, coleta, rota, código de 4 números) → "entregue" → a tela de acompanhamento da loja acompanha cada passo. Venda no PDV baixa o estoque pelo lote que vence primeiro e lança o dinheiro; cancelar desfaz. Recebimento de compra entra no estoque e cria a conta a pagar. Produção consome insumos e cria o lote. Preço e publicação definidos no cadastro valem na loja.

## Simulado ou dependente de decisão

| O quê | Situação | Depende de |
|---|---|---|
| Login da equipe e do entregador | **Ligado** ao Supabase Auth (e-mail e senha), com troca de senha e recuperação por e-mail | URLs permitidas do Auth e e-mail de envio (veja "Depende de você") |
| Login do cliente da loja (código por WhatsApp) | Só tela; o "Entrar" não autentica nada | P8 (provedor de mensagens) |
| Senha do gestor ao cancelar venda | Só exige 4+ dígitos | Conferência no servidor |
| Pix: QR e confirmação | Espaço reservado; confirmação manual | P8 (provedor de pagamento), Q8 |
| Taxa e área de entrega | Taxa fixa R$ 8,00; todo CEP completo é aceito | Q6, Q7 |
| Relatório de vendas, "vendas de hoje" no Início e "resultado do mês" | **Ligado** ao banco: calculado dos pedidos não cancelados (balcão e loja), em `domain/reports.ts`. Sem Supabase mostra números de exemplo | Fórmula do resultado (veja "Depende de você") |
| Anexos (comprovante de pagamento, foto de problema na entrega) | Campo desativado | Supabase Storage |
| Fotos de produto e da casa, logotipo, textos da casa | Marcadores entre colchetes | P3, P4, P5 |
| Convite de equipe por e-mail | Registra o convite; não envia | Supabase Auth |
| Mapa e rastreio | Só "Abrir no mapa" do celular (H-E4) | — |
| PDV em conexão ruim | **Ligado**: fila local de vendas (veja a linha do PDV acima). Sem internet não dá para abrir nem fechar caixa, movimentar dinheiro nem cancelar venda | Decisões sobre venda duplicada e estoque (veja "Depende de você") |
| Realtime | **Ligado** na gestão (pedidos, entregas, estoque) e no PDV (caixa, vendas, estoque), testado: mudança feita fora do app aparece em ~2 s. Fica sem Realtime o acompanhamento do pedido na loja (cliente sem login) e o app do entregador (atualiza a cada 10 s) | Decisão sobre acesso anônimo ao Realtime |

## Backend (Supabase)

O app usa o projeto Supabase **já existente** (`afqcwqikkolyoowkozak`), que tem esquema, RLS e funções prontos. A configuração fica em `app/.env.local` (não vai ao Git; modelo em `app/.env.example`). Sem ela, o app roda só com dados de exemplo.

| Área | Situação |
|---|---|
| Loja: catálogo, categorias, dados da casa (taxa, janelas) | **Ligado** (`store_catalog`, `store_categories`, `store_info`) |
| Loja: fazer pedido e acompanhar | **Ligado e testado**: um pedido de teste (nº 1001, "TESTE Integração") foi criado e aparece no acompanhamento |
| Gestão: login da equipe | **Ligado** (Supabase Auth + papel em `memberships`) |
| Gestão: pedidos (fila, aceitar, conferir, pronto, desfazer, retirada) | **Ligado e testado** (`order_accept`, `order_mark_ready`, `order_undo_ready`, `order_complete_pickup`), com Realtime e atualização a cada 15 s |
| Gestão: estoque (saldos, lotes, movimentos, ajuste/perda, contagem e desfazer) | **Ligado e testado** (`stock_adjust`, `stock_count_apply`, `stock_count_undo`, `stock_reverse`; saldo reservado pelos pedidos reais) |
| Gestão: compras e fornecedores (criar pedido, receber, encerrar, desfazer) | **Ligado e testado** (`create_purchase_order`, `receive_purchase`, `undo_receipt`): pedido PC-0001, recebimento com lote e validade, conta a pagar criada e desfeita; encerramento por falta (`close_purchase_short`) testado com o PC-0003: recebimento parcial de 4 de 10, encerrar, repetir é recusado e desfazer o recebimento volta o pedido a "enviado" |
| Gestão: financeiro (contas, saldos, lançamentos, pagar e desfazer) | **Ligado e testado** (`pay_entry`, `undo_payment`, visão `account_balances`), pela tela: com R$ 1.000 de saldo de teste, pagar R$ 360 deixou R$ 640 e desfazer devolveu os R$ 1.000 (o saldo de teste foi removido depois). Pagar sem saldo é recusado pelo banco. Receber contas a receber não tem função no banco (a tela avisa) |
| Gestão: produção (fichas, criar ordem, iniciar, concluir, corrigir apontamento, excluir) | **Ligado e testado** (`create_production_order`, `start_production`, `finish_production`, `undo_finish_production`, `delete_production_order`): ordem OP-0001 com reserva dos insumos, conclusão com lote, consumo pelo lote que vence primeiro e custo real; corrigir devolveu os saldos e excluir liberou as reservas. A tela não edita ficha (`save_recipe` existe no banco, sem tela); a ficha de teste vem de `supabase/seed_dev_producao.sql` |
| Gestão: entregas (atribuir, publicar para parceiros, desfazer envio) | **Ligado e testado** (`delivery_assign`, `delivery_unassign`; entregadores de `couriers`, estado "em rota" e "na loja" derivado de `deliveries`, Realtime em `deliveries`): pedido 1001 enviado com o Carlos, recarregado (mostra "Enviado") e desfeito; publicar para parceiros gerou entrega de R$ 9,00 (configuração `partner_fee_cents` do banco) e repetir foi recusado |
| Gestão: produtos (edição), categorias e clientes | **Ligado e testado**: editar produto grava em `products` (preço, estoque mínimo, favorito no PDV, publicar, peso, lote, tipo, origem, descrição e nome); nova categoria grava em `categories`; clientes vêm de `customers` e dos pedidos (nº de pedidos, total, itens que mais compra, canal), e a observação interna grava ao sair do campo. Rapadura editada pela tela (preço R$ 15,00, mínimo 7, favorito) e restaurada; categoria de teste criada e removida. Não existe venda fiada no banco (o campo mostra zero) |
| PDV (abrir caixa, vender, cancelar, sangria e suprimento, fechar e reabrir) | **Ligado e testado** (`pos_open_session`, `pos_checkout`, `pos_cancel_sale`, `pos_cash_movement`, `pos_close_session`, `pos_reopen_session`): venda V-0001 de 1 queijo coalho com desconto de 10% em dinheiro (troco R$ 0,39, saiu do lote que vence primeiro, R$ 29,61 no caixa); senha errada recusada com a mensagem certa e senha certa cancelou, devolveu o estoque e estornou o dinheiro; sangria de R$ 100 ao banco, fechar sem diferença e reabrir. Itens, estoque, caixa e vendas se atualizam ao abrir e a cada 20 s. **Fila sem internet** (testada): se a venda falha por falta de rede, ela fica guardada no aparelho, aparece no histórico como "A enviar", entra no caixa esperado e é enviada sozinha, em ordem, a cada 20 s ou quando a conexão volta (`pos_checkout` com `offline: true`, que não barra por falta de estoque). Se o servidor recusar (ex.: caixa fechado), a venda fica "Não enviada" com o motivo, e dá para tentar de novo ou descartar. Fechar o caixa é bloqueado enquanto houver venda na fila. Testado cortando as chamadas ao Supabase no navegador: venda guardada, fechar bloqueado, envio ao voltar (V-0002 gravada com o lote certo) e recusa com descarte. **Sem venda duplicada**: cada venda leva uma chave única (`client_ref`, `orders_client_ref_key`) e `pos_checkout` devolve a venda já gravada se a mesma chave chegar de novo (migração `pos_checkout_client_ref`, aplicada em 2026-11-17 com o seu OK e guardada em `supabase/patches/`). Testado: reenvio devolveu o mesmo pedido (`duplicate: true`) e outra chave gerou outra venda. **Falta** o envio do comprovante por WhatsApp |
| App do entregador (`/entregas`) | **Ligado e testado** (`courier_link`, `courier_list`, `courier_take`, `courier_accept`, `courier_depart`, `courier_problem`, `courier_undo_problem`, `courier_confirm`, `courier_history`, `courier_set_available`): entrada com o usuário de teste do entregador, pegar a entrega livre, aceitar, conferir a coleta e sair (pedido vira "saiu para entrega" e o estoque baixa), devolver à loja e desfazer, código de entrega errado recusado e o certo concluiu (pedido entregue e pago), histórico do dia e interruptor "Disponível". Com o banco ligado a entrada é por **e-mail e senha** até o código por celular (P8) existir. A lista atualiza a cada 10 s. Distância e endereço da loja ainda não vêm do banco (a tela mostra "—") |
| Gestão: equipe e dados da casa | **Ligado e testado** (`memberships`, `establishments`): a tela lê nome, CNPJ, endereço, WhatsApp e horários da casa e a equipe (convites ficam como "invited"). Só quem tem o módulo `team` (o dono) grava; o gestor de teste lê e, ao tentar gravar, recebe "Só o dono pode alterar a casa e a equipe" e o banco fica intacto (o Postgres atualiza 0 linhas sem erro, então a tela confere isso). Com o papel do dono (impersonado por SQL, com RLS) atualizar a casa e criar convite funcionaram; os dados de teste foram desfeitos. O gestor só vê a própria linha na equipe. **Trocar papel, tirar o acesso e cancelar convite** foram ligados (botão "Alterar" em cada pessoa, exceto o dono e você mesmo); testado no banco com o papel do dono (trocou o papel e cancelou o convite de teste) e com o do gestor (barrado nos dois). A tela não foi testada com o dono logado, porque eu não tenho a senha da sua conta. **Falta**: o e-mail do convite (P8) e o cadastro de loja online, pagamentos e nota fiscal em Configurações (dependem de Q6 a Q8 e Q12) |

O catálogo fictício de `supabase/seed_dev.sql` já está aplicado no banco de desenvolvimento.

## Auditoria de entrega (2026-11-17)

Conferência "o sistema pode ir para o uso?" feita sobre o código e o banco. Resultado e o que foi fechado:

| Lacuna encontrada | Situação |
|---|---|
| Não havia cadastro de produto | **Feito**: `/gestao/produtos/novo` (nome, categoria, unidade, tipo, origem, preço, peso, lote, loja, favorito) e "Arquivar produto" na edição. O endereço na loja (`slug`) nasce do nome e ganha -2, -3 se repetir. A unidade só se escolhe ao cadastrar: trocar depois bagunçaria o estoque. |
| Não havia cadastro de fornecedor | **Feito**: `/gestao/fornecedores/novo`, "Editar fornecedor" e "Arquivar fornecedor". Arquivar não apaga: pedidos e contas antigos mantêm o nome. |
| Não havia cadastro de entregador | **Feito**: `/gestao/entregas/entregadores` (nome, vínculo da casa ou parceiro, celular, veículo, desativar e reativar). Inativo some da atribuição e perde o acesso ao app (migração `couriers_active`). O celular é o que liga o login ao cadastro. |
| Sair escondido ou ausente | **Feito**: botão "Sair da conta" visível no menu Mais, no rodapé da barra lateral do computador, no Perfil do entregador e, no PDV, um menu de conta no cabeçalho (bloqueia o Sair enquanto há venda sem enviar neste aparelho; o caixa continua aberto). |
| Sem edição de perfil, senha ou recuperação | **Feito**: `/gestao/perfil` (nome, senha com conferência da atual, PIN do gestor), troca de senha no Perfil do entregador, "Esqueci minha senha" nos dois logins e `/gestao/redefinir-senha` (migração `set_my_name`). |
| Saldo inicial das contas | **Feito**: `/gestao/financeiro/saldo-inicial` (link no fim do Financeiro) chama `set_opening_balance`; o banco aceita uma vez por conta. Testado com reversão no banco (grava, recusa a segunda vez e valor negativo). **Não registrei nenhum saldo**: os valores reais são seus. |
| Editar ficha técnica | **Feito**: "Nova ficha técnica" (lista) e "Editar ficha" (detalhe): produto, rendimento, validade, prefixo do lote, insumos e quantidades, gás e energia, modo de preparo (`save_recipe`). Só produto "acabado" sem ficha aparece ao criar. |
| Cadastro manual de cliente | **Feito**: "Cadastrar cliente" na lista de clientes (nome e celular; celular repetido é recusado). |
| Números de exemplo nos relatórios | **Trocados por números reais**: Início (vendas de hoje, balcão e internet, comparação com ontem), Relatórios (vendas por dia, canal, pagamento e mais vendidos; produto mais vendido; resultado do mês). Conferido contra o banco (2 pedidos, R$ 106,70) e com um teste de datas de borda (hoje, ontem até a mesma hora, 7 dias, mês, mês passado). |
| Conta de cliente na loja | **Parcial**: o "Entrar" da loja não autentica (código por WhatsApp, P8). Com o banco ligado a tela agora **avisa** que a conta chega em breve e mostra "continuar sem conta", em vez de fingir que entrou. Veja "Depende de você". |

Tudo foi testado contra o banco de desenvolvimento como gestor (criar, editar e arquivar produto e fornecedor; criar e desativar entregador; entregador inativo bloqueado em `courier_link` e `courier_list`; `set_my_name` recusa vazio e bloqueia anônimo) e pela tela (novo produto, arquivar, novo fornecedor, nome do perfil, menu do PDV). Os registros de teste foram apagados.

## Renovação visual (2026-11-18, D18)

| Pedido | Situação |
|---|---|
| Paleta nova, celular mais colorido | **Feito**: tokens novos em `design/tokens.css` (verde-folha, floresta, laranja, amarelo, neutros frios) e fonte Geist. No celular, faixa de topo em floresta, cartões e atalhos em matizes, marcador de foto tingido pela origem. A faixa vira branca a partir de 768 px (variáveis `--barra-*`). |
| Desktop mais profissional | **Feito**: topo branco com linha fina, cartões sóbrios, raios menores, menu lateral da gestão em 4 grupos, coluna de navegação no PDV, app do entregador em coluna centralizada, entrada em duas colunas. |
| Transições leves | **Feito**: 120 e 200 ms, ease-out, só cor, sombra, opacidade e transform; entrada de tela e folhas animadas; `prefers-reduced-motion` desliga tudo. |
| Skeleton | **Feito**: `ScreenSkeleton` por ambiente (painel, lista, detalhe) enquanto a primeira busca do Supabase não termina (`services/firstLoad.ts`, libera após 8 s). Brilho do esqueleto só com `transform`. Conferido com resposta atrasada de propósito. |
| Responsividade geral | **Conferido**: nenhuma página testada passa da largura da tela em 320, 375 e 768 px (loja, gestão, PDV, entregas, rotas principais). Telas de detalhe e de formulário seguem a mesma base, mas foram vistas só por amostragem. |
| Teclado no computador | **Feito**: Ctrl/⌘ + K ou `/` abre "Buscar ou ir para" na gestão; `G` + letra vai ao módulo; PDV: `/` ou `F2` busca, `F4` cobra. |
| Peso da página | **Melhorou**: gestão, PDV e entregas viraram arquivos separados, baixados só na primeira visita à área (a página inicial caiu de 914 para 654 kB, 190 kB comprimidos). |

| Ajustes pedidos depois | **Feito**: espaçamentos menores no computador; botões de ação sempre à direita do cabeçalho (Produtos, Fornecedores, Compras, Clientes, Fichas, Produção, Entregas, Entregadores, Estoque); paginação de 20 em Produtos, Fornecedores, Compras, Clientes, Fichas, Pedidos, Estoque, Lançamentos, Movimentações, Vendas do PDV e Entregas. As Contas, que são agrupadas por vencimento, ainda não têm paginação. |

Limites: o tema escuro foi feito depois (D20). As telas do canvas em `design/*.dc.html` continuam com o visual antigo; seguem valendo para estrutura, textos e comportamento (registrado em `DECISIONS.md`). Tema escuro não foi feito. Não há fotos de produto: os marcadores `[FOTO DO PRODUTO]` continuam.

## Pedido da loja por WhatsApp (2026-11-18, D19)

| Item | Situação |
|---|---|
| Fluxo do cliente | **Feito**: Sacola → "Enviar pedido" → uma tela (nome, celular, quando retirar, observação) → o pedido é salvo e abre o WhatsApp da casa com a mensagem pronta (itens, total, retirada, nome, celular, observação). A confirmação mostra "Abrir o WhatsApp e enviar" caso o navegador bloqueie a abertura. |
| Só retirada | **Feito**: sem taxa, endereço, Pix ou cartão; pagamento na retirada (novo valor `on_pickup`). Entrega: o cliente escreve na observação e a casa combina pela conversa. |
| Gestão | Pedidos aparecem em Pedidos como "Retirada · Pagar na retirada". Em Relatórios, a forma de pagamento "A receber na retirada" mostra o que ainda não tem forma definida. |
| Banco | Migração aditiva `supabase/patches/2026-11-18_pay_on_pickup.sql` (valor novo no tipo de pagamento e `place_order` aceitando-o). Testada com reversão. |
| Checkout completo | **Guardado**, não apagado. Para voltar: `checkoutMode: 'complete'` em `app/src/config/hypotheses.ts`. |
| Sem número do WhatsApp | A tela avisa "atendimento ainda não configurado" e o botão fica desligado. |

Limites: a observação do cliente vai só na mensagem do WhatsApp (não é gravada no pedido). Se o cliente salvar o pedido e não enviar a mensagem, o pedido aparece na gestão mesmo assim e o gestor decide aceitar ou cancelar. A tela de acompanhamento do pedido ainda mostra as etapas do fluxo completo.

## Configurações (2026-11-18, D20)

| Seção | Quem vê | Situação |
|---|---|---|
| Meu perfil | todos | **Feito** (nome, senha, PIN); o endereço antigo `/gestao/perfil` leva para cá |
| Aparência e teclado | todos | **Feito**: tema claro, escuro ou automático (por aparelho) e atalhos de uma tecla |
| Dados da casa | dono | **Feito**: nome, CNPJ, endereço e **WhatsApp de atendimento** (com aviso quando falta) |
| Horário de funcionamento | dono | **Feito**: antes ficava dentro de "A casa" |
| Loja online | dono | **Feito, só leitura**: mostra como a loja recebe pedidos hoje e se o WhatsApp está cadastrado |
| Equipe e permissões | dono | Já existia |

No computador as seções ficam numa lista à esquerda; no celular, Configurações abre uma lista e cada seção é uma tela. Configurações aparece no menu de todos, mas as seções da casa só aparecem para o dono. Testado em dados de exemplo (salvar WhatsApp e horário, trocar tema); com o banco real, salvar os dados da casa só funciona com a conta do dono (a conta de teste é de gestor).

Limites: o tema escuro foi conferido em amostra (Início, Pedidos, Estoque, PDV e loja), não em todas as telas. Faltam as opções de retirada ("quando retirar") editáveis, nota fiscal e logotipo.

## Prazo por cliente (2026-11-18, D21)

| Item | Situação |
|---|---|
| Cadastro do prazo | **Feito**: campo "Prazo para pagar (dias)" ao cadastrar cliente e a seção "Prazo para pagar" na tela do cliente. Em branco = sem prazo. A lista mostra "Prazo N dias" ou "Deve R$ …". |
| PDV | **Feito**: na tela de pagamento, "Cliente (opcional)" abre a busca de clientes; se o escolhido tem prazo aparece **A prazo** junto de dinheiro, Pix, débito e crédito (e também em "Dividir em mais de uma forma"). |
| Conta a receber | **Feito**: a venda a prazo cria uma conta a receber do cliente, com vencimento = hoje + prazo; nada entra no caixa. Aparece em Financeiro > Contas > A receber e em "Deve" do cliente. |
| Receber depois | **Feito**: Contas > A receber > Receber (antes essa baixa não funcionava com o banco). Dá para desfazer. |
| Cancelar a venda | Apaga a conta a receber; se o cliente já pagou parte, o cancelamento é recusado. |
| Banco | `supabase/patches/2026-11-18_customer_credit.sql` (prazo no cliente, forma `on_account`, `pos_checkout`, `receive_entry`, cancelamento). Testado com reversão: recusa sem prazo, cria a conta, recebe e desfaz. |
| Relatórios | O que ficou a prazo entra em "A receber (retirada e prazo)". |

Loja por WhatsApp: a tela de envio tem "Como vai pagar?" (na retirada ou **a prazo**). Todos veem as duas opções, então ninguém descobre quem tem prazo. O pedido a prazo chega à gestão com aviso: se o cliente (achado pelo celular) tem prazo, o dono aceita normalmente; se não tem, "Aceitar" fica desligado até ele **cadastrar o prazo** ou **mudar o pagamento para "na retirada"** (botão na tela do pedido; também há "Marcar como a prazo" para quem tem prazo e combinou). A conta a receber nasce quando o dono marca "Cliente retirou" (vence nessa data + prazo). Migração: `supabase/patches/2026-11-18_online_order_on_account.sql`, testada com reversão.

Limites: sem limite de crédito por cliente, sem juros e sem aviso de atraso.

## Fotos dos produtos (2026-11-18)

| Item | Situação |
|---|---|
| Enviar foto | **Feito**: no produto (Gestão > Produtos > abrir o produto) há "Foto do produto": **Enviar foto** (arquivo JPG, PNG ou WebP até 15 MB, ou câmera no celular), **Usar um endereço (link)** e **Remover foto**. A foto é reduzida no aparelho (1200 px, WebP) antes de subir; clique em Salvar para guardar. |
| Endereço (link) | Só aceita `https://`; se a imagem não abrir, a tela avisa e a loja mostra o espaço vazio. |
| Loja | **Feito**: a foto aparece nos cartões, na busca, na página do produto e na sacola. Sem foto, continua o marcador "[FOTO DO PRODUTO]". Na gestão, a lista de produtos mostra a miniatura. |
| Banco | `supabase/patches/2026-11-18_product_photos.sql`: coluna `products.photo_url`, espaço de armazenamento `produtos` (leitura pública, só imagem, até 3 MB) com regras para quem mexe no estoque, e a vitrine (`store_catalog`) devolvendo a foto. Testado de verdade: envio, vitrine e limpeza. |

Limites: ao trocar ou remover uma foto o arquivo antigo fica guardado (não é apagado sozinho). Sem o Supabase (dados de exemplo) a foto fica só no aparelho e não aparece na loja de exemplo, que é outro cadastro. A foto da casa (página "Sobre") e o logotipo continuam como marcador.

## Publicação na Vercel

- **Projeto**: Root Directory `app`, Framework Vite, Build `npm run build`, Output `dist`, Node 22. Deixe ligada a opção "Include source files outside of the Root Directory" (o app lê `design/tokens.css`, que fica fora de `app/`).
- **Variáveis de ambiente** (Production e Preview): só duas, `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` (a chave "publishable" é feita para ir no navegador). **Não** criar as `VITE_DEV_*`: são senhas de teste e tudo com prefixo `VITE_` pode ir para o arquivo público.
- **Rotas**: `app/vercel.json` manda qualquer endereço (`/gestao`, `/pdv`, `/pedidos/…`) para o app; sem ele, abrir ou recarregar uma página interna dá 404.
- **Supabase** (Authentication > URL Configuration): Site URL = o endereço da Vercel; Redirect URLs com o endereço e `/gestao/redefinir-senha`. Sem isso, o link de "esqueci minha senha" não volta para o app.
- **Atenção**: o projeto Supabase atual é o de desenvolvimento (tem pedidos e usuários de teste). Para uso de verdade, crie outro projeto, aplique o esquema e os arquivos em `supabase/patches/`, e use as chaves dele na Vercel.

## Visual claro e leve + transição da loja (2026-11-28, D23)

| Item | Situação |
|---|---|
| Paleta | **Feito**: base clara e neutra, acento #D63A12, barra de topo branca no celular também, herói da loja em cor de feira (amarelo suave), blocos de vendas e saldo em cartão branco, painel de entrada claro. Selo "Feito na casa" em verde, "Marca Bodeleve" em grafite. Tema escuro ajustado para a mesma paleta. |
| Transição | **Feito**: troca de página da loja com fade de 140 ms (sem deslocar), rolagem volta ao topo e as telas de catálogo guardam a última resposta: ao voltar para uma página já vista o conteúdo aparece na hora, sem esqueleto, e atualiza por baixo. |
| Conferido | Capturas no celular e no computador (loja, gestão, PDV, entrada). Faltam conferir uma a uma as telas internas de formulário. |

## Computador mais denso (2026-11-28, D24)

| Item | Situação |
|---|---|
| Escala de trabalho | **Feito**: gestão e PDV com mouse em 1024 px ou mais usam texto 14 px, controles e linhas menores, menu lateral e barra superior mais baixos, cartões de indicador compactos. |
| Listas | **Feito**: cartões de pedidos, compras e entregas em grade; produtos e estoque como linhas de tabela; opções de formulário (tipo, origem) lado a lado; cabeçalho da tela com a mesma largura do conteúdo. |
| Não muda | Celular, tablet, telas de toque e a loja. |
| Conferido | Capturas em 1440 px (Início, Entregas, Pedidos, Produtos, Produto, Estoque, Financeiro, PDV) e ausência de estouro de largura em 1024, 1280 e 1920 px em 19 telas. |

## Início do computador (2026-11-28, D25)

| Item | Situação |
|---|---|
| Painel | **Feito**: em 1024 px ou mais, Início é outra tela (`InicioDesktop`): faixa com vendas de hoje (e % contra ontem), pedidos em aberto, a pagar hoje e a receber na semana; três colunas: **Pedidos** (Aceitar, Conferir e Cliente retirou na própria linha), **Pede ação hoje** (atrasos, contas, lotes e estoque por urgência) e **Vendas · 7 dias** (gráfico de barras, balcão x internet e atalhos); embaixo, **Próximos vencimentos**. Em 1024 a 1359 px as colunas se reorganizam. |
| Celular e tablet | **Sem mudança**: a tela anterior continua. A escolha é feita por largura (`useMediaQuery`). |
| Pedido a prazo | O botão Aceitar fica desligado se o cliente pediu a prazo e não tem prazo (mesma regra da tela do pedido). |
| Próximas telas | As demais telas do computador seguem a escala densa de D24; a ideia é redesenhar uma a uma (Pedidos, Estoque, Financeiro...). |

## Pedidos do computador (2026-11-28, D26)

| Item | Situação |
|---|---|
| Tela | **Feito**: em 1024 px ou mais, Pedidos é uma tela só com lista à esquerda (busca por número, nome ou celular; abas Novos, Em preparo, Prontos, Em rota e Concluídos com contagem) e o pedido aberto à direita: andamento em 4 passos, cartões de cliente, entrega e pagamento, e tabela de itens com lote e total. O endereço acompanha a seleção (`/gestao/pedidos/:id`). |
| Ações | **Feito**: Aceitar e separar, conferência item a item, Marcar como pronto, Desfazer, Cliente retirou e Atribuir entregador no topo do pedido, com as mesmas regras do celular, incluindo pedido a prazo (bloqueio sem prazo, trocar o pagamento, marcar como a prazo). Depois de aceitar, abre o próximo pedido da fila. |
| Teclado | ↑ ↓ trocam de pedido; A aceita o pedido novo selecionado. |
| Celular e tablet | **Sem mudança** (a escolha é pela largura da tela). |

## Receber o pedido e fiado (2026-11-30, D29)

| Item | Situação |
|---|---|
| Receber no pedido | **Feito**: botão "Receber" no pagamento do pedido (celular e computador), em qualquer etapa. Forma: Pix, dinheiro (com troco), cartão de débito, cartão de crédito ou fiado; dá para dividir em mais de uma forma e receber em partes (sinal e resto). |
| Retirada | **Feito**: pedido pronto e ainda não pago mostra "Receber e entregar" (recebe e marca a retirada no mesmo toque) e "Retirou e paga depois". Pago antes, segue "Cliente retirou". |
| Dinheiro no lugar | **Feito**: dinheiro entra no caixa, Pix no banco, cartão fica registrado no pedido (como no balcão) e fiado vira conta a receber do cliente, com vencimento de hoje + prazo dele. Antes disso, "Cliente retirou" dava o pedido como pago sem pôr o dinheiro em lugar nenhum. |
| Fiado | **Feito**: cliente sem prazo ganha o prazo na própria folha (fica salvo no cadastro). A ficha do cliente mostra quanto ele deve e cada conta em aberto, com link para receber; o Financeiro mostra "Quem deve (fiado)", com total e atraso. |
| Desfazer | **Feito**: "Desfazer recebimento" estorna caixa e banco e apaga o fiado ainda não recebido. Se parte do fiado já foi recebida, é preciso desfazer essa baixa em Financeiro primeiro. |
| Banco | `supabase/patches/2026-11-30_order_receive.sql`: `order_receive`, `order_undo_receive` e `order_complete_pickup` ajustada. Testado como o gestor com reversão: sinal e resto, troco, recusa acima do total, desfazer, fiado sem prazo recusado e com prazo criando a conta. |
| Falta | Cartão ainda não vira "a receber da maquininha", nem no pedido nem no balcão. |

## Pagamento na entrega e acerto do entregador (2026-11-30, D30)

| Item | Situação |
|---|---|
| App do entregador | **Feito**: na confirmação da entrega, se falta pagar, o entregador escolhe como a cliente pagou o valor que aparece (dinheiro, Pix para a loja, débito, crédito, fiado se a cliente tem prazo, ou "não pagou"). Sem escolher, não confirma. |
| Dinheiro | **Feito**: fica com o entregador e vira "Acerto do entregador", uma conta a receber dele. A tela final mostra quanto ele está levando para a loja. |
| Acerto | **Feito**: em Gestão > Entregas, "Acerto dos entregadores" mostra quanto cada um tem e de quais pedidos; "Receber no caixa" baixa tudo e o dinheiro entra no caixa. Também aparece em Financeiro > Contas > A receber. |
| Pix, cartão e fiado | **Feito**: Pix entra no banco; cartão fica registrado; fiado vai para a conta da cliente com o prazo dela. "Não pagou" deixa o pedido entregue com o saldo para a gestão cobrar com "Receber". |
| Banco | `supabase/patches/2026-11-30_courier_payment.sql`: `private.apply_order_payments` (regra comum de `order_receive` e do entregador), `private.order_due`, `courier_card` com `due_cents` e `can_fiado`, `courier_confirm(p_order, p_code, p_payments)`. Antes, a confirmação dava o pedido como pago sempre. Testado com o entregador e o gestor de teste, com reversão. |

## Fiado na Início, comprovante e dados da casa (2026-11-30, D31)

| Item | Situação |
|---|---|
| Início | **Feito**: painel "Fiado" no computador e card no celular, com total a receber, quanto está no prazo e quanto está atrasado, e cada cliente com o valor e a situação. |
| Comprovante | **Feito**: depois de receber no pedido, "Enviar comprovante no WhatsApp"; no pagamento do pedido, "Enviar comprovante" a qualquer momento; e ao receber um fiado em Financeiro > Contas. O WhatsApp abre com o texto pronto para o celular do cliente; o envio automático depende do provedor (P8). |
| Dados da casa | **Feito**: razão social, CNPJ (máscara e conferência dos dígitos), endereço, cidade, WhatsApp, Instagram, e-mail, chave Pix e mensagem de agradecimento, com prévia do comprovante. Os campos novos ficam em `establishments.settings.house`. |
| Quem vê | "Dados da casa" segue só para o **dono** (D20). No banco, o dono é a conta bodeleve@gmail.com; a conta de teste do gestor não vê a seção "A casa". |

## App instalável e ícone (2026-11-30, D33)

| Item | Situação |
|---|---|
| Ícone | **Feito, provisório**: letra B branca sobre o acento da casa, na aba do navegador (`favicon.svg`), no app instalado e no iPhone (`apple-touch-icon`). Gerado por `gen/icones.py`; com o logotipo aprovado (P3), troque a forma do B no script, rode `cd gen && python3 icones.py` e publique. |
| Instalar | **Feito**: `manifest.webmanifest` com nome, ícones (inclusive o de ícone adaptável do Android), tema claro e escuro, abertura na Gestão e atalhos para PDV, Entregas e Loja. Chrome e Edge oferecem "Instalar"; no iPhone, Compartilhar > Adicionar à Tela de Início. |
| Sem internet | **Feito e testado** (2026-12-01): na instalação, `sw.js` guarda o app inteiro (os 4 ambientes; o build escreve a lista de `/assets` e a versão no `sw.js`, veja `vite.config.ts`), então até um ambiente nunca aberto naquele aparelho abre sem internet. Páginas pedem a rede primeiro e, sem rede, abrem a última cópia. Testado com o servidor desligado: Gestão, PDV, Entregas e Loja abriram. Dados (Supabase) e qualquer pedido que não seja leitura passam direto: nada de venda, pedido ou cliente é guardado pelo service worker. A fila de vendas do PDV sem internet continua como era. |
| Só em produção | O service worker só liga no build publicado (`import.meta.env.PROD`), para o desenvolvimento nunca servir uma cópia antiga. Para testar: `cd app && npm run build && npm run preview`. |
| Atenção | O app instalado abre na Gestão (`start_url: /gestao`); quem instala a partir da loja também cai nela. Se um dia a loja precisar do próprio app, vira um segundo manifesto. |

## Loja com todos os produtos e papel do dono (2026-12-07, D34)

| Item | Situação |
|---|---|
| Loja | **Feito**: os produtos publicados de revenda e sem categoria não apareciam (o Início só tinha Mais pedidos, Feitos na casa e Linha Bodeleve). Agora o Início tem "Todos os produtos" e a tela Buscar lista todos. Testado com o banco: os 14 publicados aparecem. |
| Dono entrava como gestor | **Corrigido**: ao entrar, o app lia o primeiro vínculo de `memberships` sem filtrar pela pessoa; o dono enxerga os vínculos da equipe e recebia o do gestor de teste, então "A casa" (Dados da casa, Horário, Loja online, Equipe) sumia. Agora filtra por `user_id` e relê o papel toda vez que o app abre, então quem já estava logado é corrigido sem sair. |

## Entrega ou retirada no pedido pelo WhatsApp (2026-12-07, D35)

| Item | Situação |
|---|---|
| Tela | **Feito**: "Como você quer receber?" vem primeiro, com Entrega e Retirada em dois cartões. Na entrega aparecem CEP, rua, número, complemento, bairro e referência; na retirada, o endereço e o horário da loja. Depois: seus dados, como vai pagar, observação, resumo e prévia. |
| CEP | **Feito**: com os 8 números o ViaCEP preenche rua e bairro e o cursor vai para o número; CEP que não existe mostra aviso e a pessoa preenche à mão. Testado com 04419-160. |
| Mensagem | **Feito**: diz se é entrega ou retirada, traz o endereço completo com referência e, na entrega, produtos + taxa + total. |
| Banco | `place_order` já aceitava entrega: exige rua, número e bairro e soma `settings.delivery_fee_cents`. O pedido chega na gestão como entrega, com o endereço. |

## Taxa de entrega nas Configurações (2026-12-07, D36)

| Item | Situação |
|---|---|
| Tela | **Feito**: Configurações > Loja online tem "Taxa de entrega (R$)" e "Salvar taxa de entrega"; 0 vira "Sem taxa" na loja. Os textos de recebimento e pagamento foram atualizados para entrega ou retirada. Só o dono vê e grava (D20). |
| Banco | Grava em `establishments.settings.delivery_fee_cents` sem mexer nas outras chaves; `place_order` já soma esse valor nas entregas. Testado como dono: gravou R$ 8,00 e manteve janelas, distâncias e dados da casa. |
| Versão local de produção | `localhost:5176` (`npm run preview`) serve a pasta `app/dist` do último `npm run build`; ela não se atualiza sozinha. Foi por isso que o dono ainda aparecia como gestor lá: era a montagem de 01/12. Depois de mudar o código, rode `cd app && npm run build`. |

## Compartilhar o cardápio (2026-12-07, D37)

| Item | Situação |
|---|---|
| Onde | **Feito**: Gestão > Mais > "Loja online" (celular) e Configurações > Loja online (computador). Toda a equipe vê no Mais. |
| Ações | "Enviar no WhatsApp" abre o WhatsApp com a mensagem e o link, para escolher o contato ou grupo; "Compartilhar" (só no celular) abre a lista de apps do aparelho; "Copiar link" copia e mostra "Link copiado" (se o navegador bloquear, pede para copiar segurando no endereço). Testado no celular. |
| Domínio | O link é o endereço aberto (no site publicado, `bodeleve.vercel.app`). Com domínio próprio, troque `PUBLIC_STORE_URL` em `app/src/config/hypotheses.ts`. |

## Próximos passos

1. As linhas de Configurações (loja online, pagamentos, nota fiscal) que ainda não abrem nada: esperam as respostas Q6 a Q8 e Q12.
2. O e-mail do convite de equipe e o código de login por celular (provedor P8).
3. Resolver P2 e P8 de `DECISIONS.md` antes de pagamentos reais, nota fiscal e área de entrega.

## Depende de você (resolvemos no final)

Itens que o código não resolve sozinho, por tipo.

### Decisões

- **Dinheiro do caixa**: abrir o caixa com troco (ex.: R$ 150) não lança nada na conta "Caixa (gaveta)"; só vendas, sangria e suprimento mexem nela. Por isso uma sangria pode deixar a conta com saldo negativo. Decidir se o fundo de troco entra como saldo inicial do caixa.
- **Produto vendido por peso**: o PDV cobra o preço do item como preço do quilo e o banco cobra `weight_price_cents`. Ao salvar um produto "por peso" a tela grava os dois iguais; confirme se o preço por quilo e o da embalagem podem ser diferentes (então o cadastro precisa de dois campos). Nenhum produto de teste é vendido por peso, então esse caminho ficou sem teste de venda.
- **Cartão e maquininha**: cartão (no pedido e no balcão) fica só registrado na venda e não entra no saldo. Se há maquininha, dizer em quantos dias cai o débito e o crédito e qual a taxa, para virar "a receber da maquininha".
- **Limite de fiado**: hoje não há limite de quanto cada cliente pode dever, nem juros por atraso. Dizer se precisa.
- **Clientes**: a loja cria o cliente pelo celular informado no pedido. Falta decidir como juntar dois cadastros do mesmo cliente e como atender o pedido de apagar a conta (LGPD).
- **Telas novas para você conferir**: editar ficha técnica, saldo inicial das contas e cadastrar cliente já existem; veja se os campos e os textos servem. O PIN do gestor (`set_my_pin`) tem tela em "Meu perfil".
- **Fórmula do "Resultado do mês"**: hoje é vendas do mês (todo pedido não cancelado, mesmo o da loja ainda não pago ou não entregue) menos as contas a pagar quitadas no mês. Não separa custo da mercadoria de despesa nem desconta taxa de maquininha. Decidir se serve ou se quer competência (custo do que foi vendido) e só pedidos pagos.
- **Arquivar produto com estoque**: arquivar tira o produto da loja, do balcão e do estoque sem conferir se ainda há saldo ou se ele entra numa ficha técnica. Decidir se a tela deve bloquear ou avisar nesses casos.
- **Quem pode cadastrar entregador, fornecedor e produto**: hoje dono e gestor (regra do banco). Confirmar que é isso.
- **Entregador muda os próprios dados?**: hoje só a chave Pix e a senha; nome, celular e veículo o gestor altera. Confirmar.

- **Estoque na venda sem internet**: a venda guardada baixa o estoque só quando chega ao servidor e, como o produto já saiu, o servidor não barra por falta de saldo (baixa o que houver). A tela do balcão não desconta do estoque mostrado enquanto está sem internet. Decidir se isso basta.
- **Fila só neste aparelho**: se os dados do navegador forem apagados antes de enviar, as vendas guardadas se perdem. Decidir se há aviso ou cópia de segurança.

### Cadastros reais da casa

- **Taxa de entrega**: está em R$ 8,00 (valor dos dados de exemplo). Ajuste em Gestão > Configurações > Loja online, entrando como dono (D36).

- **Dados do comprovante**: preencha em Configurações > Dados da casa (entrando como dono) a razão social, o CNPJ, o endereço, a cidade, o Instagram, o e-mail e a chave Pix. Sem eles o comprovante sai só com o nome da casa.

- **Saldo inicial das contas**: banco e caixa estão com R$ 0,00 (o caixa mostra R$ 32,90 da venda de teste V-0002) e pagar recusa sem saldo. Informe os valores reais em Financeiro → "Informar saldo inicial das contas". Só dá para informar uma vez por conta, então confira os números antes.
- **Insumos e fichas**: o banco só tem a ficha de teste do doce de leite (nata e rapadura como insumos fictícios). Faltam cadastrar leite, coalho, sal, embalagens etc. como itens e preencher as fichas reais (rendimento, validade, consumo, gás e energia).
- **Entregadores e telefones reais**, no lugar de Bruno, Carlos e Diego de teste.
- **Senha do gestor**: o usuário de teste usa uma senha de desenvolvimento (`VITE_DEV_MANAGER_PIN`). O dono e cada gerente precisam definir a sua.

### Acessos e provedores

- **Número do WhatsApp da loja** (só o dono tem): em Gestão → Configurações → Casa, campo "WhatsApp de atendimento". Sem ele o botão "Enviar pelo WhatsApp" da loja fica desligado. Use DDD e número (o 55 é colocado sozinho).

- **Recuperação de senha por e-mail**: no painel do Supabase (Authentication → URL Configuration) cadastre o endereço do app em *Site URL* e em *Redirect URLs* (precisa incluir `/gestao/redefinir-senha`), do contrário o link do e-mail não abre a tela de senha nova. O envio usa o e-mail padrão do Supabase, que tem limite baixo de mensagens por hora: para uso real configure um SMTP próprio. O texto do e-mail (modelo "Reset Password") também pode ser traduzido lá.
- **Regra de senha**: a tela exige 8 caracteres; o Supabase tem a própria regra (Authentication → Providers → Email). Decida se quer exigir letras e números.
- **Cadastrar entregador real**: a tela cadastra nome e celular, mas o entregador só entra se existir uma conta no Auth com o e-mail e a senha dele e o celular igual ao do cadastro (`courier_link`). Hoje essa conta é criada por você no painel; o login por código no celular (P8) tira esse passo.

- **Conferir a tela da equipe como dono**: o botão "Alterar" só aparece para o dono (o gestor de teste não tem permissão). Entre com a sua conta e experimente trocar o papel de um convite de teste e tirar o acesso.
- **Quem edita a casa e a equipe**: só o dono. A conta do dono é a sua (`bodeleve@gmail.com`); o usuário de teste é gestor e não grava. Entre como dono para preencher nome, CNPJ, endereço, WhatsApp e horários reais da casa.

- **Login do entregador por celular**: o vínculo usa o celular da conta do Supabase Auth (`courier_link`) e hoje o app entra por e-mail e senha. O código por mensagem (P8) precisa de provedor de SMS ou WhatsApp configurado no Auth; até lá cada entregador real precisaria de uma conta com e-mail, senha e celular criada por você.
- **Mensagens** (P8): comprovante da venda por WhatsApp (o banco grava em `outbox_messages`), código de login e aviso de entrega dependem do provedor.
- **Pix e cartão reais, nota fiscal e área de entrega**: Q6–Q8, Q12 e Q14, como no `CLAUDE.md`.

### Limpeza dos dados de teste (antes de usar o banco de verdade)

Registros da auditoria de 2026-11-17 (produto "TESTE Doce da auditoria", fornecedor "TESTE Fornecedor UI") já foram apagados. Usuário `teste.entregador@example.com` (criado direto no Auth porque o cadastro recusou o domínio; apagar a linha em `auth.users`); pedido 1001, que o teste do entregador deixou entregue e pago; compras PC-0001 e PC-0002 (recebidas, R$ 360 a pagar cada) e PC-0003 (enviado); lotes `TESTE-PROD-1` e a ficha de teste do doce de leite (`seed_dev_producao.sql`); entregadores de teste (`seed_dev_entregas.sql`); pedido 1001 e cliente "TESTE Integração"; vendas V-0001, V-0003 e V-0004 (canceladas) e V-0002 (R$ 32,90, vinda da fila) e as sessões de caixa de teste; fornecedores e catálogo fictícios (`seed_dev*.sql`); usuário `teste.gestao@bodeleve.test`.
