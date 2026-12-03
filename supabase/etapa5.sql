-- =====================================================================
-- Etapa 5: cupo por defecto, estado de carga en el IB y borrado de los
-- datos de prueba. Se puede ejecutar más de una vez.
-- =====================================================================

-- 1. Cupo: arranca en 1. La coordinación lo puede cambiar (ya puede
--    actualizar la tabla docentes); el docente lo sigue cambiando desde
--    "Mi perfil".
alter table docentes alter column cupo set default 1;
update docentes set cupo = 1 where cupo is null;

-- 2. Estado de la carga en el sistema del IB (los estados de la guía de
--    carga de trabajos del IB).
create table if not exists carga_ib (
  alumno_id   uuid primary key references alumnos(id) on delete cascade,
  estado      text not null default 'sin_empezar'
              check (estado in ('sin_empezar', 'en_curso', 'listo', 'enviado')),
  autor       text default lower(auth.jwt() ->> 'email'),
  actualizado timestamptz not null default now()
);
drop trigger if exists carga_ib_tocar on carga_ib;
create trigger carga_ib_tocar before update on carga_ib for each row execute function tocar_actualizado();

alter table carga_ib enable row level security;
drop policy if exists carga_ib_leer on carga_ib;
create policy carga_ib_leer on carga_ib for select to authenticated
  using (supervisa(alumno_id) or alumno_id = mi_alumno());
drop policy if exists carga_ib_docente on carga_ib;
create policy carga_ib_docente on carga_ib for all to authenticated
  using (supervisa(alumno_id)) with check (supervisa(alumno_id));
grant select, insert, update, delete on carga_ib to authenticated;
revoke all on carga_ib from anon;

-- 3. Borrar los datos de prueba (solo la coordinación).
create or replace function borrar_datos_prueba() returns int
language plpgsql volatile security definer set search_path = public as $$
declare n int;
begin
  if not es_coordinador() then
    raise exception 'Solo la coordinación puede borrar los datos de prueba';
  end if;
  delete from alumnos where email like '%.prueba@example.com';
  get diagnostics n = row_count;
  delete from docente_asignaturas where email = 'docente.prueba@example.com';
  delete from docentes where email = 'docente.prueba@example.com';
  return n;
end $$;
revoke all on function borrar_datos_prueba() from public, anon;
grant execute on function borrar_datos_prueba() to authenticated;
