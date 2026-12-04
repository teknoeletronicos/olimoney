# OliMoney — Gestão para Assistência Técnica

App web estático (HTML + CSS + JavaScript puro, sem build) com backend Supabase.

## Estrutura

```
olimoney.html          Páginas e telas (HTML). Só marcação, nada de lógica.
index.html             Landing page (apresentação do produto).
css/olimoney.css       Todos os estilos. Cores no :root (--copper, --teal...).
js/                    Lógica, um arquivo por assunto, carregados NESTA ordem:
  01-config-estado-utils   chaves do Supabase, `state`, datas/moeda/escape
  02-mapeamento-banco      xFromDb / xToDb + fetchAllData
  03-licenca-teste         teste de 7 dias, licença, paywall, ?admin=1
  04-autenticacao          login, cadastro, esqueci a senha
  05-navegacao             troca de abas, menu mobile
  06-calculos-derivados    faturamento / custo / lucro por período
  07-painel                KPIs, gráfico, alertas
  08-ordens-servico        OS, checklist, termo de garantia, impressão
  09-midia-ordem           fotos e vídeos (Storage)
  10-estoque               produtos, resumo e filtros
  10b-vendas               tela de venda rápida (PDV)
  11-gastos                despesas
  12-historico             vendas e serviços por período
  13-tabela-precos         fornecedores, peças, orçamento e taxas de cartão
  14-modal                 openModal / closeModal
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
