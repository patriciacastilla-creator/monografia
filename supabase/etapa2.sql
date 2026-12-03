-- =====================================================================
-- Seguimiento de Monografía IB · Etapa 2
-- Agenda de encuentros: fecha y hora de cada consulta y reflexión,
-- encuentros obligatorios adicionales y vínculo con el registro.
--
-- Se ejecuta DESPUÉS de schema.sql y etapa1.sql. Se puede ejecutar más
-- de una vez.
-- =====================================================================

create table if not exists agenda (
  id            uuid primary key default gen_random_uuid(),
  alumno_id     uuid not null references alumnos(id) on delete cascade,
  -- Encuentro del modelo del IB (c1, r1, ...). Vacío en los adicionales.
  tipo          text references tipos_encuentro(codigo),
  -- Encuentro obligatorio adicional que agrega el docente.
  adicional     boolean not null default false,
  titulo        text,
  motivo        text,
  traer         text,
  inicio        timestamptz not null,
  duracion_min  int not null default 30 check (duracion_min between 5 and 300),
  lugar         text,
  estado        text not null default 'programado' check (estado in ('programado', 'realizado', 'cancelado')),
  encuentro_id  uuid references encuentros(id) on delete set null,
  creado_por    text default lower(auth.jwt() ->> 'email'),
  creado        timestamptz not null default now(),
  actualizado   timestamptz not null default now(),
  check ((adicional and tipo is null and length(trim(coalesce(titulo, ''))) > 0)
      or (not adicional and tipo is not null))
);
create index if not exists agenda_alumno_idx on agenda(alumno_id, inicio);
create index if not exists agenda_inicio_idx on agenda(inicio) where estado = 'programado';
-- Un solo turno vigente por cada encuentro del modelo y alumno
-- (para cambiar la fecha se edita el turno, no se crea otro).
create unique index if not exists agenda_tipo_unico on agenda(alumno_id, tipo)
  where tipo is not null and tipo <> 'otra' and estado <> 'cancelado';

drop trigger if exists agenda_tocar on agenda;
create trigger agenda_tocar before update on agenda for each row execute function tocar_actualizado();

-- Si se borra el registro de un encuentro, su turno vuelve a "programado".
create or replace function agenda_desvincular() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update agenda set estado = 'programado', encuentro_id = null
  where encuentro_id = old.id and estado = 'realizado';
  return old;
end $$;
drop trigger if exists encuentros_desvincular on encuentros;
create trigger encuentros_desvincular before delete on encuentros
  for each row execute function agenda_desvincular();

-- Permisos: el docente del alumno y la coordinación agendan;
-- el alumno ve su agenda pero no la cambia.
alter table agenda enable row level security;
drop policy if exists agenda_leer on agenda;
create policy agenda_leer on agenda for select to authenticated
  using (supervisa(alumno_id) or alumno_id = mi_alumno());
drop policy if exists agenda_docente on agenda;
create policy agenda_docente on agenda for all to authenticated
  using (supervisa(alumno_id)) with check (supervisa(alumno_id));

grant select, insert, update, delete on agenda to authenticated;
revoke all on agenda from anon;
