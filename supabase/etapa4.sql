-- =====================================================================
-- Etapa 4: criterios por convocatoria, calificación prevista, entregas
-- (borrador completo y entrega final) con prórrogas.
-- Se puede ejecutar más de una vez.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Marco de evaluación por promoción
--    Los criterios A–E son comunes a todas las asignaturas. Cada
--    promoción usa el marco de la guía vigente para su convocatoria.
-- ---------------------------------------------------------------------
create table if not exists marcos_evaluacion (
  codigo  text primary key,
  nombre  text not null,
  total   int  not null,
  vigente_desde text
);
insert into marcos_evaluacion (codigo, nombre, total, vigente_desde) values
  ('G2027', 'Guía de la Monografía · primera evaluación 2027', 30, 'Mayo 2027')
on conflict (codigo) do update set nombre = excluded.nombre, total = excluded.total, vigente_desde = excluded.vigente_desde;

alter table promociones add column if not exists marco text not null default 'G2027';
alter table promociones drop constraint if exists promociones_marco_fkey;
alter table promociones add constraint promociones_marco_fkey foreign key (marco) references marcos_evaluacion(codigo) on update cascade;

alter table marcos_evaluacion enable row level security;
drop policy if exists marcos_leer on marcos_evaluacion;
create policy marcos_leer on marcos_evaluacion for select to authenticated using (true);
grant select on marcos_evaluacion to authenticated;
revoke all on marcos_evaluacion from anon;

-- ---------------------------------------------------------------------
-- 2. Fechas límite: además de los encuentros, la entrega del borrador
--    completo ("borrador") y la entrega final interna ("final").
-- ---------------------------------------------------------------------
alter table plazos drop constraint if exists plazos_hito_fkey;
alter table plazos drop constraint if exists plazos_hito_valido;
alter table plazos add constraint plazos_hito_valido check (hito ~ '^[a-z0-9_]{1,20}$');

-- ---------------------------------------------------------------------
-- 3. Entregas de cada alumno y prórrogas individuales
-- ---------------------------------------------------------------------
create table if not exists entregas (
  alumno_id   uuid not null references alumnos(id) on delete cascade,
  tipo        text not null check (tipo in ('borrador', 'final')),
  entregado   date,
  prorroga    date,
  motivo      text,
  autor       text default lower(auth.jwt() ->> 'email'),
  actualizado timestamptz not null default now(),
  primary key (alumno_id, tipo)
);

drop trigger if exists entregas_tocar on entregas;
create trigger entregas_tocar before update on entregas for each row execute function tocar_actualizado();

-- Cada entrega y cada prórroga quedan en el historial del alumno.
create or replace function registrar_entrega() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  nom text := case new.tipo when 'borrador' then 'el borrador completo' else 'la versión final' end;
  o_pr date := case when tg_op = 'UPDATE' then old.prorroga end;
  o_en date := case when tg_op = 'UPDATE' then old.entregado end;
begin
  if new.prorroga is distinct from o_pr then
    insert into historial_alumno (alumno_id, cambio, motivo) values (new.alumno_id,
      case when new.prorroga is null then 'Se quitó la prórroga para ' || nom
           else 'Prórroga para ' || nom || ' hasta el ' || to_char(new.prorroga, 'DD/MM/YYYY') end,
      new.motivo);
  end if;
  if new.entregado is distinct from o_en then
    insert into historial_alumno (alumno_id, cambio, motivo) values (new.alumno_id,
      case when new.entregado is null then 'Se anuló la entrega de ' || nom
           else 'Entregó ' || nom || ' el ' || to_char(new.entregado, 'DD/MM/YYYY') end,
      null);
  end if;
  return new;
end $$;
drop trigger if exists entregas_historial on entregas;
create trigger entregas_historial after insert or update on entregas for each row execute function registrar_entrega();

alter table entregas enable row level security;
drop policy if exists entregas_leer on entregas;
create policy entregas_leer on entregas for select to authenticated
  using (supervisa(alumno_id) or alumno_id = mi_alumno());
drop policy if exists entregas_docente on entregas;
create policy entregas_docente on entregas for all to authenticated
  using (supervisa(alumno_id)) with check (supervisa(alumno_id));
grant select, insert, update, delete on entregas to authenticated;
revoke all on entregas from anon;

-- ---------------------------------------------------------------------
-- 4. Calificación prevista (A–E): la carga el docente, la ve el alumno.
--    Se guarda cada cambio; vale la última.
-- ---------------------------------------------------------------------
create table if not exists calificaciones_previstas (
  id         uuid primary key default gen_random_uuid(),
  alumno_id  uuid not null references alumnos(id) on delete cascade,
  letra      text not null check (letra in ('A', 'B', 'C', 'D', 'E')),
  comentario text,
  autor      text default lower(auth.jwt() ->> 'email'),
  creado     timestamptz not null default now()
);
create index if not exists calif_prev_idx on calificaciones_previstas(alumno_id, creado);

alter table calificaciones_previstas enable row level security;
drop policy if exists calif_leer on calificaciones_previstas;
create policy calif_leer on calificaciones_previstas for select to authenticated
  using (supervisa(alumno_id) or alumno_id = mi_alumno());
drop policy if exists calif_docente on calificaciones_previstas;
create policy calif_docente on calificaciones_previstas for insert to authenticated
  with check (supervisa(alumno_id));
drop policy if exists calif_borrar on calificaciones_previstas;
create policy calif_borrar on calificaciones_previstas for delete to authenticated
  using (supervisa(alumno_id));
grant select, insert, delete on calificaciones_previstas to authenticated;
revoke all on calificaciones_previstas from anon;

-- ---------------------------------------------------------------------
-- 5. Regla nueva del estado: días sin encuentros (ajustable)
-- ---------------------------------------------------------------------
update configuracion set valor = valor || '{"sin_encuentro_dias": 30}'::jsonb
where clave = 'umbrales_estado' and not (valor ? 'sin_encuentro_dias');
