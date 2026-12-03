-- =====================================================================
-- Etapa 6: criterios por promoción (cada año), copiables y editables.
-- - Cada promoción tiene su juego de criterios, bandas y descriptores
--   de la calificación prevista (A–E).
-- - Promoción finalizada: sus criterios quedan fijos.
-- - Si ya hay estimaciones: se pueden corregir textos, pero no
--   puntajes, bandas ni la lista de criterios.
-- Se puede ejecutar más de una vez.
-- =====================================================================

create table if not exists criterios_promo (
  promocion   text not null references promociones(codigo) on update cascade on delete cascade,
  codigo      char(1) not null check (codigo ~ '^[A-Z]$'),
  orden       int not null default 1,
  nombre      text not null,
  puntaje_max int not null check (puntaje_max between 1 and 50),
  pregunta    text,
  primary key (promocion, codigo)
);
create table if not exists niveles_promo (
  promocion  text not null,
  criterio   char(1) not null,
  desde      int not null check (desde >= 1),
  hasta      int not null,
  descriptor text not null,
  primary key (promocion, criterio, desde),
  foreign key (promocion, criterio) references criterios_promo(promocion, codigo) on update cascade on delete cascade,
  check (hasta >= desde)
);
create table if not exists letras_promo (
  promocion  text not null references promociones(codigo) on update cascade on delete cascade,
  letra      text not null check (letra in ('A', 'B', 'C', 'D', 'E')),
  descriptor text not null,
  primary key (promocion, letra)
);

-- ---------------------------------------------------------------------
-- Reglas
-- ---------------------------------------------------------------------
create or replace function promo_finalizada(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select finalizada from promociones where codigo = p), false);
$$;
create or replace function promo_con_estimaciones(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from estimaciones es join encuentros e on e.id = es.encuentro_id
                 join alumnos a on a.id = e.alumno_id where a.promocion = p);
$$;
revoke all on function promo_finalizada(text), promo_con_estimaciones(text) from public, anon;
grant execute on function promo_finalizada(text), promo_con_estimaciones(text) to authenticated;

create or replace function cuidar_criterios() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  p text := coalesce(new.promocion, old.promocion);
  nom text := coalesce((select nombre from promociones where codigo = p), p);
begin
  -- Carga inicial desde este script: se permite.
  if current_setting('app.semilla', true) = 'si' then return coalesce(new, old); end if;
  -- Borrado en cascada de una promoción: se permite.
  if tg_op = 'DELETE' and not exists (select 1 from promociones where codigo = p) then return old; end if;
  if promo_finalizada(p) then
    raise exception 'Los criterios de % están fijos: la promoción está finalizada. Reabrila para cambiarlos', nom;
  end if;
  if tg_table_name <> 'letras_promo' and promo_con_estimaciones(p) then
    if tg_op in ('INSERT', 'DELETE') then
      raise exception 'Ya hay estimaciones de criterios en %: no se pueden agregar ni quitar criterios ni bandas. Sí podés corregir los textos', nom;
    end if;
    if tg_table_name = 'criterios_promo' then
      if new.puntaje_max <> old.puntaje_max or new.codigo <> old.codigo then
        raise exception 'Ya hay estimaciones de criterios en %: el puntaje máximo no se puede cambiar. Sí podés corregir los textos', nom;
      end if;
    elsif tg_table_name = 'niveles_promo' then
      if new.desde <> old.desde or new.hasta <> old.hasta or new.criterio <> old.criterio then
        raise exception 'Ya hay estimaciones de criterios en %: las bandas no se pueden cambiar. Sí podés corregir los descriptores', nom;
      end if;
    end if;
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists criterios_promo_cuidar on criterios_promo;
create trigger criterios_promo_cuidar before insert or update or delete on criterios_promo for each row execute function cuidar_criterios();
drop trigger if exists niveles_promo_cuidar on niveles_promo;
create trigger niveles_promo_cuidar before insert or update or delete on niveles_promo for each row execute function cuidar_criterios();
drop trigger if exists letras_promo_cuidar on letras_promo;
create trigger letras_promo_cuidar before insert or update or delete on letras_promo for each row execute function cuidar_criterios();

-- Copiar criterios de otra promoción (o de la base si origen es null).
create or replace function copiar_criterios(p_origen text, p_destino text) returns int
language plpgsql volatile security definer set search_path = public as $$
declare n int;
begin
  if not es_coordinador() then raise exception 'Solo la coordinación puede copiar criterios'; end if;
  if p_origen = p_destino then raise exception 'Elegí otra promoción para copiar'; end if;
  delete from letras_promo where promocion = p_destino;
  delete from criterios_promo where promocion = p_destino;   -- las bandas se borran en cascada
  if p_origen is null then
    insert into criterios_promo (promocion, codigo, orden, nombre, puntaje_max, pregunta)
      select p_destino, trim(codigo), row_number() over (order by codigo), nombre, puntaje_max, pregunta from criterios;
    insert into niveles_promo (promocion, criterio, desde, hasta, descriptor)
      select p_destino, trim(criterio), desde, hasta, descriptor from niveles_criterio;
  else
    insert into criterios_promo (promocion, codigo, orden, nombre, puntaje_max, pregunta)
      select p_destino, codigo, orden, nombre, puntaje_max, pregunta from criterios_promo where promocion = p_origen;
    insert into niveles_promo (promocion, criterio, desde, hasta, descriptor)
      select p_destino, criterio, desde, hasta, descriptor from niveles_promo where promocion = p_origen;
    insert into letras_promo (promocion, letra, descriptor)
      select p_destino, letra, descriptor from letras_promo where promocion = p_origen;
  end if;
  select count(*) into n from criterios_promo where promocion = p_destino;
  return n;
end $$;
revoke all on function copiar_criterios(text, text) from public, anon;
grant execute on function copiar_criterios(text, text) to authenticated;

-- Guardar el juego completo de una promoción en un solo paso.
-- p_crit: [{codigo, nombre, puntaje_max, pregunta, bandas: [{desde, hasta, descriptor}]}]
-- p_letras: {"A": "...", ...}
create or replace function guardar_criterios(p_promo text, p_crit jsonb, p_letras jsonb) returns int
language plpgsql volatile security definer set search_path = public as $$
declare c jsonb; b jsonb; i int := 0; l text;
begin
  if not es_coordinador() then raise exception 'Solo la coordinación puede cambiar los criterios'; end if;
  if promo_con_estimaciones(p_promo) then
    -- Solo textos: nombre, pregunta y descriptores.
    for c in select * from jsonb_array_elements(p_crit) loop
      update criterios_promo set nombre = c->>'nombre', pregunta = nullif(c->>'pregunta', '')
        where promocion = p_promo and codigo = c->>'codigo';
      for b in select * from jsonb_array_elements(c->'bandas') loop
        update niveles_promo set descriptor = b->>'descriptor'
          where promocion = p_promo and criterio = c->>'codigo' and desde = (b->>'desde')::int;
      end loop;
    end loop;
  else
    delete from criterios_promo where promocion = p_promo;
    for c in select * from jsonb_array_elements(p_crit) loop
      i := i + 1;
      insert into criterios_promo (promocion, codigo, orden, nombre, puntaje_max, pregunta)
        values (p_promo, c->>'codigo', i, c->>'nombre', (c->>'puntaje_max')::int, nullif(c->>'pregunta', ''));
      for b in select * from jsonb_array_elements(c->'bandas') loop
        insert into niveles_promo (promocion, criterio, desde, hasta, descriptor)
          values (p_promo, c->>'codigo', (b->>'desde')::int, (b->>'hasta')::int, b->>'descriptor');
      end loop;
    end loop;
  end if;
  for l in select * from jsonb_object_keys(coalesce(p_letras, '{}'::jsonb)) loop
    insert into letras_promo (promocion, letra, descriptor) values (p_promo, l, p_letras->>l)
      on conflict (promocion, letra) do update set descriptor = excluded.descriptor;
  end loop;
  return (select count(*) from criterios_promo where promocion = p_promo);
end $$;
revoke all on function guardar_criterios(text, jsonb, jsonb) from public, anon;
grant execute on function guardar_criterios(text, jsonb, jsonb) to authenticated;

-- El puntaje se valida con los criterios de la promoción del alumno.
alter table estimaciones drop constraint if exists estimaciones_criterio_fkey;
create or replace function validar_puntaje() returns trigger
language plpgsql security definer set search_path = public as $$
declare maximo int; p text;
begin
  select a.promocion into p from encuentros e join alumnos a on a.id = e.alumno_id where e.id = new.encuentro_id;
  select puntaje_max into maximo from criterios_promo where promocion = p and codigo = new.criterio;
  if maximo is null then
    if exists (select 1 from criterios_promo where promocion = p) then
      raise exception 'El criterio % no existe en los criterios de la promoción del alumno', new.criterio;
    end if;
    select puntaje_max into maximo from criterios where codigo = new.criterio;
  end if;
  if maximo is null then raise exception 'El criterio % no existe', new.criterio; end if;
  if new.puntaje > maximo then
    raise exception 'El criterio % admite como máximo % puntos', new.criterio, maximo;
  end if;
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Acceso
-- ---------------------------------------------------------------------
alter table criterios_promo enable row level security;
alter table niveles_promo enable row level security;
alter table letras_promo enable row level security;
drop policy if exists crp_leer on criterios_promo;
create policy crp_leer on criterios_promo for select to authenticated using (true);
drop policy if exists crp_coord on criterios_promo;
create policy crp_coord on criterios_promo for all to authenticated using (es_coordinador()) with check (es_coordinador());
drop policy if exists nip_leer on niveles_promo;
create policy nip_leer on niveles_promo for select to authenticated using (true);
drop policy if exists nip_coord on niveles_promo;
create policy nip_coord on niveles_promo for all to authenticated using (es_coordinador()) with check (es_coordinador());
drop policy if exists lep_leer on letras_promo;
create policy lep_leer on letras_promo for select to authenticated using (true);
drop policy if exists lep_coord on letras_promo;
create policy lep_coord on letras_promo for all to authenticated using (es_coordinador()) with check (es_coordinador());
grant select, insert, update, delete on criterios_promo, niveles_promo, letras_promo to authenticated;
revoke all on criterios_promo, niveles_promo, letras_promo from anon;

-- ---------------------------------------------------------------------
-- Punto de partida: cada promoción sin criterios propios toma los de la
-- base (Guía 2027, resumidos) y los descriptores A–E resumidos.
-- ---------------------------------------------------------------------
select set_config('app.semilla', 'si', false);
insert into criterios_promo (promocion, codigo, orden, nombre, puntaje_max, pregunta)
select p.codigo, trim(c.codigo), row_number() over (partition by p.codigo order by c.codigo), c.nombre, c.puntaje_max, c.pregunta
from promociones p cross join criterios c
where not p.finalizada and not exists (select 1 from criterios_promo x where x.promocion = p.codigo)
on conflict do nothing;
insert into niveles_promo (promocion, criterio, desde, hasta, descriptor)
select x.promocion, trim(n.criterio), n.desde, n.hasta, n.descriptor
from (select distinct promocion from criterios_promo) x cross join niveles_criterio n
where exists (select 1 from criterios_promo c where c.promocion = x.promocion and c.codigo = trim(n.criterio))
  and not exists (select 1 from niveles_promo y where y.promocion = x.promocion)
on conflict do nothing;
insert into letras_promo (promocion, letra, descriptor)
select x.promocion, l.letra, l.descriptor
from (select distinct promocion from criterios_promo) x cross join (values
  ('A', 'Investigación eficaz y pregunta bien delimitada; conocimiento excelente del tema; análisis hábil y argumentación sostenida con pruebas; la investigación se evalúa críticamente. Reflexión evaluativa, con crecimiento y transferencia explícitos.'),
  ('B', 'Investigación adecuada y pregunta explorable; buen conocimiento del tema; conclusiones coherentes y argumentación razonada, a menudo con pruebas; a veces hay evaluación crítica. Reflexión clara, con indicios de crecimiento.'),
  ('C', 'Hay investigación, pero la pregunta no siempre es explorable; conocimiento en general pertinente; análisis parcialmente pertinente y discusión más descriptiva que analítica; intento de evaluación. Reflexión con algunas señales de crecimiento.'),
  ('D', 'Falta investigación a fondo y la pregunta es difícil de responder; conocimiento a veces poco pertinente; análisis poco pertinente y conclusiones incoherentes; sin evaluación. Reflexión limitada.'),
  ('E', 'Poca claridad sobre qué es una monografía; enfoque no sistemático; conocimiento limitado; análisis incoherente. Reflexión sin pruebas. Con E no se obtiene el diploma.')
) as l(letra, descriptor)
where not exists (select 1 from letras_promo y where y.promocion = x.promocion)
on conflict do nothing;
select set_config('app.semilla', '', false);
