# Seguimiento de Monografía IB (Informática)

Aplicación web para acompañar las Monografías del IB (primera evaluación 2027), con tres roles:

| Rol | Qué puede hacer |
| --- | --- |
| **Coordinación** | Todo lo del docente, para **todos** los alumnos. Además: **panel de coordinación** con el estado de cada monografía (supervisor, semáforo, reflexiones obligatorias, último encuentro, última estimación de criterios y alertas), alta y baja de docentes, y asignación o cambio del supervisor de cada alumno. |
| **Docente** | Solo sus alumnos (los que tiene asignados como supervisor). Registrar alumnos, encuentros, sugerencias, material entregado, qué se pidió en cada encuentro y la estimación de los criterios A a E en cada encuentro (con historial). Ver las reflexiones y la propuesta de pregunta de cada alumno. Generar un informe para el alumno. |
| **Estudiante** | Ver su avance en los seis encuentros, qué traer al próximo, la evolución de sus criterios con el descriptor de su nivel y qué le falta para subir, y las sugerencias recibidas. Escribir su espacio de reflexión. Completar el formulario “Del área a la pregunta”. Ve el nombre de su supervisor. Nunca ve el semáforo ni las notas privadas. |

La página se publica gratis con **GitHub Pages** y los datos se guardan en **Supabase**, una base de datos relacional **PostgreSQL** con inicio de sesión.

## Archivos

| Archivo | Para qué sirve |
| --- | --- |
| `index.html` | La página |
| `styles.css` | El diseño |
| `app.js` | La lógica de la aplicación (roles, formularios, informe) |
| `config.js` | La dirección y la clave pública de tu proyecto de Supabase |
| `supabase/schema.sql` | Las tablas, las reglas de acceso y los datos de referencia |

## Modelo de datos

```mermaid
erDiagram
    docentes ||--o{ alumnos : supervisa
    alumnos ||--o| alumnos_privado : "datos privados"
    alumnos ||--o{ encuentros : tiene
    alumnos ||--o{ reflexiones : escribe
    alumnos ||--o| propuestas_pi : completa
    encuentros ||--o{ estimaciones : "estima criterios"
    tipos_encuentro ||--o{ encuentros : clasifica
    criterios ||--o{ estimaciones : "se evalúa en"
    criterios ||--o{ niveles_criterio : "tiene bandas"
```

- `docentes`: correo, nombre y si tiene rol de coordinación. Siempre queda al menos una persona de coordinación.
- `alumnos`: correo (con el que inicia sesión), código, nombre, tema, pregunta y `supervisor` (el correo de su docente).
- `alumnos_privado`: semáforo y notas privadas. Solo los ven su supervisor y la coordinación.
- `encuentros`: cada consulta o sesión de reflexión, con lo que se pidió (`pedidos`), si se registró en el formulario del IB y quién la registró (`autor`).
- `estimaciones`: una fila por criterio en cada encuentro. Así queda el historial (por ejemplo, el criterio A pasa de 0 a 2).
- `reflexiones` y `propuestas_pi`: lo que escribe el alumno.
- `tipos_encuentro`, `criterios`, `niveles_criterio`: datos fijos de la guía del IB.

## Instalación paso a paso

### 1. Crear el proyecto en Supabase
1. Ingresá a [supabase.com](https://supabase.com) y creá una cuenta.
2. Tocá **New project**. Poné un nombre (por ejemplo, `monografia`), una contraseña para la base de datos (guardala) y elegí la región más cercana (South America, São Paulo).
3. Esperá un par de minutos a que el proyecto esté listo.

### 2. Crear las tablas
1. En el menú de la izquierda, abrí **SQL Editor** → **New query**.
2. Copiá todo el contenido de `supabase/schema.sql`, pegalo y tocá **Run**.
3. Al final del archivo hay una línea comentada. En una consulta nueva, cargá a la coordinación:
   ```sql
   insert into docentes (email, nombre, coordinador) values ('tu.correo@colegio.edu.ar', 'Tu nombre', true);
   ```
   Al resto de los docentes los agregás después desde la página.

### 3. Configurar el inicio de sesión
1. **Authentication → Sign In / Providers → Email**: dejá activado el proveedor Email y **dejá activado “Confirm email”**. Es importante: así nadie puede crear una cuenta con el correo de otra persona.
2. **Authentication → URL Configuration**:
   - **Site URL**: `https://patriciacastilla-creator.github.io/monografia/`
   - **Redirect URLs**: agregá la misma dirección.

### 4. Conectar la página con Supabase
1. En **Project Settings → API**, copiá **Project URL** y la clave **anon public**.
2. Editá `config.js` en GitHub (ícono del lápiz) y pegá los dos valores. La clave *anon* es pública por diseño: los datos están protegidos por las reglas de acceso por fila del esquema.
3. **Nunca** pegues la clave `service_role` en el repositorio.

### 5. Publicar con GitHub Pages
1. En el repositorio, **Settings → Pages**.
2. En **Source** elegí **Deploy from a branch**, rama `main`, carpeta `/ (root)`, y guardá.
3. En uno o dos minutos la página queda en `https://patriciacastilla-creator.github.io/monografia/`.

### 6. Primer ingreso de la coordinación
1. Abrí la página, escribí tu correo y una contraseña de 8 caracteres o más, y tocá **Crear cuenta**.
2. Confirmá el correo que te llega y ingresá con **Ingresar**. Vas a ver el rol **Coordinación** y las vistas **Reportes** y **Administración**.

## Dar de alta a los docentes

1. En **Administración → Docentes**, tocá **+ Docente** y cargá su correo y su nombre. Marcá “Coordinación” solo si también tiene que ver a todos los alumnos.
2. El docente abre la página, toca **Crear cuenta** con ese mismo correo, confirma el correo y ingresa: ve el rol **Docente** y solo a sus alumnos.
3. Para quitar a un docente, primero reasigná sus alumnos (abrí cada alumno → **Editar alumno** → **Supervisor**). La página no deja quitar a un docente que todavía supervisa alumnos.

## Asignaturas, cupo y asignación de alumnos (etapa 1)

Después de `supabase/schema.sql`, ejecutá **`supabase/etapa1.sql`** en el SQL Editor (se puede ejecutar más de una vez).

| Quién | Qué hace |
| --- | --- |
| **Coordinador/a** | Da de alta a los alumnos y les asigna docente. Carga las asignaturas del IB que puede supervisar cada docente. Crea y finaliza promociones. Ve la **carga de docentes** (cupo, asignados, lugares libres) y las **monografías por asignatura**. |
| **Docente** | Indica en **Mi perfil** cuántas monografías puede seguir (de 1 a 10). Ve sus asignaturas. Edita el tema, la pregunta, el semáforo y las notas de sus alumnos, pero no su asignatura ni su docente. |

Reglas que la base de datos no deja saltear:

- Itinerario **centrado en una asignatura** o **interdisciplinario** (dos asignaturas distintas).
- Sistemas Ambientales y Sociedades y Literatura y Representación Teatral solo en el itinerario centrado en una asignatura.
- La monografía interdisciplinaria se escribe en español, francés o inglés.
- El docente tiene que supervisar **al menos una** de las asignaturas del alumno y tener **lugar en su cupo**.
- El docente no puede bajar su cupo por debajo de los alumnos que tiene, y a un docente no se le puede quitar una asignatura que usa uno de sus alumnos.
- Los alumnos de una **promoción finalizada** dejan de ocupar lugar en el cupo.
- Cada cambio de docente, asignatura o promoción queda en el **historial del alumno**, con el motivo.

La lista oficial de asignaturas disponibles cambia en cada convocatoria (*Procedimientos de evaluación del Programa del Diploma*). La tabla `asignaturas_ib` tiene una columna `activa` para ajustarla.

## Agenda de encuentros y recordatorios (etapa 2)

Después de `etapa1.sql`, ejecutá **`supabase/etapa2.sql`**.

- El docente (o la coordinación) **agenda cada encuentro** del modelo del IB con fecha, hora, duración y lugar, desde la ficha del alumno → **Agenda de encuentros**. Para cambiar la fecha se edita el turno; no se puede agendar dos veces el mismo encuentro.
- También puede agregar **encuentros obligatorios adicionales** para un alumno, con nombre, motivo y qué tiene que traer.
- Al **registrar el encuentro** desde la agenda (o eligiendo el turno en el formulario), el turno queda como realizado. Si se borra el registro, vuelve a programado.
- El **alumno ve su agenda** en “Mi avance”, con lo que tiene que llevar, y recibe un **aviso al ingresar** en los 3 días previos. Puede **agregar cada encuentro a su calendario** (archivo .ics con alarmas un día antes y dos horas antes, o Google Calendar).
- El docente ve un aviso con sus encuentros de los próximos 3 días y los que pasaron sin registrar.
- **Recordatorio por correo:** pendiente. Necesita un servicio de correo propio (SMTP) configurado en Supabase.

## Estado de cada alumno (colores)

El panel de coordinación, la ficha del alumno y la lista de “Mis alumnos” muestran un estado automático. Toma **lo peor** entre tres aspectos:

| Estado | Fechas de la agenda | Encuentros obligatorios | Criterios A a E (cada uno sobre su máximo) |
| --- | --- | --- | --- |
| Al día | Todo registrado a tiempo | — | Todos al 60 % o más |
| Aceptable | Un encuentro en los próximos 7 días | — | Alguno entre 40 % y 59 % |
| En riesgo | Un encuentro pasó sin registrar | — | Alguno entre 20 % y 39 % |
| Crítico | Pasaron más de 21 días sin registrarlo | Una reflexión obligatoria vencida, o dos o más encuentros vencidos | Alguno por debajo del 20 %, o sin estimación después de la Reflexión 1 |

El criterio E cuenta recién después de la Reflexión 3. Las fechas límite por promoción llegan en la etapa 3.

## Ver como docente o alumno

La coordinación tiene un selector **Ver como** arriba a la derecha: muestra la página tal como la ve un docente o un alumno. La vista de alumno es de solo lectura. **Volver a Coordinador/a** regresa a la vista normal.

## Datos de prueba

`supabase/datos_prueba.sql` crea un *Docente de prueba* y cuatro alumnos de prueba, uno por color. Para borrarlos, ejecutá las dos líneas que están al principio del archivo.

## Blanquear claves y ver el estado de las cuentas

En **Administración**, las tablas de docentes y de cuentas de alumnos tienen una columna **Cuenta**:

| Estado | Qué significa |
| --- | --- |
| Sin cuenta | Todavía no tocó “Crear cuenta”. |
| Sin confirmar | Creó la cuenta pero no abrió el correo de confirmación. |
| Clave provisoria | Se le blanqueó la clave y todavía no eligió una nueva. |
| Activa | Todo en orden (muestra el último ingreso). |

**Blanquear clave** (solo coordinación):
1. Tocá **Blanquear clave** en la fila de la persona y confirmá.
2. La página genera una **clave provisoria** de 10 caracteres. Copiala, o copiá el mensaje listo para enviar, y pasásela por un medio privado.
3. La persona ingresa con su correo y esa clave, y la página le pide elegir una contraseña nueva.

Blanquear la clave también **confirma la cuenta** y **cierra sus sesiones abiertas**. Sirve cuando no llega el correo de confirmación. Tu propia clave no se blanquea desde acá: usá “Olvidé mi contraseña”.

## Dar de alta a los alumnos

1. Como docente o coordinación, tocá **+ Alumno**. Si sos docente, el alumno queda a tu cargo; la coordinación elige el supervisor. Cargá el **correo del alumno** y cargá el **correo del alumno**, su código y, si querés, tema y pregunta.
2. El alumno abre la página, escribe **ese mismo correo**, elige una contraseña y toca **Crear cuenta**. Confirma el correo y ingresa: verá el rol **Estudiante**.
3. Si alguien ingresa con un correo que no está cargado, la página le avisa que su cuenta no está habilitada.

**Sobre los correos de confirmación:** el servicio de correo incluido en Supabase envía muy pocos correos por hora y está pensado para pruebas. Si muchos alumnos crean su cuenta el mismo día, algunos correos pueden demorar. Dos alternativas:
- Crear las cuentas vos desde **Authentication → Users → Add user**, con una contraseña provisoria y la opción **Auto Confirm User**. Después cada alumno la cambia con “Olvidé mi contraseña”.
- Configurar un servicio de correo propio en **Authentication → Emails → SMTP Settings**.

## Seguridad

- Las reglas de acceso por fila (RLS) están en `supabase/schema.sql`:
  - la coordinación ve y edita todo y es la única que administra docentes;
  - cada docente ve y edita solo a sus alumnos, solo puede crear alumnos a su cargo y no puede pasárselos a otro docente;
  - cada estudiante solo ve lo suyo y solo escribe sus reflexiones y su propuesta de pregunta.
- La tabla `alumnos_privado` (semáforo y notas) no tiene ninguna regla que permita leerla a un estudiante.
- Para quitar el acceso de un alumno, borralo desde la aplicación (se borran sus datos) o cambiá su correo.

## Límites del plan gratuito

- El proyecto se **pausa si pasa una semana sin uso**. Se reactiva desde el panel de Supabase (Restore project); los datos no se pierden.
- Conviene exportar las tablas de vez en cuando: **Table Editor → (tabla) → Export to CSV**.

## Consultas útiles para clase

```sql
-- Evolución de criterios de todos los alumnos (incluye el supervisor)
select * from evolucion_criterios;

-- Alumnos por docente
select d.nombre, count(a.id) as alumnos
from docentes d left join alumnos a on a.supervisor = d.email
group by d.nombre order by d.nombre;

-- Reflexiones obligatorias que falta registrar en el formulario del IB
select a.codigo, t.nombre, e.fecha
from encuentros e
join alumnos a on a.id = e.alumno_id
join tipos_encuentro t on t.codigo = e.tipo
where t.obligatoria and not e.registrado_rpf
order by e.fecha;

-- Horas de supervisión por alumno (recomendado: 3 a 5 h)
select a.codigo, round(sum(e.duracion_min) / 60.0, 1) as horas
from alumnos a left join encuentros e on e.alumno_id = a.id
group by a.codigo order by a.codigo;
```

## Base

Criterios, descriptores, modelo de supervisión y preguntas: *Guía de la Monografía* y *Material de ayuda de la Monografía* del IB (primera evaluación 2027). La estimación de criterios es formativa: la monografía la evalúa un examinador del IB.

## Etapa 3 (`supabase/etapa3.sql`)

- **Fechas límite por promoción** (Administración › Promociones › *Fechas límite*): la coordinación fija la fecha máxima de cada encuentro (Consulta 1 … Reflexión 3). Entran en los colores y avisan antes al docente (en *Mis alumnos*) y al alumno (en *Mi avance*).
- **Reglas del estado** (Administración › *Reglas del estado* › *Ajustar*): porcentajes de los criterios A–E y días de aviso y de atraso que definen Al día, Aceptable, En riesgo y Crítico.
- **Traspasar alumnos** (Administración › Docentes): pasa los alumnos de un docente a otros que cubran la asignatura y tengan cupo; la nota queda en el historial y en las notas privadas.
- **Registro para el formulario EE/RPF** (ficha del alumno): mes, año del PD e iniciales del supervisor de las tres reflexiones, con botón para copiar y marca de “anotado en el formulario”.

### Vistas de la coordinación

- **Reportes** (al ingresar): alumnos por estado, docentes con sus alumnos asignados y monografías por asignatura con cada docente y su cantidad de alumnos.
- **Administración**: docentes (alta, asignaturas, traspaso, cuentas), cuentas de alumnos, promociones con fechas límite y reglas del estado.

## Etapa 4 (`supabase/etapa4.sql`)

- **Criterios por convocatoria** (Administración › Promociones › *Ver criterios*): cada promoción usa el marco de la guía de su examen (hoy, Guía 2027, 30 puntos). Son comunes a todas las asignaturas.
- **Puntos, banda y descriptor**: docente y alumno ven lo mismo en la última estimación de cada criterio.
- **Calificación prevista A–E** (ficha del alumno): la carga el docente con los descriptores a la vista; el alumno la ve; queda el historial. Aparece en Reportes. Una D pone al alumno En riesgo y una E en Crítico.
- **Entregas**: fechas límite de *borrador completo* y *entrega final (interna)* por promoción; el docente registra cada entrega.
- **Prórroga individual**: el docente o la coordinación la da con fecha y motivo; queda en el historial y deja al alumno en **Crítico** hasta que entrega.
- **Proponer fechas**: en *Fechas límite*, con el inicio y la entrega final, la página reparte los encuentros según el modelo de supervisión del IB.
- **Aviso sin encuentros**: días sin encuentros ajustables en *Reglas del estado* (pasa a Aceptable).

## Etapa 5 (`supabase/etapa5.sql`)

- **Administración en pestañas**: Docentes · Alumnos · Promociones · Reglas, con una lista de **Pendientes** arriba (docentes sin asignaturas, alumnos sin docente, asignatura o promoción, promociones sin fechas límite, datos de prueba).
- **Alumnos** en Administración: alta (**+ Alumno**), **Cargar varios** (pegar una lista: correo; código; asignatura; promoción; docente, con revisión antes de guardar), editar, borrar, blanquear clave y **asignar docente a varios** marcados.
- **Cupo**: arranca en 1 y la coordinación lo cambia en *Editar* docente.
- **Promociones**: editar el nombre.
- **Carga en el IB**: estado por alumno (Sin empezar, En curso, Listo para enviar, Enviado); lo actualiza el docente en la ficha y se ve en Reportes.
- **Descargar planilla** (Reportes): Excel con todos los alumnos.
- **Borrar datos de prueba** desde Pendientes.

## Etapa 6 (`supabase/etapa6.sql`)

- **Criterios por promoción** (Administración › Criterios): cada promoción tiene su juego de criterios (código, nombre, puntaje máximo, pregunta de orientación, bandas con descriptores) y los descriptores de la calificación prevista A–E.
- **Copiar de otra promoción** (o de la base Guía 2027) y después modificar. Al crear una promoción se elige de cuál copiar.
- **Reglas**: promoción finalizada → criterios fijos (se reabre para cambiarlos). Con correcciones (estimaciones) cargadas → criterios fijos, no se modifica nada. Las reglas también las controla la base de datos.
- Cada alumno se evalúa con los criterios de su promoción (formulario del encuentro, evolución, colores, informe y totales).

## Voz: dictar y escuchar

- **Dictar** (solo docentes y coordinación): botón 🎤 debajo de cada cuadro de texto libre. Usa el reconocimiento de voz del navegador (Chrome, Edge, Safari; en Firefox no aparece). En Chrome y Edge la voz se procesa en los servidores del navegador. El idioma sigue el del alumno (es-AR, en-US o fr-FR). Lo dictado se agrega a lo que ya estaba escrito.
- **Escuchar** (todos): botón 🔊 en cada cuadro de texto y en los textos de la página (guías de cada encuentro, avisos, recordatorios, descriptores de criterios y calificación prevista). Se lee en el mismo dispositivo, sin enviar nada.

## Bitácora de encuentros (`supabase/etapa7.sql`)

- Pestaña **Encuentros** en la ficha (docente y coordinación) y **Mis encuentros** (alumno): todos los encuentros, plegables (*Desplegar todos* / *Plegar todos*), con filtro (todos, reflexiones obligatorias, consultas), búsqueda de palabras y orden (reciente primero o cronológico).
- Cada encuentro muestra lo **acordado en el encuentro anterior** y los **criterios comparados** con la estimación previa (↑ ↓).
- **Imprimir bitácora**: documento con todos los encuentros del alumno (guardar como PDF desde la impresión).
- **Historial de cambios**: si se edita un encuentro ya registrado, queda quién, cuándo y qué partes cambió (lo ven docente y coordinación; no el alumno). Marcar el formulario EE/RPF no cuenta como cambio.
- En *Seguimiento* queda solo el último encuentro, con el botón para ver todos.

## Idioma y tema (`i18n.js`, `en.js`, `supabase/etapa8.sql`)

- **Idioma** (Español / English) y **tema** (Día / Noche / Automático): selectores en la pantalla de ingreso y en el encabezado. Cada persona elige; queda guardado en su navegador. El idioma inicial es español.
- La página está escrita en español; en inglés, `i18n.js` reemplaza cada texto en pantalla con el diccionario de `en.js` (textos exactos y patrones con números o nombres). Lo que escribe cada persona no se traduce. Los nombres de asignaturas, los tipos de encuentro y los criterios de la base se traducen en `app.js`. Descargas e impresiones (informe, bitácora, planilla, calendario, texto del EE/RPF) también salen en el idioma elegido.
- **Criterios en inglés**: cada criterio, banda y descriptor A–E tiene un campo opcional “versión en inglés” en el editor de criterios. Si está vacío, se muestra el español.
- Para traducir un texto nuevo: agregarlo a `EN` (o un patrón a `PAT`) en `en.js`.
