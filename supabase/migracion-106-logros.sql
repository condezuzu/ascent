-- NO SE VUELVE A CORRER SOBRE UNA BASE MÁS NUEVA (regla del 12/10/2026). Pegar esta
-- migración encima de una posterior bajaba `version_del_esquema()` y apagaba
-- funciones en todos los teléfonos, sin un solo error a la vista.
do $guarda$
declare v int;
begin
  if to_regprocedure('public.version_del_esquema()') is null then return; end if;
  execute 'select public.version_del_esquema()' into v;
  if v > 106 then
    raise exception 'Esta es la migración 106 y la base ya está en la %: no se vuelve a correr.', v;
  end if;
end $guarda$;

-- MIGRACIÓN 106 — LAS MEDALLAS, PRIMERA TANDA (3/12, galería 29)
--
-- En el código se llaman «logros»: `medallas` ya son las cinco por marca, que siguen. Decidido por el dueño el 3/12:
-- LA BASE decide si ganaste una (no el teléfono), y una ganada no se pierde nunca. `mis_logros` calcula con tus datos,
-- guarda las que alcanzaste y devuelve cuánto te falta en las demás; el teléfono pone los nombres y los dibujos.
-- Tus tres elegidas (`logros_puestos`) las ven tus amigos. Las especiales (Fundador, Tripulación) las asigna el dueño
-- en `logros_especiales`; Beta tester son las cuentas creadas antes del 3/11/2026.

create table if not exists public.logros (
  user_id uuid not null references public.profiles(id) on delete cascade,
  id text not null,
  ganada date not null,
  primary key (user_id, id),
  constraint logros_id_valido check (id ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(id) <= 40)
);
alter table public.logros enable row level security;
drop policy if exists "logros: leer" on public.logros;
create policy "logros: leer" on public.logros for select
  using (auth.uid() = user_id or public.son_amigos(auth.uid(), user_id));
grant select on public.logros to authenticated;

create table if not exists public.logros_puestos (
  user_id uuid not null,
  lugar smallint not null check (lugar between 1 and 3),
  id text not null,
  primary key (user_id, lugar),
  unique (user_id, id),
  -- Solo una que ganaste.
  foreign key (user_id, id) references public.logros (user_id, id) on delete cascade
);
alter table public.logros_puestos enable row level security;
drop policy if exists "logros puestos: leer" on public.logros_puestos;
create policy "logros puestos: leer" on public.logros_puestos for select
  using (auth.uid() = user_id or public.son_amigos(auth.uid(), user_id));
grant select on public.logros_puestos to authenticated;

-- Sin políticas ni permisos: nadie la lee ni la escribe desde la app.
create table if not exists public.logros_especiales (
  user_id uuid not null references public.profiles(id) on delete cascade,
  id text not null check (id in ('fundador', 'tripulacion')),
  primary key (user_id, id)
);
alter table public.logros_especiales enable row level security;

-- Un número de un json como lo lee `Number()` en `leerBloques`: número, o texto con un número; si no, null.
create or replace function public.numero_json(j jsonb)
returns numeric language sql immutable set search_path = public as $$
  select case jsonb_typeof(j)
    when 'number' then (j #>> '{}')::numeric
    when 'string' then case when (j #>> '{}') ~ '^\s*-?[0-9]+(\.[0-9]+)?\s*$' then trim(j #>> '{}')::numeric end
  end;
$$;

-- Los bloques de una sesión como los lee `leerBloques` y los suma `kilosDelBloque` (nucleo/volumen.ts y carga.ts):
-- con ejercicio y series > 0; un peso por serie (lo de más se ignora); «par» y «una» por dos, «corporal» no suma.
-- `cardio`: el bloque se mide en minutos y sus series no cuentan. Lo comprueba la sección 353 de test:db.
create or replace function public.bloques_leidos(p_bloques jsonb)
returns table (ejercicio text, series int, kilos numeric, cardio boolean)
language sql immutable set search_path = public as $$
  select b->>'ejercicio',
         floor(numero_json(b->'series'))::int,
         case when b->>'carga' = 'corporal' then 0 else round(coalesce((
           select sum(round(numero_json(p.v) * (case when b->>'carga' in ('par', 'una') then 2 else 1 end) * 100) / 100)
             from jsonb_array_elements(case when jsonb_typeof(b->'pesos') = 'array' then b->'pesos' else '[]'::jsonb end) with ordinality p(v, i)
            where p.i <= floor(numero_json(b->'series')) and numero_json(p.v) > 0
         ), 0) * 100) / 100 end,
         coalesce(jsonb_typeof(b->'minutos') = 'number' and (b->>'minutos')::numeric > 0, false)
    from jsonb_array_elements(case when jsonb_typeof(p_bloques) = 'array' then p_bloques else '[]'::jsonb end) b
   where jsonb_typeof(b) = 'object'
     and jsonb_typeof(b->'ejercicio') = 'string'
     and numero_json(b->'series') > 0;
$$;

-- Las medallas de un año, para quien la llama: el período y los números son los del resumen (`resumenDelAnio`):
-- de Navidad a Navidad, desde el alta la primera vez; el % es `round(cumplidos / tocaban × 100)` y gana «más del»;
-- los meses son los del año calendario. `basta`: los 10 días entrenados que pide el resumen. Las de amigos, con más
-- de 3 amigos como el podio y entre los que llegaron a esos 10 días (la fuerza, entre los que tienen DOTS).
-- «En alza» y «Siempre pierna» todavía no: van en otra migración y se ganan igual con fecha del 25/12.
create or replace function public.logros_del_anio(p_anio int)
returns table (id text, valor numeric, meta numeric, basta boolean)
language plpgsql stable security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  desde date;
  hasta date;
  dias int;
  tocaban int;
  cumplidos int;
  porciento numeric;
  kilos numeric;
  racha int;
  marcas int;
  meses int;
  amigos int;
  fuerte boolean := false;
  constante boolean := false;
  cuidadoso boolean := false;
  pre text := p_anio::text || '-';
begin
  select greatest((p.creado at time zone coalesce(p.zona, 'America/Montevideo'))::date, make_date(p_anio - 1, 12, 25)),
         least(make_date(p_anio, 12, 24), hoy_de(uid))
    into desde, hasta
    from profiles p where p.id = uid;
  if desde is null or desde > hasta then return; end if;
  select count(*) into dias from logs l where l.user_id = uid and not l.es_descanso and l.fecha between desde and hasta;
  select count(*) into tocaban from dias_que_tocaban(uid, desde, hasta);
  select count(*) into cumplidos
    from dias_que_tocaban(uid, desde, hasta) t(f) join logs l on l.user_id = uid and l.fecha = t.f and not l.es_descanso;
  porciento := case when tocaban > 0 then round(cumplidos * 100.0 / tocaban) end;
  select coalesce(sum(b.kilos), 0) into kilos
    from sesiones s join logs l on l.id = s.log_id cross join lateral bloques_leidos(s.bloques) b
   where s.user_id = uid and l.fecha between desde and hasta;
  select coalesce(max(l.racha_del_dia), 0) into racha from logs l where l.user_id = uid and l.fecha between desde and hasta;
  select count(*) into marcas from prs m where m.user_id = uid and m.fecha between desde and hasta;
  select count(distinct extract(month from l.fecha)) into meses
    from logs l where l.user_id = uid and not l.es_descanso and l.fecha between desde and hasta and extract(year from l.fecha) = p_anio;
  select count(*) into amigos from friendships f where f.estado = 'aceptada' and uid in (f.solicitante, f.destinatario);
  if amigos > 3 then
    with gente as (
      select a.id as quien, a.dias, a.tocaban, a.cumplidos from anio_de_amigos(p_anio) a
    ),
    fuerza as (
      select g.quien, dots_de(g.quien) as d from gente g where coalesce(total_dots(g.quien), 0) > 0 and dots_de(g.quien) is not null
    ),
    constancia as (
      select g.quien, round(g.cumplidos * 100.0 / g.tocaban) as c from gente g where g.dias >= 10 and g.tocaban > 0
    ),
    vidas as (
      select g.quien, (select count(*) from vidas_usadas v join profiles p on p.id = v.user_id
                        where v.user_id = g.quien and not v.devuelta
                          and v.fecha between greatest((p.creado at time zone coalesce(p.zona, 'America/Montevideo'))::date, make_date(p_anio - 1, 12, 25))
                                          and least(make_date(p_anio, 12, 24), hoy_de(g.quien))) as n
        from gente g where g.dias >= 10
    )
    select (select count(*) from fuerza) >= 3 and exists (select 1 from fuerza where quien = uid)
             and (select d from fuerza where quien = uid) >= (select max(d) from fuerza),
           (select count(*) from constancia) >= 3 and exists (select 1 from constancia where quien = uid)
             and (select c from constancia where quien = uid) >= (select max(c) from constancia),
           (select count(*) from vidas) >= 3 and exists (select 1 from vidas where quien = uid)
             and (select n from vidas where quien = uid) <= (select min(n) from vidas)
      into fuerte, constante, cuidadoso;
  end if;
  return query
    select x.id, x.valor, x.meta, dias >= 10
      from (values
        (pre || 'asistencia-50', porciento, case when porciento is not null then 51::numeric end),
        (pre || 'asistencia-80', porciento, case when porciento is not null then 81::numeric end),
        (pre || 'asistencia-90', porciento, case when porciento is not null then 91::numeric end),
        (pre || 'toneladas-100', round(kilos / 1000, 1), 100::numeric),
        (pre || 'toneladas-400', round(kilos / 1000, 1), 400::numeric),
        (pre || 'racha-60', racha::numeric, 60::numeric),
        (pre || 'racha-100', racha::numeric, 100::numeric),
        (pre || 'marcas-10', marcas::numeric, 10::numeric),
        (pre || 'marcas-25', marcas::numeric, 25::numeric),
        (pre || 'doce-meses', meses::numeric, 12::numeric),
        -- Solo 2026: el primer año de Ascent.
        (pre || 'primer-anio', 1::numeric, case when p_anio = 2026 then 1::numeric end),
        (pre || 'amigos-fuerza', case when fuerte then 1 else 0 end::numeric, case when amigos > 3 then 1::numeric end),
        (pre || 'amigos-constancia', case when constante then 1 else 0 end::numeric, case when amigos > 3 then 1::numeric end),
        (pre || 'amigos-vidas', case when cuidadoso then 1 else 0 end::numeric, case when amigos > 3 then 1::numeric end)
      ) x(id, valor, meta);
end;
$$;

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
  delete from logros_puestos where user_id = uid and (lugar = p_lugar or id = p_id);
  if p_id is not null then
    insert into logros_puestos (user_id, lugar, id) values (uid, p_lugar, p_id);
  end if;
end;
$$;

revoke execute on function public.numero_json(jsonb), public.bloques_leidos(jsonb), public.logros_del_anio(int) from public, anon, authenticated;
revoke execute on function public.mis_logros(), public.poner_logro(int, text) from public, anon;
grant execute on function public.mis_logros(), public.poner_logro(int, text) to authenticated;

create or replace function public.version_del_esquema()
returns int language sql immutable as $$ select 106; $$;
