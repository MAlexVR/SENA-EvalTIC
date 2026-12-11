# SENA EvalTIC

![SENA](https://img.shields.io/badge/SENA-CEET-39A900?style=flat-square) ![Version](https://img.shields.io/badge/version-2.4.0-blue?style=flat-square) ![Next.js](https://img.shields.io/badge/Next.js-16-black?style=flat-square&logo=next.js) ![TypeScript](https://img.shields.io/badge/TypeScript-Strict-3178C6?style=flat-square&logo=typescript) ![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-v4-38BDF8?style=flat-square&logo=tailwindcss) ![Prisma](https://img.shields.io/badge/Prisma-7-2D3748?style=flat-square&logo=prisma) ![PostgreSQL](https://img.shields.io/badge/Neon-Postgres-4169E1?style=flat-square&logo=postgresql) ![NextAuth](https://img.shields.io/badge/NextAuth-v4-FFCF00?style=flat-square&logo=next.js)

Sistema interactivo de evaluación técnica en línea para aprendices del **SENA - Centro de Electricidad, Electrónica y Telecomunicaciones (CEET)**. Permite a los instructores aplicar evaluaciones dinámicas con selección aleatoria de preguntas, control de intentos múltiples, temporizador, generación de informes PDF, notificación por correo electrónico al instructor y un **panel de administración completo** para gestionar evaluaciones, fichas de aprendices, resultados e importación masiva desde SOFIA Plus.

---

## Características Principales

| Característica              | Descripción                                                                                                                 |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| **Evaluación dinámica**     | Preguntas aleatorias del banco (configurable: sel. única, sel. múltiple, emparejamiento)                                   |
| **Acceso del aprendiz**     | Ficha + documento + código de la sesión → confirmar datos → iniciar                                                         |
| **Control de intentos**     | Máx. intentos configurables por evaluación + intentos extra por aprendiz y evaluación; se persisten en Neon Postgres                     |
| **Varios resultados de aprendizaje** | Una evaluación puede cubrir varios RA de una misma competencia; se aprueba con mínimo 60 % en cada uno |
| **Sin retroceso**           | Una vez respondida una pregunta y avanzado, no es posible regresar                                                          |
| **Temporizador**            | Límite configurable en minutos con cuenta regresiva visible                                                                  |
| **Calificación automática** | Puntaje sobre 100 — nota de corte configurable (65 % por defecto)                                                           |
| **Informe PDF**             | Generado en el cliente; las respuestas correctas y la retroalimentación solo aparecen cuando se cierra en todas las fichas|
| **Notificaciones por correo** | Resultado automático al instructor al finalizar cada evaluación; el sistema no envía correos a los aprendices |
| **Interfaz Móvil**          | Diseño responsive con modales optimizados para pantallas pequeñas                                                           |
| **Panel del instructor**    | Dashboard con métricas, gestión completa de evaluaciones, fichas, aprendices, resultados y exportación Excel                |
| **Modo prueba**             | El instructor puede presentar la evaluación en modo prueba — los resultados no se guardan                                   |
| **Fichas compartidas**      | Una ficha y sus aprendices se registran una vez y se asignan a varias evaluaciones, con fechas y activación por asignación |
| **Varios resultados de aprendizaje** | Cada pregunta indica su RA; para aprobar se exige 60% en cada uno                                           |
| **Editor de preguntas**     | Búsqueda, filtros, paginación, edición con vista del aprendiz, cobertura por tipo y RA, e importación con detalle de errores |
| **Markdown**                | Formato limitado (negrita, cursiva, código, enlaces, listas, tablas) en enunciados, opciones y retroalimentación            |
| **Imágenes**                | En el servidor (`UPLOAD_DIR`, WebP, cupo de 50 MB por instructor) o en Cloudinary                                          |
| **Importación SOFIA Plus**  | Importar aprendices desde el Excel de SOFIA Plus (detección automática de columnas)                                         |
| **Exportación Excel**       | Resultados exportables en `.xlsx` con dos hojas (Resultados y Resumen)                                                      |
| **Antiplagio**              | Marca de agua en pantalla (nombre y últimos 4 dígitos); contador de salidas validado en el servidor; al llegar al umbral (3 por defecto) el intento se envía automáticamente y queda **anulado con nota 0**. El instructor puede restaurar la nota. Bloqueo de copiar/pegar |
| **Contraseñas seguras**     | Formulario de instructores con medidor de fortaleza en tiempo real, toggle de visibilidad, confirmación de contraseña y validación de complejidad (mayúsculas, números, caracteres especiales) |
| **Crédito parcial**         | Selección múltiple y emparejamiento otorgan puntos proporcionales a las opciones/pares correctos seleccionados               |
| **Puntajes con decimales**  | `puntaje` almacenado como `Float`; se muestra con 1 decimal cuando hay crédito parcial (ej. 72.5%); aciertos ponderados (7.3/10) |
| **Descarga PDF por aprendiz** | El instructor puede descargar el informe PDF del último intento de cada aprendiz directamente desde la tabla de la ficha   |
| **Descarga PDF pública**    | El aprendiz que agotó sus intentos puede descargar su propio informe desde la pantalla de verificación (sin cuenta)         |
| **Autenticación**           | NextAuth v4 con credenciales (email + contraseña bcrypt) — solo instructores autorizados                                   |

---

## Pila Tecnológica (Stack)

| Capa | Tecnología |
|---|---|
| Framework | Next.js 16.5 (App Router, Turbopack) + React 19 |
| Estilos | Tailwind CSS v4 + shadcn/ui (new-york) |
| Base de datos | PostgreSQL vía Prisma 7: Neon (`@prisma/adapter-neon`) o servidor estándar (`@prisma/adapter-pg`) |
| Autenticación | NextAuth v4 (CredentialsProvider, JWT) |
| Estado global | Zustand 5 |
| Formularios | React Hook Form 7 + Zod 4 |
| Correo electrónico | Resend API |
| Generación PDF | jsPDF v4 + jspdf-autotable v5 |
| Importación/Exportación | SheetJS (xlsx) |
| Drag & drop | @dnd-kit/core + @dnd-kit/sortable |
| Iconos | Lucide React |

---

## Arquitectura y Estructura

```
prisma/
├── schema.prisma             # Modelos DB: Instructor, Evaluacion, Ficha, Asignacion, Aprendiz, Resultado
├── seed.ts                   # Crea el primer instructor + evaluación inicial
└── migrations/               # Historial de migraciones

src/
├── app/
│   ├── (public)/             # Rutas del aprendiz (Header + Footer)
│   │   ├── page.tsx          # Registro: validar cédula+ficha → confirmar → iniciar
│   │   ├── evaluacion/       # Interfaz de la evaluación (con banner modo prueba)
│   │   └── resultados/       # Resumen y PDF
│   ├── instructor/
│   │   ├── (auth)/login/     # Página de inicio de sesión
│   │   └── (protected)/      # Panel protegido por middleware
│   │       ├── dashboard/    # KPIs globales
│   │       ├── evaluaciones/ # CRUD evaluaciones + editor de preguntas
│   │       ├── fichas/       # CRUD fichas + detalle por ficha
│   │       │   └── [id]/     # Detalle: aprendices, estadísticas, resultados
│   │       ├── resultados/   # Resultados paginados + export Excel/CSV
│   │       ├── instructores/ # Gestión de instructores (solo admin)
│       └── configuracion/ # Configuración global del sistema (solo admin)
│   └── api/
│       ├── auth/[...nextauth]/
│       ├── evaluacion/
│       │   ├── iniciar/               # Valida roster, cuenta intentos, retorna preguntas
│       │   ├── finalizar/             # Registra resultado (o descarta si esPrueba)
│       │   ├── validar-aprendiz/      # POST: busca aprendiz en roster por cédula+ficha+código; retorna ultimoResultadoId
│       │   ├── pdf-resultado/[id]/    # POST público: datos PDF del resultado (cédula + código)
│       │   ├── mis-informes/          # POST público: resultados anteriores por ficha+cédula+código
│       │   └── validar-ficha/         # GET: valida que la ficha tenga alguna evaluación asignada y vigente
│       └── instructor/
│           ├── evaluaciones/          # CRUD + toggle activa
│           │   └── [id]/
│           │       ├── prueba/        # POST: inicia modo prueba (sin guardar resultado)
│           │       ├── preguntas/     # GET: descarga banco de preguntas en formato JSON
│           │       └── competencias/  # GET: competencias y RAs usados anteriormente
│           ├── fichas/
│           │   └── [id]/
│           │       └── aprendices/    # GET list + POST single/bulk import
│           ├── aprendices/
│           │   └── [id]/
│           │       ├── route.ts       # PUT editar, DELETE eliminar
│           │       └── intentos/      # PATCH conceder intentos extra
│           ├── resultados/
│           │   ├── export/            # CSV
│           │   └── export-excel/      # XLSX (dos hojas: Resultados + Resumen)
│           ├── templates/[type]/      # GET plantillas descargables (aprendices.xlsx, preguntas.json)
│           └── admin/config/         # GET+PUT configuración global (senderEmail) — solo admin
├── components/
│   ├── organisms/            # Header, tablas CRUD, PreguntasEditor, FichaDetailClient
│   ├── molecules/            # Diálogos, badges, filtros, ExcelUploader, JsonUploader
│   ├── templates/            # FormularioRegistro (2 pasos), EvaluacionFormTemplate
│   └── providers/            # SessionProvider
├── lib/
│   ├── prisma.ts             # Singleton PrismaClient con PrismaNeonHttp
│   ├── auth.ts               # authOptions (NextAuth, maxAge 8h, cookies seguras)
│   ├── auth-utils.ts         # requireInstructor() — guard server-side
│   ├── crypto.ts             # AES-256-GCM: encryptValue/safeDecrypt para API keys
│   ├── email.ts              # enviarCorreoResultado() — correo al instructor (no endpoint público)
│   ├── config.ts             # APP_CONFIG (feature flag, parámetros)
│   ├── score.ts              # calcularPuntaje()
│   └── shuffle.ts            # shuffleQuestions()
├── stores/
│   └── evaluacion-store.ts   # Estado global: preguntas, respuestas, testMode, aprendizInfo
└── types/
    └── preguntas.ts          # Tipos TS para el banco de preguntas

public/
├── assets/logos/             # Logos institucionales SVG/PNG
└── fonts/                    # NotoSans para el PDF
```

---

## Modelos de Base de Datos

```prisma
Instructor      → tiene Evaluacion[], Ficha[]
Evaluacion      → tiene Asignacion[], Resultado[]  (maxIntentos configurable)
Ficha           → tiene Aprendiz[], Asignacion[], Resultado[]  (número único por instructor)
Asignacion      → ficha + evaluación, con activa, fechaInicio, fechaFin y codigoAcceso
Aprendiz        → cédula por ficha
IntentoExtra    → intentos extra por aprendiz y evaluación
Resultado       → intento (1,2,3...) + esPrueba (true/false)
AppConfig       → clave/valor para configuración global (ej: senderEmail)
```

- **Ficha compartida**: la ficha y sus aprendices se registran una sola vez y se asignan a varias evaluaciones.
- **Borrados**: quitar una asignación o eliminar una evaluación nunca borra fichas ni aprendices; una evaluación con resultados no se puede eliminar. Eliminar una ficha sí borra sus aprendices y resultados.
- **Aprendiz**: los aprendices deben estar pre-cargados en la ficha antes de poder presentar la evaluación.
- **Resultado.intento**: permite múltiples intentos (`@@unique([cedula, evaluacionId, intento])`).
- **Resultado.esPrueba**: si `true`, el resultado no se registró desde el flujo de aprendiz.

---

## Configuración y Despliegue

### 0. Setup Wizard (recomendado)

Para una configuración guiada completa, ejecute el wizard incluido en el repositorio:

```powershell
# En PowerShell, desde la raíz del proyecto
.\setup-wizard.ps1
```

El wizard guía cada variable de entorno paso a paso, genera los secrets automáticamente, crea el schema con `prisma migrate deploy` (requiere una base de datos vacía) y crea el instructor admin. Si prefiere configurar todo manualmente, siga los pasos 1–6.

---

### 1. Clonar e Instalar

```bash
git clone <ruta-al-repositorio>
cd evaluaciones
npm install          # requiere Node.js 22.12 o superior
```

### 2. Crear la base de datos (Neon o PostgreSQL)

- **Neon**: en [console.neon.tech](https://console.neon.tech) → **New Project**, copiar la **Connection string** y usarla como `DATABASE_URL`.
- **PostgreSQL estándar** (propio, contenedor, otro proveedor): crear una base vacía y usar su cadena de conexión como `DATABASE_URL`.

El controlador se elige por el host: los terminados en `.neon.tech` usan el controlador HTTP de Neon y los demás `node-postgres`. `DATABASE_DRIVER=neon` o `DATABASE_DRIVER=pg` fuerza la elección.

### 3. Variables de Entorno

Crear `.env.local` en la raíz del proyecto (ver `.env.example` para plantilla):

```env
# Base de datos (Neon o PostgreSQL estándar)
DATABASE_URL=postgresql://user:pass@ep-xxx.neon.tech/dbname?sslmode=require
# Opcional: forzar el controlador ("neon" o "pg")
# DATABASE_DRIVER=pg

# NextAuth
NEXTAUTH_SECRET=<32-bytes-hex>
NEXTAUTH_URL=http://localhost:3000

# Datos del instructor admin inicial (seed)
INSTRUCTOR_SEED_EMAIL=admin@tu-organizacion.edu.co
INSTRUCTOR_SEED_NOMBRE=Administrador EvalTIC
INSTRUCTOR_SEED_PASSWORD=tu-contraseña-segura   # 8+ chars, mayúscula, número, símbolo

# "true" activa la base de datos; "false" usa el flujo JSON legacy.
# En producción debe ser uno de los dos: sin él la evaluación responde 503
NEXT_PUBLIC_USE_DB_BACKEND="true"

# Cifrado AES-256-GCM de la API key de Resend y el secret de Cloudinary.
# Sin esta clave no se pueden guardar esos secretos
# Generar con: node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
ENCRYPTION_KEY=<64-hex-chars>

# Resend: NO se necesita variable global — cada instructor configura
# su propia API key desde el panel en /instructor/perfil
```

#### Proxy y límites (opcionales)

| Variable | Por defecto | Para qué |
|---|---|---|
| `TRUSTED_PROXY_HOPS` | sin definir | Declara cuántos proxies delante de la app agregan su entrada a `X-Forwarded-For`; se usa la que escribió el primero de ellos, contando desde la derecha. Sin esta variable ni `CLIENT_IP_HEADER`, la cabecera se ignora y el límite es un solo cupo para todos. |
| `CLIENT_IP_HEADER` | sin definir | Declara la cabecera con la IP del cliente, por ejemplo `cf-connecting-ip` detrás de Cloudflare. Defina estas variables solo si el servidor frontal escribe o sobrescribe la cabecera. |
| `RATE_LIMIT_PER_MINUTE` | `3000` | Solicitudes por minuto a `/api/evaluacion/*`, en total (o por IP si declaró un proxy); los envíos se cuentan aparte. El navegador que ya probó el código de la sesión tiene además 60 propias. |

#### Imágenes en el servidor (opcional): `UPLOAD_DIR`

Con `UPLOAD_DIR` definido, las preguntas de punto activo pueden guardar sus imágenes en esa carpeta, por ejemplo un volumen del VPS:

```env
UPLOAD_DIR=/data/uploads
```

- La carpeta debe existir en un volumen persistente y el usuario de la app debe poder escribir en ella.
- Las imágenes (JPEG, PNG, WebP o GIF de hasta 5 MB) se convierten a WebP, máximo 1920 px por lado, sin metadatos, y se sirven en `/api/imagenes/<nombre>`.
- Cada instructor tiene un cupo (50 MB por defecto), que el administrador cambia en Configuración o al editar un instructor.
- Quien tenga Cloudinary configurado lo sigue usando; puede elegir en Mi Perfil.
- Sin `UPLOAD_DIR` (por ejemplo en Vercel) todo funciona como antes, solo con Cloudinary.
- No hay copias de seguridad automáticas: respalda el volumen junto con la base de datos. No se borra ninguna imagen.
- Si hay un proxy delante (nginx, Caddy), debe aceptar cuerpos de al menos 6 MB (`client_max_body_size 6m;`).

### 4. Migrar la base de datos y crear el primer instructor

```bash
# Crea el esquema en una base de datos vacía (migración base)
npx prisma migrate deploy

# Genera el cliente TypeScript
npx prisma generate

# Crea instructor admin + evaluación inicial + ficha de ejemplo
npx prisma db seed
```

> En una base ya creada, `npx prisma migrate deploy` aplica solo las migraciones pendientes.

> La migración base crea el esquema completo desde cero. No migra datos de versiones anteriores: no la apliques sobre una base de datos existente.

**Credenciales del seed:**
- Email: valor de `INSTRUCTOR_SEED_EMAIL` en `.env.local`
- Contraseña: valor de `INSTRUCTOR_SEED_PASSWORD` en `.env.local`
- Panel: `http://localhost:3000/instructor/login`

### 5. Ejecución en Desarrollo

```bash
npm run dev
# Disponible en http://localhost:3000
```

### 6. Build de Producción

```bash
npm run build
npm start
```

---

## Panel del Instructor

Acceso en `/instructor/login`. Incluye enlace **← Volver al inicio** para regresar a la página pública. Solo para instructores registrados.

### Dashboard
- **Indicadores por ficha**: una sección por ficha; no hay totales que mezclen fichas
- **Cards por evaluación dentro de cada ficha**: presentaron / inscritos, tasa de aprobación y promedio de esa ficha en esa evaluación, con indicador de color (verde ≥65 %, ámbar ≥40 %, rojo <40 %) y badge Activa/Inactiva

### Evaluaciones
- Crear/editar evaluaciones con banco de preguntas (subir `.json` o usar el editor visual)
- Configurar: tiempo límite, % para aprobar, **máx. intentos**, distribución de tipos de pregunta, **umbrales antiplagio** (nivel medio desde 2; anular con nota 0 al llegar a 3)
- **Selector de competencia**: desplegable con pares competencia + RA usados anteriormente — al seleccionar uno rellena automáticamente los cuatro campos (código competencia, nombre, código RA y resultado de aprendizaje)
- **Varios resultados de aprendizaje**: además del RA principal se pueden agregar otros de la misma competencia (códigos únicos). Cada pregunta se asigna a un RA en el editor o con el campo `codigoRA` del JSON
- **Editor de preguntas** (`/instructor/evaluaciones/[id]/preguntas`): drag-reorder, crear/editar/eliminar preguntas de los 3 tipos
- **Descargar banco de preguntas**: botón en la sección "Banco de preguntas" al editar y en el editor de preguntas — descarga el banco actual en formato JSON reutilizable
- **Modo prueba** (botón ⚗): el instructor presenta la evaluación sin guardar resultado; muestra banner ámbar y no envía correos
- Activar/desactivar + fechas de vigencia por evaluación

### Fichas
- CRUD completo (crear, editar, eliminar); la ficha y sus aprendices se registran una sola vez
- **Asignar evaluaciones** a una ficha existente o al crearla, quitar asignaciones sin perder aprendices ni resultados
- Número de ficha con link al **detalle de ficha** (`/instructor/fichas/[id]`)
- Activar/desactivar y fechas de vigencia por asignación (ficha + evaluación)
- **Código de la sesión** por asignación: se genera solo, se anuncia en clase y se puede copiar, cambiar o desactivar

### Detalle de Ficha (`/instructor/fichas/[id]`)
- Selector de evaluación: métricas, intentos y resultados se muestran por evaluación
- **4 métricas**: total aprendices, presentaciones, tasa aprobación, promedio puntaje
- **Tab Aprendices**: tabla con cédula, nombre, intentos (X/Y), último resultado e **integridad** (badge Normal/Bajo/Medio/Alto según umbrales configurados)
  - Agregar aprendiz individual
  - Importar desde Excel SOFIA Plus (detección automática de columnas)
  - Descargar plantilla `.xlsx`
  - Conceder intentos extra (+1) por aprendiz en la evaluación seleccionada
  - Editar/eliminar aprendices
  - Descargar informe PDF del último intento por aprendiz (ícono ↓)
- **Tab Resultados**: tabla de presentaciones + columna de integridad antiplagio + exportar Excel

### Resultados
- Tabla paginada con filtros por evaluación, ficha y resultado
- **Exportar Excel** (`.xlsx`, dos hojas: Resultados y Resumen)
- Exportar CSV (legacy)

### Instructores _(solo admin)_
- Listar (paginado, 20 por página), crear, editar y eliminar instructores
- Cada instructor gestiona sus propias evaluaciones

### Configuración del sistema _(solo admin)_
- Editar el correo remitente (`from`) de los correos de resultados al instructor
- Almacenado en `AppConfig` DB — editable sin redespliegue

---

## Flujo del Aprendiz

1. Va a la raíz `/`: allí encuentra la consulta de su evaluación y lo que conviene saber antes, durante y al terminar
2. Selecciona ficha en el dropdown (solo fichas con alguna evaluación asignada, activa y dentro de vigencia)
3. Ingresa su número de cédula y el código de la sesión → el sistema valida contra el roster; si tiene varias evaluaciones disponibles, elige una
4. Ve pantalla de confirmación con nombre, ficha, competencia, RA e intentos restantes
5. Ingresa (o confirma) su correo
6. Inicia evaluación → responde preguntas → finaliza
   Con varios resultados de aprendizaje, la selección incluye preguntas de todos; si el banco o la distribución no alcanzan, la evaluación no inicia y se informa el RA faltante. Las preguntas presentadas y no respondidas cuentan como 0 en su RA, se aprueba con mínimo 60 % en cada uno (el porcentaje mínimo global no aplica) y los puntajes por RA aparecen en resultados y en el PDF.
7. Ve su nota, sus respuestas y los puntajes por RA, con PDF descargable (se abre con su número de documento), tarjeta de **integridad de sesión** (incidencias antiplagio); el instructor recibe el resultado por correo (al aprendiz no se le envía ningún correo)

**Respuestas correctas:** se publican cuando la evaluación se cierra para **todas** las fichas que la tienen asignada (en cada una pasó la fecha de fin, o se desactivó o quitó la asignación; o se desactivó la evaluación) y nadie la está presentando. Una sola ficha abierta, programada o sin fecha de fin las retiene para todas. Antes, el servidor no envía claves, aciertos por pregunta, puntajes por tema ni retroalimentación; si algún resultado de aprendizaje tuvo menos de 3 preguntas, tampoco el puntaje por resultado.

**Volver a descargar el informe:** en el paso 4, si ya hay un intento, aparece **«Descargar mi informe (último intento)»**. Cuando la ficha ya no está abierta, se usa **«Descargar el informe de una evaluación»** en la portada, con ficha, documento y el **código vigente** de la asignación (si el instructor lo desactivó, sin código). Los códigos anteriores ya no abren informes: el aprendiz pide el actual a su instructor. Si la evaluación se quitó de la ficha, no hay código vigente y el informe no se descarga hasta volver a asignarla. Después del cierre ese informe trae las respuestas.

---

## Formatos de Importación

### Banco de Preguntas (`.json`)

El banco se sube al crear o editar una evaluación. El archivo debe ser JSON con la siguiente estructura raíz:

```json
{ "preguntas": [ ... ] }
```

#### Campos comunes

| Campo | Tipo | Requerido | Descripción |
|---|---|---|---|
| `id` | `string` o `number` | Sí | Identificador único dentro del banco. Se normaliza a string internamente. |
| `tipo` | `string` | Sí | `"seleccion_unica"`, `"seleccion_multiple"` o `"emparejamiento"` |
| `texto` | `string` | Sí | Enunciado de la pregunta. También se acepta `"enunciado"` como alias. |
| `respuestaCorrecta` | `string[]` o `string` | Sí | IDs de las opciones correctas. Se acepta tanto array como string simple. |
| `retroalimentacion` | `string` | No | Explicación que se muestra al finalizar la evaluación. |
| `codigoRA` | `string` | Solo con varios RA | Código del resultado de aprendizaje que evalúa la pregunta. Debe ser uno de los configurados; las preguntas sin código no se presentan. |
| `tema` | `string` | No | Campo informativo; ignorado por el motor de calificación. |

#### `seleccion_unica` — una sola respuesta correcta

```json
{
  "id": "p1",
  "tipo": "seleccion_unica",
  "texto": "¿Cuál es la unidad de frecuencia?",
  "opciones": [
    { "id": "a", "texto": "Voltio (V)" },
    { "id": "b", "texto": "Amperio (A)" },
    { "id": "c", "texto": "Hertz (Hz)" },
    { "id": "d", "texto": "Ohmio (Ω)" }
  ],
  "respuestaCorrecta": ["c"],
  "retroalimentacion": "La frecuencia se mide en Hertz (Hz)."
}
```

#### `seleccion_multiple` — una o más respuestas correctas

```json
{
  "id": "p2",
  "tipo": "seleccion_multiple",
  "texto": "¿Cuáles son protocolos de capa de transporte?",
  "opciones": [
    { "id": "a", "texto": "TCP" },
    { "id": "b", "texto": "HTTP" },
    { "id": "c", "texto": "UDP" },
    { "id": "d", "texto": "FTP" }
  ],
  "respuestaCorrecta": ["a", "c"],
  "retroalimentacion": "TCP y UDP operan en la capa de transporte."
}
```

> El puntaje es proporcional: seleccionar 2 de 2 correctas da crédito completo; 1 de 2 da crédito parcial (0.5). No hay penalización por opciones incorrectas seleccionadas.

#### `emparejamiento` — relacionar columna izquierda con derecha

```json
{
  "id": "p3",
  "tipo": "emparejamiento",
  "texto": "Relaciona cada capa OSI con su función:",
  "pares": [
    { "izquierda": "Capa Física",      "derecha": "Transmisión de bits" },
    { "izquierda": "Capa de Red",      "derecha": "Enrutamiento de paquetes" },
    { "izquierda": "Capa de Transporte", "derecha": "Control de flujo extremo a extremo" }
  ],
  "retroalimentacion": "Cada capa OSI tiene una responsabilidad definida."
}
```

> No lleva `opciones` ni `respuestaCorrecta` — la respuesta correcta se deriva del orden de `pares`. La columna derecha se aleatoriza al presentar la evaluación. El puntaje es proporcional a los pares emparejados correctamente.

### Tipos de preguntas disponibles

| Tipo (`tipo`) | Nombre | Nivel Bloom | Calificación | Crédito parcial |
|---|---|---|---|---|
| `seleccion_unica` | Selección única | Recordar (1) | Todo o nada | No |
| `seleccion_multiple` | Selección múltiple | Comprender (2) | Proporcional | Sí |
| `emparejamiento` | Emparejamiento | Comprender (2) | Proporcional | Sí |
| `verdadero_falso` | Verdadero / Falso | Recordar (1) | Todo o nada | No |
| `numerica` | Numérica | Aplicar (3) | Todo o nada (con tolerancia) | No |
| `ordenamiento` | Ordenamiento | Analizar (4) | Por posición correcta | Sí |
| `completar` | Completar espacios | Comprender (2) | Por espacio correcto | Sí |
| `clasificacion` | Clasificación | Analizar (4) | Por elemento correcto | Sí |
| `hotspot` | Punto activo | Aplicar (3) | Todo o nada (distancia al punto ≤ radio) | No |

#### `verdadero_falso` — afirmación verdadera o falsa

```json
{
  "id": "vf1",
  "tipo": "verdadero_falso",
  "enunciado": "El sol es una estrella.",
  "respuestaCorrecta": ["verdadero"],
  "retroalimentacion": "El sol es la estrella más cercana a la Tierra."
}
```

#### `numerica` — respuesta numérica con tolerancia

```json
{
  "id": "num1",
  "tipo": "numerica",
  "enunciado": "¿Cuál es la velocidad de la luz en el vacío?",
  "respuestaCorrecta": 299792458,
  "tolerancia": 0,
  "unidad": "m/s",
  "retroalimentacion": "La velocidad de la luz en el vacío es exactamente 299,792,458 m/s."
}
```

> `tolerancia: 0` exige coincidencia exacta. `tolerancia: 5` acepta cualquier valor entre `respuestaCorrecta - 5` y `respuestaCorrecta + 5`.

#### `ordenamiento` — ordenar elementos en la secuencia correcta

```json
{
  "id": "ord1",
  "tipo": "ordenamiento",
  "instruccion": "Ordena los pasos del método científico.",
  "elementos": [
    { "id": "e1", "texto": "Observación" },
    { "id": "e2", "texto": "Hipótesis" },
    { "id": "e3", "texto": "Experimentación" },
    { "id": "e4", "texto": "Conclusión" }
  ],
  "respuestaCorrecta": ["e1", "e2", "e3", "e4"],
  "retroalimentacion": "El método científico sigue este orden lógico."
}
```

> Los elementos se presentan en orden aleatorio al aprendiz. El crédito es `posiciones_correctas / total`.

#### `completar` — llenar espacios en blanco

```json
{
  "id": "comp1",
  "tipo": "completar",
  "instruccion": "Completa la oración.",
  "segmentos": [
    { "tipo": "texto", "contenido": "El agua hierve a " },
    { "tipo": "espacio", "id": "temp", "respuestaCorrecta": "100", "opciones": ["0", "100", "-273"] },
    { "tipo": "texto", "contenido": " grados Celsius." }
  ],
  "retroalimentacion": "El punto de ebullición del agua a presión estándar es 100 °C."
}
```

> Si `opciones` está vacío, el aprendiz escribe libremente. El crédito es `espacios_correctos / total_espacios`.
>
> Para reducir la rigidez de la comparación exacta, cada espacio puede incluir `respuestasAlternativas`: un array de sinónimos o variantes válidas que el sistema aceptará como correctas (ignora mayúsculas, tildes y espacios al inicio/final). Ejemplo: `"respuestaCorrecta": "confiable"` con `"respuestasAlternativas": ["segura", "fiable", "garantizada"]`. Estas alternativas nunca se envían al cliente; se usan solo en la calificación server-side.

#### `clasificacion` — asignar elementos a categorías

```json
{
  "id": "clas1",
  "tipo": "clasificacion",
  "instruccion": "Clasifica cada organismo en su reino.",
  "categorias": [
    { "id": "c1", "etiqueta": "Reino Animal" },
    { "id": "c2", "etiqueta": "Reino Vegetal" }
  ],
  "elementos": [
    { "id": "e1", "texto": "León" },
    { "id": "e2", "texto": "Roble" },
    { "id": "e3", "texto": "Mariposa" }
  ],
  "respuestaCorrecta": { "c1": ["e1", "e3"], "c2": ["e2"] },
  "retroalimentacion": "Los animales pertenecen al reino Animal, las plantas al reino Vegetal."
}
```

> El crédito es `elementos_clasificados_correctamente / total_elementos`.

#### `hotspot` — hacer clic en un punto de una imagen

El aprendiz hace **un solo clic** sobre la imagen. El sistema verifica si el clic cae dentro del radio de tolerancia del punto correcto. La imagen se sube desde el editor (Cloudinary o el servidor, ver `UPLOAD_DIR`); la `zonaCorrecta` se configura visualmente haciendo clic sobre la preview.

```json
{
  "id": "hs1",
  "tipo": "hotspot",
  "instruccion": "En el diagrama de topología, haz clic sobre el dispositivo que actúa como default gateway.",
  "imagen": "https://res.cloudinary.com/{cloud_name}/image/upload/evaluaciones/topologia-red.jpg",
  "imagenAlt": "Diagrama de red en estrella con router, switch y cuatro PCs",
  "zonaCorrecta": { "cx": 50, "cy": 20, "radio": 12 },
  "retroalimentacion": "El router es el default gateway porque conecta la LAN con redes externas."
}
```

| Campo | Descripción |
|-------|-------------|
| `imagen` | URL de la imagen (se sube desde el editor). Dejar `""` en la plantilla. |
| `zonaCorrecta.cx` | Centro X del punto correcto, 0–100 (% del ancho de imagen) |
| `zonaCorrecta.cy` | Centro Y del punto correcto, 0–100 (% del alto de imagen) |
| `zonaCorrecta.radio` | Radio de tolerancia, 0–100 (% del ancho). Configurable por el instructor en el editor. |

> **Calificación:** Todo o nada. Correcto si `√((click.x − cx)² + (click.y − cy)²) ≤ radio`. El aprendiz ve solo su pin; el radio de tolerancia no se muestra.

#### Reglas del banco

- Los `id` de preguntas deben ser únicos dentro del archivo.
- Los `id` de opciones (`"a"`, `"b"`…) deben ser únicos dentro de cada pregunta; pueden repetirse entre preguntas.
- El banco puede tener más preguntas que las que se presentan en la evaluación — la distribución (cuántas de cada tipo) se configura al crear la evaluación y la selección es aleatoria.
- Tamaño máximo del archivo: **5 MB**.
- La plantilla descargable (`Evaluaciones → Descargar plantilla preguntas`) incluye un ejemplo de cada tipo.

---

### Listado de Aprendices (`.xlsx`)

El listado se importa en el detalle de una ficha (**Tab Aprendices → Importar desde Excel**). El archivo puede ser una exportación directa de **SOFIA Plus** o una plantilla propia.

#### Columnas requeridas

| Columna | Descripción | Ejemplo |
|---|---|---|
| `tipoDocumento` | Tipo de documento de identidad | `CC`, `TI`, `CE` |
| `cedula` | Número de documento (sin puntos ni espacios) | `1020304050` |
| `nombres` | Nombres del aprendiz | `Juan Carlos` |
| `apellidos` | Apellidos del aprendiz | `Pérez Gómez` |

#### Columnas opcionales

| Columna | Descripción | Notas |
|---|---|---|
| `email` | Correo (cualquier tipo) | Alias genérico — se usa si no hay columnas específicas |
| `Correo Institucional` | Correo `@soy.sena.edu.co` | Tiene prioridad sobre `email` al guardar el correo del aprendiz |
| `Correo Personal` | Correo personal del aprendiz | Dato de contacto; no se le envían correos |

#### Compatibilidad con SOFIA Plus

El importador detecta automáticamente la fila de encabezados buscando en las **primeras 20 filas** la que contenga al menos 2 palabras clave de: `cédula`, `nombres`, `apellidos`, `tipo`, `documento`. Esto permite pegar directamente la exportación de SOFIA Plus sin modificar el archivo.

> Si una columna no existe en el archivo, el campo se guarda vacío — no causa error. La cédula es el único campo estrictamente requerido para identificar al aprendiz.

La plantilla descargable (`Detalle de ficha → Descargar plantilla aprendices`) incluye una fila de ejemplo con el formato esperado.

---

## Roles y Seguridad

| Rol | Acceso |
|---|---|
| **Admin** | Todas las secciones + gestión de instructores |
| **Instructor** | Dashboard, sus evaluaciones, fichas, aprendices, resultados |
| **Aprendiz** | Flujo público: ficha + documento + código → evaluación → resultados |

### Medidas de seguridad implementadas

- **Proxy centralizado** (`src/proxy.ts`): protege las rutas `/instructor/*` a nivel de enrutamiento con JWT (Next.js 16 usa `proxy.ts` en lugar de `middleware.ts`)
- **API routes** `/api/instructor/**`: verifican sesión con `requireInstructor()` (doble protección)
- **Contraseñas**: hasheadas con bcryptjs (cost 12); requisitos: 8+ chars, mayúscula, número y carácter especial
- **JWT sessions**: expiración de 8 horas (jornada laboral); cookies `httpOnly`, `sameSite: lax`, `secure` en producción
- **Horizontal privilege escalation**: todas las queries filtran por `instructorId` — un instructor no puede acceder a recursos de otro
- **RBAC**: flag `isAdmin` verificado en todas las rutas admin
- **Headers HTTP**: `X-Frame-Options`, `X-Content-Type-Options`, `Strict-Transport-Security`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy` en `next.config.ts` y `Content-Security-Policy` en `src/proxy.ts`
- **Correo server-side**: el envío de correos al instructor ocurre dentro de `/api/evaluacion/finalizar` — no hay endpoint público de email abusable
- **Cifrado de secretos**: la API key de Resend y el secret de Cloudinary se cifran con AES-256-GCM; sin `ENCRYPTION_KEY` no se guardan
- **Código de la sesión**: 6 caracteres sin mayúsculas ni minúsculas distintas; un código errado responde igual que un documento desconocido y no viaja en direcciones ni registros. Los informes anteriores solo abren con el código vigente: cambiarlo anula uno filtrado
- **Límites de intentos**: el inicio de sesión de instructor se limita solo por cuenta (50 intentos fallidos cada 15 minutos para navegadores sin marca). Un navegador que ya ingresó a la cuenta tiene 8 propios, que nadie más puede gastar. No hay límite por IP ni bloqueo del aprendiz por códigos errados: todos pueden compartir una dirección y cualquiera que conociera un documento podría dejar fuera a su dueño
- **Fuerza bruta contra el código**: la única barrera es el límite de solicitudes. El código tiene 31^6 ≈ 887 millones de combinaciones; a 3000 por minuto, y probando además con el documento de un inscrito, la probabilidad de acertar es 0,02 % en una hora, 0,16 % en una jornada de 8 horas y 15 % en 30 días seguidos (50 % en unos 103 días). Cada marca de navegador que tenga el atacante suma 60 por minuto, y cada asignación adicional de la ficha multiplica la probabilidad. Genere un código nuevo en cada sesión
- **Salón con IP compartida**: al probar el código de la sesión (inscrito en la ficha), el navegador recibe una marca firmada, `HttpOnly`, válida 8 horas, con 60 solicitudes por minuto propias (los envíos aparte), de modo que un equipo que inunde la IP compartida no lo detiene. Hay una sola bolsa por aprendiz y ficha; agotada, cuenta contra la IP como los demás
- **Sesiones**: borrar un instructor, cambiar su contraseña o quitarle el rol de administrador surte efecto en la siguiente solicitud
- **Entradas acotadas**: las rutas públicas y la carga de imágenes dejan de leer al superar un tamaño fijo, y de las respuestas solo se guardan campos conocidos
- **Modo prueba**: requiere token JWT de instructor para finalizar (no puede ser falsificado)
- **Límites de upload**: JSON ≤ 5 MB, Excel ≤ 10 MB; validación de extensión y tipo MIME

### Lo que depende de la infraestructura y sus límites

- El proxy HTTPS debe ser la única entrada a la app y limitar el tamaño de las solicitudes. Si entrega la IP del cliente, declárelo con `TRUSTED_PROXY_HOPS` o `CLIENT_IP_HEADER`.
- Contra una inundación, quien aún no ha probado el código desde su navegador (o usa una asignación sin código) depende del cupo compartido: unas 50 solicitudes por segundo lo agotan y responden 429 a todos ellos. Quien tenga el código y documentos de compañeros puede gastar las bolsas de ellos, que vuelven entonces al cupo compartido. La saturación de la red o del servidor no se resuelve en la aplicación: requiere el proxy, el firewall o ubicar el equipo. La marca es `Secure` en producción: sin HTTPS no se guarda.
- Con un proxy declarado, el límite se agrupa por la dirección que este reporta: si deja pasar la cabecera escrita por el cliente, un atacante puede cambiarla en cada solicitud y evadir el límite. Quite esas variables si no está seguro.
- Quien conozca el correo de un instructor puede bloquear por 15 minutos el ingreso desde navegadores sin marca. El inicio de sesión no tiene un límite global: la protección contra una avalancha de correos distintos corresponde al servidor frontal.
- Los contadores de intentos viven en memoria: valen para una sola réplica y se reinician con la app.
- El aprendiz se identifica con documento y código compartido en clase: quien esté en la sesión y conozca el documento de otro puede suplantarlo.
- La publicación de respuestas espera a todas las fichas asignadas en ese momento. Una ficha asignada después, o las mismas preguntas copiadas a otra evaluación, no se pueden proteger: quien ya vio las respuestas puede compartirlas.

---

## Notas Técnicas

### Prisma 7 con Neon HTTP
La URL de la DB **no va** en `schema.prisma` (Prisma 7 breaking change). Va en `prisma.config.ts`:
```ts
datasource: { url: process.env.DATABASE_URL! }
```
El cliente en runtime usa `PrismaNeonHttp` (HTTP serverless, compatible con Vercel Edge):
```ts
const adapter = new PrismaNeonHttp(process.env.DATABASE_URL!, {});
const prisma = new PrismaClient({ adapter });
```
> `PrismaNeonHttp` no soporta transacciones — usar `findFirst` + `create` en lugar de `upsert`.

### Zod v4 con React Hook Form
`z.coerce.number()` causa incompatibilidad de tipos en Zod v4. Usar:
```ts
z.number() + onChange={(e) => field.onChange(e.target.valueAsNumber)}
```

### Feature Flag `NEXT_PUBLIC_USE_DB_BACKEND`
- `false` (legacy): lee archivos JSON locales — flujo original sin base de datos; nunca publica las respuestas
- Sin definir, en producción las rutas del aprendiz responden 503
- `true` (DB): valida aprendiz en roster, cuenta intentos, registra resultado en la base de datos
- Debe ser `NEXT_PUBLIC_` para que sea consistente entre server y client (evita hydration mismatch)

### Importación SOFIA Plus
El parser detecta automáticamente la fila de encabezados (busca en las primeras 20 filas la que contenga ≥2 palabras clave de: cédula, nombres, apellidos, tipo, documento). Compatible con el formato de exportación de SOFIA Plus.

### PDF y Fuentes
`public/fonts/NotoSans-Regular.ttf` es necesaria para renderizar tildes (á, é) y ñ en el informe PDF.

### Medidas Antiplagio

**Durante la evaluación (`/evaluacion`):**

- Sin selección de texto ni clic derecho; copiar, cortar, pegar, soltar texto e imprimir bloqueados.
- Cuentan como incidencia: cambiar de pestaña o de ventana, salir de pantalla completa y presionar `Impr Pant` (cuando el navegador entrega la tecla). Antes del límite, el aviso queda hasta que el aprendiz pulsa «Volver a la evaluación»; el tiempo sigue corriendo.
- El servidor solo acepta reportes de un intento iniciado y vigente, enviados por el navegador que lo inició, y guarda un registro por interrupción. Los que no llegan viajan con el envío de las respuestas.
- Las preguntas quedan congeladas al iniciar el intento: se califica lo que el aprendiz vio, aunque se edite el banco. Volver a iniciar un intento vigente lo retoma: mismo inicio, mismas preguntas e incidencias.
- Marca de agua con el nombre y los últimos 4 dígitos del documento.

**Al llegar al umbral alto (3 por defecto):** la evaluación se envía automáticamente. Si el servidor confirma el límite, el intento queda **anulado con nota 0, no aprobado**. Desde Resultados, el instructor puede descartar la alerta o reabrir la revisión para restaurar la nota original. El modo prueba aplica la misma regla sin guardar el resultado.

> **Límites:** el navegador no puede impedir capturas del sistema operativo, fotos con otro dispositivo ni ayuda fuera de la pantalla, ni saber por qué se perdió el foco. El control registra salidas, no demuestra plagio. El instructor puede revisar las incidencias y restaurar la nota.

**Informe PDF:**
- Marca de agua diagonal personalizada en cada página con nombre + tipo + número de documento del aprendiz
- Metadatos del PDF (título, asunto, autor) con datos del aprendiz — persisten aunque se recorte la marca de agua
- `setEncryption()` con contraseña de apertura = cédula del aprendiz y sin permisos de copia ni impresión (lectores que respetan el estándar PDF)

### Crédito Parcial en Selección Múltiple y Emparejamiento

Fórmula leniente (sin penalización por respuestas incorrectas):

- **Selección múltiple**: `crédito = opciones_correctas_seleccionadas / total_opciones_correctas`
- **Emparejamiento**: `crédito = pares_correctos / total_pares`
- **Selección única**: sigue siendo todo-o-nada (solo hay una respuesta correcta)

El `puntajeTotal` se calcula como `(suma_de_créditos / total_preguntas) × 100`. En los resultados y el PDF, las preguntas con crédito parcial (0 < crédito < 1) se muestran como **"Parcial"** en ámbar con el detalle (e.g., "3 de 4 opciones correctas").

### Resend — configuración por instructor

Cada instructor gestiona su propio correo desde **Panel → Mi Perfil**:

1. Crear cuenta gratuita en [resend.com](https://resend.com) (3 000 correos/mes gratis)
2. Ir a **API Keys** y generar una nueva clave
3. En la app: `/instructor/perfil` → pegar la API key → activar el toggle

Los correos llegan al email institucional del instructor dueño de cada evaluación.

### Correo remitente (`from`) — configurable por el admin

El campo `from` de todos los correos se almacena en la tabla `AppConfig` con la clave `senderEmail`.
El valor por defecto es `EvalTIC SENA <onboarding@resend.dev>` (plan gratuito de Resend, sin verificación de dominio).

El admin puede cambiarlo desde **Panel → Administración → Configuración del sistema** (`/instructor/configuracion`).
Si en el futuro se verifica un dominio propio en Resend, solo hay que actualizar ese campo desde la UI.

---

## Vercel — Variables de Entorno en Producción

En **Vercel Dashboard → Settings → Environment Variables** agregar:

### Obligatorias

| Variable | Valor | Cómo obtenerla |
|---|---|---|
| `DATABASE_URL` | Connection string de Neon (pooler) o de PostgreSQL | Neon console → Connect → Pooled connection |
| `NEXTAUTH_SECRET` | 32 bytes en hex | `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` |
| `NEXTAUTH_URL` | `https://tu-dominio.vercel.app` | URL pública del deploy |
| `NEXT_PUBLIC_USE_DB_BACKEND` | `true` | Activa el backend Neon |

### Para el seed inicial (primer despliegue)

Solo se necesitan al correr `npx prisma db seed`. Pueden eliminarse después.

| Variable | Descripción | Default si se omite |
|---|---|---|
| `INSTRUCTOR_SEED_EMAIL` | Email del instructor admin | — (falla el seed) |
| `INSTRUCTOR_SEED_PASSWORD` | Contraseña del instructor admin (8+ chars, mayúscula, número, símbolo) | — (falla el seed) |
| `INSTRUCTOR_SEED_NOMBRE` | Nombre del instructor admin | `Administrador EvalTIC` |

### Opcionales pero recomendadas

| Variable | Descripción | Default si se omite |
|---|---|---|
| `DATABASE_DRIVER` | `neon` o `pg` | Según el host de `DATABASE_URL` |
| `ENCRYPTION_KEY` | 64 hex chars (32 bytes) para cifrar API keys de Resend en la DB | Sin cifrado — las keys se guardan en texto plano |

Generar `ENCRYPTION_KEY`:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

> Las API keys de Resend **no son variables de entorno globales** — cada instructor las configura desde su perfil (`/instructor/perfil`). El `ENCRYPTION_KEY` solo cifra esas keys antes de guardarlas en la BD.

---

## Actualización de 2.0.x a 2.1.0

1. (Opcional, imágenes en el servidor) monta un volumen persistente y define `UPLOAD_DIR`.
2. Despliega la versión nueva y aplica **de inmediato** las migraciones, sin aprendices presentando:

```bash
npx prisma migrate deploy
```

No se vuelve a ejecutar el seed. Las tres migraciones solo agregan columnas y tablas; aun así, respalda la base si ya tiene información real.

---

## Despliegue de la versión 2.0.0

La versión 2.0.0 requiere una **base de datos vacía**:

```bash
npx prisma migrate deploy
npx prisma db seed
```

> La migración base **no debe ejecutarse sobre una base de datos existente**: no actualiza ni migra datos de versiones 1.x. Conserva la base anterior y apunta `DATABASE_URL` a una nueva.

El despliegue automático de Vercel desde `main` está desactivado en `vercel.json`.

---

## Preguntas frecuentes sobre base de datos y despliegue

### ¿Se borra la base de datos al hacer `git push`?

**No.** La base de datos vive en **Neon Postgres**, no en el repositorio. Hacer push solo sube código fuente.

La BD solo se modifica cuando:
- Se ejecuta una migración (`prisma migrate deploy`, `prisma migrate dev`, `prisma db push`).
- Se ejecuta el seed (`prisma db seed`).
- Se cambia la variable de entorno `DATABASE_URL` a otra base de datos.

### ¿El build de Vercel aplica migraciones automáticamente?

**No.** El script de build actual es:

```json
"build": "prisma generate && next build"
```

Esto genera el cliente Prisma, pero **no ejecuta migraciones**. Si haces push de un cambio que modifica `schema.prisma`, la aplicación puede fallar en runtime porque el esquema de la BD no coincide.

### ¿Cómo aplicar migraciones de forma segura en producción?

Opción recomendada: incluir la migración dentro del build.

Cambia `package.json`:

```json
"build": "prisma generate && prisma migrate deploy && next build"
```

`prisma migrate deploy` aplica **solo** las migraciones pendientes y nunca borra datos por sí solo. Es seguro si tus migraciones son aditivas (agregar columnas/tablas), pero revisa siempre el SQL generado antes de subirlo.

También puedes aplicarlas manualmente desde tu terminal conectado a la BD de producción:

```bash
npx prisma migrate deploy
```

> Nunca uses `npx prisma db push` ni `npx prisma migrate dev` contra la base de datos de producción. Esos comandos están pensados para desarrollo local.

### ¿Cómo hacer backup antes de una migración importante?

Neon guarda automáticamente el estado de la base de datos. Puedes crear un **branch** o usar **point-in-time restore** desde la consola de Neon antes de aplicar migraciones riesgosas.

Pasos rápidos:
1. Ve a [console.neon.tech](https://console.neon.tech).
2. Selecciona tu proyecto y base de datos.
3. Crea un branch desde el estado actual o usa **Restore** si es necesario.

### ¿Qué pasa si cambio `DATABASE_URL` en Vercel?

La aplicación se conectará a la nueva base de datos. Si apuntas a una BD vacía, deberás volver a ejecutar:

```bash
npx prisma migrate deploy
npx prisma db seed
```

Si apuntas accidentalmente a una URL incorrecta, el deploy fallará o la app no tendrá acceso a los datos anteriores. Por eso se recomienda validar la URL antes de guardar los cambios.

### ¿Un fix de frontend puede afectar la base de datos?

**No.** Si el cambio solo toca archivos dentro de `src/app/`, `src/components/` o `src/lib/` sin modificar Prisma, no hay riesgo para la BD. Ejemplo: el fix que habilita el botón "Siguiente Pregunta" para todos los tipos de pregunta solo cambia la validación del lado del cliente.
