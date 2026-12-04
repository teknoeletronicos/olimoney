-- =====================================================================
-- OliMoney — migrações do banco (Supabase > SQL Editor)
-- Pode rodar tudo de uma vez: todos os comandos são "if not exists",
-- ou seja, não apagam nem duplicam nada que já existe.
-- =====================================================================

-- Ordens de serviço: marca do aparelho (filtro por marca)
alter table public.orders   add column if not exists marca text;

-- Produtos: comentários / condições de venda
alter table public.products add column if not exists observacoes text;

-- Fornecedores e peças
alter table public.suppliers      add column if not exists whatsapp  text;
alter table public.supplier_parts add column if not exists categoria text;

-- Perfil (dados informados no cadastro)
alter table public.profiles add column if not exists nome     text;
alter table public.profiles add column if not exists telefone text;
alter table public.profiles add column if not exists empresa  text;
