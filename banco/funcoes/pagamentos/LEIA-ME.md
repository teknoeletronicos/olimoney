# Pagamento com Mercado Pago — passo a passo

O que acontece: o cliente escolhe o plano no OliMoney, paga no Mercado Pago, e o Mercado Pago avisa o servidor
(webhook), que libera o plano na conta **sozinho**. Dois jeitos de pagar:

- **Cartão de crédito (assinatura):** renova sozinho todo mês ou todo ano.
- **Pix, boleto ou cartão (avulso):** paga só 1 mês ou 1 ano; o cliente renova quando quiser.

## 1. Banco de dados
No Supabase > SQL Editor, rode o `banco/migracoes.sql` (é seguro rodar de novo). Ele cria as colunas de plano,
a tabela `pagamentos` e trava o navegador para o cliente não conseguir se dar acesso sozinho.

## 2. Mercado Pago
1. Entre em https://www.mercadopago.com.br/developers > **Suas integrações** > **Criar aplicação**
   (tipo: pagamentos online; produtos: Checkout Pro e Assinaturas).
2. Em **Credenciais de produção**, copie o **Access Token** (começa com `APP_USR-`).
3. Em **Webhooks** > **Configurar notificações** > URL de produção:
   o endereço **exato** da função: Supabase > Edge Functions > coluna **URL** (clique em copiar). Pode terminar em outro
   nome (ex.: `hyper-function`), porque o Supabase cria o endereço sozinho.
   Marque os eventos: **Pagamentos** e **Planos e assinaturas** (assinatura, pagamento recorrente).
4. Salve e copie a **assinatura secreta** que o Mercado Pago mostrar.

## 3. Função no Supabase
1. Supabase > **Edge Functions** > **Deploy a new function** > pelo editor do navegador. Nome: `pagamentos`.
2. Apague o código de exemplo e cole todo o conteúdo de `index.ts`. Clique em **Deploy**.
3. Nas configurações da função, **desligue "Verify JWT"** (o Mercado Pago não manda login; a função confere a
   assinatura do aviso e o login do cliente por conta própria).
4. Em **Edge Functions > Secrets**, crie 3 segredos:

| Nome | Valor |
|---|---|
| `MP_ACCESS_TOKEN` | o Access Token do passo 2.2 |
| `MP_WEBHOOK_SECRET` | a assinatura secreta do passo 2.4 |
| `SITE_URL` | `https://olimoney.vercel.app` (sem barra no final) |

**Importante:** o final do endereço (depois de `/v1/`) precisa ser igual à constante `FUNCAO_PAGAMENTO` em
`js/01-config-estado-utils.js`. Se for diferente de `hyper-function`, troque lá.

## 4. Testar antes de divulgar
- Faça uma compra de verdade do plano mais barato com outra conta (ou com cartão seu), confira que a conta passou a
  mostrar o plano ativo em **Minha conta** e depois cancele a assinatura por lá.
- Se o plano não liberar: Supabase > Edge Functions > `pagamentos` > **Logs**, e no Mercado Pago > Webhooks >
  histórico de notificações.

## Como funciona por dentro
- Preços: ficam em `index.ts` (`PRECOS`). Se mudar o preço, mude também em `js/01-config-estado-utils.js` e `js/landing.js`.
- Plano vence em `plano_ate`. Na assinatura, é a próxima cobrança + 3 dias de tolerância. No avulso, 30 dias ou 365 dias.
- Cancelar a assinatura mantém o acesso até o fim do período já pago.
- O plano **Essencial** não abre: Celulares, Relatórios, leitor de código de barras, orçamento ao cliente e backup em Excel.
- Contas antigas já ativadas por código continuam liberadas, sem prazo.
- Liberar à mão (cortesia/parceria): no SQL Editor, `update public.profiles set licensed = true, plano = 'profissional', plano_ate = '2027-12-31' where id = '<id do usuário>';`
- **Reembolso pedido pelo cliente:** botão em Minha conta, até 7 dias depois do pagamento, uma vez por conta. O servidor devolve o valor pela API do Mercado Pago, cancela a assinatura e tira o acesso. Passou dos 7 dias: só cancelar (acesso até o fim do período). Para devolver fora do prazo, faça pelo painel do Mercado Pago (o aviso de estorno tira o acesso sozinho).
- Reembolso/estorno e chargeback: tiram o acesso sozinhos. No Pix/avulso, desconta só o período estornado; na assinatura, cancela as próximas cobranças e remove o plano. Precisa do evento **Pagamentos** marcado no webhook e do `migracoes.sql` rodado (coluna `estornado_em`).
