# OliMoney — Gestão para Assistência Técnica

App web estático (HTML + CSS + JavaScript puro, sem build) com backend Supabase.

## Estrutura

```
olimoney.html          Páginas e telas (HTML). Só marcação, nada de lógica.
banco/funcoes/        Função do servidor (Supabase Edge Function "pagamentos") e passo a passo do Mercado Pago (LEIA-ME.md).
termos.html            Termos de Uso e Política de Privacidade (modelo: peça revisão de um advogado).
index.html             Landing page (apresentação do produto, com planos e dúvidas).
css/landing.css        Estilos da landing page.
js/landing.js          Landing page: preços dos planos (edite PLANOS) e alternância Mensal/Anual.
img/                   Prints do sistema usados na landing (webp) e og.png (prévia ao compartilhar).
css/olimoney.css       Todos os estilos. Cores no :root (--copper, --teal...).
js/                    Lógica, um arquivo por assunto, carregados NESTA ordem:
  01-config-estado-utils   chaves do Supabase, `state`, datas/moeda/escape
  02-mapeamento-banco      xFromDb / xToDb + fetchAllData
  03-licenca-teste         teste de 7 dias, plano pago vigente, paywall e banner
  03b-pagamento            escolha de plano, ida ao Mercado Pago, retorno, cancelamento e bloqueio dos recursos do Profissional
  04-autenticacao          login, cadastro em 4 etapas, senha forte, bloqueio por tentativas, 2FA no login, sair por inatividade
  04b-conta                aba Minha conta: perfil, dados do negócio (saem nos documentos), senha, e-mail, 2FA, excluir conta
  05-navegacao             troca de abas, menu mobile
  06-calculos-derivados    faturamento / custo / lucro por período
  07-painel                KPIs, gráfico (barras + linha de lucro, com detalhes ao tocar), estoque baixo e vendas do dia
  08-ordens-servico        lista de OS, etapas, filtros e ações rápidas
  08b-formulario-os        formulário de nova OS / editar OS (checklists)
  08c-impressao-os         recibo de entrada e termo de garantia
  08d-orcamento-cliente    folha de orçamento (imprimir / WhatsApp / criar OS)
  09-midia-ordem           fotos e vídeos (Storage)
  10-estoque               produtos, resumo, filtros e visualização em lista ou cards
  10b-vendas               tela de venda rápida (PDV)
  10c-leitor-codigo        leitor de código de barras pela câmera
  11-gastos                gastos por mês, categorias, copiar fixos, repetir lançamento
  12-historico             histórico por período, lucro líquido, exportar para Excel
  13-tabela-precos         fornecedores, peças, orçamento e taxas de cartão
  14-modal                 openModal / closeModal
  15-caixa                 fechamento do dia e conferência da gaveta
  16-clientes              lista e ficha de clientes (montada das OS)
  17-avisos                avisos do Painel
  18-backup                backup .json e planilha .xls
  19-relatorios            relatórios de lucro
  20-app-instalavel        PWA: instalar como app
  21-celulares             revenda de celulares: lista, cadastro (IMEI), custos de reparo
  21b-celulares-venda      venda, texto de anúncio, termo de venda e de compra
  21c-celulares-fotos      fotos dos aparelhos (câmera/galeria, capa, compartilhar)
  99-inicializacao         ponto de entrada (sempre o último)
banco/migracoes.sql    SQL para rodar no Supabase (seguro rodar mais de uma vez).
```

## Como funciona (resumo)
1. `init()` (99) verifica a sessão no Supabase.
2. `onAuthed()` (04) carrega tudo com `fetchAllData()` (02) para `state`.
3. Cada aba tem uma função `renderX()` que desenha a tela a partir de `state`.
4. Salvar = gravar no Supabase (`sb.from(...)`) e atualizar `state`.
5. Formulários usam `openModal(handler)` (14); o handler retorna `false` para manter aberto.

## Regras para mexer sem quebrar
- Novo arquivo JS? Adicione a tag `<script>` em `olimoney.html` na ordem correta.
- Datas: use sempre `todayISO()` / `localISODate()` (nunca `toISOString()`, por causa do fuso UTC-3).
- Campo novo no banco: rode o SQL, depois ajuste `xFromDb` e `xToDb` (02).
- Antes de publicar, teste com `node --check js/arquivo.js`.

## Publicar (Vercel)
Envie a pasta inteira (olimoney.html, index.html, css/, js/). Mantenha as pastas.


Outros arquivos na raiz: manifest.json, sw.js e icons/ (app instalável).
