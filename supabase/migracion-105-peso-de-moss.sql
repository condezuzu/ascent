-- NO SE VUELVE A CORRER SOBRE UNA BASE MÁS NUEVA (regla del 12/10/2026). Pegar esta
-- migración encima de una posterior bajaba `version_del_esquema()` y apagaba
-- funciones en todos los teléfonos, sin un solo error a la vista.
do $guarda$
declare v int;
begin
  if to_regprocedure('public.version_del_esquema()') is null then return; end if;
  execute 'select public.version_del_esquema()' into v;
  if v > 105 then
    raise exception 'Esta es la migración 105 y la base ya está en la %: no se vuelve a correr.', v;
  end if;
end $guarda$;

-- MIGRACIÓN 105 — EL PESO DE MOSS, TAMBIÉN EN EL DOTS (2/12)
--
-- Pedido del dueño por la sesión de Moss: el peso que anota en Moss aparece en Ascent. Stats › Peso lo lee de
-- `moss.pesos_compartidos` (la de Moss, «Peso único»); el DOTS se calcula acá, así que `peso_actual` también mira el
-- de Moss de la cuenta vinculada. Vale el de fecha más nueva de las dos; el mismo día, el de Ascent (como en
-- `pesos_compartidos` con app 'ascent'). Un solo DOTS en todos lados: Fuerza, el ranking y las medallas de amigos
-- (decidido por el dueño el 2/12). El peso sigue sin devolverse a nadie: `peso_actual` no se otorga.
--
-- En plpgsql y no en sql: sin el esquema de Moss (una base nueva, la de las pruebas) una función sql que lo nombra no
-- se puede ni crear, y esta tiene que andar igual con la de Ascent sola.
create or replace function public.peso_actual(p_user uuid)
returns numeric language plpgsql stable security definer set search_path = public as $$
declare
  peso numeric;
  dia date;
  de_moss numeric;
  dia_moss date;
begin
  select w.valor, w.fecha into peso, dia from weights w where w.user_id = p_user order by w.fecha desc limit 1;
  if to_regclass('moss.pesos') is not null and to_regclass('moss.vinculo') is not null then
    select p.kg, p.fecha into de_moss, dia_moss
      from moss.pesos p join moss.vinculo v on v.moss = p.usuario
     where v.ascent = p_user
     order by p.fecha desc limit 1;
    if dia_moss is not null and (dia is null or dia_moss > dia) then
      return de_moss;
    end if;
  end if;
  return peso;
end;
$$;

revoke execute on function public.peso_actual(uuid) from public, anon, authenticated;

create or replace function public.version_del_esquema()
returns int language sql immutable as $$ select 105; $$;
