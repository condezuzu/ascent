-- NO SE VUELVE A CORRER SOBRE UNA BASE MÁS NUEVA (regla del 12/10/2026). Pegar esta
-- migración encima de una posterior bajaba `version_del_esquema()` y apagaba
-- funciones en todos los teléfonos, sin un solo error a la vista.
do $guarda$
declare v int;
begin
  if to_regprocedure('public.version_del_esquema()') is null then return; end if;
  execute 'select public.version_del_esquema()' into v;
  if v > 108 then
    raise exception 'Esta es la migración 108 y la base ya está en la %: no se vuelve a correr.', v;
  end if;
end $guarda$;

-- MIGRACIÓN 108 (6/12): las medallas de marca pasan al muro, y las tres elegidas van al lado del nombre en el ranking.
-- Pedido del dueño: «las que elijas aparezcan al lado de tu nombre para que la vean tus amigos en el ranking, y las de
-- sos del x % … cambialo por medallas default que puedes sacar o no». Lo prueba la sección 354 de test:db.

-- Las de marca por zona («Más que el X %», 108): el percentil lo escribe el teléfono en `medallas` (es el único que
-- tiene tu peso y tu sexo) y acá se vuelve medalla con los cortes de nucleo/medallas.ts. Tus tres lugares, mientras no
-- toques ninguno, son tus mejores de fuerza (`logros_elegidos` dice quién ya eligió).
create table if not exists public.logros_elegidos (
  user_id uuid primary key references public.profiles(id) on delete cascade
);
alter table public.logros_elegidos enable row level security;

create or replace function public.fuerza_de(p_uid uuid)
returns table (id text, valor numeric, meta numeric) language sql stable security definer set search_path = public as $$
  with pct as (
    select z.zona, z.orden, m.percentil::numeric as p
      from (values ('pecho', 'press_banca', 1), ('espalda', 'peso_muerto', 2), ('piernas', 'sentadilla', 3),
                   ('hombros', 'press_militar', 4), ('brazos', 'curl_barra', 5)) z(zona, ejercicio, orden)
      left join medallas m on m.user_id = p_uid and m.ejercicio = z.ejercicio
  )
  -- Sin fila no se sabe (el teléfono guarda desde el 50): no se gana ni se dice cuánto falta.
  select 'fuerza-' || pct.zona || '-' || c.material, coalesce(pct.p, 0), case when pct.p is not null then c.corte end
    from pct cross join (values ('luna', 50::numeric), ('planeta', 80), ('estrella', 95)) c(material, corte)
  union all
  -- La galaxia: pecho, espalda y piernas en estrella a la vez, y se ganan las tres juntas.
  select 'fuerza-' || pct.zona || '-galaxia', (select count(*) from pct x where x.orden <= 3 and x.p >= 95), 3
    from pct where pct.orden <= 3
$$;

-- Gana las de fuerza que alcanzaste y, si no elegiste tus lugares, pone las mejores: una por zona, la de más valor
-- primero y, empatadas, pecho, espalda, piernas, hombros, brazos.
create or replace function public.fuerza_al_dia(p_uid uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  -- Una cuenta a medio crear: sin esto el insert falla y se lleva puesto el guardado del percentil.
  if not exists (select 1 from profiles where id = p_uid) then return; end if;
  insert into logros (user_id, id, ganada)
  select p_uid, f.id, hoy_de(p_uid) from fuerza_de(p_uid) f where f.meta is not null and f.valor >= f.meta
  on conflict do nothing;
  if exists (select 1 from logros_elegidos where user_id = p_uid) then return; end if;
  delete from logros_puestos where user_id = p_uid;
  insert into logros_puestos (user_id, lugar, id)
  select p_uid, row_number() over (order by m.valor desc, m.zona), m.id
    from (select distinct on (2) l.id,
                 array_position(array['pecho', 'espalda', 'piernas', 'hombros', 'brazos'], split_part(l.id, '-', 2)) as zona,
                 array_position(array['luna', 'planeta', 'estrella', 'galaxia'], split_part(l.id, '-', 3)) as valor
            from logros l
           where l.user_id = p_uid and l.id ~ '^fuerza-[a-z]+-(luna|planeta|estrella|galaxia)$'
           order by 2, 3 desc) m
   order by m.valor desc, m.zona
   limit 3;
end;
$$;

create or replace function public.medallas_a_logros()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform fuerza_al_dia(new.user_id);
  return null;
end;
$$;

drop trigger if exists medallas_a_logros on public.medallas;
create trigger medallas_a_logros after insert or update on public.medallas
  for each row execute function public.medallas_a_logros();

-- Quien ya puso alguna, ya eligió: sus lugares no se tocan.
insert into public.logros_elegidos (user_id) select distinct user_id from public.logros_puestos on conflict do nothing;

-- Tus medallas: calcula con tus datos, guarda las que alcanzaste (no se borran) y devuelve
-- { ganadas: {id: fecha}, progreso: {id: [valor, meta]}, puestas: [id del 1, del 2, del 3] }.
-- Los rangos salen de `rango_de_racha`: el umbral de cada uno es el día en que arranca.
create or replace function public.mis_logros()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  hoy date;
  alta date;
  mejor int;
  dias int;
  marcas int;
  terminadas int;
  segundos numeric;
  series_hechas int;
  kilos numeric;
  ejercicios int;
  mismo int;
  amigos int;
  moss boolean := false;
  banca numeric;
  sentadilla numeric;
  muerto numeric;
  peso numeric;
  progreso jsonb;
  anio int;
begin
  if uid is null then return null; end if;
  hoy := mi_hoy();
  select (p.creado at time zone coalesce(p.zona, 'America/Montevideo'))::date, p.mejor_racha into alta, mejor
    from profiles p where p.id = uid;
  select count(*) into dias from logs where user_id = uid and not es_descanso;
  select count(*) into marcas from prs where user_id = uid;
  select count(*) filter (where estado = 'terminada'),
         coalesce(sum(extract(epoch from (fin - inicio))) filter (where estado = 'terminada' and fin is not null), 0)
    into terminadas, segundos
    from sesiones where user_id = uid;
  select coalesce(sum(b.series) filter (where not b.cardio), 0), coalesce(sum(b.kilos), 0), count(distinct b.ejercicio)
    into series_hechas, kilos, ejercicios
    from sesiones s cross join lateral bloques_leidos(s.bloques) b
   where s.user_id = uid;
  select coalesce(max(n), 0) into mismo
    from (select b.ejercicio, count(distinct s.id) n
            from sesiones s cross join lateral bloques_leidos(s.bloques) b
           where s.user_id = uid group by b.ejercicio) x;
  select count(*) into amigos from friendships where estado = 'aceptada' and uid in (solicitante, destinatario);
  if to_regclass('moss.vinculo') is not null then
    execute 'select exists (select 1 from moss.vinculo v where v.ascent = $1)' into moss using uid;
  end if;
  select max(m.kg) filter (where m.ejercicio = 'press_banca'),
         max(m.kg) filter (where m.ejercicio = 'sentadilla'),
         max(m.kg) filter (where m.ejercicio = 'peso_muerto')
    into banca, sentadilla, muerto
    from mejores_marcas(uid) m;
  peso := peso_actual(uid);

  with reglas(id, valor, meta) as (
    values
      ('dias-1', dias::numeric, 1::numeric), ('dias-50', dias, 50), ('dias-100', dias, 100), ('dias-250', dias, 250),
      ('dias-500', dias, 500), ('dias-1000', dias, 1000),
      ('racha-7', mejor, 7), ('racha-30', mejor, 30), ('racha-60', mejor, 60), ('racha-100', mejor, 100),
      ('racha-180', mejor, 180), ('racha-365', mejor, 365),
      ('rango-2', mejor, 6), ('rango-3', mejor, 16), ('rango-4', mejor, 31), ('rango-5', mejor, 51),
      ('rango-6', mejor, 76), ('rango-7', mejor, 106),
      ('marcas-1', marcas, 1), ('marcas-25', marcas, 25), ('marcas-100', marcas, 100),
      ('banca-60', coalesce(banca, 0), 60), ('banca-80', coalesce(banca, 0), 80), ('banca-100', coalesce(banca, 0), 100),
      ('banca-120', coalesce(banca, 0), 120),
      ('sentadilla-80', coalesce(sentadilla, 0), 80), ('sentadilla-100', coalesce(sentadilla, 0), 100),
      ('sentadilla-140', coalesce(sentadilla, 0), 140), ('sentadilla-180', coalesce(sentadilla, 0), 180),
      ('muerto-100', coalesce(muerto, 0), 100), ('muerto-140', coalesce(muerto, 0), 140),
      ('muerto-180', coalesce(muerto, 0), 180), ('muerto-220', coalesce(muerto, 0), 220),
      ('total-300', coalesce(banca + sentadilla + muerto, 0), 300), ('total-400', coalesce(banca + sentadilla + muerto, 0), 400),
      ('total-500', coalesce(banca + sentadilla + muerto, 0), 500),
      -- Sin peso no hay con qué comparar: no se gana y no se muestra cuánto falta.
      ('banca-tu-peso', coalesce(banca, 0), peso), ('sentadilla-1-5', coalesce(sentadilla, 0), round(peso * 1.5, 1)),
      ('muerto-doble', coalesce(muerto, 0), peso * 2),
      ('toneladas-100', round(kilos / 1000, 1), 100), ('toneladas-500', round(kilos / 1000, 1), 500),
      ('toneladas-1000', round(kilos / 1000, 1), 1000),
      ('series-1000', series_hechas, 1000), ('series-10000', series_hechas, 10000),
      ('horas-100', floor(segundos / 3600), 100), ('horas-500', floor(segundos / 3600), 500),
      ('sesiones-100', terminadas, 100), ('sesiones-500', terminadas, 500),
      ('ejercicios-30', ejercicios, 30), ('mismo-ejercicio-100', mismo, 100),
      ('amigo-1', amigos, 1), ('moss', case when moss then 1 else 0 end, 1),
      ('beta-tester', case when alta < date '2026-11-03' then 1 else 0 end, 1)
    union all select f.id, f.valor, f.meta from fuerza_de(uid) f
  ),
  -- Un insert dentro de un with corre siempre, lo lea o no la consulta de afuera.
  nuevas as (
    insert into logros (user_id, id, ganada)
    select uid, r.id, hoy from reglas r where r.meta is not null and r.valor >= r.meta
    union
    select uid, e.id, hoy from logros_especiales e where e.user_id = uid
    on conflict do nothing
  )
  select coalesce(jsonb_object_agg(r.id, jsonb_build_array(r.valor, r.meta)), '{}'::jsonb) into progreso
    from reglas r where r.meta is not null;

  -- Las del año: un año cerrado (desde su 25/12) se gana con lo que dio, con esa fecha; el de ahora dice cuánto falta.
  for anio in
    (case when alta < make_date(extract(year from alta)::int, 12, 25) then extract(year from alta)::int else extract(year from alta)::int + 1 end)
    ..
    (case when hoy < make_date(extract(year from hoy)::int, 12, 25) then extract(year from hoy)::int else extract(year from hoy)::int + 1 end)
  loop
    if hoy >= make_date(anio, 12, 25) then
      insert into logros (user_id, id, ganada)
      select uid, x.id, make_date(anio, 12, 25) from logros_del_anio(anio) x where x.basta and x.meta is not null and x.valor >= x.meta
      on conflict do nothing;
    else
      progreso := progreso || coalesce((select jsonb_object_agg(x.id, jsonb_build_array(x.valor, x.meta))
                                          from logros_del_anio(anio) x where x.meta is not null), '{}'::jsonb);
    end if;
  end loop;

  return jsonb_build_object(
    'ganadas', (select coalesce(jsonb_object_agg(l.id, l.ganada), '{}'::jsonb) from logros l where l.user_id = uid),
    'progreso', progreso,
    'puestas', (select jsonb_build_array(
      (select x.id from logros_puestos x where x.user_id = uid and x.lugar = 1),
      (select x.id from logros_puestos x where x.user_id = uid and x.lugar = 2),
      (select x.id from logros_puestos x where x.user_id = uid and x.lugar = 3)))
  );
end;
$$;

-- Pone una medalla tuya en el lugar 1, 2 o 3 (sale de donde estaba); con `p_id` null, deja el lugar vacío.
create or replace function public.poner_logro(p_lugar int, p_id text)
returns void language plpgsql security definer set search_path = public as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'sin sesión' using errcode = '28000'; end if;
  if p_lugar not between 1 and 3 then raise exception 'lugar inválido' using errcode = '22023'; end if;
  if p_id is not null and not exists (select 1 from logros where user_id = uid and id = p_id) then
    raise exception 'esa medalla no es tuya' using errcode = '42501';
  end if;
  -- Desde que tocas un lugar, los tres son tuyos: ya no se llenan solos con las de fuerza.
  insert into logros_elegidos (user_id) values (uid) on conflict do nothing;
  delete from logros_puestos where user_id = uid and (lugar = p_lugar or id = p_id);
  if p_id is not null then
    insert into logros_puestos (user_id, lugar, id) values (uid, p_lugar, p_id);
  end if;
end;
$$;

-- Los que ya tienen percentiles guardados: sus medallas de fuerza y sus tres lugares, ya.
do $$
declare u uuid;
begin
  for u in select distinct user_id from public.medallas loop
    perform public.fuerza_al_dia(u);
  end loop;
end $$;

revoke execute on function public.fuerza_de(uuid), public.fuerza_al_dia(uuid), public.medallas_a_logros() from public, anon, authenticated;

create or replace function public.version_del_esquema()
returns int language sql immutable as $$ select 108; $$;

revoke execute on function public.version_del_esquema() from public;
