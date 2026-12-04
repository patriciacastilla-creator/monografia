-- =====================================================================
-- Etapa 7: historial de cambios de cada encuentro.
-- Cada vez que alguien edita un encuentro ya registrado, queda quién,
-- cuándo y qué partes cambió. Lo ven el docente y la coordinación.
-- Se puede ejecutar más de una vez.
-- =====================================================================

create table if not exists encuentros_cambios (
  id           uuid primary key default gen_random_uuid(),
  encuentro_id uuid not null references encuentros(id) on delete cascade,
  cuando       timestamptz not null default now(),
  quien        text,
  campos       text[] not null
);
create index if not exists encuentros_cambios_idx on encuentros_cambios(encuentro_id, cuando);

-- Quién y cuándo los pone la base, no la página.
create or replace function sellar_cambio() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.quien := lower(auth.jwt() ->> 'email');
  new.cuando := now();
  return new;
end $$;
drop trigger if exists encuentros_cambios_sellar on encuentros_cambios;
create trigger encuentros_cambios_sellar before insert on encuentros_cambios for each row execute function sellar_cambio();

-- Al editar un encuentro, se registra qué partes cambiaron.
-- (Marcar "anotado en el formulario EE/RPF" no cuenta como cambio.)
create or replace function registrar_cambio_encuentro() returns trigger
language plpgsql security definer set search_path = public as $$
declare c text[] := '{}';
begin
  if new.fecha is distinct from old.fecha then c := array_append(c, 'fecha'); end if;
  if new.tipo is distinct from old.tipo then c := array_append(c, 'tipo de encuentro'); end if;
  if new.duracion_min is distinct from old.duracion_min then c := array_append(c, 'duración'); end if;
  if new.temas is distinct from old.temas then c := array_append(c, 'temas tratados'); end if;
  if new.sugerencias is distinct from old.sugerencias then c := array_append(c, 'sugerencias'); end if;
  if new.material is distinct from old.material or new.enlace is distinct from old.enlace then c := array_append(c, 'material entregado'); end if;
  if new.proximos is distinct from old.proximos or new.proxima_fecha is distinct from old.proxima_fecha then c := array_append(c, 'próximos pasos'); end if;
  if new.pedidos is distinct from old.pedidos then c := array_append(c, 'lo pedido al alumno'); end if;
  if cardinality(c) > 0 then
    insert into encuentros_cambios (encuentro_id, campos) values (new.id, c);
  end if;
  return new;
end $$;
drop trigger if exists encuentros_historial on encuentros;
create trigger encuentros_historial after update on encuentros for each row execute function registrar_cambio_encuentro();

alter table encuentros_cambios enable row level security;
drop policy if exists cambios_leer on encuentros_cambios;
create policy cambios_leer on encuentros_cambios for select to authenticated
  using (supervisa((select alumno_id from encuentros e where e.id = encuentro_id)));
-- La página registra además los cambios en los criterios (se guardan en otra tabla).
drop policy if exists cambios_insertar on encuentros_cambios;
create policy cambios_insertar on encuentros_cambios for insert to authenticated
  with check (supervisa((select alumno_id from encuentros e where e.id = encuentro_id)) and campos <@ array['criterios']);
grant select, insert on encuentros_cambios to authenticated;
revoke all on encuentros_cambios from anon;
