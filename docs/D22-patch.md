# D22 — patch a aplicar em docs/DECISIONS.md e docs/DESIGN_SYSTEM.md

As pastas `docs/` do projeto são somente leitura nesta sessão, então estas edições
vêm separadas. Aplique manualmente (ou peça na próxima mensagem que eu regenero o
arquivo inteiro).

## 1. `docs/DECISIONS.md` — Confirmadas

Acrescente na tabela "Confirmadas", depois da linha D14:

```md
| D22 | 2026-11-20 | Passada de consistência e afinamento visual autorizada pelo dono ("você tem minha autorização para trazer um visual novo e consistente"). Mantém D18 (verde-folha, Geist, laranja/amarelo, claro/escuro, sóbrio no computador); corrige o que fugia do sistema e afina o acabamento. Detalhe em DESIGN_SYSTEM.md, seção "D22" | Usuário |
```

## 2. `docs/DECISIONS.md` — Alterações de decisões aprovadas

```md
| 2026-11-20 | D18 (barra de topo colorida no celular), D18 (sombras e movimento), D18 (cartões cheios de cor) | Barra de topo colorida passa a valer só até 768 px (tablet já é modo sóbrio). Sombras ficam mais finas; movimento ganha `--ease-entrada`. Cartões de número (vendas do dia, saldo agora) deixam de ser blocos verdes cheios: viram cartão branco com faixa de cor à esquerda | Pedido do dono (D22) |
```

## 3. `docs/DESIGN_SYSTEM.md` — nova seção, no fim

```md
## D22 — Passada de consistência (2026-11-20)

Sem mudar a paleta de D18. Corrige o que fugia do sistema e afina o acabamento.

- **Barra de topo**: faixa verde-floresta só até 768 px. Tablet e computador já
  eram faixa branca; agora o tablet também é. Token `--barra-raio` (raio da faixa)
  substitui o valor fixo em cada módulo.
- **Número como âncora**: os cartões que mostram um número principal (vendas de hoje,
  saldo agora) deixam de ser blocos verdes cheios e viram cartão branco com faixa de
  cor de 4 px à esquerda, número em 40–44 px e as divisões em filetes de 2 px com a
  primeira na cor de ação. No celular o cartão de vendas continua verde cheio (cor viva).
- **Cartão de pedido** (`Gestão > Pedidos`): número do pedido em escala de título,
  cliente em segundo plano, total em negrito à direita e, em pedidos "Novo", borda
  esquerda de 3 px na cor de informação.
- **Blocos de produto no PDV**: nome dominante, preço em destaque e estoque em
  etiqueta. "Baixo" usa fundo de atenção + peso, não só a cor do texto.
- **Etiqueta de status**: novo ponto de 6 px antes do texto. O texto continua dizendo
  o estado sozinho, então cor não é o único sinal.
- **Faixas de aviso**: borda esquerda de 3 px na cor do tom, lendo como nota de margem.
- **Fotografia**: foto de produto com moldura própria (`photo.module.css`), separada
  de `loja.module.css`. No computador, a foto da ficha é fixa ao rolar.
- **Marca na loja**: single word "Bodeleve" mantido; a assinatura fica no filete
  amarelo embaixo do nome no topo do computador e no selo de sacola.
- **Estilos inline** foram trocados por classes (`Pedidos`, `Financeiro`, `Vender`,
  `PdvShell.CashHeader`, `Buscar`, `Entrar`, `Mais`).
```
