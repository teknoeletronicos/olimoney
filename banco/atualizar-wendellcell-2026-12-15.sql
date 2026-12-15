-- =====================================================================
-- OliMoney — atualização das TELAS do WendellCell (catálogo de 15/12/2026)
-- Comparado com a importação de 04/12/2026. Só mexe no que mudou:
--   • 1 preço alterado       (REALME C51 COM ARO DIAMONDS: 100 -> 110)
--   • 9 telas ficaram indisponíveis (mantêm o último preço)
--   • 2 telas novas          (14 Pro Max FHD R$ 200; A16 4G COM ARO indisponível)
-- Pode rodar mais de uma vez sem duplicar.
-- =====================================================================

-- 1) preço alterado
update public.supplier_parts sp
   set preco = 110.00
  from public.suppliers s
 where s.user_id = (select id from auth.users where email = 'kauam08000@gmail.com')
   and s.nome ilike 'wendell%'
   and sp.supplier_id = s.id
   and lower(trim(sp.nome)) = lower('REALME C51 COM ARO DIAMONDS');

-- 2) ficaram indisponíveis
update public.supplier_parts sp
   set disponivel = false, qtd_fornecedor = 0
  from public.suppliers s
 where s.user_id = (select id from auth.users where email = 'kauam08000@gmail.com')
   and s.nome ilike 'wendell%'
   and sp.supplier_id = s.id
   and lower(trim(sp.nome)) in (
     'a15 com aro',
     'a16 4g tled com aro diamonds',
     'a31 oled com aro',
     'a35 oled com aro diamonds',
     'c75/c67/c65/c55/c75x/realme11 5g/oppo a58/realme12 5g',
     'g52/g72/g82 com aro oled diamonds',
     'iphone 13 pro sofht oled diamonds',
     'note 10/note 10s com aro incell',
     's20 fe tled diamonds'
   );

-- 3) telas novas
insert into public.supplier_parts (user_id, supplier_id, nome, preco, categoria, disponivel, qtd_fornecedor)
select s.user_id, s.id, w.nome, w.preco, 'Tela', w.disponivel, null
  from (values ('14 Pro Max FHD', 200.00, true),
               ('A16 4G COM ARO', 0.00, false)) as w(nome, preco, disponivel)
  join public.suppliers s
    on s.user_id = (select id from auth.users where email = 'kauam08000@gmail.com')
   and s.nome ilike 'wendell%'
 where not exists (
   select 1 from public.supplier_parts sp
    where sp.supplier_id = s.id and lower(trim(sp.nome)) = lower(w.nome)
 );

-- conferência
select count(*) as total,
       count(*) filter (where disponivel) as disponiveis,
       count(*) filter (where not disponivel) as indisponiveis
  from public.supplier_parts sp join public.suppliers s on s.id = sp.supplier_id
 where s.nome ilike 'wendell%' and s.user_id = (select id from auth.users where email = 'kauam08000@gmail.com');
