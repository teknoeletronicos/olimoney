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

-- =====================================================================
-- Revenda de celulares (aba "Celulares")
-- Cada aparelho é um registro único (IMEI, estado, custo de compra, custos de recondicionamento e venda).
-- =====================================================================
create table if not exists public.devices (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null default auth.uid() references auth.users(id) on delete cascade,
  created_at       timestamptz not null default now(),
  marca            text,
  modelo           text not null,
  capacidade       text,
  cor              text,
  imei             text,
  condicao         text,            -- Novo, Seminovo, Usado
  bateria          integer,         -- saúde da bateria em %
  acessorios       text,            -- ex: Caixa, Carregador
  origem_nome      text,            -- de quem comprou
  origem_telefone  text,
  origem_documento text,            -- CPF/RG de quem vendeu (termo de compra)
  data_compra      date,
  preco_compra     numeric(12,2) not null default 0,
  custos           jsonb not null default '[]'::jsonb,   -- [{desc, valor, data}] recondicionamento
  preco_venda      numeric(12,2) not null default 0,     -- preço anunciado
  status           text not null default 'Em preparação',-- Em preparação, À venda, Reservado, Vendido
  anunciado_em     text,            -- Facebook, Instagram, Loja...
  observacoes      text,
  data_venda       date,
  preco_final      numeric(12,2),
  forma_pagamento  text,
  taxa_maquina     numeric(12,2) not null default 0,
  comprador_nome   text,
  comprador_telefone text,
  garantia_dias    integer not null default 30
);

alter table public.devices enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='devices' and policyname='devices_select_own') then
    create policy devices_select_own on public.devices for select using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='devices' and policyname='devices_insert_own') then
    create policy devices_insert_own on public.devices for insert with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='devices' and policyname='devices_update_own') then
    create policy devices_update_own on public.devices for update using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='devices' and policyname='devices_delete_own') then
    create policy devices_delete_own on public.devices for delete using (auth.uid() = user_id);
  end if;
end $$;

create index if not exists devices_user_status_idx on public.devices (user_id, status);

-- =====================================================================
-- Fotos dos celulares para revenda
-- (os arquivos vão para o bucket "order-media", em uma pasta "devices")
-- =====================================================================
create table if not exists public.device_media (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  device_id   uuid not null references public.devices(id) on delete cascade,
  path        text not null,
  url         text not null,
  capa        boolean not null default false,
  created_at  timestamptz not null default now()
);

alter table public.device_media enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='device_media' and policyname='device_media_select_own') then
    create policy device_media_select_own on public.device_media for select using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='device_media' and policyname='device_media_insert_own') then
    create policy device_media_insert_own on public.device_media for insert with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='device_media' and policyname='device_media_update_own') then
    create policy device_media_update_own on public.device_media for update using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='device_media' and policyname='device_media_delete_own') then
    create policy device_media_delete_own on public.device_media for delete using (auth.uid() = user_id);
  end if;
end $$;

create index if not exists device_media_device_idx on public.device_media (device_id);
