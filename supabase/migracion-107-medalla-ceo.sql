-- NO SE VUELVE A CORRER SOBRE UNA BASE MÁS NUEVA (regla del 12/10/2026). Pegar esta
-- migración encima de una posterior bajaba `version_del_esquema()` y apagaba
-- funciones en todos los teléfonos, sin un solo error a la vista.
do $guarda$
declare v int;
begin
  if to_regprocedure('public.version_del_esquema()') is null then return; end if;
  execute 'select public.version_del_esquema()' into v;
  if v > 107 then
    raise exception 'Esta es la migración 107 y la base ya está en la %: no se vuelve a correr.', v;
  end if;
end $guarda$;

-- MIGRACIÓN 107 (5/12): la medalla «CEO de Ascent», pedida por el dueño para su cuenta personal (CondeCEOAsc).
-- Se suma a las especiales que asigna el dueño (como Fundador y Tripulación) y se le da a su usuario; `mis_logros` la
-- pasa a `logros` la próxima vez que abra sus medallas. Lo prueba la sección 353 de test:db.

alter table public.logros_especiales drop constraint if exists logros_especiales_id_check;
alter table public.logros_especiales add constraint logros_especiales_id_check check (id in ('fundador', 'tripulacion', 'ceo'));

-- Sin mayúsculas, como el índice que hace único al usuario. Si hay cuentas y ninguna es la suya, falla en vez de
-- aplicarse sin dársela a nadie (en una base vacía, la de la deriva de test:db, no hay a quién).
do $$
begin
  insert into public.logros_especiales (user_id, id)
  select id, 'ceo' from public.profiles where lower(username) = 'condeceoasc'
  on conflict do nothing;
  if exists (select 1 from public.profiles)
     and not exists (select 1 from public.logros_especiales e join public.profiles p on p.id = e.user_id
                     where e.id = 'ceo' and lower(p.username) = 'condeceoasc') then
    raise exception 'No hay ninguna cuenta con el usuario CondeCEOAsc';
  end if;
end $$;

create or replace function public.version_del_esquema()
returns int language sql immutable as $$ select 107; $$;

revoke execute on function public.version_del_esquema() from public;
