-- =====================================================================
-- Seguimiento de Monografía IB · Etapa 3
-- Fechas límite por promoción y reglas ajustables del estado (colores).
--
-- Se ejecuta DESPUÉS de schema.sql, etapa1.sql y etapa2.sql. Se puede
-- ejecutar más de una vez.
-- =====================================================================

-- Fecha límite de cada encuentro del modelo (c1, c2, r1, r2, c3, r3)
-- para cada promoción. La carga la coordinación.
create table if not exists plazos (
  promocion  text not null references promociones(codigo) on update cascade on delete cascade,
  hito       text not null references tipos_encuentro(codigo) on update cascade on delete cascade,
  fecha      date not null,
  primary key (promocion, hito)
);

-- Reglas ajustables. Por ahora, los umbrales de los colores del estado.
create table if not exists configuracion (
  clave        text primary key,
  valor        jsonb not null,
  actualizado  timestamptz not null default now()
);
drop trigger if exists configuracion_tocar on configuracion;
create trigger configuracion_tocar before update on configuracion
  for each row execute function tocar_actualizado();

insert into configuracion (clave, valor) values
('umbrales_estado', '{"verde_pct": 60, "amarillo_pct": 40, "naranja_pct": 20, "aviso_dias": 7, "amarillo_dias": 7, "naranja_dias": 21}')
on conflict (clave) do nothing;

alter table plazos        enable row level security;
alter table configuracion enable row level security;

drop policy if exists plazos_leer on plazos;
create policy plazos_leer on plazos for select to authenticated using (true);
drop policy if exists plazos_coord on plazos;
create policy plazos_coord on plazos for all to authenticated
  using (es_coordinador()) with check (es_coordinador());

drop policy if exists config_leer on configuracion;
create policy config_leer on configuracion for select to authenticated using (true);
drop policy if exists config_coord on configuracion;
create policy config_coord on configuracion for all to authenticated
  using (es_coordinador()) with check (es_coordinador());

grant select, insert, update, delete on plazos, configuracion to authenticated;
revoke all on plazos, configuracion from anon;
