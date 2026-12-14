-- NO SE VUELVE A CORRER SOBRE UNA BASE MÁS NUEVA (regla del 12/10/2026). Pegar esta
-- migración encima de una posterior bajaba `version_del_esquema()` y apagaba
-- funciones en todos los teléfonos, sin un solo error a la vista.
do $guarda$
declare v int;
begin
  if to_regprocedure('public.version_del_esquema()') is null then return; end if;
  execute 'select public.version_del_esquema()' into v;
  if v > 110 then
    raise exception 'Esta es la migración 110 y la base ya está en la %: no se vuelve a correr.', v;
  end if;
end $guarda$;

-- MIGRACIÓN 110 (13/12): el aviso del logro (galería 40, la B). Al ganar una medalla baja un aviso; «Guarda este
-- momento» saca una foto que queda en el álbum con la medalla y el día. Solo suma: la app de antes no ve nada distinto.

-- Las que ya estaban se dan por avisadas: si no, el primer día llegaban todas juntas.
alter table public.logros add column if not exists avisada boolean not null default false;
update public.logros set avisada = true where not avisada;

-- La medalla de la foto, y solo una tuya.
alter table public.photos add column if not exists logro text;
alter table public.photos drop constraint if exists photos_logro_tuyo;
alter table public.photos add constraint photos_logro_tuyo foreign key (user_id, logro) references public.logros (user_id, id);

create or replace function public.logros_avisados(p_ids text[])
returns void language sql security definer set search_path = public as $$
  update logros set avisada = true where user_id = auth.uid() and id = any(p_ids) and not avisada;
$$;
revoke execute on function public.logros_avisados(text[]) from public, anon;
grant execute on function public.logros_avisados(text[]) to authenticated;

create or replace function public.version_del_esquema()
returns int language sql immutable as $$ select 110; $$;

revoke execute on function public.version_del_esquema() from public;
grant execute on function public.version_del_esquema() to anon, authenticated;
