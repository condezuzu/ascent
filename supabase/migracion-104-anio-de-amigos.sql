-- NO SE VUELVE A CORRER SOBRE UNA BASE MÁS NUEVA (regla del 12/10/2026). Pegar esta
-- migración encima de una posterior bajaba `version_del_esquema()` y apagaba
-- funciones en todos los teléfonos, sin un solo error a la vista.
do $guarda$
declare v int;
begin
  if to_regprocedure('public.version_del_esquema()') is null then return; end if;
  execute 'select public.version_del_esquema()' into v;
  if v > 104 then
    raise exception 'Esta es la migración 104 y la base ya está en la %: no se vuelve a correr.', v;
  end if;
end $guarda$;

-- MIGRACIÓN 104 — EL AÑO DE TUS AMIGOS, PARA EL RESUMEN (28/11)
--
-- La lámina «Entre tú y tus amigos» del resumen del año (galería 28) pone abajo de cada uno los días que fue y su
-- constancia. Los registros de los demás no se leen (`logs: dueño`), así que esto da los tres números del año de
-- cada uno —tú incluido, para que el teléfono compruebe que la cuenta es la suya— y nada más. Solo el año entero, o
-- hasta hoy mientras no llegue el 25/12: no se puede pedir un día suelto y deducir cuándo fue alguien.
--
-- Lo que tocaba, con la misma regla que `diasQueTocaban` (nucleo/faltados.ts): la rutina vigente ese día dice qué
-- días entrena; sin rutina, los días de descanso de Ajustes. La fuerza no está acá: ya la da `ranking_fuerza`.
--
-- No toca datos. Hasta pegarla, la lámina de amigos no sale (pide la versión 104).

do $$
begin
  if public.version_del_esquema() < 103 then
    raise exception 'La migración 104 va después de la 103 (la base está en %).', public.version_del_esquema();
  end if;
end $$;

create or replace function public.dias_que_tocaban(p_user uuid, p_desde date, p_hasta date)
returns setof date language sql stable security definer set search_path = public as $$
  select g.f::date
    from generate_series(p_desde, p_hasta, interval '1 day') as g(f)
   where extract(dow from g.f)::int = any(coalesce(
           (select s.entrena from rutina_semanas s where s.user_id = p_user and s.desde <= g.f::date order by s.desde desc limit 1),
           array(select d from generate_series(0, 6) d where d <> all(descansos_vigentes(p_user, g.f::date)))));
$$;
revoke execute on function public.dias_que_tocaban(uuid, date, date) from public, anon, authenticated;

-- El primero desde el alta en Ascent (el perfil; la cuenta puede ser de Moss y más vieja), después de Navidad a Navidad.
create or replace function public.anio_de_amigos(p_anio int)
returns table (id uuid, dias int, tocaban int, cumplidos int)
language sql stable security definer set search_path = public as $$
  with gente as (
    select auth.uid() as quien
    union
    select case when f.solicitante = auth.uid() then f.destinatario else f.solicitante end
      from friendships f
     where f.estado = 'aceptada'
       and (f.solicitante = auth.uid() or f.destinatario = auth.uid())
  ),
  periodo as (
    select g.quien,
           greatest((p.creado at time zone coalesce(p.zona, 'America/Montevideo'))::date, make_date(p_anio - 1, 12, 25)) as desde,
           least(make_date(p_anio, 12, 24), hoy_de(g.quien)) as hasta
      from gente g
      join profiles p on p.id = g.quien
     where auth.uid() is not null
  )
  select pe.quien,
         (select count(*)::int from logs l where l.user_id = pe.quien and not l.es_descanso and l.fecha between pe.desde and pe.hasta),
         (select count(*)::int from dias_que_tocaban(pe.quien, pe.desde, pe.hasta)),
         (select count(*)::int from dias_que_tocaban(pe.quien, pe.desde, pe.hasta) t(f)
            join logs l on l.user_id = pe.quien and l.fecha = t.f and not l.es_descanso)
    from periodo pe;
$$;
revoke execute on function public.anio_de_amigos(int) from public, anon;
grant execute on function public.anio_de_amigos(int) to authenticated;

create or replace function public.version_del_esquema()
returns int language sql immutable as $$ select 104; $$;
