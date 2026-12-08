-- =====================================================================
-- OliMoney — migrações do banco (Supabase > SQL Editor)
-- Pode rodar tudo de uma vez: todos os comandos são "if not exists",
-- ou seja, não apagam nem duplicam nada que já existe.
-- =====================================================================

-- Ordens de serviço: marca do aparelho (filtro por marca)
alter table public.orders   add column if not exists marca text;

-- Ordens de serviço: checklist de saída (teste final na entrega)
alter table public.orders   add column if not exists checklist_saida jsonb;

-- Ordens de serviço: forma de pagamento (Dinheiro, Pix, Cartão, Outro) para o fechamento do caixa
alter table public.orders   add column if not exists forma_pagamento text;

-- Produtos: comentários / condições de venda
alter table public.products add column if not exists observacoes text;

-- Fornecedores e peças
alter table public.suppliers      add column if not exists whatsapp  text;
alter table public.supplier_parts add column if not exists categoria text;

-- Perfil (dados informados no cadastro)
alter table public.profiles add column if not exists nome     text;
alter table public.profiles add column if not exists telefone text;
alter table public.profiles add column if not exists empresa  text;

-- Produtos sem controle de quantidade (película, capinha...)
alter table public.products add column if not exists controla_estoque boolean not null default true;
-- Marca automaticamente como "sem controle" os produtos que você já cadastrou com quantidade gigante (999999 ou mais)
update public.products set controla_estoque = false, estoque = 0, estoque_minimo = 0 where estoque >= 999999;

-- Peças de fornecedor: disponibilidade informada pelo fornecedor
alter table public.supplier_parts add column if not exists disponivel boolean not null default true;
alter table public.supplier_parts add column if not exists qtd_fornecedor integer;
