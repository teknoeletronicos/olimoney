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

-- =====================================================================
-- Conta, perfil e segurança (login/cadastro em etapas, "Minha conta")
-- =====================================================================
alter table public.profiles add column if not exists segmento          text;         -- ex: "Assistência técnica, Revenda de usados"
alter table public.profiles add column if not exists cidade            text;
alter table public.profiles add column if not exists uf                text;
alter table public.profiles add column if not exists documento         text;         -- CPF ou CNPJ (opcional)
alter table public.profiles add column if not exists origem            text;         -- como conheceu o OliMoney
alter table public.profiles add column if not exists endereco          text;         -- aparece nos documentos impressos
alter table public.profiles add column if not exists telefone_loja     text;         -- WhatsApp/telefone da loja nos documentos
alter table public.profiles add column if not exists horario           text;         -- horário de atendimento nas mensagens
alter table public.profiles add column if not exists auto_logout_min   integer not null default 0;  -- 0 = nunca
alter table public.profiles add column if not exists termos_aceitos_em timestamptz;

-- Cada usuário só enxerga e altera o PRÓPRIO perfil
alter table public.profiles enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='profiles' and policyname='profiles_select_own') then
    create policy profiles_select_own on public.profiles for select using (auth.uid() = id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='profiles' and policyname='profiles_insert_own') then
    create policy profiles_insert_own on public.profiles for insert with check (auth.uid() = id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='profiles' and policyname='profiles_update_own') then
    create policy profiles_update_own on public.profiles for update using (auth.uid() = id);
  end if;
end $$;

-- Excluir a própria conta e todos os dados (botão "Excluir minha conta")
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = public, auth as $$
declare r record;
begin
  if auth.uid() is null then raise exception 'Não autenticado'; end if;
  for r in select table_name from information_schema.columns
           where table_schema='public' and column_name='user_id' loop
    begin
      execute format('delete from public.%I where user_id = $1', r.table_name) using auth.uid();
    exception when foreign_key_violation then null;  -- as linhas filhas saem em cascata ao apagar o usuário
    end;
  end loop;
  delete from public.profiles where id = auth.uid();
  delete from auth.users where id = auth.uid();
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- =====================================================================
-- Pagamento (Mercado Pago): plano, assinatura e histórico de pagamentos
-- =====================================================================
alter table public.profiles add column if not exists plano             text;         -- essencial | profissional
alter table public.profiles add column if not exists ciclo             text;         -- mensal | anual
alter table public.profiles add column if not exists plano_ate         date;         -- acesso liberado até esta data (vazio = sem prazo)
alter table public.profiles add column if not exists assinatura_id     text;         -- id da assinatura recorrente no Mercado Pago
alter table public.profiles add column if not exists assinatura_status text;         -- pending | authorized | paused | cancelled

create table if not exists public.pagamentos (
  id         text primary key,                                   -- id do pagamento no Mercado Pago (evita contar duas vezes)
  user_id    uuid not null references auth.users(id) on delete cascade,
  criado_em  timestamptz not null default now(),
  plano      text, ciclo text, valor numeric(12,2), metodo text
);
alter table public.pagamentos add column if not exists estornado_em timestamptz;   -- preenchido quando o pagamento é devolvido
alter table public.pagamentos add column if not exists tipo text;                    -- assin (cartão recorrente) ou avulso (Pix/boleto)
alter table public.pagamentos enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='pagamentos' and policyname='pagamentos_select_own') then
    create policy pagamentos_select_own on public.pagamentos for select using (auth.uid() = user_id);
  end if;
end $$;

-- Só o servidor (função "pagamentos" / SQL Editor) altera plano, licença e teste grátis.
-- O navegador do cliente não consegue se dar acesso nem zerar o teste.
create or replace function public.profiles_protect() returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    new.trial_start := (now() at time zone 'America/Belem')::date;   -- sempre a data de Belém (nunca a de UTC, que vira o dia às 21h)
  end if;
  if auth.uid() is not null then
    if tg_op = 'INSERT' then
      new.licensed := false; new.license_email := null; new.plano := null; new.ciclo := null;
      new.plano_ate := null; new.assinatura_id := null; new.assinatura_status := null;
    else
      new.trial_start        := old.trial_start;
      new.licensed           := old.licensed;
      new.license_email      := old.license_email;
      new.plano              := old.plano;
      new.ciclo              := old.ciclo;
      new.plano_ate          := old.plano_ate;
      new.assinatura_id      := old.assinatura_id;
      new.assinatura_status  := old.assinatura_status;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists profiles_protect_trg on public.profiles;
create trigger profiles_protect_trg before insert or update on public.profiles
  for each row execute function public.profiles_protect();

-- =====================================================================
-- Logo/foto da loja (aparece no menu e nos documentos) e foto dos produtos
-- =====================================================================
alter table public.profiles add column if not exists logo text;                -- imagem pequena em formato data URL
alter table public.products add column if not exists foto_url  text;           -- foto do produto (Storage, bucket order-media, pasta products)
alter table public.products add column if not exists foto_path text;

-- Teste grátis: o dia vira às 21h no horário de Belém se o banco usar a data em UTC. Corrige o padrão e as contas já criadas.
alter table public.profiles alter column trial_start set default ((now() at time zone 'America/Belem')::date);
update public.profiles set trial_start = (now() at time zone 'America/Belem')::date
  where trial_start > (now() at time zone 'America/Belem')::date;

-- Películas: grupos de compatibilidade da loja (lista editável)
alter table public.profiles add column if not exists pelicula_grupos jsonb;

-- Pix: contas em que a loja recebe (apelido, chave, nome) para gerar QR Code na venda
alter table public.profiles add column if not exists pix_contas jsonb;

-- Maquininha: taxas do cartão da loja (débito e crédito de 1x a 21x)
alter table public.profiles add column if not exists maquininha jsonb;

-- =====================================================================
-- Fiado (venda a prazo): quem deve, entrada, pagamentos e vencimento
-- =====================================================================
create table if not exists public.receivables (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  origem      text,                 -- venda, os ou celular
  origem_id   uuid,                 -- id da venda / OS / celular de origem
  cliente     text not null,
  telefone    text,
  descricao   text,
  total       numeric(12,2) not null default 0,
  vencimento  date,
  data        date not null default current_date,
  pagamentos  jsonb not null default '[]'::jsonb,   -- [{id, data, valor, forma, tipo}]
  created_at  timestamptz not null default now()
);

alter table public.receivables enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='receivables' and policyname='receivables_select_own') then
    create policy receivables_select_own on public.receivables for select using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='receivables' and policyname='receivables_insert_own') then
    create policy receivables_insert_own on public.receivables for insert with check (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='receivables' and policyname='receivables_update_own') then
    create policy receivables_update_own on public.receivables for update using (auth.uid() = user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname='public' and tablename='receivables' and policyname='receivables_delete_own') then
    create policy receivables_delete_own on public.receivables for delete using (auth.uid() = user_id);
  end if;
end $$;

create index if not exists receivables_user_idx on public.receivables (user_id, vencimento);

-- Telefone 2 (outro contato) na ordem de serviço
alter table public.orders add column if not exists telefone2 text default '';
