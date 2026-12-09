-- NO SE VUELVE A CORRER SOBRE UNA BASE MÁS NUEVA (regla del 12/10/2026). Pegar esta
-- migración encima de una posterior bajaba `version_del_esquema()` y apagaba
-- funciones en todos los teléfonos, sin un solo error a la vista.
do $guarda$
declare v int;
begin
  if to_regprocedure('public.version_del_esquema()') is null then return; end if;
  execute 'select public.version_del_esquema()' into v;
  if v > 109 then
    raise exception 'Esta es la migración 109 y la base ya está en la %: no se vuelve a correr.', v;
  end if;
end $guarda$;

-- MIGRACIÓN 109 (8/12): el catálogo por músculo. Pedido del dueño: tren superior en pecho, espalda, hombros, bíceps y
-- tríceps, sin «brazos»; tren inferior en cuádriceps, isquiotibiales, glúteos, abductores / aductores y gemelos; core y
-- cardio aparte; 20 o más ejercicios en cada una. Ningún id cambia: los de brazos y piernas pasan a su categoría, y se
-- suman 151. Los músculos de cada uno están en nucleo/catalogoMuscular.json, que Moss copia.
-- ORDEN INVERTIDO: primero la app que entiende los dos juegos de grupos (y Moss), después esto.

-- De brazos y piernas a la categoría fina, por el nombre: para los propios que ya estaban y para los que cree un
-- teléfono sin la actualización, que todavía ofrece brazos y piernas. Sin pista en el nombre, bíceps y cuádriceps.
create or replace function public.grupo_fino(p_nombre text, p_grupo text)
returns text language sql immutable set search_path = public as $$
  select case
    when p_grupo = 'brazos' then
      case when p_nombre ~* '(tr[ií]ceps|franc[eé]s|fondo|copa|patada|extensi[oó]n|press cerrado|rompecr[aá]neos)' then 'triceps' else 'biceps' end
    when p_grupo = 'piernas' then
      case
        when p_nombre ~* '(gemel|pantorrill|tal[oó]n|s[oó]leo)' then 'gemelos'
        when p_nombre ~* '(aductor|abductor)' then 'aductores'
        when p_nombre ~* '(gl[uú]te|hip|puente|patada)' then 'gluteos'
        when p_nombre ~* '(femoral|isquio|rumano|r[ií]gid|stiff|buenos d[ií]as|n[oó]rdic)' then 'isquiotibiales'
        else 'cuadriceps'
      end
    else p_grupo
  end
$$;
revoke execute on function public.grupo_fino(text, text) from public, anon, authenticated;

update public.ejercicios set grupo = 'biceps' where creado_por is null and id in (
  'curl_barra', 'curl_mancuernas', 'martillo', 'curl_predicador', 'curl_inclinado', 'curl_concentrado', 'curl_polea', 'curl_barra_z', 'curl_muneca'
);
update public.ejercicios set grupo = 'triceps' where creado_por is null and id in (
  'press_frances', 'triceps_polea', 'press_cerrado', 'triceps_mancuerna', 'triceps_sobre_cabeza', 'patada_triceps', 'fondos_banco', 'triceps_maquina'
);
update public.ejercicios set grupo = 'cuadriceps' where creado_por is null and id in (
  'sentadilla', 'sentadilla_frontal', 'prensa', 'zancadas', 'extension_cuadriceps', 'sentadilla_bulgara', 'sentadilla_goblet', 'sentadilla_hack', 'sentadilla_smith', 'prensa_una_pierna', 'zancadas_caminando', 'zancada_inversa', 'subida_cajon'
);
update public.ejercicios set grupo = 'isquiotibiales' where creado_por is null and id in (
  'peso_muerto_rumano', 'curl_femoral', 'peso_muerto_rigidas', 'peso_muerto_una_pierna', 'buenos_dias', 'curl_femoral_pie'
);
update public.ejercicios set grupo = 'gluteos' where creado_por is null and id in (
  'hip_thrust', 'puente_gluteo', 'patada_gluteo', 'peso_muerto_sumo'
);
update public.ejercicios set grupo = 'aductores' where creado_por is null and id in (
  'aductores', 'abductores'
);
update public.ejercicios set grupo = 'gemelos' where creado_por is null and id in (
  'gemelos', 'gemelos_sentado', 'gemelos_prensa'
);

update public.ejercicios set grupo = public.grupo_fino(nombre, grupo)
 where creado_por is not null and grupo in ('brazos', 'piernas');

insert into public.ejercicios (id, nombre, grupo, cuenta_dots, admite_peso, orden, carga, carga_ambigua, mide) values
  ('press_declinado_mancuernas', 'Press declinado con mancuernas', 'pecho', false, true, 261, 'par', false, 'series'),
  ('aperturas_inclinadas', 'Aperturas inclinadas', 'pecho', false, true, 262, 'par', false, 'series'),
  ('press_inclinado_maquina', 'Press inclinado en máquina', 'pecho', false, true, 263, 'total', false, 'series'),
  ('cruce_polea_media', 'Cruces en polea media', 'pecho', false, true, 264, 'par', false, 'series'),
  ('press_suelo', 'Press en el suelo', 'pecho', false, true, 265, 'total', true, 'series'),
  ('flexiones_pies_elevados', 'Flexiones con pies elevados', 'pecho', false, true, 266, 'lastre', false, 'series'),
  ('press_pecho_polea', 'Press de pecho en polea', 'pecho', false, true, 267, 'par', false, 'series'),
  ('remo_pecho_apoyado', 'Remo con pecho apoyado', 'espalda', false, true, 371, 'par', false, 'series'),
  ('jalon_supino', 'Jalón con agarre supino', 'espalda', false, true, 372, 'total', false, 'series'),
  ('remo_barra_supino', 'Remo con barra agarre supino', 'espalda', false, true, 373, 'total', false, 'series'),
  ('dominadas_neutras', 'Dominadas con agarre neutro', 'espalda', false, true, 374, 'lastre', false, 'series'),
  ('remo_meadows', 'Remo Meadows', 'espalda', false, true, 375, 'total', false, 'series'),
  ('press_militar_sentado', 'Press militar sentado', 'hombros', false, true, 461, 'total', false, 'series'),
  ('press_militar_smith', 'Press militar en Smith', 'hombros', false, true, 462, 'total', false, 'series'),
  ('push_press', 'Push press', 'hombros', false, true, 463, 'total', false, 'series'),
  ('pajaros_maquina', 'Pájaros en máquina', 'hombros', false, true, 464, 'total', false, 'series'),
  ('pajaros_polea', 'Pájaros en polea', 'hombros', false, true, 465, 'par', false, 'series'),
  ('elevaciones_frontales_polea', 'Elevaciones frontales en polea', 'hombros', false, true, 466, 'total', false, 'series'),
  ('elevacion_frontal_disco', 'Elevación frontal con disco', 'hombros', false, true, 467, 'total', false, 'series'),
  ('press_landmine', 'Press landmine', 'hombros', false, true, 468, 'total', false, 'series'),
  ('elevaciones_laterales_sentado', 'Elevaciones laterales sentado', 'hombros', false, true, 469, 'par', false, 'series'),
  ('elevacion_y', 'Elevación en Y', 'hombros', false, true, 470, 'par', false, 'series'),
  ('curl_predicador_mancuerna', 'Curl predicador con mancuerna', 'biceps', false, true, 561, 'una', false, 'series'),
  ('curl_maquina', 'Curl en máquina', 'biceps', false, true, 562, 'total', false, 'series'),
  ('curl_martillo_polea', 'Curl martillo en polea', 'biceps', false, true, 563, 'total', false, 'series'),
  ('curl_bayesian', 'Curl Bayesian', 'biceps', false, true, 564, 'total', false, 'series'),
  ('curl_arana', 'Curl araña', 'biceps', false, true, 565, 'par', true, 'series'),
  ('curl_drag', 'Curl drag', 'biceps', false, true, 566, 'total', false, 'series'),
  ('curl_invertido', 'Curl invertido', 'biceps', false, true, 567, 'total', true, 'series'),
  ('curl_zottman', 'Curl Zottman', 'biceps', false, true, 568, 'par', false, 'series'),
  ('curl_polea_alta', 'Curl en polea alta', 'biceps', false, true, 569, 'par', false, 'series'),
  ('martillo_cruzado', 'Curl martillo cruzado', 'biceps', false, true, 570, 'par', false, 'series'),
  ('curl_muneca_invertido', 'Curl de muñeca invertido', 'biceps', false, true, 571, 'par', true, 'series'),
  ('curl_21', 'Curl 21', 'biceps', false, true, 572, 'total', false, 'series'),
  ('triceps_cuerda', 'Tríceps en polea con cuerda', 'triceps', false, true, 581, 'total', false, 'series'),
  ('triceps_polea_invertido', 'Tríceps en polea con agarre invertido', 'triceps', false, true, 582, 'total', false, 'series'),
  ('triceps_polea_una_mano', 'Tríceps en polea a una mano', 'triceps', false, true, 583, 'total', false, 'series'),
  ('press_frances_mancuernas', 'Press francés con mancuernas', 'triceps', false, true, 584, 'par', false, 'series'),
  ('extension_barra_z', 'Extensión sobre la cabeza con barra Z', 'triceps', false, true, 585, 'total', false, 'series'),
  ('triceps_sobre_cabeza_una_mano', 'Tríceps sobre la cabeza a una mano', 'triceps', false, true, 586, 'total', false, 'series'),
  ('fondos_triceps', 'Fondos para tríceps', 'triceps', false, true, 587, 'lastre', false, 'series'),
  ('fondos_maquina', 'Fondos en máquina', 'triceps', false, true, 588, 'total', false, 'series'),
  ('flexiones_diamante', 'Flexiones diamante', 'triceps', false, true, 589, 'lastre', false, 'series'),
  ('press_jm', 'Press JM', 'triceps', false, true, 590, 'total', false, 'series'),
  ('patada_triceps_polea', 'Patada de tríceps en polea', 'triceps', false, true, 591, 'total', false, 'series'),
  ('press_tate', 'Press Tate', 'triceps', false, true, 592, 'par', false, 'series'),
  ('press_cerrado_smith', 'Press cerrado en Smith', 'triceps', false, true, 593, 'total', false, 'series'),
  ('sentadilla_pendulo', 'Sentadilla péndulo', 'cuadriceps', false, true, 701, 'total', false, 'series'),
  ('sentadilla_cinturon', 'Sentadilla con cinturón', 'cuadriceps', false, true, 702, 'total', false, 'series'),
  ('sentadilla_sissy', 'Sentadilla sissy', 'cuadriceps', false, true, 703, 'lastre', false, 'series'),
  ('extension_una_pierna', 'Extensión de cuádriceps a una pierna', 'cuadriceps', false, true, 704, 'total', false, 'series'),
  ('sentadilla_mancuernas', 'Sentadilla con mancuernas', 'cuadriceps', false, true, 705, 'par', false, 'series'),
  ('zancadas_smith', 'Zancadas en Smith', 'cuadriceps', false, true, 706, 'total', false, 'series'),
  ('prensa_horizontal', 'Prensa horizontal', 'cuadriceps', false, true, 707, 'total', false, 'series'),
  ('sentadilla_cajon', 'Sentadilla al cajón', 'cuadriceps', false, true, 708, 'total', false, 'series'),
  ('sentadilla_barra_seguridad', 'Sentadilla con barra de seguridad', 'cuadriceps', false, true, 709, 'total', false, 'series'),
  ('curl_femoral_sentado', 'Curl femoral sentado', 'isquiotibiales', false, true, 721, 'total', false, 'series'),
  ('curl_nordico', 'Curl nórdico', 'isquiotibiales', false, true, 722, 'lastre', false, 'series'),
  ('elevacion_gluteo_isquio', 'Elevación glúteo-isquio', 'isquiotibiales', false, true, 723, 'lastre', false, 'series'),
  ('rumano_mancuernas', 'Peso muerto rumano con mancuernas', 'isquiotibiales', false, true, 724, 'par', false, 'series'),
  ('rumano_smith', 'Peso muerto rumano en Smith', 'isquiotibiales', false, true, 725, 'total', false, 'series'),
  ('rumano_kettlebell', 'Peso muerto rumano con kettlebell', 'isquiotibiales', false, true, 726, 'una', false, 'series'),
  ('curl_femoral_fitball', 'Curl femoral con fitball', 'isquiotibiales', false, false, 727, 'total', false, 'series'),
  ('curl_femoral_mancuerna', 'Curl femoral con mancuerna', 'isquiotibiales', false, true, 728, 'una', false, 'series'),
  ('puente_isquios', 'Puente de isquios', 'isquiotibiales', false, true, 729, 'lastre', false, 'series'),
  ('swing_kettlebell', 'Swing con kettlebell', 'isquiotibiales', false, true, 730, 'una', false, 'series'),
  ('curl_femoral_polea', 'Curl femoral en polea', 'isquiotibiales', false, true, 731, 'total', false, 'series'),
  ('curl_femoral_una_pierna', 'Curl femoral acostado a una pierna', 'isquiotibiales', false, true, 732, 'total', false, 'series'),
  ('curl_femoral_deslizante', 'Curl femoral deslizante', 'isquiotibiales', false, false, 733, 'total', false, 'series'),
  ('hiperextension_inversa', 'Hiperextensión inversa', 'isquiotibiales', false, true, 734, 'total', false, 'series'),
  ('hip_thrust_maquina', 'Hip thrust en máquina', 'gluteos', false, true, 741, 'total', false, 'series'),
  ('hip_thrust_smith', 'Hip thrust en Smith', 'gluteos', false, true, 742, 'total', false, 'series'),
  ('hip_thrust_una_pierna', 'Hip thrust a una pierna', 'gluteos', false, true, 743, 'lastre', false, 'series'),
  ('hip_thrust_b', 'Hip thrust en B', 'gluteos', false, true, 744, 'total', false, 'series'),
  ('hip_thrust_mancuerna', 'Hip thrust con mancuerna', 'gluteos', false, true, 745, 'una', false, 'series'),
  ('puente_una_pierna', 'Puente de glúteos a una pierna', 'gluteos', false, true, 746, 'lastre', false, 'series'),
  ('puente_pies_elevados', 'Puente de glúteos con pies elevados', 'gluteos', false, true, 747, 'lastre', false, 'series'),
  ('patada_gluteo_maquina', 'Patada de glúteo en máquina', 'gluteos', false, true, 748, 'total', false, 'series'),
  ('patada_gluteo_banda', 'Patada de glúteo con banda', 'gluteos', false, false, 749, 'total', false, 'series'),
  ('patada_burro', 'Patada de burro', 'gluteos', false, true, 750, 'lastre', false, 'series'),
  ('pull_through', 'Pull-through en polea', 'gluteos', false, true, 751, 'total', false, 'series'),
  ('frog_pump', 'Frog pump', 'gluteos', false, true, 752, 'lastre', false, 'series'),
  ('hiperextension_gluteo', 'Hiperextensión para glúteo', 'gluteos', false, true, 753, 'lastre', false, 'series'),
  ('zancada_cruzada', 'Zancada cruzada', 'gluteos', false, true, 754, 'par', true, 'series'),
  ('zancada_inversa_deficit', 'Zancada inversa con déficit', 'gluteos', false, true, 755, 'par', true, 'series'),
  ('step_up_alto', 'Step up alto', 'gluteos', false, true, 756, 'par', true, 'series'),
  ('abduccion_polea', 'Abducción en polea', 'aductores', false, true, 761, 'total', false, 'series'),
  ('aduccion_polea', 'Aducción en polea', 'aductores', false, true, 762, 'total', false, 'series'),
  ('plancha_copenhague', 'Plancha Copenhague', 'aductores', false, false, 763, 'total', false, 'series'),
  ('sentadilla_sumo_mancuerna', 'Sentadilla sumo con mancuerna', 'aductores', false, true, 764, 'una', false, 'series'),
  ('sentadilla_sumo_barra', 'Sentadilla sumo con barra', 'aductores', false, true, 765, 'total', false, 'series'),
  ('sentadilla_cosaca', 'Sentadilla cosaca', 'aductores', false, true, 766, 'lastre', false, 'series'),
  ('zancada_lateral', 'Zancada lateral', 'aductores', false, true, 767, 'par', true, 'series'),
  ('caminata_lateral_banda', 'Caminata lateral con banda', 'aductores', false, false, 768, 'total', false, 'series'),
  ('monster_walk', 'Monster walk', 'aductores', false, false, 769, 'total', false, 'series'),
  ('almeja_banda', 'Almeja con banda', 'aductores', false, false, 770, 'total', false, 'series'),
  ('fire_hydrant', 'Fire hydrant', 'aductores', false, true, 771, 'lastre', false, 'series'),
  ('abduccion_acostado', 'Abducción acostado de lado', 'aductores', false, true, 772, 'lastre', false, 'series'),
  ('aduccion_acostado', 'Aducción acostado de lado', 'aductores', false, true, 773, 'lastre', false, 'series'),
  ('abductores_inclinado', 'Abductores en máquina inclinado', 'aductores', false, true, 774, 'total', false, 'series'),
  ('aduccion_pelota', 'Aducción con pelota', 'aductores', false, false, 775, 'total', false, 'series'),
  ('abduccion_banda_sentado', 'Abducción sentado con banda', 'aductores', false, false, 776, 'total', false, 'series'),
  ('abduccion_multicadera', 'Abducción en multicadera', 'aductores', false, true, 777, 'total', false, 'series'),
  ('aduccion_multicadera', 'Aducción en multicadera', 'aductores', false, true, 778, 'total', false, 'series'),
  ('gemelos_smith', 'Gemelos en Smith', 'gemelos', false, true, 781, 'total', false, 'series'),
  ('gemelos_una_pierna', 'Gemelos a una pierna', 'gemelos', false, true, 782, 'una', false, 'series'),
  ('gemelos_mancuernas', 'Gemelos con mancuernas', 'gemelos', false, true, 783, 'par', false, 'series'),
  ('gemelos_barra', 'Gemelos con barra', 'gemelos', false, true, 784, 'total', false, 'series'),
  ('gemelos_burro', 'Gemelos en burro', 'gemelos', false, true, 785, 'total', false, 'series'),
  ('gemelos_hack', 'Gemelos en máquina hack', 'gemelos', false, true, 786, 'total', false, 'series'),
  ('gemelos_maquina_pie', 'Gemelos en máquina de pie', 'gemelos', false, true, 787, 'total', false, 'series'),
  ('gemelos_escalon', 'Gemelos en escalón', 'gemelos', false, true, 788, 'lastre', false, 'series'),
  ('gemelos_sentado_mancuerna', 'Gemelos sentado con mancuerna', 'gemelos', false, true, 789, 'una', true, 'series'),
  ('gemelos_prensa_una_pierna', 'Gemelos en prensa a una pierna', 'gemelos', false, true, 790, 'total', false, 'series'),
  ('gemelos_sentado_una_pierna', 'Gemelos sentado a una pierna', 'gemelos', false, true, 791, 'total', false, 'series'),
  ('gemelos_sentado_smith', 'Gemelos sentado en Smith', 'gemelos', false, true, 792, 'total', false, 'series'),
  ('gemelos_polea', 'Gemelos en polea', 'gemelos', false, true, 793, 'total', false, 'series'),
  ('gemelos_excentrico', 'Gemelos excéntrico a una pierna', 'gemelos', false, true, 794, 'lastre', false, 'series'),
  ('saltos_pogo', 'Saltos pogo', 'gemelos', false, false, 795, 'total', false, 'series'),
  ('caminata_puntas', 'Caminata en puntas de pie', 'gemelos', false, true, 796, 'par', false, 'series'),
  ('elevacion_tibial', 'Elevación de tibial', 'gemelos', false, true, 797, 'lastre', false, 'series'),
  ('crunch_maquina', 'Crunch en máquina', 'core', false, true, 631, 'total', false, 'series'),
  ('crunch_inverso', 'Crunch inverso', 'core', false, true, 632, 'lastre', false, 'series'),
  ('lenador_polea', 'Leñador en polea', 'core', false, true, 633, 'total', false, 'series'),
  ('hollow', 'Hollow hold', 'core', false, false, 634, 'total', false, 'series'),
  ('v_ups', 'V-ups', 'core', false, true, 635, 'lastre', false, 'series'),
  ('pies_a_la_barra', 'Pies a la barra', 'core', false, true, 636, 'lastre', false, 'series'),
  ('escaladores', 'Escaladores', 'core', false, false, 637, 'total', false, 'series'),
  ('plancha_toques', 'Plancha con toques de hombro', 'core', false, false, 638, 'total', false, 'series'),
  ('sit_up', 'Sit-up', 'core', false, true, 639, 'lastre', false, 'series'),
  ('elevacion_piernas_acostado', 'Elevación de piernas acostado', 'core', false, true, 640, 'lastre', false, 'series'),
  ('elevacion_piernas_paralelas', 'Elevación de piernas en paralelas', 'core', false, true, 641, 'lastre', false, 'series'),
  ('dragon_flag', 'Dragon flag', 'core', false, true, 642, 'lastre', false, 'series'),
  ('bird_dog', 'Bird dog', 'core', false, false, 643, 'total', false, 'series'),
  ('inclinacion_lateral', 'Inclinación lateral con mancuerna', 'core', false, true, 644, 'una', false, 'series'),
  ('bici_aire', 'Bici de aire', 'cardio', false, false, 911, 'total', false, 'tiempo'),
  ('ski_erg', 'SkiErg', 'cardio', false, false, 912, 'total', false, 'tiempo'),
  ('spinning', 'Spinning', 'cardio', false, false, 913, 'total', false, 'tiempo'),
  ('bicicleta_afuera', 'Bicicleta afuera', 'cardio', false, false, 914, 'total', false, 'tiempo'),
  ('cinta_inclinada', 'Caminata inclinada en cinta', 'cardio', false, false, 915, 'total', false, 'tiempo'),
  ('hiit', 'HIIT', 'cardio', false, false, 916, 'total', false, 'tiempo'),
  ('burpees', 'Burpees', 'cardio', false, false, 917, 'total', false, 'tiempo'),
  ('boxeo', 'Boxeo', 'cardio', false, false, 918, 'total', false, 'tiempo'),
  ('step_aerobico', 'Step', 'cardio', false, false, 919, 'total', false, 'tiempo'),
  ('baile', 'Baile', 'cardio', false, false, 920, 'total', false, 'tiempo'),
  ('senderismo', 'Senderismo', 'cardio', false, false, 921, 'total', false, 'tiempo'),
  ('patinaje', 'Patinaje', 'cardio', false, false, 922, 'total', false, 'tiempo'),
  ('futbol', 'Fútbol', 'cardio', false, false, 923, 'total', false, 'tiempo'),
  ('padel', 'Pádel', 'cardio', false, false, 924, 'total', false, 'tiempo'),
  ('tenis', 'Tenis', 'cardio', false, false, 925, 'total', false, 'tiempo'),
  ('basquet', 'Básquet', 'cardio', false, false, 926, 'total', false, 'tiempo')
on conflict (id) do nothing;

-- Cada categoría en un tramo seguido de `orden`, que es lo que agrupa la lista (test:db): partidas brazos y piernas, sus
-- números se entreveraban. Las de antes en su orden de siempre y las nuevas detrás; el DOTS y los propios no se tocan.
update public.ejercicios e set orden = n.orden
  from (select id, 100 * array_position(array['pecho', 'espalda', 'hombros', 'biceps', 'triceps', 'cuadriceps', 'isquiotibiales',
                                               'gluteos', 'aductores', 'gemelos', 'core', 'cardio'], grupo)
                   + row_number() over (partition by grupo order by orden, id) as orden
          from public.ejercicios
         where creado_por is null and not cuenta_dots) n
 where e.id = n.id;

create or replace function public.crear_ejercicio(p_nombre text, p_grupo text, p_mide text)
returns text language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  limpio text := left(regexp_replace(btrim(coalesce(p_nombre, '')), '\s+', ' ', 'g'), 40);
  mide text := case when p_mide = 'tiempo' or p_grupo = 'cardio' then 'tiempo' else 'series' end;
  ya text;
  v_id text;
begin
  if uid is null then raise exception 'sin sesión'; end if;
  if char_length(limpio) < 2 then raise exception 'el nombre es muy corto'; end if;
  if p_grupo is null or p_grupo not in ('pecho', 'espalda', 'hombros', 'biceps', 'triceps', 'cuadriceps', 'isquiotibiales',
                                        'gluteos', 'aductores', 'gemelos', 'core', 'cardio', 'brazos', 'piernas') then
    raise exception 'grupo desconocido';
  end if;
  select id into ya from ejercicios where creado_por = uid and lower(nombre) = lower(limpio) limit 1;
  if ya is not null then return ya; end if;
  if (select count(*) from ejercicios where creado_por = uid) >= 100 then raise exception 'ya hay cien ejercicios propios'; end if;
  v_id := 'propio_' || substr(md5(uid::text || clock_timestamp()::text || random()::text), 1, 12);
  insert into ejercicios (id, nombre, grupo, cuenta_dots, admite_peso, orden, carga, mide, creado_por)
       values (v_id, limpio, grupo_fino(limpio, p_grupo), false, mide = 'series', 9000, 'total', mide, uid);
  return v_id;
end;
$$;

create or replace function public.version_del_esquema()
returns int language sql immutable as $$ select 109; $$;

revoke execute on function public.version_del_esquema() from public;
