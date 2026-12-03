-- =====================================================================
-- Registro de supervisión de Monografías IB (Informática)
-- Esquema relacional para Supabase (PostgreSQL)
--
-- Cómo usarlo: en Supabase, abrí "SQL Editor", pegá este archivo
-- completo y ejecutalo una sola vez. Después cargá el correo de la
-- coordinación con el bloque del final.
--
-- Roles:
--   coordinador  ve a todos los alumnos, autoriza docentes y asigna
--                supervisores (también puede supervisar alumnos propios).
--   docente      ve y registra solo a los alumnos que supervisa.
--   estudiante   ve su avance y escribe su reflexión y su propuesta.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- 1. Tablas de referencia (datos fijos de la guía del IB 2027)
-- ---------------------------------------------------------------------

-- Docentes autorizados. "coordinador" ve a todos los alumnos y
-- administra a los demás docentes.
create table if not exists docentes (
  email        text primary key check (email = lower(email)),
  nombre       text,
  coordinador  boolean not null default false,
  creado       timestamptz not null default now()
);

-- Los seis encuentros del modelo de supervisión, más "otra consulta".
create table if not exists tipos_encuentro (
  codigo       text primary key,
  orden        int  not null,
  nombre       text not null,
  descripcion  text not null,
  etapa        text,
  obligatoria  boolean not null default false,
  pedir        text[] not null default '{}',
  preguntas    text[] not null default '{}'
);

-- Criterios de evaluación A a E (total 30 puntos).
create table if not exists criterios (
  codigo       char(1) primary key,
  nombre       text not null,
  puntaje_max  int  not null,
  pregunta     text not null
);

-- Bandas de puntaje y su descriptor, por criterio.
create table if not exists niveles_criterio (
  criterio    char(1) not null references criterios(codigo) on delete cascade,
  desde       int not null,
  hasta       int not null,
  descriptor  text not null,
  primary key (criterio, desde),
  check (desde <= hasta)
);

-- ---------------------------------------------------------------------
-- 2. Tablas de trabajo
-- ---------------------------------------------------------------------

-- Cada alumno se identifica por el correo con el que inicia sesión.
create table if not exists alumnos (
  id          uuid primary key default gen_random_uuid(),
  email       text not null unique,
  codigo      text not null,
  nombre      text,
  tema        text,
  pregunta    text,
  supervisor  text not null references docentes(email) on update cascade on delete restrict,
  creado      timestamptz not null default now(),
  actualizado timestamptz not null default now()
);

-- Datos que ven solo el supervisor y la coordinación.
create index if not exists alumnos_supervisor_idx on alumnos(supervisor);

create table if not exists alumnos_privado (
  alumno_id  uuid primary key references alumnos(id) on delete cascade,
  semaforo   text check (semaforo in ('verde', 'amarillo', 'rojo')),
  notas      text
);

-- Cada consulta o sesión de reflexión.
create table if not exists encuentros (
  id              uuid primary key default gen_random_uuid(),
  alumno_id       uuid not null references alumnos(id) on delete cascade,
  fecha           date not null,
  tipo            text not null references tipos_encuentro(codigo),
  duracion_min    int  not null default 0 check (duracion_min between 0 and 600),
  temas           text,
  sugerencias     text,
  material        text,
  enlace          text,
  proximos        text,
  proxima_fecha   date,
  registrado_rpf  boolean not null default false,
  pedidos         jsonb not null default '{}'::jsonb,
  autor           text default lower(auth.jwt() ->> 'email'),
  creado          timestamptz not null default now()
);
create index if not exists encuentros_alumno_idx on encuentros(alumno_id, fecha);

-- Estimación de cada criterio en cada encuentro (una fila por criterio).
-- Así queda el historial: cada encuentro guarda su propia estimación.
create table if not exists estimaciones (
  encuentro_id  uuid not null references encuentros(id) on delete cascade,
  criterio      char(1) not null references criterios(codigo),
  puntaje       int not null check (puntaje >= 0),
  comentario    text,
  primary key (encuentro_id, criterio)
);

-- Entradas del espacio de reflexión que escribe el alumno.
create table if not exists reflexiones (
  id          uuid primary key default gen_random_uuid(),
  alumno_id   uuid not null references alumnos(id) on delete cascade,
  fecha       date not null default current_date,
  texto       text not null check (length(texto) between 1 and 20000),
  creado      timestamptz not null default now(),
  actualizado timestamptz not null default now()
);
create index if not exists reflexiones_alumno_idx on reflexiones(alumno_id, fecha);

-- Formulario "Del área a la pregunta" (una propuesta por alumno).
create table if not exists propuestas_pi (
  alumno_id   uuid primary key references alumnos(id) on delete cascade,
  datos       jsonb not null default '{}'::jsonb,
  actualizado timestamptz not null default now()
);

-- El puntaje no puede superar el máximo del criterio.
create or replace function validar_puntaje() returns trigger
language plpgsql as $$
declare maximo int;
begin
  select puntaje_max into maximo from criterios where codigo = new.criterio;
  if new.puntaje > maximo then
    raise exception 'El criterio % admite como máximo % puntos', new.criterio, maximo;
  end if;
  return new;
end $$;
drop trigger if exists estimaciones_validar on estimaciones;
create trigger estimaciones_validar before insert or update on estimaciones
  for each row execute function validar_puntaje();

-- Fecha de actualización automática.
create or replace function tocar_actualizado() returns trigger
language plpgsql as $$ begin new.actualizado = now(); return new; end $$;
drop trigger if exists alumnos_tocar on alumnos;
create trigger alumnos_tocar before update on alumnos for each row execute function tocar_actualizado();
drop trigger if exists reflexiones_tocar on reflexiones;
create trigger reflexiones_tocar before update on reflexiones for each row execute function tocar_actualizado();
drop trigger if exists propuestas_tocar on propuestas_pi;
create trigger propuestas_tocar before update on propuestas_pi for each row execute function tocar_actualizado();

-- ---------------------------------------------------------------------
-- 3. Roles: quién es docente y qué alumno es la persona conectada
-- ---------------------------------------------------------------------

create or replace function mi_email() returns text
language sql stable as $$ select lower(coalesce(auth.jwt() ->> 'email', '')); $$;

create or replace function es_docente() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from docentes where email = mi_email());
$$;

create or replace function es_coordinador() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from docentes where email = mi_email() and coordinador);
$$;

-- ¿La persona conectada puede ver y editar el seguimiento de este alumno?
create or replace function supervisa(alumno uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select es_coordinador() or exists (
    select 1 from alumnos a join docentes d on d.email = a.supervisor
    where a.id = alumno and d.email = mi_email());
$$;

create or replace function mi_alumno() returns uuid
language sql stable security definer set search_path = public as $$
  select id from alumnos where lower(email) = mi_email();
$$;

create or replace function mi_rol() returns text
language sql stable security definer set search_path = public as $$
  select case
    when es_coordinador() then 'coordinador'
    when es_docente() then 'docente'
    when mi_alumno() is not null then 'estudiante'
    else null
  end;
$$;

revoke all on function mi_email(), es_docente(), es_coordinador(), supervisa(uuid), mi_alumno(), mi_rol() from public, anon;
grant execute on function mi_email(), es_docente(), es_coordinador(), supervisa(uuid), mi_alumno(), mi_rol() to authenticated;

-- ---------------------------------------------------------------------
-- Cuentas: estado y blanqueo de clave (solo coordinación)
-- ---------------------------------------------------------------------

-- Estado de la cuenta de cada docente y alumno del registro.
create or replace function estado_cuentas()
returns table (email text, confirmada boolean, ultimo_ingreso timestamptz, debe_cambiar boolean)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not es_coordinador() then
    raise exception 'Solo la coordinación puede ver el estado de las cuentas';
  end if;
  return query
    select lower(u.email)::text, u.email_confirmed_at is not null, u.last_sign_in_at,
           coalesce((u.raw_user_meta_data ->> 'debe_cambiar_clave')::boolean, false)
    from auth.users u
    where lower(u.email) in (select d.email from docentes d union select lower(a.email) from alumnos a);
end $$;

-- Pone una clave provisoria, confirma la cuenta, cierra sus sesiones
-- abiertas y obliga a elegir una clave nueva al entrar.
-- Devuelve 'ok' o 'sin_cuenta' (la persona todavía no tocó "Crear cuenta").
create or replace function blanquear_clave(p_email text, p_clave text) returns text
language plpgsql volatile security definer set search_path = public, extensions, auth as $$
declare v_id uuid;
begin
  if not es_coordinador() then
    raise exception 'Solo la coordinación puede blanquear claves';
  end if;
  if lower(p_email) = mi_email() then
    raise exception 'Para cambiar tu propia clave usá “Olvidé mi contraseña”';
  end if;
  if not exists (select 1 from docentes where email = lower(p_email))
     and not exists (select 1 from alumnos where lower(email) = lower(p_email)) then
    raise exception 'Ese correo no es de un docente ni de un alumno del registro';
  end if;
  if length(coalesce(p_clave, '')) < 8 then
    raise exception 'La clave provisoria debe tener al menos 8 caracteres';
  end if;
  update auth.users
     set encrypted_password = crypt(p_clave, gen_salt('bf', 10)),
         email_confirmed_at = coalesce(email_confirmed_at, now()),
         raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || '{"debe_cambiar_clave": true}'::jsonb,
         updated_at = now()
   where lower(email) = lower(p_email)
  returning id into v_id;
  if v_id is null then
    return 'sin_cuenta';
  end if;
  delete from auth.sessions where user_id = v_id;
  return 'ok';
end $$;

revoke all on function estado_cuentas(), blanquear_clave(text, text) from public, anon;
grant execute on function estado_cuentas(), blanquear_clave(text, text) to authenticated;

-- ¿Este correo está cargado como docente o alumno? Se usa en la pantalla
-- de ingreso para avisar ANTES de crear la cuenta. Solo responde sí/no.
create or replace function correo_habilitado(p_email text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from docentes where email = lower(trim(p_email)))
      or exists (select 1 from alumnos where lower(email) = lower(trim(p_email)));
$$;
revoke all on function correo_habilitado(text) from public;
grant execute on function correo_habilitado(text) to anon, authenticated;

-- Siempre tiene que quedar al menos un coordinador.
create or replace function cuidar_coordinador() returns trigger
language plpgsql as $$
begin
  if (tg_op = 'DELETE' and old.coordinador) or (tg_op = 'UPDATE' and old.coordinador and not new.coordinador) then
    if not exists (select 1 from docentes where coordinador and email <> old.email) then
      raise exception 'Tiene que quedar al menos una persona con rol de coordinación';
    end if;
  end if;
  return coalesce(new, old);
end $$;
drop trigger if exists docentes_cuidar on docentes;
create trigger docentes_cuidar before update or delete on docentes
  for each row execute function cuidar_coordinador();

-- ---------------------------------------------------------------------
-- 4. Reglas de acceso por fila (RLS)
--    Coordinación: ve y edita todo; administra docentes.
--    Docente: ve y edita solo a sus alumnos (supervisor = su correo).
--    Estudiante: ve solo lo suyo; escribe solo sus reflexiones y su
--    propuesta de pregunta. Nunca ve alumnos_privado.
-- ---------------------------------------------------------------------

alter table docentes          enable row level security;
alter table tipos_encuentro   enable row level security;
alter table criterios         enable row level security;
alter table niveles_criterio  enable row level security;
alter table alumnos           enable row level security;
alter table alumnos_privado   enable row level security;
alter table encuentros        enable row level security;
alter table estimaciones      enable row level security;
alter table reflexiones       enable row level security;
alter table propuestas_pi     enable row level security;

-- docentes: los docentes ven la lista; el alumno ve solo a su supervisor;
-- solo la coordinación agrega, edita o quita docentes.
drop policy if exists docentes_leer on docentes;
create policy docentes_leer on docentes for select to authenticated
  using (es_docente() or email = (select supervisor from alumnos where id = mi_alumno()));
drop policy if exists docentes_coord on docentes;
create policy docentes_coord on docentes for all to authenticated
  using (es_coordinador()) with check (es_coordinador());

drop policy if exists ref_tipos on tipos_encuentro;
create policy ref_tipos on tipos_encuentro for select to authenticated using (true);
drop policy if exists ref_criterios on criterios;
create policy ref_criterios on criterios for select to authenticated using (true);
drop policy if exists ref_niveles on niveles_criterio;
create policy ref_niveles on niveles_criterio for select to authenticated using (true);

-- alumnos: un docente solo puede crear alumnos a su nombre y no puede
-- pasárselos a otro docente; la coordinación puede asignar a cualquiera.
drop policy if exists alumnos_leer on alumnos;
create policy alumnos_leer on alumnos for select to authenticated
  using (supervisa(id) or id = mi_alumno());
drop policy if exists alumnos_crear on alumnos;
create policy alumnos_crear on alumnos for insert to authenticated
  with check (es_coordinador() or (es_docente() and supervisor = mi_email()));
drop policy if exists alumnos_editar on alumnos;
create policy alumnos_editar on alumnos for update to authenticated
  using (supervisa(id)) with check (es_coordinador() or supervisor = mi_email());
drop policy if exists alumnos_borrar on alumnos;
create policy alumnos_borrar on alumnos for delete to authenticated
  using (supervisa(id));

drop policy if exists privado_supervisor on alumnos_privado;
create policy privado_supervisor on alumnos_privado for all to authenticated
  using (supervisa(alumno_id)) with check (supervisa(alumno_id));

drop policy if exists encuentros_leer on encuentros;
create policy encuentros_leer on encuentros for select to authenticated
  using (supervisa(alumno_id) or alumno_id = mi_alumno());
drop policy if exists encuentros_supervisor on encuentros;
create policy encuentros_supervisor on encuentros for all to authenticated
  using (supervisa(alumno_id)) with check (supervisa(alumno_id));

drop policy if exists estimaciones_leer on estimaciones;
create policy estimaciones_leer on estimaciones for select to authenticated
  using (exists (select 1 from encuentros e where e.id = encuentro_id
                 and (supervisa(e.alumno_id) or e.alumno_id = mi_alumno())));
drop policy if exists estimaciones_supervisor on estimaciones;
create policy estimaciones_supervisor on estimaciones for all to authenticated
  using (exists (select 1 from encuentros e where e.id = encuentro_id and supervisa(e.alumno_id)))
  with check (exists (select 1 from encuentros e where e.id = encuentro_id and supervisa(e.alumno_id)));

drop policy if exists reflexiones_leer on reflexiones;
create policy reflexiones_leer on reflexiones for select to authenticated
  using (supervisa(alumno_id) or alumno_id = mi_alumno());
drop policy if exists reflexiones_alumno_insertar on reflexiones;
create policy reflexiones_alumno_insertar on reflexiones for insert to authenticated
  with check (alumno_id = mi_alumno());
drop policy if exists reflexiones_alumno_editar on reflexiones;
create policy reflexiones_alumno_editar on reflexiones for update to authenticated
  using (alumno_id = mi_alumno()) with check (alumno_id = mi_alumno());
drop policy if exists reflexiones_alumno_borrar on reflexiones;
create policy reflexiones_alumno_borrar on reflexiones for delete to authenticated
  using (alumno_id = mi_alumno());

drop policy if exists propuestas_leer on propuestas_pi;
create policy propuestas_leer on propuestas_pi for select to authenticated
  using (supervisa(alumno_id) or alumno_id = mi_alumno());
drop policy if exists propuestas_alumno_insertar on propuestas_pi;
create policy propuestas_alumno_insertar on propuestas_pi for insert to authenticated
  with check (alumno_id = mi_alumno());
drop policy if exists propuestas_alumno_editar on propuestas_pi;
create policy propuestas_alumno_editar on propuestas_pi for update to authenticated
  using (alumno_id = mi_alumno()) with check (alumno_id = mi_alumno());

-- Permisos de tabla para quien inició sesión. Lo que ve cada uno lo
-- deciden las reglas de arriba. Quien no inició sesión (anon) no ve nada.
grant usage on schema public to authenticated;
grant select, insert, update, delete on
  docentes, alumnos, alumnos_privado, encuentros, estimaciones, reflexiones, propuestas_pi
  to authenticated;
grant select on tipos_encuentro, criterios, niveles_criterio to authenticated;
revoke all on
  docentes, tipos_encuentro, criterios, niveles_criterio, alumnos, alumnos_privado,
  encuentros, estimaciones, reflexiones, propuestas_pi
  from anon;

-- ---------------------------------------------------------------------
-- 5. Datos de referencia
-- ---------------------------------------------------------------------

insert into tipos_encuentro (codigo, orden, nombre, descripcion, etapa, obligatoria, pedir, preguntas) values
('c1', 1, 'Consulta 1', 'Ideas iniciales', 'Etapa 1 · Tema y pregunta', false,
  array['2 o 3 ideas de tema','Primeras lecturas o fuentes consultadas','Inicio del espacio de reflexión'],
  array['¿Qué originó tu interés en este tema?','¿Qué leíste hasta ahora? ¿Qué te sorprendió?','¿Es un problema de Informática o de otra disciplina?','¿Esto es investigar o construir un producto?','¿Cómo vas a organizar tu espacio de reflexión?']),
('c2', 2, 'Consulta 2', 'Recursos y PI', 'Etapa 1 · Tema y pregunta', false,
  array['Pregunta de investigación provisoria','3 a 5 fuentes académicas','Variables y métricas a usar'],
  array['¿Qué vas a cambiar y qué vas a medir?','¿Qué significa exactamente “mejor” en tu pregunta?','¿Hay fuentes suficientes para responderla?','¿Tenés el equipo, los datos y el tiempo para hacerlo?','¿Necesitás reformular la pregunta para que permita un análisis?']),
('r1', 3, 'Reflexión 1', 'Primera sesión', 'Etapa 1 · Tema y pregunta', true,
  array['Propuesta: pregunta, variables, métricas y método','Cronograma de investigación y redacción','Fragmentos del espacio de reflexión'],
  array['¿Por qué te interesa este tema y por qué es importante?','¿Qué teoría o conceptos sostienen tu investigación?','¿Qué métodos vas a usar y por qué son adecuados?','¿Hay cuestiones éticas o de licencias de datos para tener en cuenta?','¿Cuáles son tus próximos pasos y cuándo empezás a redactar?']),
('r2', 4, 'Reflexión 2', 'Sesión intermedia', 'Etapa 2 · Investigación y redacción', true,
  array['Datos obtenidos o resultados preliminares','Un fragmento escrito (introducción o metodología)','Bibliografía actualizada','Registro de obstáculos y decisiones'],
  array['¿Qué obstáculos encontraste y cómo los resolviste?','¿Cambió tu pregunta o tu forma de entender el tema?','¿Tus métodos están funcionando? ¿Qué ajustarías?','¿Qué argumento vas a sostener en la monografía?','¿Cómo evaluaste la fiabilidad de tus fuentes y tus datos?']),
('c3', 5, 'Consulta 3', 'Borrador completo', 'Etapa 2 · Investigación y redacción', false,
  array['Borrador completo, con tiempo para leerlo','Cómputo de palabras','Bibliografía completa'],
  array['¿Tu pregunta es igual en la página del título, la introducción y la conclusión?','No sé si entiendo tu argumento en este punto: ¿qué quisiste decir?','¿Estás seguro de que tus datos y cálculos son precisos?','¿Seguro que esto debe ir en un apéndice?','¿Tu conclusión incluye todos tus hallazgos pertinentes?']),
('r3', 6, 'Reflexión 3', 'Entrevista final', 'Etapa 3 · Versión final', true,
  array['Versión final limpia en PDF','Fragmentos del espacio de reflexión que muestren la evolución del proceso','Ideas para el comentario de reflexión de 500 palabras'],
  array['¿Qué decisión cambiarías si empezaras de nuevo?','¿En qué momento cambió tu forma de ver el problema?','¿Qué habilidad nueva vas a usar en otra materia o en la universidad?','¿Cómo sabés que tus conclusiones son fiables?','¿Podés afirmar que todo el trabajo es de tu autoría?']),
('otra', 7, 'Otra consulta', 'Reunión de apoyo', null, false, '{}', '{}')
on conflict (codigo) do update set orden = excluded.orden, nombre = excluded.nombre, descripcion = excluded.descripcion,
  etapa = excluded.etapa, obligatoria = excluded.obligatoria, pedir = excluded.pedir, preguntas = excluded.preguntas;

insert into criterios (codigo, nombre, puntaje_max, pregunta) values
('A', 'Marco para la monografía', 6, '¿La pregunta de investigación, los métodos y la estructura forman un marco eficaz?'),
('B', 'Conocimiento y comprensión', 6, '¿Se demuestran conocimiento y comprensión del tema?'),
('C', 'Análisis y argumentación', 6, '¿Se analiza la información y se formula una argumentación coherente?'),
('D', 'Discusión y evaluación', 8, '¿Se discuten los hallazgos y se evalúa la monografía?'),
('E', 'Reflexión', 4, '¿Se evalúa el efecto de la experiencia en la manera de aprender del alumno? (solo el comentario de 500 palabras)')
on conflict (codigo) do update set nombre = excluded.nombre, puntaje_max = excluded.puntaje_max, pregunta = excluded.pregunta;

insert into niveles_criterio (criterio, desde, hasta, descriptor) values
('A',1,2,'Pregunta poco pertinente, poco clara o sin delimitar. Métodos mayormente inadecuados. Estructura que no respalda la comunicación.'),
('A',3,4,'Pregunta pertinente y clara, pero parcialmente delimitada. Métodos mayormente adecuados, explicados y aplicados con eficacia parcial. Estructura que respalda algunos aspectos.'),
('A',5,6,'Pregunta pertinente, clara y bien delimitada. Métodos adecuados, explicados y aplicados con eficacia. Estructura que respalda eficazmente la comunicación.'),
('B',1,2,'Materiales de investigación poco pertinentes. Terminología imprecisa o muy limitada. Conceptos no pertinentes o explicados superficialmente.'),
('B',3,4,'Materiales pertinentes que establecen cierto conocimiento. Cierta terminología usada con precisión. Algunos conceptos explicados y usados con eficacia parcial.'),
('B',5,6,'Materiales exhaustivos y pertinentes. Terminología precisa y coherente. Conceptos pertinentes explicados y usados con eficacia.'),
('C',1,2,'La monografía es descriptiva, no analítica. Argumentación parcial.'),
('C',3,4,'Análisis parcialmente eficaz, con ciertos hallazgos pertinentes. Argumentación parcialmente coherente entre pregunta, hallazgos y conclusiones.'),
('C',5,6,'Análisis eficaz que produce sistemáticamente hallazgos pertinentes. Argumentación clara y constante entre pregunta, hallazgos y conclusiones.'),
('D',1,2,'Se describe la importancia de los hallazgos sin mencionar las pruebas. Evaluación parcial, sin puntos fuertes ni limitaciones.'),
('D',3,4,'Discusión parcialmente equilibrada, a veces apoyada en pruebas adecuadas. Se indican ciertos puntos fuertes y limitaciones.'),
('D',5,6,'Discusión equilibrada, a menudo apoyada en pruebas adecuadas. Se describen los puntos fuertes y las limitaciones pertinentes.'),
('D',7,8,'Discusión equilibrada, plenamente apoyada en pruebas adecuadas. Se explican los puntos fuertes y las limitaciones pertinentes.'),
('E',1,1,'Reflexión descriptiva. El crecimiento se limita a describir el proceso, sin transferencia.'),
('E',2,2,'Reflexión descriptiva con algunos ejemplos específicos. A veces muestra crecimiento y transferencia.'),
('E',3,3,'Reflexión parcialmente evaluativa con ejemplos específicos. A menudo muestra crecimiento y transferencia.'),
('E',4,4,'Reflexión sistemáticamente evaluativa con ejemplos específicos. Muestra sistemáticamente crecimiento y transferencia.')
on conflict (criterio, desde) do update set hasta = excluded.hasta, descriptor = excluded.descriptor;

-- ---------------------------------------------------------------------
-- 6. Vista útil para consultas en clase: evolución de criterios
-- ---------------------------------------------------------------------
create or replace view evolucion_criterios with (security_invoker = true) as
select a.codigo as alumno, a.supervisor, e.fecha, t.nombre as encuentro, es.criterio, es.puntaje, c.puntaje_max
from estimaciones es
join encuentros e on e.id = es.encuentro_id
join alumnos a on a.id = e.alumno_id
join tipos_encuentro t on t.codigo = e.tipo
join criterios c on c.codigo = es.criterio
order by a.codigo, e.fecha, es.criterio;
grant select on evolucion_criterios to authenticated;
revoke all on evolucion_criterios from anon;

-- ---------------------------------------------------------------------
-- 7. COORDINACIÓN: reemplazá el correo y el nombre y ejecutá esta línea.
--    A los demás docentes los agregás desde la página (Panel → Docentes).
-- ---------------------------------------------------------------------
-- insert into docentes (email, nombre, coordinador) values ('tu.correo@colegio.edu.ar', 'Tu nombre', true);
