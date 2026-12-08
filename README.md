# Wattalis · sitio público

Sitio web público de Wattalis. Tiene dos recorridos:

1. **Pacientes**: buscar especialistas de la salud por nombre, especialidad o
   ubicación, filtrar, consultar perfiles con servicios, sedes, horario de
   atención y datos de contacto del consultorio.
2. **Clínicas y profesionales**: conocer el software de gestión de Wattalis y
   entrar a la aplicación privada desde un enlace configurable.

Es una aplicación independiente de la aplicación privada: no comparte
autenticación, permisos, tablas ni flujos con ella. El alcance actual es un
directorio informativo con contacto directo; no hay reserva en línea,
disponibilidad, cuentas de pacientes, pagos, reseñas ni teleconsulta.

- Next.js 16 (App Router, Turbopack) · React 19 · TypeScript estricto
- CSS propio con variables (`src/app/globals.css`), sin librerías de UI
- Sin base de datos: arranca con datos ficticios de demostración
- Gestor de dependencias: **npm** (`package-lock.json`)

## Arranque rápido

Requisitos: Node.js 20.9 o superior (probado con Node 22).

```bash
npm install
npm run dev
```

Abre <http://localhost:3000>. No hace falta configurar nada: sin variables de
entorno el sitio funciona en modo demo con 14 perfiles ficticios (13
publicados y 1 en borrador).

## Comandos

| Comando             | Qué hace                                               |
| ------------------- | ------------------------------------------------------ |
| `npm run dev`       | Servidor de desarrollo                                 |
| `npm run lint`      | ESLint (reglas de Next.js y TypeScript)                |
| `npm run typecheck` | Genera tipos de rutas y ejecuta `tsc --noEmit`         |
| `npm run test`      | Pruebas con Vitest (búsqueda, publicación, contacto)   |
| `npm run check`     | lint + typecheck + test                                |
| `npm run build`     | Compilación de producción                              |
| `npm run start`     | Sirve la compilación de producción                     |

## Rutas

| Ruta                     | Función                                                   |
| ------------------------ | --------------------------------------------------------- |
| `/`                      | Inicio institucional y buscador                           |
| `/especialistas`         | Directorio con búsqueda, filtros, orden y paginación      |
| `/especialistas/[slug]`  | Perfil público (404 si no existe o no está publicado)     |
| `/especialistas/[slug]/reportar` | Reportar información incorrecta de un perfil (sin indexar) |
| `/especialidades`        | Áreas y especialidades con perfiles publicados            |
| `/especialidades/[slug]` | Especialidad con acceso a sus resultados                  |
| `/para-clinicas`         | Página comercial del software de gestión                  |
| `/solicitar-informacion` | Formulario para clínicas: publicar perfil, conocer el software o contratar un plan |
| `/planes`                | Planes y precios: selector mensual/anual, comparativa, contratación, gestión de la suscripción, Corporativo y preguntas frecuentes |
| `/nosotros`              | Presentación de Wattalis                                  |
| `/contacto`              | Canales institucionales configurados                      |
| `/privacidad`            | Aviso de privacidad (texto aprobado o «pendiente»)        |
| `/terminos`              | Términos y condiciones (texto aprobado o «pendiente»)     |
| `/robots.txt`, `/sitemap.xml`, `/opengraph-image`, `/icon.svg` | SEO y recursos |

## Estructura

```
content/legal/              Textos legales aprobados (Markdown)
public/ilustraciones/       Ilustración de portada y retratos ilustrativos (SVG propios)
src/app/                    Rutas (App Router), metadatos, robots y sitemap
src/components/             Componentes de interfaz
src/lib/directory/          Directorio público
  types.ts                  Modelo: PublicProfessional, PublicLocation, PublicService, PublicOfficeHours
  catalog.ts                Áreas, especialidades y alias de ubicación
  normalize.ts              Normalización de texto (acentos, mayúsculas, género y número)
  search.ts                 Búsqueda, filtros, facetas, orden y estado en la URL
  provider.ts               Contrato que debe cumplir cualquier fuente de datos
  providers/demo*.ts        Proveedor local y datos ficticios
  index.ts                  Interfaz única de lectura que consumen páginas y componentes
src/lib/leads/              Formulario «Solicita información»: campos, validación y entrega
src/lib/guidance/           Orientación con IA: señales de alarma, Claude, cercanía y límite
src/lib/site.ts             Configuración institucional (variables de entorno)
src/lib/seo.ts              Política de indexación y metadatos
src/lib/format.ts           Formatos es-MX: MXN, duración, horario, dirección
```

Páginas y componentes **solo** importan desde `@/lib/directory`; nunca desde un
proveedor concreto.

## Configuración

Copia `.env.example` como `.env.local`. Todas las variables son opcionales.
La mayoría de las páginas se generan al compilar, así que después de cambiar
una variable vuelve a ejecutar `npm run build`.

| Variable                        | Uso                                                                 |
| ------------------------------- | ------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL`          | URL pública del sitio (canónicas, Open Graph, sitemap). Por defecto `http://localhost:3000` |
| `NEXT_PUBLIC_WATTALIS_APP_URL`  | URL de la aplicación privada. Sin ella se omite «Acceso al sistema» en el encabezado, el menú móvil, el pie, `/para-clinicas` y `/contacto`, y `/planes` muestra los precios iniciales ilustrativos sin contratación en línea. Con ella, `/planes` lee los precios vigentes de `GET <app>/api/billing/catalog` (cada 60 s) y «Elegir plan» abre la contratación en la aplicación |
| `WATTALIS_ALLOW_INDEXING`       | `true` para permitir indexación. Vacío = `robots.txt` bloquea todo y cada página lleva `noindex` |
| `WATTALIS_DATA_SOURCE`          | Fuente del directorio. Hoy solo `demo`                              |
| `WATTALIS_SALES_EMAIL` / `_PHONE` | Canal comercial visible en `/contacto` y `/solicitar-informacion`; el correo es el destinatario por defecto del formulario |
| `RESEND_API_KEY`, `WATTALIS_LEADS_FROM`, `WATTALIS_LEADS_TO` | Entrega por correo del formulario «Solicita información» (ver «Formulario para clínicas») |
| `WATTALIS_MEDIA_URL` | Origen https de las fotos de perfiles y consultorios cuando las sirve otro dominio |
| `WATTALIS_REPORTS_TO` | Destinatarios de los reportes de información incorrecta. Por defecto, los del formulario para clínicas |
| `ANTHROPIC_API_KEY`, `WATTALIS_AI_MODEL` | Orientación con IA de la portada (ver «Orientación con IA») |
| `WATTALIS_GUIDANCE_LIMIT`, `WATTALIS_GUIDANCE_WINDOW_MINUTES` | Consultas de orientación por persona y ventana (por defecto 5 cada 60 minutos) |
| `UPSTASH_REDIS_REST_URL` / `_TOKEN` (o `KV_REST_API_URL` / `_TOKEN`) | Límite de consultas compartido entre servidores. Sin ellas se cuenta en memoria |
| `WATTALIS_CONTACT_EMAIL` / `_PHONE` | Contacto institucional general en `/contacto`                  |
| `WATTALIS_SOCIAL_FACEBOOK` / `_INSTAGRAM` / `_LINKEDIN` | Redes en el pie y en `/contacto`. Se muestran solo si existen |

Si no hay ningún canal configurado, `/contacto` muestra «Configuración
pendiente» en lugar de inventar datos.

## Modo demo y contenido de ejemplo

Los perfiles de demostración están en
`src/lib/directory/providers/demo-data.ts`. Todos son ficticios:

- calles con nombres de ejemplo («Calle Ejemplo», «Av. Demostración»),
  teléfonos con el bloque `0000` y correos con el dominio reservado `.example`;
- `isDemo: true`, que hace que el perfil muestre «Perfil ficticio», presente
  teléfono y correo como texto (sin enlaces `tel:`, `mailto:` ni mapa) y quede
  fuera de indexación y del sitemap.

Casos cubiertos: 5 áreas, 3 ciudades (Ciudad de México, Guadalajara,
Monterrey), un perfil con dos sedes y precios distintos por sede
(`ana-lucia-rios-peralta`), servicios sin precio, perfiles sin fotografía,
un perfil con datos opcionales incompletos (`mariana-leal-guajardo`) y uno
sin publicar (`hector-medina-rosales`, devuelve 404).

Para cambiar el contenido demo, edita ese archivo respetando los tipos de
`types.ts`. Las áreas y especialidades viven en `catalog.ts`; solo se
muestran las que tienen al menos un perfil publicado.

## Búsqueda

- Busca por nombre, especialidad, área, título declarado y servicios; la
  ubicación por colonia, municipio o alcaldía, ciudad, estado, código postal
  y alias (`cdmx`, `gdl`, `mty`…).
- Ignora mayúsculas, acentos y espacios, y tolera género y número:
  «psicologa» encuentra «Psicóloga» y «Psicología».
- Texto, ubicación y filtros se aplican en conjunto. Cada palabra de la
  ubicación debe coincidir con una misma sede.
- Todo el estado vive en la URL y se puede compartir:
  `/especialistas?q=psicologia&ubicacion=cdmx&area=psicologia&especialidad=terapia-de-pareja&ciudad=ciudad-de-mexico&orden=alfabetico&pagina=2`.
  Cambiar cualquier criterio reinicia la página. Valores desconocidos se ignoran.
- Orden: «Mayor coincidencia» cuando hay texto y «Alfabético (A–Z)»; los
  empates se resuelven por apellido y luego por identificador.
- El formulario funciona sin JavaScript (GET); con JavaScript añade
  sugerencias navegables con teclado.
- **Cerca de mí:** el botón «Buscar cerca de mí» usa la ubicación del
  dispositivo y añade `cerca=lat,lng` redondeado a dos decimales (~1 km).
  Ordena por distancia en línea recta a la sede más cercana (orden
  `distancia`) y muestra «A 2.3 km» en cada resultado. Los perfiles sin
  coordenadas van al final.
- **Filtros del consultorio** (`abierto`, `enlinea`, `factura`, `accesible`
  con valor `1`): abierto ahora según el horario de atención en la hora del
  centro de México (no es disponibilidad de citas), atiende en línea, emite
  factura y acceso para silla de ruedas.
- Desde un perfil, «Volver a los resultados» restaura la búsqueda de origen
  (parámetro `volver`, saneado en el servidor). Si se entra directo, lleva al
  directorio general.

## Formulario para clínicas

`/solicitar-informacion` recoge los datos de clínicas y profesionales
interesados. Todos los botones comerciales llevan aquí («Contactar a
Wattalis», «Quiero publicar mi perfil», «Hablar con ventas», etc.) con el
interés ya marcado mediante la URL:
`/solicitar-informacion?interes=plan&plan=profesional&origen=planes`
(`interes`: `perfil`, `software`, `plan` o `corporativo`).

- Campos obligatorios: nombre, correo, teléfono o WhatsApp, clínica, ciudad,
  interés y aceptación del aviso de privacidad. Opcionales: área, tamaño del
  equipo, plan y mensaje.
- Se valida en el servidor (`src/lib/leads/validate.ts`) con mensajes en
  español. Funciona sin JavaScript; con JavaScript conserva lo escrito y lleva
  el foco al resumen de errores.
- Antispam sin captcha: una casilla trampa invisible y un tiempo mínimo de
  llenado (2 s). A los robots se les muestra éxito sin entregar nada.
- Entrega (`src/lib/leads/deliver.ts`):
  - **Correo vía Resend** con `RESEND_API_KEY` + `WATTALIS_LEADS_FROM` +
    destinatario (`WATTALIS_LEADS_TO` o `WATTALIS_SALES_EMAIL`). El correo
    llega en texto plano y «Responder» le escribe directamente a la persona.
  - Sin configuración, en `npm run dev` la solicitud se imprime en la
    terminal; en producción el botón queda deshabilitado y la página avisa
    que el envío no está habilitado.
- Las solicitudes no se guardan en el sitio: el correo es el único registro.
  En los registros del servidor no se escriben datos personales.
- Para activarlo: crea una cuenta en Resend, verifica el dominio de Wattalis,
  genera una clave de API y define las tres variables en el hosting.

## Orientación con IA

El bloque «¿No sabes con qué especialista acudir?» de la portada recibe una
descripción libre (hasta 500 caracteres) y una ubicación (colonia o ciudad
escrita, o la ubicación del dispositivo), y responde con:

1. una orientación breve generada con Claude (sin diagnóstico, medicamentos
   ni tratamientos);
2. la especialidad sugerida, elegida solo del catálogo de `catalog.ts`;
3. hasta 3 especialistas publicados de esa especialidad cerca de la ubicación
   y el enlace al directorio ya filtrado.

Código en `src/lib/guidance/` y `src/components/guidance/`.

- **Urgencias:** si el texto contiene señales de alarma (`red-flags.ts`, sin
  IA) o la IA clasifica el caso como emergencia o crisis, no se muestran
  perfiles: se muestra el 911 o la Línea de la Vida (800 911 2000).
- **Salida estructurada:** la IA responde un objeto validado con Zod
  (`orientacion`, `especialidad`, `urgencia`, `es_consulta_de_salud`); el
  sitio vuelve a validar la especialidad contra el catálogo. Esfuerzo bajo,
  máximo 4,000 tokens, 25 s de espera y respaldo automático del servidor si
  el modelo declina (en los modelos que lo admiten).
- **Cercanía:** con la ubicación del dispositivo se ordena por distancia en
  línea recta a la sede más cercana (requiere `latitude`/`longitude` en las
  sedes; las coordenadas no se envían al navegador). Con texto se usa la misma
  búsqueda por ubicación del directorio; si no hay resultados en la zona, se
  muestran los de la especialidad en otras zonas.
- **Privacidad:** se pide consentimiento expreso; la descripción y la
  ubicación no se guardan ni se escriben en registros. Las coordenadas se
  redondean a ~100 m. El aviso de privacidad debe mencionar el tratamiento
  con IA (proveedor: Anthropic).
- **Límite:** 5 consultas por hora por persona (configurable). La persona se
  identifica por un hash de su IP. En Vercel usa Upstash Redis para que el
  límite sea real; sin él se cuenta en memoria de cada instancia.
- **Sin clave:** en `npm run dev` las respuestas se simulan por palabras clave
  (se indica en pantalla); en producción el botón queda deshabilitado.
- **Modelo:** `WATTALIS_AI_MODEL` (por defecto `claude-opus-5-5`). Para
  reducir costo, `claude-haiku-5-5`.

## Sustituir la fuente de datos

La fuente se elige en `createProvider()` dentro de
`src/lib/directory/index.ts`. Para conectar el directorio real:

1. Crea `src/lib/directory/providers/<nombre>.ts` que devuelva un
   `DirectoryProvider` (`src/lib/directory/provider.ts`):

   ```ts
   import type { DirectoryProvider } from "../provider";

   export function createPublicSourceProvider(): DirectoryProvider {
     return {
       name: "public-source",
       async listPublishedProfessionals() {
         // Leer de la fuente pública autorizada y mapear a PublicProfessional.
         // Devolver solo perfiles con status "published" e isDemo: false.
       },
       async getPublishedProfessionalBySlug(slug) {
         // Misma regla: null si no existe o no está publicado.
       },
       // Opcional: search(query) si la fuente puede buscar por sí misma.
     };
   }
   ```

2. Regístralo en `createProvider()` con un nuevo valor de
   `WATTALIS_DATA_SOURCE` y configura la variable en el despliegue.
3. Lee credenciales, si las hay, solo de variables **sin** prefijo
   `NEXT_PUBLIC_`. El proveedor corre en el servidor; nunca uses claves
   privilegiadas en el navegador.
4. Ejecuta `npm run check` y `npm run build`.

Reglas del contrato:

- Usa una fuente pública autorizada o una API de lectura que exponga solo los
  campos permitidos de perfiles publicados. Este repositorio no define ni
  supone endpoints del sistema privado: hay que acordarlos con el equipo de
  la aplicación.
- El estado de publicación se filtra en la fuente y otra vez en
  `index.ts` (incluido el acceso directo por slug).
- Fuera del directorio quedan pacientes, citas, cobros, horarios operativos
  de agenda, credenciales, notas internas y datos de otras organizaciones.
  El horario público (`PublicOfficeHours`) es el horario de atención del
  consultorio, no disponibilidad.
- Si los datos cambian con frecuencia, añade revalidación a las páginas
  estáticas (por ejemplo `export const revalidate = 3600` en
  `especialidades`) o vuelve a compilar al publicar cambios.

### Campos que la clínica debe aprobar para publicar un perfil

| Entidad | Campos publicables |
| ------- | ------------------ |
| Profesional | slug, nombre público, título profesional declarado, área, especialidades, resumen, biografía, trayectoria, formación, idiomas, cédula profesional (voluntaria), fotografía y su texto alternativo, modalidades (presencial / en línea), formas de pago, si emite factura, aseguradoras |
| Sede | nombre, calle y número, colonia, municipio o alcaldía, ciudad, estado, código postal, referencia de ubicación, teléfono público, correo público autorizado, coordenadas (solo para ordenar por cercanía; no se muestran), acceso para silla de ruedas, estacionamiento, fotos de las instalaciones (con texto alternativo y pie de foto opcional) |
| Servicio | nombre, descripción breve, duración, precio en MXN, sedes donde aplica |
| Horario | días y horas de atención por sede |

Cada campo opcional que no se apruebe simplemente no se muestra. Publicar una
cédula no activa ningún distintivo; en perfiles reales se ofrece copiarla y
un enlace a la consulta pública del Registro Nacional de Profesionistas (SEP).

### Fotos del consultorio

Cada sede puede tener fotos de sus instalaciones (`PublicLocation.photos`).
El perfil las muestra en «Conoce el consultorio» (o «los consultorios» si hay
varias sedes) con un visor ampliado navegable con teclado. Las fotos las sube
la clínica en la aplicación de gestión; este sitio solo las muestra.

- Deben ser de las instalaciones, sin pacientes ni personas identificables
  que no hayan dado su consentimiento.
- Si se sirven desde otro dominio, define `WATTALIS_MEDIA_URL` (solo https)
  para que Next.js las optimice; cualquier otro dominio se rechaza.
- Recomendado: hasta 8 fotos por sede, horizontales (4:3), de al menos
  1200 px de ancho.

### Reportes de información incorrecta

Cada perfil enlaza a `/especialistas/[slug]/reportar`: motivo, comentario
opcional y correo opcional. El reporte llega por correo (mismo envío que el
formulario para clínicas, `src/lib/mail.ts`) con el nombre y el enlace del
perfil. Antispam con casilla trampa y tiempo mínimo, y máximo 5 reportes por
hora por persona. No se guarda en el sitio. El sitio no muestra «Verificado»,
calificaciones, testimonios ni reconocimientos.

### Retirar un perfil

Cambia su estado en la fuente a algo distinto de `published` (en demo:
`status: "draft"` o `"withdrawn"`). Desde ese momento no aparece en búsquedas,
especialidades, portada ni sitemap, y su URL devuelve 404. En páginas
generadas al compilar, el cambio se refleja tras la siguiente compilación o
revalidación.

## Indexación y SEO

- Sin `WATTALIS_ALLOW_INDEXING=true`: `robots.txt` bloquea todo y todas las
  páginas llevan `noindex`.
- Con indexación activa:
  - se indexan portada, directorio general, especialidades con perfiles
    reales, páginas institucionales y perfiles reales publicados;
  - los perfiles demo, las especialidades con solo perfiles demo y los textos
    legales pendientes llevan `noindex` y no entran al sitemap;
  - las búsquedas con parámetros (`/especialistas?…`) llevan `noindex` y su
    canónica es `/especialistas`; el sitemap no incluye combinaciones de filtros.
- Los perfiles reales incluyen datos estructurados `Person` solo con contenido
  visible (sin reseñas, valoraciones ni disponibilidad).
- Metadatos únicos por página, Open Graph, canónicas, favicon (`src/app/icon.svg`)
  e imagen Open Graph generada (`src/app/opengraph-image.tsx`).

## Textos legales

Coloca los textos aprobados en `content/legal/privacidad.md` y
`content/legal/terminos.md` (formato en `content/legal/README.md`). Mientras
falten, las páginas muestran «Documento pendiente», no se indexan y no entran
al sitemap. **La publicación comercial requiere incorporar ambos textos.**

## Marca e imágenes

- Logotipo tipográfico provisional (`src/components/Logo.tsx`): «Wattalis» con
  punto ámbar. Sustitúyelo cuando exista el logotipo oficial.
- La ilustración de portada (`public/ilustraciones/consultorio.svg`), los
  retratos de `public/ilustraciones/perfiles/` y las fotos de ejemplo de
  consultorios de `public/ilustraciones/consultorios/` son SVG creados para
  este proyecto. Los retratos se identifican como ilustrativos en la interfaz.
  Para usar una fotografía real en la portada, colócala en `public/`, conserva
  `width`/`height` en `src/app/page.tsx` y verifica que su licencia lo permita.
- Colores: variables CSS en `:root` de `src/app/globals.css`. Tipografía:
  DM Sans vía `next/font` (se descarga al compilar y se sirve desde el propio sitio).

## Despliegue

1. Define en el proveedor de hosting: `NEXT_PUBLIC_SITE_URL`,
   `NEXT_PUBLIC_WATTALIS_APP_URL`, canales de contacto y, solo en producción,
   `WATTALIS_ALLOW_INDEXING=true`.
2. `npm ci && npm run check && npm run build && npm run start`
   (o el flujo nativo de Next.js de tu plataforma, por ejemplo Vercel).
3. Comprueba `/robots.txt`, `/sitemap.xml` y que los perfiles demo no aparezcan
   si ya conectaste la fuente real.

### Pendiente antes de publicar

- [ ] Textos aprobados de aviso de privacidad y términos.
- [ ] URL de la aplicación privada (`NEXT_PUBLIC_WATTALIS_APP_URL`).
- [ ] Canal comercial y contacto institucional.
- [ ] Cuenta de Resend con dominio verificado y variables del formulario
      (`RESEND_API_KEY`, `WATTALIS_LEADS_FROM`, `WATTALIS_LEADS_TO`).
- [ ] Orientación con IA: `ANTHROPIC_API_KEY`, elegir `WATTALIS_AI_MODEL`,
      Upstash Redis para el límite y mención del tratamiento con IA en el
      aviso de privacidad. Validar con Wattalis los textos de urgencia y el
      número de la Línea de la Vida.
- [ ] Fuente pública autorizada del directorio y su proveedor.
- [ ] Logotipo oficial y, si se desea, fotografía de portada con licencia.
- [ ] Validar con Wattalis los textos de `/para-clinicas` y `/nosotros`
      (funciones y descripciones de roles).
- [ ] Dominio definitivo y `WATTALIS_ALLOW_INDEXING=true` solo en producción.
