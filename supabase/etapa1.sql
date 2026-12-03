-- =====================================================================
-- Seguimiento de Monografía IB · Etapa 1
-- Asignaturas del IB, cupo de cada docente, promociones, asignación de
-- alumnos por la coordinación e historial de cambios.
--
-- Se ejecuta DESPUÉS de schema.sql. Se puede ejecutar más de una vez.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tablas nuevas
-- ---------------------------------------------------------------------

-- Asignaturas en las que se puede hacer la Monografía (Guía de la
-- Monografía, primera evaluación 2027). La lista oficial cambia en cada
-- convocatoria: la coordinación puede activar o desactivar asignaturas.
create table if not exists asignaturas_ib (
  codigo             text primary key,
  nombre             text not null,
  grupo              text not null,
  orden              int  not null default 0,
  transdisciplinaria boolean not null default false,
  activa             boolean not null default true
);

-- Promoción = convocatoria de exámenes en la que el alumno entrega.
-- Una promoción finalizada libera los lugares de sus docentes.
create table if not exists promociones (
  codigo     text primary key check (codigo ~ '^[A-Za-z0-9_-]+$'),
  nombre     text not null,
  finalizada boolean not null default false,
  creado     timestamptz not null default now()
);

-- Asignaturas que puede supervisar cada docente (las carga la coordinación).
create table if not exists docente_asignaturas (
  email      text not null references docentes(email) on update cascade on delete cascade,
  asignatura text not null references asignaturas_ib(codigo) on update cascade on delete cascade,
  primary key (email, asignatura)
);

-- Historial de cambios de cada alumno (docente, promoción, asignaturas).
create table if not exists historial_alumno (
  id        uuid primary key default gen_random_uuid(),
  alumno_id uuid not null references alumnos(id) on delete cascade,
  fecha     timestamptz not null default now(),
  autor     text default lower(auth.jwt() ->> 'email'),
  cambio    text not null,
  motivo    text
);
create index if not exists historial_alumno_idx on historial_alumno(alumno_id, fecha);

-- ---------------------------------------------------------------------
-- 2. Columnas nuevas
-- ---------------------------------------------------------------------

-- Cupo: cuántas monografías puede seguir el docente (lo indica el docente).
alter table docentes add column if not exists cupo int;
alter table docentes drop constraint if exists docentes_cupo_rango;
alter table docentes add constraint docentes_cupo_rango check (cupo is null or cupo between 1 and 10);

-- Un alumno puede quedar sin docente hasta que la coordinación lo asigne.
alter table alumnos alter column supervisor drop not null;
alter table alumnos add column if not exists promocion   text references promociones(codigo) on update cascade on delete set null;
alter table alumnos add column if not exists itinerario  text;
alter table alumnos add column if not exists asignatura1 text references asignaturas_ib(codigo) on update cascade;
alter table alumnos add column if not exists asignatura2 text references asignaturas_ib(codigo) on update cascade;
alter table alumnos add column if not exists cursa1      boolean;
alter table alumnos add column if not exists cursa2      boolean;
alter table alumnos add column if not exists idioma      text;
alter table alumnos add column if not exists motivo_cambio text;
alter table alumnos drop constraint if exists alumnos_itinerario_valido;
alter table alumnos add constraint alumnos_itinerario_valido check (itinerario is null or itinerario in ('asignatura', 'interdisciplinario'));
alter table alumnos drop constraint if exists alumnos_idioma_valido;
alter table alumnos add constraint alumnos_idioma_valido check (idioma is null or idioma in ('es', 'en', 'fr', 'otro'));

-- ---------------------------------------------------------------------
-- 3. Funciones auxiliares
-- ---------------------------------------------------------------------

-- Alumnos que ocupan lugar en el cupo de un docente: los de promociones
-- no finalizadas (o sin promoción cargada).
create or replace function asignados_activos(p_email text, p_excluir uuid default null) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int
  from alumnos a left join promociones p on p.codigo = a.promocion
  where a.supervisor = p_email
    and not coalesce(p.finalizada, false)
    and (p_excluir is null or a.id <> p_excluir);
$$;

-- ¿El docente supervisa al menos una de las asignaturas?
create or replace function cubre(p_email text, p_a1 text, p_a2 text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from docente_asignaturas
                 where email = p_email and asignatura in (p_a1, p_a2));
$$;

-- Texto legible de las asignaturas de un alumno, para el historial.
create or replace function texto_asignaturas(p_it text, p_a1 text, p_a2 text) returns text
language sql stable security definer set search_path = public as $$
  select case
    when p_a1 is null then 'sin definir'
    when p_it = 'interdisciplinario' then 'interdisciplinaria, '
      || (select nombre from asignaturas_ib where codigo = p_a1) || ' y '
      || coalesce((select nombre from asignaturas_ib where codigo = p_a2), 'sin segunda asignatura')
    else 'centrada en ' || (select nombre from asignaturas_ib where codigo = p_a1)
  end;
$$;

create or replace function nombre_docente(p_email text) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select coalesce(nombre, email) from docentes where email = p_email), 'sin docente');
$$;

-- El docente indica su propio cupo (entre 1 y 10).
create or replace function fijar_mi_cupo(p_cupo int) returns int
language plpgsql volatile security definer set search_path = public as $$
begin
  if not es_docente() then
    raise exception 'Solo los docentes indican cuántas monografías pueden seguir';
  end if;
  if p_cupo is null or p_cupo < 1 or p_cupo > 10 then
    raise exception 'Indicá un número entre 1 y 10';
  end if;
  update docentes set cupo = p_cupo where email = mi_email();
  return p_cupo;
end $$;

revoke all on function asignados_activos(text, uuid), cubre(text, text, text),
  texto_asignaturas(text, text, text), nombre_docente(text), fijar_mi_cupo(int) from public, anon;
grant execute on function asignados_activos(text, uuid), cubre(text, text, text),
  texto_asignaturas(text, text, text), nombre_docente(text), fijar_mi_cupo(int) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Reglas que la página no puede saltear (triggers)
-- ---------------------------------------------------------------------

-- No se puede bajar el cupo por debajo de los alumnos asignados.
create or replace function cuidar_cupo() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if new.cupo is distinct from old.cupo then
    if new.cupo is null and asignados_activos(new.email) > 0 then
      raise exception 'Este docente tiene alumnos asignados: el cupo no puede quedar vacío';
    end if;
    n := asignados_activos(new.email);
    if new.cupo is not null and new.cupo < n then
      raise exception 'Ya hay % alumnos asignados a este docente. Para bajar el cupo, la coordinación tiene que reasignar alguno', n;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists docentes_cupo on docentes;
create trigger docentes_cupo before update on docentes
  for each row execute function cuidar_cupo();

-- Reglas del IB y del colegio para la ficha del alumno.
create or replace function validar_alumno() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  cambia_doc  boolean;
  cambia_asig boolean;
  v_cupo int;
  v_n int;
begin
  -- Itinerario y asignaturas (Guía de la Monografía 2027)
  if new.itinerario = 'interdisciplinario' then
    if new.asignatura1 is null or new.asignatura2 is null then
      raise exception 'La monografía interdisciplinaria necesita dos asignaturas';
    end if;
    if new.asignatura1 = new.asignatura2 then
      raise exception 'Las dos asignaturas tienen que ser distintas';
    end if;
    if exists (select 1 from asignaturas_ib
               where codigo in (new.asignatura1, new.asignatura2) and transdisciplinaria) then
      raise exception 'Sistemas Ambientales y Sociedades y Literatura y Representación Teatral no se pueden usar en la monografía interdisciplinaria';
    end if;
    if new.idioma is not null and new.idioma not in ('es', 'en', 'fr') then
      raise exception 'La monografía interdisciplinaria se escribe en español, francés o inglés';
    end if;
  else
    new.asignatura2 := null;
    new.cursa2 := null;
  end if;
  if new.asignatura1 is not null and new.itinerario is null then
    raise exception 'Elegí el itinerario de la monografía';
  end if;

  -- Solo la coordinación cambia los datos de asignación
  if tg_op = 'UPDATE' and not es_coordinador() and (
       new.supervisor  is distinct from old.supervisor  or
       new.promocion   is distinct from old.promocion   or
       new.itinerario  is distinct from old.itinerario  or
       new.asignatura1 is distinct from old.asignatura1 or
       new.asignatura2 is distinct from old.asignatura2 or
       new.email       is distinct from old.email) then
    raise exception 'Solo la coordinación puede cambiar el docente, la promoción, las asignaturas o el correo del alumno';
  end if;

  cambia_doc  := new.supervisor is not null and (tg_op = 'INSERT' or new.supervisor is distinct from old.supervisor);
  cambia_asig := tg_op = 'UPDATE' and (new.asignatura1 is distinct from old.asignatura1
                                    or new.asignatura2 is distinct from old.asignatura2);

  -- El docente tiene que cubrir al menos una de las asignaturas
  if new.supervisor is not null and new.asignatura1 is not null and (cambia_doc or cambia_asig) then
    if not cubre(new.supervisor, new.asignatura1, new.asignatura2) then
      raise exception '% no supervisa ninguna de las asignaturas de este alumno', nombre_docente(new.supervisor);
    end if;
  end if;

  -- Y tener lugar en su cupo
  if cambia_doc then
    select cupo into v_cupo from docentes where email = new.supervisor;
    if v_cupo is null then
      raise exception '% todavía no indicó cuántas monografías puede seguir', nombre_docente(new.supervisor);
    end if;
    v_n := asignados_activos(new.supervisor, new.id);
    if v_n >= v_cupo then
      raise exception '% ya tiene el cupo completo (% de %)', nombre_docente(new.supervisor), v_n, v_cupo;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists alumnos_validar on alumnos;
create trigger alumnos_validar before insert or update on alumnos
  for each row execute function validar_alumno();

-- Registro automático en el historial.
create or replace function registrar_historial() returns trigger
language plpgsql security definer set search_path = public as $$
declare m text := nullif(trim(coalesce(new.motivo_cambio, '')), '');
begin
  if tg_op = 'INSERT' then
    insert into historial_alumno (alumno_id, cambio, motivo) values (new.id, 'Alta en el registro', m);
    if new.supervisor is not null then
      insert into historial_alumno (alumno_id, cambio, motivo)
      values (new.id, 'Asignado a ' || nombre_docente(new.supervisor), null);
    end if;
    if new.asignatura1 is not null then
      insert into historial_alumno (alumno_id, cambio, motivo)
      values (new.id, 'Asignaturas: ' || texto_asignaturas(new.itinerario, new.asignatura1, new.asignatura2), null);
    end if;
    return null;
  end if;
  if new.supervisor is distinct from old.supervisor then
    insert into historial_alumno (alumno_id, cambio, motivo)
    values (new.id, 'Docente: de ' || nombre_docente(old.supervisor) || ' a ' || nombre_docente(new.supervisor), m);
  end if;
  if new.itinerario is distinct from old.itinerario or new.asignatura1 is distinct from old.asignatura1
     or new.asignatura2 is distinct from old.asignatura2 then
    insert into historial_alumno (alumno_id, cambio, motivo)
    values (new.id, 'Asignaturas: de ' || texto_asignaturas(old.itinerario, old.asignatura1, old.asignatura2)
                 || ' a ' || texto_asignaturas(new.itinerario, new.asignatura1, new.asignatura2), m);
  end if;
  if new.promocion is distinct from old.promocion then
    insert into historial_alumno (alumno_id, cambio, motivo)
    values (new.id, 'Promoción: de ' || coalesce((select nombre from promociones where codigo = old.promocion), 'sin promoción')
                 || ' a ' || coalesce((select nombre from promociones where codigo = new.promocion), 'sin promoción'), m);
  end if;
  return null;
end $$;
drop trigger if exists alumnos_historial on alumnos;
create trigger alumnos_historial after insert or update on alumnos
  for each row execute function registrar_historial();

-- No se le puede quitar a un docente una asignatura que usa alguno de sus alumnos.
create or replace function cuidar_cobertura() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  select count(*) into n from alumnos a
  where a.supervisor = old.email and a.asignatura1 is not null
    and not cubre(old.email, a.asignatura1, a.asignatura2);
  if n > 0 then
    raise exception '% tiene % alumno(s) que dependen de esa asignatura. Reasignalos antes de quitarla', nombre_docente(old.email), n;
  end if;
  return null;
end $$;
drop trigger if exists docasig_cobertura on docente_asignaturas;
create trigger docasig_cobertura after delete on docente_asignaturas
  for each row execute function cuidar_cobertura();

-- ---------------------------------------------------------------------
-- 5. Permisos (RLS)
-- ---------------------------------------------------------------------

alter table asignaturas_ib      enable row level security;
alter table promociones         enable row level security;
alter table docente_asignaturas enable row level security;
alter table historial_alumno    enable row level security;

drop policy if exists asignaturas_leer on asignaturas_ib;
create policy asignaturas_leer on asignaturas_ib for select to authenticated using (true);
drop policy if exists asignaturas_coord on asignaturas_ib;
create policy asignaturas_coord on asignaturas_ib for all to authenticated
  using (es_coordinador()) with check (es_coordinador());

drop policy if exists promociones_leer on promociones;
create policy promociones_leer on promociones for select to authenticated using (true);
drop policy if exists promociones_coord on promociones;
create policy promociones_coord on promociones for all to authenticated
  using (es_coordinador()) with check (es_coordinador());

drop policy if exists docasig_leer on docente_asignaturas;
create policy docasig_leer on docente_asignaturas for select to authenticated
  using (es_docente() or email = (select supervisor from alumnos where id = mi_alumno()));
drop policy if exists docasig_coord on docente_asignaturas;
create policy docasig_coord on docente_asignaturas for all to authenticated
  using (es_coordinador()) with check (es_coordinador());

drop policy if exists historial_leer on historial_alumno;
create policy historial_leer on historial_alumno for select to authenticated
  using (supervisa(alumno_id) or alumno_id = mi_alumno());

-- Solo la coordinación da de alta y borra alumnos. El docente sigue
-- editando el nombre, el tema y la pregunta de sus alumnos.
drop policy if exists alumnos_crear on alumnos;
create policy alumnos_crear on alumnos for insert to authenticated
  with check (es_coordinador());
drop policy if exists alumnos_borrar on alumnos;
create policy alumnos_borrar on alumnos for delete to authenticated
  using (es_coordinador());

grant select, insert, update, delete on asignaturas_ib, promociones, docente_asignaturas to authenticated;
grant select on historial_alumno to authenticated;
revoke all on asignaturas_ib, promociones, docente_asignaturas, historial_alumno from anon;

-- ---------------------------------------------------------------------
-- 6. Datos iniciales
-- ---------------------------------------------------------------------

insert into asignaturas_ib (codigo, nombre, grupo, orden, transdisciplinaria) values
('LIT',  'Lengua A: Literatura',                            'Estudios de Lengua y Literatura', 10, false),
('LYL',  'Lengua A: Lengua y Literatura',                   'Estudios de Lengua y Literatura', 11, false),
('LB',   'Lengua B',                                        'Adquisición de Lenguas',          20, false),
('LC',   'Lenguas Clásicas',                                'Adquisición de Lenguas',          21, false),
('ASC',  'Antropología Social y Cultural',                  'Individuos y Sociedades',         30, false),
('ECO',  'Economía',                                        'Individuos y Sociedades',         31, false),
('FIL',  'Filosofía',                                       'Individuos y Sociedades',         32, false),
('GEO',  'Geografía',                                       'Individuos y Sociedades',         33, false),
('GEM',  'Gestión Empresarial',                             'Individuos y Sociedades',         34, false),
('HIS',  'Historia',                                        'Individuos y Sociedades',         35, false),
('POL',  'Política Global',                                 'Individuos y Sociedades',         36, false),
('PSI',  'Psicología',                                      'Individuos y Sociedades',         37, false),
('REL',  'Religiones del Mundo',                            'Individuos y Sociedades',         38, false),
('SDI',  'Sociedad Digital',                                'Individuos y Sociedades',         39, false),
('BIO',  'Biología',                                        'Ciencias',                        40, false),
('QUI',  'Química',                                         'Ciencias',                        41, false),
('INF',  'Informática',                                     'Ciencias',                        42, false),
('TD',   'Tecnología del Diseño',                           'Ciencias',                        43, false),
('FIS',  'Física',                                          'Ciencias',                        44, false),
('CDES', 'Ciencias del Deporte, el Ejercicio y la Salud',   'Ciencias',                        45, false),
('MAT',  'Matemáticas',                                     'Matemáticas',                     50, false),
('AV',   'Artes Visuales',                                  'Artes',                           60, false),
('CIN',  'Cine',                                            'Artes',                           61, false),
('DAN',  'Danza',                                           'Artes',                           62, false),
('MUS',  'Música',                                          'Artes',                           63, false),
('TEA',  'Teatro',                                          'Artes',                           64, false),
('SAS',  'Sistemas Ambientales y Sociedades',               'Transdisciplinarias',             70, true),
('LRT',  'Literatura y Representación Teatral',             'Transdisciplinarias',             71, true)
on conflict (codigo) do update set nombre = excluded.nombre, grupo = excluded.grupo,
  orden = excluded.orden, transdisciplinaria = excluded.transdisciplinaria;

insert into promociones (codigo, nombre) values
('M2027', 'Mayo 2027'),
('M2028', 'Mayo 2028')
on conflict (codigo) do nothing;
