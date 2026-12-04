-- =====================================================================
-- Etapa 8: versión en inglés de los criterios de cada promoción.
-- Columnas *_en opcionales: si están vacías, la página muestra el español.
-- Se puede ejecutar más de una vez.
-- =====================================================================

alter table criterios_promo add column if not exists nombre_en text;
alter table criterios_promo add column if not exists pregunta_en text;
alter table niveles_promo add column if not exists descriptor_en text;
alter table letras_promo add column if not exists descriptor_en text;

-- Copiar criterios: también copia la versión en inglés.
create or replace function copiar_criterios(p_origen text, p_destino text) returns int
language plpgsql volatile security definer set search_path = public as $$
declare n int;
begin
  if not es_coordinador() then raise exception 'Solo la coordinación puede copiar criterios'; end if;
  if p_origen = p_destino then raise exception 'Elegí otra promoción para copiar'; end if;
  delete from letras_promo where promocion = p_destino;
  delete from criterios_promo where promocion = p_destino;
  if p_origen is null then
    insert into criterios_promo (promocion, codigo, orden, nombre, puntaje_max, pregunta)
      select p_destino, trim(codigo), row_number() over (order by codigo), nombre, puntaje_max, pregunta from criterios;
    insert into niveles_promo (promocion, criterio, desde, hasta, descriptor)
      select p_destino, trim(criterio), desde, hasta, descriptor from niveles_criterio;
  else
    insert into criterios_promo (promocion, codigo, orden, nombre, puntaje_max, pregunta, nombre_en, pregunta_en)
      select p_destino, codigo, orden, nombre, puntaje_max, pregunta, nombre_en, pregunta_en from criterios_promo where promocion = p_origen;
    insert into niveles_promo (promocion, criterio, desde, hasta, descriptor, descriptor_en)
      select p_destino, criterio, desde, hasta, descriptor, descriptor_en from niveles_promo where promocion = p_origen;
    insert into letras_promo (promocion, letra, descriptor, descriptor_en)
      select p_destino, letra, descriptor, descriptor_en from letras_promo where promocion = p_origen;
  end if;
  select count(*) into n from criterios_promo where promocion = p_destino;
  return n;
end $$;

-- Guardar el juego completo (con la versión en inglés).
create or replace function guardar_criterios(p_promo text, p_crit jsonb, p_letras jsonb) returns int
language plpgsql volatile security definer set search_path = public as $$
declare c jsonb; b jsonb; i int := 0; l text; v jsonb;
begin
  if not es_coordinador() then raise exception 'Solo la coordinación puede cambiar los criterios'; end if;
  if promo_finalizada(p_promo) or promo_con_estimaciones(p_promo) then
    raise exception 'Los criterios de esta promoción están fijos: ya tiene correcciones cargadas o está finalizada';
  end if;
  delete from criterios_promo where promocion = p_promo;
  for c in select * from jsonb_array_elements(p_crit) loop
    i := i + 1;
    insert into criterios_promo (promocion, codigo, orden, nombre, puntaje_max, pregunta, nombre_en, pregunta_en)
      values (p_promo, c->>'codigo', i, c->>'nombre', (c->>'puntaje_max')::int, nullif(c->>'pregunta', ''),
              nullif(c->>'nombre_en', ''), nullif(c->>'pregunta_en', ''));
    for b in select * from jsonb_array_elements(c->'bandas') loop
      insert into niveles_promo (promocion, criterio, desde, hasta, descriptor, descriptor_en)
        values (p_promo, c->>'codigo', (b->>'desde')::int, (b->>'hasta')::int, b->>'descriptor', nullif(b->>'descriptor_en', ''));
    end loop;
  end loop;
  -- p_letras: {"A": {"es": "...", "en": "..."}} o {"A": "..."}
  for l in select * from jsonb_object_keys(coalesce(p_letras, '{}'::jsonb)) loop
    v := p_letras->l;
    insert into letras_promo (promocion, letra, descriptor, descriptor_en)
      values (p_promo, l, case when jsonb_typeof(v) = 'object' then v->>'es' else p_letras->>l end,
              case when jsonb_typeof(v) = 'object' then nullif(v->>'en', '') else null end)
      on conflict (promocion, letra) do update set descriptor = excluded.descriptor, descriptor_en = excluded.descriptor_en;
  end loop;
  return (select count(*) from criterios_promo where promocion = p_promo);
end $$;

-- Punto de partida: versión en inglés (resumida) para los criterios de la base,
-- solo donde el texto en español es el de la base y todavía no hay inglés.
select set_config('app.semilla', 'si', false);
update criterios_promo c set nombre_en = x.n, pregunta_en = x.q
from (values
  ('A', 'Marco para la monografía', 'Framework for the essay', 'Do the research question, the methods and the structure form an effective framework?'),
  ('B', 'Conocimiento y comprensión', 'Knowledge and understanding', 'Are knowledge and understanding of the topic demonstrated?'),
  ('C', 'Análisis y argumentación', 'Analysis and line of argument', 'Is the information analysed and is a coherent line of argument developed?'),
  ('D', 'Discusión y evaluación', 'Discussion and evaluation', 'Are the findings discussed and is the essay evaluated?'),
  ('E', 'Reflexión', 'Reflection', 'Is the effect of the experience on the student’s learning evaluated? (only the 500-word reflection)')
) as x(k, es, n, q)
where c.codigo = x.k and c.nombre = x.es and c.nombre_en is null;

update niveles_promo n set descriptor_en = x.d
from (values
  ('A', 1, 'Question of little relevance, unclear or unfocused. Mostly unsuitable methods. Structure that does not support communication.'),
  ('A', 3, 'Relevant and clear question, but only partly focused. Mostly suitable methods, explained and applied with partial effectiveness. Structure that supports some aspects.'),
  ('A', 5, 'Relevant, clear and well-focused question. Suitable methods, explained and applied effectively. Structure that effectively supports communication.'),
  ('B', 1, 'Research materials of little relevance. Imprecise or very limited terminology. Concepts not relevant or explained superficially.'),
  ('B', 3, 'Relevant materials that establish some knowledge. Some terminology used accurately. Some concepts explained and used with partial effectiveness.'),
  ('B', 5, 'Thorough and relevant materials. Accurate and consistent terminology. Relevant concepts explained and used effectively.'),
  ('C', 1, 'The essay is descriptive, not analytical. Partial line of argument.'),
  ('C', 3, 'Partly effective analysis, with some relevant findings. Partly coherent argument linking question, findings and conclusions.'),
  ('C', 5, 'Effective analysis that consistently produces relevant findings. Clear and sustained argument linking question, findings and conclusions.'),
  ('D', 1, 'The significance of the findings is described without mentioning evidence. Partial evaluation, without strengths or limitations.'),
  ('D', 3, 'Partly balanced discussion, sometimes supported by suitable evidence. Some strengths and limitations are indicated.'),
  ('D', 5, 'Balanced discussion, often supported by suitable evidence. Relevant strengths and limitations are described.'),
  ('D', 7, 'Balanced discussion, fully supported by suitable evidence. Relevant strengths and limitations are explained.'),
  ('E', 1, 'Descriptive reflection. Growth is limited to describing the process, without transfer.'),
  ('E', 2, 'Descriptive reflection with some specific examples. Sometimes shows growth and transfer.'),
  ('E', 3, 'Partly evaluative reflection with specific examples. Often shows growth and transfer.'),
  ('E', 4, 'Consistently evaluative reflection with specific examples. Consistently shows growth and transfer.')
) as x(k, desde, d)
where n.criterio = x.k and n.desde = x.desde and n.descriptor_en is null
  and n.descriptor = (select descriptor from niveles_criterio b where trim(b.criterio) = x.k and b.desde = x.desde);

update letras_promo l set descriptor_en = x.d
from (values
  ('A', 'Effective research and a well-focused question; excellent knowledge of the topic; skilful analysis and an argument sustained by evidence; the research is critically evaluated. Evaluative reflection, with explicit growth and transfer.'),
  ('B', 'Adequate research and an explorable question; good knowledge of the topic; coherent conclusions and a reasoned argument, often with evidence; some critical evaluation. Clear reflection, with signs of growth.'),
  ('C', 'Some research, but the question is not always explorable; generally relevant knowledge; partly relevant analysis and discussion more descriptive than analytical; an attempt at evaluation. Reflection with some signs of growth.'),
  ('D', 'Lacks thorough research and the question is hard to answer; knowledge sometimes of little relevance; analysis of little relevance and incoherent conclusions; no evaluation. Limited reflection.'),
  ('E', 'Little clarity about what an extended essay is; unsystematic approach; limited knowledge; incoherent analysis. Reflection without evidence. A grade E means the diploma is not awarded.')
) as x(k, d)
where l.letra = x.k and l.descriptor_en is null;
select set_config('app.semilla', '', false);
