# Prompt: gestión del perfil público desde la aplicación de gestión de Wattalis

> Copia todo lo que está debajo de la línea y pégalo en una sesión de Claude Code
> (u otro asistente) abierta en el repositorio de la **aplicación de gestión**.

---

## Contexto

Wattalis tiene dos aplicaciones separadas:

1. **Aplicación de gestión (este repositorio).** Software privado para clínicas y consultorios: agenda, profesionales y horarios, pacientes, servicios y precios, caja, espacios de trabajo por organización y roles (Administración, Recepción, Profesional). Ya publica `GET /api/billing/catalog`, que el sitio público consume para mostrar los planes.
2. **Sitio público (otro repositorio, Next.js 16).** Directorio donde los pacientes buscan especialistas por especialidad y ubicación, ven su perfil (servicios, consultorios, horario de atención, fotos, formas de pago, etc.) y contactan directamente al consultorio. **No tiene usuarios, contraseñas ni base de datos**, y así debe seguir. Hoy funciona con perfiles ficticios de demostración.

**Decisión tomada:** los perfiles públicos se crean, editan, aprueban, publican y retiran **desde esta aplicación de gestión**. El sitio público solo los **lee** mediante una API de solo lectura y los muestra. No debe existir otra forma de editar un perfil.

## Objetivo

Construir en esta aplicación:

1. Una sección **«Perfil público»** para gestionar el perfil de cada profesional en el directorio.
2. Un **flujo de publicación** con permisos por rol: borrador, publicado y retirado.
3. La **subida de fotos** (retrato del profesional y fotos de las instalaciones de cada sede).
4. Una **API de solo lectura** que entregue los perfiles publicados con el formato exacto que espera el sitio público (contrato más abajo).

## Antes de escribir código

1. Explora este repositorio y resume: stack, cómo están modelados profesionales, sedes o espacios de trabajo, servicios, horarios, áreas y roles, dónde se guardan archivos (si ya hay almacenamiento) y cómo está hecho `GET /api/billing/catalog`.
2. Propón un plan: cambios al modelo de datos (migraciones), pantallas, endpoints, permisos y pruebas. Indica qué datos del contrato ya existen y cuáles son nuevos.
3. **Pregúntame antes de decidir** sobre: en qué planes se incluye el perfil público, quién puede publicar, dónde se guardan las fotos y si el retrato del profesional es obligatorio. No inventes reglas de negocio.

## 1. Sección «Perfil público»

Por cada profesional de la organización:

- **Estado:** `draft` (borrador), `published` (publicado) o `withdrawn` (retirado), con un botón de vista previa antes de publicar.
- **Datos propios del perfil:** nombre público, título profesional declarado (p. ej. «Psicóloga»), área, especialidades en orden de relevancia, resumen de una línea, biografía, formación, trayectoria, idiomas, cédula profesional (voluntaria), retrato, modalidades (presencial / en línea), formas de pago (efectivo / tarjeta / transferencia), si emite factura (CFDI) y aseguradoras.
- **Datos que se reutilizan de la aplicación**, con un interruptor «mostrar en el perfil público» para cada uno:
  - **Sedes:** nombre, calle y número, colonia, municipio o alcaldía, ciudad, estado, código postal, referencia para llegar, teléfono y correo públicos, acceso para silla de ruedas, estacionamiento y **ubicación en el mapa** (latitud y longitud; ideal con un pin arrastrable o a partir de la dirección).
  - **Servicios:** nombre, descripción breve, duración, precio en MXN (publicar el precio es opcional) y en qué sedes se ofrecen.
  - **Horario de atención por sede:** es el horario informativo del consultorio, **no la disponibilidad de la agenda**. Puede proponerse a partir de los horarios de los profesionales, pero debe poder editarse por separado.
- **Fotos de las instalaciones por sede** (ver sección 3).
- Cada campo opcional que no se apruebe simplemente **no se publica**.

**Permisos sugeridos** (confírmalos conmigo):

- **Administración:** edita todo, aprueba, publica y retira.
- **Profesional:** edita su biografía, formación, trayectoria, idiomas y retrato. Sus cambios quedan como borrador hasta que Administración los publique.
- **Recepción:** sin acceso.

## 2. Reglas de publicación (obligatorias)

- Un perfil aparece en la API **solo** si está en `published` y la organización tiene derecho (según su plan, a confirmar).
- **Jamás** se exponen pacientes, citas, cobros, caja, notas internas, horarios operativos de agenda, usuarios, contraseñas, correos de acceso ni datos de otras organizaciones.
- El `slug` es único, estable y legible (p. ej. `ana-lucia-rios-peralta`). Si cambia el nombre, el slug no debe cambiar solo.
- Retirar un perfil lo saca de la API de inmediato.
- Publicar la cédula no activa ningún distintivo de «verificado». El sitio no muestra calificaciones ni reseñas.

## 3. Fotos

- **Retrato del profesional:** 1 foto.
- **Instalaciones:** hasta 8 por sede, ordenables, con pie de foto opcional (p. ej. «Sala de espera»).
- **Validación al subir:**
  - formatos jpg, png o webp, de hasta 5 MB;
  - reescalar a un ancho máximo de 1600 px;
  - **eliminar los metadatos EXIF**, incluida la ubicación GPS;
  - **texto alternativo obligatorio**;
  - casilla obligatoria: «Confirmo que en las fotos no aparecen pacientes ni personas sin su consentimiento».
- Servirlas por **https desde un único origen**, por ejemplo `https://media.wattalis.mx/publico/...`. El sitio público solo acepta imágenes de ese origen, configurado en su variable `WATTALIS_MEDIA_URL`.
- Al retirar un perfil o borrar una foto, la foto deja de estar disponible públicamente.
- La API debe incluir el ancho y el alto reales de cada imagen.

## 4. API de solo lectura

Dos endpoints, solo para el servidor del sitio público:

```
GET /api/public/directory/professionals
→ 200 { "generatedAt": "2027-01-15T10:00:00Z", "professionals": PublicProfessional[] }

GET /api/public/directory/professionals/{slug}
→ 200 PublicProfessional   |   404 si no existe o no está publicado
```

- **Autenticación servidor a servidor:** `Authorization: Bearer <token>`, con el token en la variable de entorno `WATTALIS_DIRECTORY_TOKEN`. Rechaza con 401 sin token válido. El token nunca se expone al navegador.
- Respuestas en JSON con `Cache-Control: private, max-age=60`. Es un plus soportar `ETag` / `If-None-Match`.
- Los campos opcionales no aprobados **se omiten** (no se envían como `null`).
- `isDemo` siempre es `false`.
- Las fechas van en ISO 8601. Las horas van en formato `HH:MM` de 24 horas, en la hora del centro de México.

### Contrato de datos (TypeScript, tal como lo usa el sitio público)

```ts
type AreaId = "atencion-medica" | "nutricion" | "psicologia" | "odontologia" | "optica";
type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7; // ISO 8601: 1 = lunes … 7 = domingo

interface PublicProfessional {
  id: string;                       // id estable (no exponer ids internos sensibles)
  slug: string;
  status: "published";              // la API solo entrega publicados
  isDemo: false;
  publicName: string;               // «Ana Lucía Ríos Peralta»
  sortName: string;                 // «Ríos Peralta, Ana Lucía» (apellidos, nombre)
  professionalTitle?: string;       // «Psicóloga»
  areaId: AreaId;
  specialtySlugs: string[];         // del catálogo de abajo, en orden de relevancia
  summary?: string;                 // una línea
  bio?: string;
  experience?: string[];
  education?: string[];
  languages?: string[];
  licenseNumber?: string;           // cédula profesional, voluntaria
  photo?: PublicPhoto;              // retrato
  modalities?: ("presencial" | "en-linea")[];
  paymentMethods?: ("efectivo" | "tarjeta" | "transferencia")[];
  issuesInvoice?: boolean;          // emite factura (CFDI)
  insurers?: string[];              // nombres de aseguradoras
  locations: PublicLocation[];      // al menos una
  services: PublicService[];
  officeHours: PublicOfficeHours[];
}

interface PublicLocation {
  id: string;
  name: string;                     // «Consultorio Roma»
  street?: string;                  // calle y número
  neighborhood?: string;            // colonia
  municipality: string;             // municipio o alcaldía
  city: string;
  state: string;
  postalCode?: string;
  reference?: string;               // «Frente al parque»
  phone?: string;                   // 10 dígitos
  email?: string;
  latitude?: number;                // WGS 84, para «cerca de mí»
  longitude?: number;
  wheelchairAccessible?: boolean;
  parking?: boolean;
  photos?: PublicGalleryPhoto[];    // instalaciones, en orden
}

interface PublicService {
  id: string;
  name: string;
  description?: string;
  durationMinutes?: number;
  priceMXN?: number;                // pesos, no centavos
  locationIds: string[];            // sedes donde aplica
}

interface PublicOfficeHours {
  locationId: string;
  day: Weekday;
  opens: string;                    // «09:00»
  closes: string;                   // «14:00»
}

interface PublicPhoto {
  src: string;                      // URL https absoluta del origen de medios
  alt: string;                      // obligatorio
  width: number;
  height: number;
  illustrative: false;              // fotos reales
}

interface PublicGalleryPhoto extends PublicPhoto {
  caption?: string;                 // «Sala de espera»
}
```

### Catálogo de áreas y especialidades

El sitio público usa estos identificadores y **solo muestra lo que coincida con ellos**. Correspondencia de áreas con los nombres actuales de la aplicación:

| `areaId` | Área en la aplicación |
| --- | --- |
| `atencion-medica` | Hospital |
| `nutricion` | Nutriólogo |
| `psicologia` | Psicólogo |
| `odontologia` | Dentista |
| `optica` | Óptica |

Especialidades (`specialtySlugs`):

- `atencion-medica`: `medicina-general`, `pediatria`, `dermatologia`
- `nutricion`: `nutricion-clinica`, `nutricion-deportiva`
- `psicologia`: `psicologia-clinica`, `psicologia-infantil`, `terapia-de-pareja`
- `odontologia`: `odontologia-general`, `odontopediatria`, `ortodoncia`
- `optica`: `optometria`, `lentes-de-contacto`

Si la aplicación necesita más especialidades, **no las inventes en la API**. Anótalas como pendiente para agregarlas primero al catálogo del sitio público.

### Ejemplo de respuesta (datos ficticios)

```json
{
  "id": "prof_8f2c1a",
  "slug": "ana-lucia-rios-peralta",
  "status": "published",
  "isDemo": false,
  "publicName": "Ana Lucía Ríos Peralta",
  "sortName": "Ríos Peralta, Ana Lucía",
  "professionalTitle": "Psicóloga",
  "areaId": "psicologia",
  "specialtySlugs": ["psicologia-clinica", "terapia-de-pareja"],
  "summary": "Acompañamiento psicológico para personas adultas y parejas.",
  "languages": ["Español", "Inglés"],
  "modalities": ["presencial", "en-linea"],
  "paymentMethods": ["efectivo", "tarjeta"],
  "issuesInvoice": true,
  "photo": { "src": "https://media.wattalis.mx/publico/p/8f2c1a/retrato.webp", "alt": "Retrato de Ana Lucía Ríos Peralta", "width": 800, "height": 800, "illustrative": false },
  "locations": [
    {
      "id": "sede_31",
      "name": "Consultorio Roma",
      "street": "Calle Ejemplo 101, interior 3",
      "neighborhood": "Roma Norte",
      "municipality": "Cuauhtémoc",
      "city": "Ciudad de México",
      "state": "Ciudad de México",
      "postalCode": "06700",
      "phone": "5500000101",
      "latitude": 19.4195,
      "longitude": -99.1617,
      "wheelchairAccessible": true,
      "parking": false,
      "photos": [
        { "src": "https://media.wattalis.mx/publico/s/31/recepcion.webp", "alt": "Recepción con mostrador y área de registro", "caption": "Recepción", "width": 1600, "height": 1200, "illustrative": false }
      ]
    }
  ],
  "services": [
    { "id": "srv_77", "name": "Sesión de psicoterapia individual", "durationMinutes": 50, "priceMXN": 850, "locationIds": ["sede_31"] }
  ],
  "officeHours": [
    { "locationId": "sede_31", "day": 1, "opens": "09:00", "closes": "14:00" },
    { "locationId": "sede_31", "day": 1, "opens": "16:00", "closes": "20:00" }
  ]
}
```

## 5. Pruebas obligatorias

- La API no entrega perfiles en `draft` o `withdrawn`, ni de organizaciones sin derecho. El acceso directo por slug también devuelve 404.
- La API **no contiene** ningún campo fuera del contrato. Escribe una prueba que compare las claves de la respuesta contra una lista permitida.
- Un campo no aprobado se omite.
- Sin token válido, la respuesta es 401.
- Las fotos se suben sin EXIF y con texto alternativo; se rechazan los formatos y tamaños no permitidos.
- Permisos: un Profesional no puede publicar; Recepción no ve la sección.

## 6. Entregables

1. Migraciones, pantallas, endpoints y pruebas.
2. Documentación de las variables nuevas (`WATTALIS_DIRECTORY_TOKEN`, almacenamiento y origen de medios).
3. Un resumen final con:
   - la URL base de la API;
   - cómo generar el token;
   - el origen https de las fotos;
   - un JSON real de ejemplo de un perfil de prueba;
   - lo que quedó pendiente.

Con eso se conecta el sitio público: se agrega su proveedor de datos y se configuran `WATTALIS_DATA_SOURCE`, `WATTALIS_DIRECTORY_TOKEN` y `WATTALIS_MEDIA_URL` en el sitio.

## Fuera de alcance (por ahora)

- Cambios en el sitio público. Se harán en su repositorio cuando la API esté lista.
- Avisar al sitio público en tiempo real al publicar (*webhook*). Al principio, el sitio se actualizará solo cada pocos minutos.
- Recibir en esta aplicación los reportes de «información incorrecta» que hoy llegan por correo. Se puede planear como fase 2.
