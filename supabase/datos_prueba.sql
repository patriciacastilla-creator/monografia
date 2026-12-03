-- =====================================================================
-- Seguimiento de Monografía IB · Datos de prueba
-- Un "Docente de prueba" y cuatro alumnos de prueba, uno por color de
-- estado (Al día, Aceptable, En riesgo, Crítico). Las fechas se calculan
-- desde hoy, así que los colores coinciden el día que se ejecuta.
-- Todos los correos terminan en ".prueba@example.com".
--
-- Para BORRAR los datos de prueba, ejecutá solo estas dos líneas:
--   delete from alumnos  where email like '%.prueba@example.com';
--   delete from docentes where email = 'docente.prueba@example.com';
-- =====================================================================

delete from alumnos  where email like '%.prueba@example.com';
delete from docentes where email = 'docente.prueba@example.com';

insert into docentes (email, nombre, coordinador, cupo)
values ('docente.prueba@example.com', 'Docente de prueba', false, 5);
insert into docente_asignaturas (email, asignatura) values
('docente.prueba@example.com', 'INF'),
('docente.prueba@example.com', 'MAT'),
('docente.prueba@example.com', 'BIO');

do $$
declare
  a uuid;
  e uuid;
  hoy14 timestamptz := date_trunc('day', now()) + interval '17 hours'; -- 14:00 de Buenos Aires
begin
  -- 1 · Al día: criterios al 60 % o más y próximo encuentro en 12 días
  insert into alumnos (email, codigo, nombre, supervisor, promocion, itinerario, asignatura1, cursa1, idioma, tema, pregunta)
  values ('alumno1.prueba@example.com', 'Prueba 1', 'Al día (ejemplo)', 'docente.prueba@example.com', 'M2027', 'asignatura', 'INF', true, 'es',
          'Algoritmos de ordenamiento', '¿En qué medida el tamaño de la entrada afecta el tiempo de ejecución de Quicksort frente a Mergesort?')
  returning id into a;
  insert into encuentros (alumno_id, fecha, tipo, duracion_min, temas) values
    (a, current_date - 40, 'c1', 20, 'Ideas iniciales'),
    (a, current_date - 25, 'c2', 20, 'Recursos y pregunta');
  insert into encuentros (alumno_id, fecha, tipo, duracion_min, temas, registrado_rpf)
    values (a, current_date - 10, 'r1', 30, 'Primera sesión de reflexión', true) returning id into e;
  insert into estimaciones (encuentro_id, criterio, puntaje) values (e, 'A', 5), (e, 'B', 4), (e, 'C', 4), (e, 'D', 5);
  insert into agenda (alumno_id, tipo, inicio, duracion_min, lugar) values (a, 'c3', hoy14 + interval '12 days', 30, 'Aula 12');

  -- 2 · Aceptable: criterios A y B al 50 % y la Reflexión 2 dentro de 3 días
  insert into alumnos (email, codigo, nombre, supervisor, promocion, itinerario, asignatura1, asignatura2, cursa1, cursa2, idioma, tema)
  values ('alumno2.prueba@example.com', 'Prueba 2', 'Aceptable (ejemplo)', 'docente.prueba@example.com', 'M2027', 'interdisciplinario', 'INF', 'MAT', true, false, 'es',
          'Modelos de predicción del clima')
  returning id into a;
  insert into encuentros (alumno_id, fecha, tipo, duracion_min, temas) values
    (a, current_date - 40, 'c1', 20, 'Ideas iniciales'),
    (a, current_date - 25, 'c2', 20, 'Recursos y pregunta');
  insert into encuentros (alumno_id, fecha, tipo, duracion_min, temas, registrado_rpf)
    values (a, current_date - 10, 'r1', 30, 'Primera sesión de reflexión', true) returning id into e;
  insert into estimaciones (encuentro_id, criterio, puntaje) values (e, 'A', 3), (e, 'B', 3), (e, 'C', 4), (e, 'D', 5);
  insert into agenda (alumno_id, tipo, inicio, duracion_min, lugar) values (a, 'r2', hoy14 + interval '3 days', 30, 'Aula 12');

  -- 3 · En riesgo: criterio A al 33 % y la Consulta 3 pasó hace 5 días sin registrar
  insert into alumnos (email, codigo, nombre, supervisor, promocion, itinerario, asignatura1, cursa1, idioma, tema)
  values ('alumno3.prueba@example.com', 'Prueba 3', 'En riesgo (ejemplo)', 'docente.prueba@example.com', 'M2027', 'asignatura', 'BIO', true, 'es',
          'Efecto de la luz en la germinación')
  returning id into a;
  insert into encuentros (alumno_id, fecha, tipo, duracion_min, temas) values
    (a, current_date - 45, 'c1', 20, 'Ideas iniciales'),
    (a, current_date - 30, 'c2', 20, 'Recursos y pregunta');
  insert into encuentros (alumno_id, fecha, tipo, duracion_min, temas, registrado_rpf)
    values (a, current_date - 15, 'r1', 30, 'Primera sesión de reflexión', true) returning id into e;
  insert into estimaciones (encuentro_id, criterio, puntaje) values (e, 'A', 2), (e, 'B', 3), (e, 'C', 3), (e, 'D', 4);
  insert into agenda (alumno_id, tipo, inicio, duracion_min, lugar) values (a, 'c3', hoy14 - interval '5 days', 30, 'Aula 12');

  -- 4 · Crítico: la Reflexión 1 (obligatoria) pasó hace 12 días sin registrar
  insert into alumnos (email, codigo, nombre, supervisor, promocion, itinerario, asignatura1, cursa1, idioma)
  values ('alumno4.prueba@example.com', 'Prueba 4', 'Crítico (ejemplo)', 'docente.prueba@example.com', 'M2027', 'asignatura', 'MAT', true, 'es')
  returning id into a;
  insert into encuentros (alumno_id, fecha, tipo, duracion_min, temas) values (a, current_date - 60, 'c1', 20, 'Ideas iniciales');
  insert into agenda (alumno_id, tipo, inicio, duracion_min, lugar) values (a, 'r1', hoy14 - interval '12 days', 30, 'Aula 12');
end $$;

select a.codigo, a.nombre, a.supervisor,
       (select count(*) from encuentros e where e.alumno_id = a.id) as encuentros,
       (select count(*) from agenda g where g.alumno_id = a.id) as agenda
from alumnos a where a.email like '%.prueba@example.com' order by a.codigo;
