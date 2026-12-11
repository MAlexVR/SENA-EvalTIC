# Changelog

Todos los cambios notables del proyecto se documentan aquí.  
El formato sigue [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) y el versionamiento [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

---

## [2.4.0] - 2026-12-11

- El aprendiz solo puede descargar el informe antes de salir de los resultados. Después debe pedírselo al instructor, que lo descarga desde la ficha y se lo entrega.
- Al llegar al umbral alto de antiplagio (3 salidas por defecto), la evaluación se envía automáticamente. Si el servidor confirma el límite, el intento queda anulado con nota 0 y no aprobado, también por resultado de aprendizaje.
- El instructor puede restaurar la nota original descartando la alerta o reabriendo la revisión. El modo prueba no guarda resultados. Sin migraciones.

---

## [2.3.2] - 2026-12-11

- La pantalla de examen ya no obliga a desplazarse en las alturas habituales de computador; en pantallas bajas se compacta y se oculta el pie.
- El encabezado y el pie vuelven al verde institucional claro.

---

## [2.3.1] - 2026-12-11

> Sin migraciones. Corrige los límites para instalaciones donde todos los usuarios llegan con una misma dirección.

### Seguridad (cambia el comportamiento)
- La comprobación de contraseñas se hace de a una, con una fila corta: una avalancha de intentos de ingreso ya no frena los envíos de las evaluaciones.
- El inicio de sesión de instructor se limita **solo por cuenta** (50 intentos cada 15 minutos para navegadores sin marca). Se quitan los límites por IP y por cuenta e IP, que dejaban fuera a todos por los fallos de otros. El navegador que ya ingresó conserva su propio límite.
- Se quita el bloqueo del aprendiz tras 10 códigos errados: con una dirección compartida, cualquiera que conociera su documento podía dejarlo fuera.
- El límite por defecto de `/api/evaluacion/*` pasa de 600 a **3000 solicitudes por minuto** (`RATE_LIMIT_PER_MINUTE`). Es ahora la única barrera contra adivinar el código de la sesión: conviene generar uno nuevo en cada sesión.
- El límite **ya no se separa por `X-Forwarded-For`**, que un cliente puede inventar para abrir cupos nuevos: es un solo cupo para todos. Quien tenga un proxy que sí entrega la IP debe declararlo con `TRUSTED_PROXY_HOPS=1` o `CLIENT_IP_HEADER`.

---

## [2.3.0] - 2026-12-11

> Requiere `npx prisma migrate deploy` (`20261211000000_codigo_sesion`). **Cada asignación existente recibe un código de sesión**: los instructores deben anunciarlo antes de la siguiente evaluación (Fichas). Quienes tengan la sesión de instructor abierta deben volver a entrar.

### Aprendices (cambia el comportamiento)
- Para consultar, iniciar y descargar el informe se pide el **código de la sesión** de la asignación. Se genera solo; el instructor lo copia, lo cambia o lo desactiva. Un código errado responde igual que un documento desconocido.
- Las **respuestas correctas** y la retroalimentación solo se publican cuando la evaluación se cierra para **todas** las fichas que la tienen asignada y nadie la está presentando. Antes se muestran la nota, las respuestas propias y los puntajes por resultado de aprendizaje, salvo que alguno haya tenido menos de 3 preguntas.
- La portada permite descargar de nuevo el informe de una evaluación ya cerrada.
- Los informes solo abren con el **código vigente** de la asignación (sin código si está desactivado): al cambiarlo, los anteriores dejan de servir también para informes. Sin asignación no se descargan desde la parte pública.

### Seguridad
- No se aceptan respuestas después de vencido el intento (se conserva el margen de 30 segundos), ni sin identificar el inicio al que pertenecen; lo mismo para los reportes de incidencias. El envío espera 10 segundos y se repite solo una vez, dentro del margen.
- El inicio de sesión de instructor tiene límites de 15 minutos (por cuenta y dirección, por dirección y por cuenta). Un navegador que ya ingresó a la cuenta tiene su propio límite y no lo bloquean los intentos de otros; la marca caduca a los 90 días o al cambiar la contraseña. El límite de las rutas del aprendiz ya no se evita con cabeceras de precarga ni con IP inventadas, y no bloquea a un salón que comparte IP (`TRUSTED_PROXY_HOPS`, `CLIENT_IP_HEADER`, `RATE_LIMIT_PER_MINUTE`).
- Un navegador que ya probó el código de la sesión tiene su propio límite de solicitudes (marca firmada de 8 horas), así que un equipo que inunde la IP del salón no detiene a sus compañeros que ya habían entrado.
- La sesión del instructor se comprueba contra la cuenta en cada solicitud.
- Tamaño máximo de las solicitudes públicas y de la carga de imágenes; de las respuestas solo se guardan campos conocidos de las preguntas del intento.
- Las celdas CSV que empiezan con salto de línea o signos de ancho completo también se neutralizan.
- Los errores no devuelven detalles internos ni registran datos personales; se quita `X-Powered-By` y se endurecen CSP y `Cross-Origin-Opener-Policy`.
- Sin `NEXT_PUBLIC_USE_DB_BACKEND` en producción las rutas del aprendiz responden 503 en vez de usar el modo JSON.
- Sin `ENCRYPTION_KEY` ya no se guardan secretos de integraciones en texto plano. Los guardados antes así siguen igual: vuelva a guardarlos o cámbielos.

---

## [2.2.1] - 2026-12-10

### Seguridad
- El número de documento del aprendiz ya no viaja en la dirección web al buscar la evaluación ni al descargar el informe, así que no queda en los registros del servidor. Ambos puntos de la API pasan a `POST`.

---

## [2.2.0] - 2026-12-10

### Portada
- Introducción a la plataforma, reglas breves de la evaluación y un bloque que explica el sistema antiplagio: qué se registra, qué se bloquea, la marca de agua y la revisión del instructor.
- En el computador la consulta queda visible junto a la introducción y el conjunto se centra; en el celular el formulario va antes de las reglas.
- La ayuda explica cómo se retoma un intento, con qué se abre el PDF y cuándo se puede volver a descargar.
- Corregido: en el celular, una ficha con nombre de programa largo ya no desplaza la pantalla; sin intentos disponibles ya no se lee «Intento 2 de 1».

### Menú del instructor
- Logo del grupo de investigación y datos del usuario con la misma forma, sección activa marcada con una barra verde y «Mi Perfil» junto a «Cerrar sesión».

---

## [2.1.0] - 2026-12-10

> Requiere aplicar las migraciones `20261210000000_revision_antiplagio`, `20261210010000_imagenes_locales` y `20261210020000_copia_preguntas` (`npx prisma migrate deploy`).

### Antiplagio (cambia el comportamiento)
- Ya no hay anulación automática. Al llegar al umbral el intento se califica normalmente y queda **para revisión**; el instructor lo anula o descarta la alerta, de forma reversible, solo en sus evaluaciones. Los resultados anulados antes se conservan.
- El navegador no fuerza el envío ni anuncia anulaciones.
- Los reportes solo se aceptan para un intento vigente y se guarda uno por interrupción; las incidencias llegan antes de calificar.
- Volver a iniciar un intento vigente lo retoma sin reiniciar el tiempo, las preguntas ni las incidencias.
- Se bloquea pegar, la marca de agua muestra solo los últimos 4 dígitos del documento y el aviso de salida es accesible con teclado.
- El reloj sigue la hora real aunque el navegador retrase la pestaña.
- Las preguntas de un intento quedan congeladas al iniciarlo: editar el banco no cambia lo que se califica, y el resultado guarda esa copia para los informes. Los informes de resultados anteriores avisan que usan el banco actual.
- Los reportes que no llegan al servidor viajan con el envío.
- Una decisión de revisión tomada sobre una pantalla desactualizada se rechaza.
- El modo sin base de datos ya no anuncia una marca de revisión que no guarda.

### Preguntas
- Editor y banco para bancos grandes: búsqueda, filtros, paginación, vista dividida con vista del aprendiz, cobertura por tipo y resultado de aprendizaje, aviso de cambios sin guardar e importación que dice qué pregunta falla y por qué, eligiendo agregar o reemplazar.
- Markdown limitado (negrita, cursiva, código, enlaces, listas y tablas) en enunciados, opciones y retroalimentación. Los bancos en texto plano se ven igual.
- Numéricas: coma o punto decimal, rango aceptado visible al editar y en la revisión; el límite exacto de la tolerancia ya cuenta como correcto.
- Completar: botón para insertar espacios y respuestas alternativas.
- Punto activo: la revisión y el PDF muestran el resultado real (antes aparecía siempre sin zona).
- El informe PDF que el aprendiz vuelve a descargar ya no marca todo como incorrecto.

### Imágenes
- Almacenamiento opcional en el servidor (`UPLOAD_DIR`) con conversión a WebP y cupo por instructor (50 MB por defecto). Cloudinary se mantiene.

### Interfaz
- Pantallas de instructor y de examen adaptadas al ancho del computador, textos revisados y contraste corregido.

### Cambios
- Una evaluación nueva propone 30 minutos de tiempo límite (antes 15).
- Umbrales antiplagio por defecto unificados: nivel medio desde 2 incidencias y alto desde 3. Antes algunas pantallas usaban 3 y 5, aunque la anulación ya ocurría desde 3.
- La pantalla de evaluación y la ventana inicial caben mejor en portátiles: competencia y resultados de aprendizaje aparecen plegados.

## [2.0.1] - 2026-12-04

### Correos
- El sistema ya no envía correos a los aprendices: se retiran el correo de resultado, la convocatoria por ficha y por evaluación (botones y endpoints `notificar`) y la vista previa del modo prueba
- Las notificaciones de resultados al instructor se mantienen

### Intentos
- Varios envíos simultáneos de un mismo intento guardan un solo resultado; los demás reciben 409 (también un envío sin sesión activa, que antes respondía 400)
- El modo prueba siempre reemplaza su sesión al iniciar y la consume al finalizar, así nunca califica preguntas de una versión anterior
- Se elimina `prisma/recalculate-puntaje.ts`, que podía subir notas ya guardadas al ignorar las preguntas sin responder

### Presentación
- La portada ya no muestra una duración ni un número de preguntas fijos.
- Informe PDF: tildes corregidas y un solo pie por página.
- Se retira la dependencia `shadcn` (herramienta de línea de comandos sin uso en la aplicación).

### Seguridad y correcciones
- El informe PDF del instructor usa la nota guardada; antes podía mostrar una mayor.
- La exportación CSV neutraliza celdas que una hoja de cálculo ejecutaría como fórmula.

### Fixed
- El correo al instructor, las exportaciones CSV/Excel y las tablas de resultados muestran el puntaje por resultado de aprendizaje
- La tasa de aprobación es siempre aprendices aprobados sobre aprendices que presentaron, sin resultados de prueba
- La exportación CSV y el listado de resultados excluyen los resultados de prueba
- La pantalla de evaluación, la página de resultados y el informe PDF muestran la competencia y los resultados de aprendizaje reales de la evaluación
- `setup-wizard.ps1` crea el esquema con `prisma migrate deploy` y detecta los comandos que fallan
- Informe PDF: el encabezado de una pregunta ya no queda separado de su respuesta
- Ajustes visuales en móvil y en las tablas, y error de hidratación en el editor de preguntas

### Removed
- Endpoints sin consumidores: `/api/instructor/stats`, `/api/instructor/fichas/[id]/stats` y `/api/send-email`

### Security
- `xlsx` 0.20.3 desde la distribución oficial de SheetJS (la versión de npm no tiene corrección)
- Versiones corregidas de `effect` y `minimatch` mediante `overrides`

---

## [2.0.0] - 2026-12-04

### Added
- Evaluaciones con varios resultados de aprendizaje de una competencia: campo `codigoRA` por pregunta, selección que cubre todos, mínimo 60 % en cada uno y puntajes por RA en resultados y PDF
- Soporte para PostgreSQL estándar además de Neon (`DATABASE_URL` / `DATABASE_DRIVER`)
- Plantillas JSON y guía del banco de preguntas con `codigoRA`

### Fixed
- Guardar preguntas desde el editor ya no borra la descripción ni las fechas de la evaluación
- El editor de preguntas conserva `tema` y `codigoRA` al guardar
- En modo prueba solo el propietario accede a la evaluación, los intentos no colisionan y las fechas inválidas se rechazan

### Changed
- El dashboard muestra los indicadores por ficha y evaluación, sin totales globales
- Next.js 16.5.0, React 19.3.1 y Prisma 7.10.1
- **Cambio incompatible**: las fichas pertenecen al instructor y se asignan a varias evaluaciones sin volver a registrar aprendices; activación y fechas son por asignación y los intentos extra por aprendiz y evaluación
- El aprendiz elige la evaluación cuando su ficha tiene varias disponibles
- Eliminar una evaluación ya no elimina fichas ni aprendices, y se rechaza si tiene resultados
- Las migraciones se reemplazan por una migración base: se requiere una base de datos vacía y no debe ejecutarse sobre una existente

---

## [1.5.3] - 2026-05-22

### Fixed
- (dashboard) "Total Presentaciones" mostraba intentos totales en vez de aprendices únicos — ahora cuenta cédulas distintas con `esPrueba: false`, evitando que múltiples intentos o el modo prueba del instructor inflen el número
- (dashboard) Tasa de aprobación global y por evaluación ahora se calcula sobre aprendices únicos (aprobados / presentadores), no sobre intentos totales
- (dashboard) Resultados del modo prueba del instructor ya no se incluyen en ninguna métrica del dashboard
- (dashboard) Descripción del stat card corregida a "Aprendices que han presentado vs. inscritos"

---

## [1.5.2] - 2026-05-22

### Fixed
- (resultados) Pantalla de "Calculando resultados..." quedaba infinita al finalizar — la página ahora usa el resultado calculado server-side almacenado en el store, en vez de recalcular sobre preguntas sanitizadas (sin `respuestaCorrecta`)
- (pdf) Informe PDF mostraba puntaje 0 al descargar desde la pantalla de resultados — `displayResult` ahora proviene del store (valor server-side), no de un recálculo local incorrecto
- (pdf) Informe PDF descargado por aprendices con intentos agotados mostraba puntaje 0 — `FormularioRegistro` ahora construye el resultado desde los campos persistidos en BD (`puntaje`, `aprobado`, `preguntasCorrectas`) en vez de recalcular con preguntas sanitizadas
- (resultados) Detalle de respuestas mostraba todas las preguntas como "sin responder" — `finalizar` ahora restaura `respuestaCorrecta`, `tolerancia`, `pares` y `segmentos` en las preguntas del resultado para permitir la revisión post-evaluación

---

## [1.5.1] - 2026-05-20

### Fixed
- (antiplagio) Incidencias de intentos anteriores ya no contaminan intentos nuevos — el conteo filtra por `registradoEn >= sesion.iniciadoEn`
- (evaluacion) Aprendiz que respondía solo 6 de 10 preguntas podía aprobar — puntaje ahora se calcula sobre el total esperado según `distribucionPreguntas`, no sobre las respondidas
- (evaluacion) Rama legacy corregida con el mismo denominador `totalEsperado` (afectaba instalaciones sin `USE_DB_BACKEND`)
- (evaluacion) Carga infinita al finalizar — fetch a `/api/evaluacion/finalizar` ahora aborta tras 30 s con mensaje claro
- (seguridad) `finalizar` rechaza con 400 cuando `fichaId` está presente pero no existe `SesionEvaluacion` (modo normal), previniendo evasión del antiplagio por conteo sin filtro de fecha

### Changed
- (antiplagio) Refactor de `anulandoRef` → dos refs con responsabilidades separadas: `anulacionEnProgresoRef` (previene envíos concurrentes) y `anulacionExitosaRef` (bloqueo permanente post-éxito); elimina race condition en reintento tras timeout

---

## [1.5.0] - 2026-05-20

### Added
- (antiplagio) Endpoint `POST /api/evaluacion/heartbeat` — registra cada evento de cambio de foco o visibilidad en BD (server-side) sin depender del contador del cliente
- (antiplagio) Modelo `IncidenciaAntiplagio` en Prisma: almacena `cedula`, `evaluacionId`, `fichaId`, `evento` y `registradoEn` por servidor
- (seguridad) CSP con nonces por petición (M4): middleware genera un nonce criptográfico aleatorio via Web Crypto API por cada request; elimina `unsafe-inline` de scripts en producción
- (seguridad) Validación server-side del tiempo de evaluación (A5): modelo `SesionEvaluacion` registra `iniciadoEn` en BD al iniciar; `finalizar` calcula `tiempoUsadoFinal` desde BD, ignorando el valor enviado por el cliente

### Fixed
- (aprendiz) Formulario de ingreso mostraba todos los campos del modo legacy (nombres, apellidos, documento…) cuando la BD estaba vacía pero `USE_DB_BACKEND=true`; ahora muestra solo ficha + cédula y un aviso de "sin evaluaciones activas"

### Changed
- (antiplagio) `finalizar` cuenta incidencias desde BD (`prisma.incidenciaAntiplagio.count`) en lugar de confiar en el entero enviado por el cliente
- (seguridad) CSP retirado de `next.config.ts` y delegado exclusivamente a `src/middleware.ts` con nonces dinámicos

---

## [1.4.0] - 2026-05-17

### Added
- (preguntas) Seis nuevos tipos de pregunta: `verdadero_falso`, `numerica`, `ordenamiento`, `completar`, `clasificacion` y `hotspot`
  - `ordenamiento`: arrastra elementos para definir el orden correcto (DnD)
  - `completar`: rellena espacios en blanco inline con texto libre o desplegable
  - `clasificacion`: asigna elementos a categorías mediante selector
  - `hotspot`: imagen con punto de respuesta y radio de tolerancia configurable; editor visual con drag & drop
  - `verdadero_falso`: dos botones Verdadero/Falso; sin opciones adicionales
  - `numerica`: campo numérico con valor correcto y tolerancia configurable
- (preguntas) Crédito parcial en `ordenamiento` (posición exacta), `completar` (por espacio) y `clasificacion` (por elemento)
- (perfil) Configuración Cloudinary por instructor: Cloud Name, API Key y API Secret (encriptado) para subir imágenes de preguntas
- (perfil) Endpoint `POST /api/instructor/upload-image` — upload de imágenes al Cloudinary del instructor desde el editor de preguntas
- (preguntas) Seguridad: sanitización profunda elimina `zonaCorrecta` (hotspot) y `segmentos[].respuestaCorrecta` (completar) antes de enviar al cliente
- (preguntas) `prepareQuestionsForClient` extraído a `src/lib/question-preparation.ts`; compartido entre `iniciar` y `prueba` sin duplicación
- (testing) vitest configurado como test runner; 43 pruebas unitarias para sanitización y scoring de los 9 tipos
- (evaluaciones) Banco de preguntas opcional al crear: el instructor puede crear la evaluación sin JSON y agregar preguntas manualmente desde el editor tras la creación

### Changed
- (preguntas) `distribucionPreguntas` en formulario de evaluación ahora expone los 9 tipos; los 6 nuevos quedan en 0 por defecto
- (preguntas) `distribucionPreguntas` generalizado a `Record<string, number>` — acepta cualquier tipo nuevo sin cambiar el schema
- (preguntas) Filtro de tipos en `iniciar` y `prueba` generalizado: usa las claves de `distribucionPreguntas` en vez de lista hardcodeada de 3 tipos
- (preguntas) `JsonUploader` muestra estadísticas para los 9 tipos al cargar un banco
- (hotspot) Modelo rediseñado: `zonaCorrecta {cx, cy, radio}` reemplaza array de zonas SVG; scoring por distancia euclidiana; el aprendiz hace un clic y ve solo su pin; el radio es invisible para el aprendiz pero configurable por el instructor en el editor
- (plantillas) Todos los tipos de pregunta usan ejemplos con temática OSI/redes (coherente con las preguntas base del banco)

### Docs
- Tabla "Tipos de preguntas disponibles" en README con Nivel Bloom, método de calificación y ejemplos JSON para los 6 tipos nuevos
- README actualizado con nuevo modelo hotspot (`zonaCorrecta`) y tabla de campos

---

## [1.3.0] - 2026-05-16

### Added
- (evaluaciones) Selector de competencia unificado: un único desplegable rellena automáticamente los 4 campos (código y nombre de competencia, código y resultado de aprendizaje)
- (banco) Soporte nativo del campo `texto` como alias de `enunciado` — permite cargar JSON externos sin adaptarlos

### Fixed
- (prueba) Enunciados de preguntas en blanco en modo prueba del instructor — `prueba/route.ts` no normalizaba el campo `texto` del banco externo
- (evaluaciones) Error "Invalid input: expected string, received null" al crear evaluación con descripción vacía

### Docs
- Lineamientos de formato JSON del banco de preguntas y formato Excel de aprendices agregados al README

---

## [1.2.0] - 2026-05-15

### Added
- (fichas) Fechas de vigencia independientes por ficha: `fechaInicio` y `fechaFin` propias de la ficha anulan las de la evaluación
- (email) Correo de resultado enviado al aprendiz en su correo personal al finalizar la evaluación
- (email) `emailInstitucional` como campo adicional en el modelo Aprendiz; plantilla Excel actualizada
- (email) Notificación masiva a aprendices de una ficha con mensaje personalizado; el instructor recibe copia del resumen
- (email) Botón de notificación por evaluación completa (convocatoria al instructor para verificar el correo)
- (email) Modo prueba envía vista previa del correo de resultado al instructor
- (dashboard) Cards de rendimiento por evaluación: presentaciones, tasa de aprobación y promedio propios
- (dashboard) Stat card muestra presentaciones sobre total de aprendices registrados
- (evaluaciones) Descarga del banco de preguntas en formato JSON desde la vista de edición
- (setup) Wizard de configuración inicial para Vercel (PowerShell interactivo)
- (evaluaciones) Selectores de competencia y resultado de aprendizaje desde historial (reemplazado en 1.3.0 por selector unificado)

### Fixed
- (fichas) Eliminación de ficha fallaba silenciosamente por FK sin cascade en `EvaluacionResultado`
- (fichas) Inputs `datetime-local` mostraban hora UTC en lugar de hora Bogotá (UTC-5)
- (email) Correo de modo prueba se enviaba siempre, ignorando el flag `emailNotificaciones`
- (email) Notificación por evaluación enviaba al correo personal del instructor en lugar del institucional
- (evaluaciones) Umbrales antiplagio por defecto corregidos: medio=2, alto=3

### Changed
- Versionamiento centralizado en `package.json` como única fuente de verdad; `AboutModal` y `Header` leen `APP_CONFIG.version`

---

## [1.1.0] - 2026-04-11

### Added
- (antiplagio) Anulación automática de la evaluación al superar el umbral alto de incidencias — calificación forzada a 0
- (instructores) Formularios con medidor de fortaleza de contraseña en tiempo real, toggle de visibilidad y validación de complejidad (mayúsculas, números, caracteres especiales)

### Fixed
- (antiplagio) Doble conteo de incidencias por combinación de eventos `blur` + `visibilitychange` + `fullscreenchange`
- (evaluacion) Restauración del fullscreen al volver a la evaluación tras el overlay de advertencia
- (instructores) Discrepancia entre validación client-side y server-side en el formulario de contraseña

---

## [1.0.0] - 2026-03-10

### Added
- Flujo completo del aprendiz: validar cédula + ficha → confirmar datos → evaluación → resultados
- Panel del instructor con CRUD de evaluaciones, fichas, aprendices y resultados
- Banco de preguntas con tres tipos: selección única, selección múltiple y emparejamiento
- Selección aleatoria de preguntas según distribución configurable por tipo
- Temporizador con cuenta regresiva y auto-envío al expirar
- Calificación automática con nota de corte configurable
- Crédito parcial en selección múltiple y emparejamiento (puntaje proporcional)
- Generación de informe PDF en el cliente con marca de agua, cifrado y metadatos del aprendiz
- Descarga PDF pública para aprendices con intentos agotados (sin autenticación, verificada por cédula)
- Sistema antiplagio: blur overlay, contador de incidencias, Fullscreen API, bloqueo de copy/cut/print/DevTools
- Tarjeta de integridad de sesión en resultados con severidad dinámica (verde/ámbar/rojo)
- Marca de agua en pantalla con nombre y documento del aprendiz
- Control de intentos múltiples por evaluación con registro en BD
- Intentos extra configurables por aprendiz
- Correo automático al instructor con resultado al finalizar cada evaluación
- Importación masiva de aprendices desde Excel SOFIA Plus (detección automática de columnas)
- Exportación de resultados en Excel (`.xlsx`) y CSV
- Modo prueba del instructor: presentar la evaluación sin guardar resultado
- Editor visual drag-and-drop para gestionar el banco de preguntas
- Autenticación NextAuth v4 con roles (admin / instructor)
- Seguridad: headers HTTP, JWT 8h, bcrypt cost 12, filtrado por `instructorId`
- Importación SOFIA Plus con detección automática de fila de encabezados
