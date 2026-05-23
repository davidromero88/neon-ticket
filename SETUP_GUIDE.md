# Guía de configuración — NEON Ticket Scanner

Esta guía es para vos, usuario final. No hace falta saber programar. Vas a necesitar **15 minutos** y una cuenta de Google.

Al terminar vas a tener:

1. Una clave gratuita para usar Gemini (la IA que lee los tickets).
2. Una planilla de Google donde se van guardando los productos.
3. La app conectada a las dos cosas anteriores.

---

## Paso 1 — Obtener la API Key de Gemini (gratis)

1. Entrá a **Google AI Studio**: <https://aistudio.google.com/app/apikey>
2. Iniciá sesión con tu cuenta de Google.
3. Hacé clic en **"Create API key"** (o "Crear clave de API").
4. Si te pide elegir un proyecto, dejá el que viene por defecto y aceptá.
5. Te va a aparecer una clave larga que empieza con `AIza...`. **Copiala y guardala en un lugar seguro** (por ejemplo, en una nota privada del teléfono). La vas a usar más adelante.

> La API tiene una capa gratuita generosa, suficiente para uso personal.

### 1.b — Blindar la API Key (opcional, recomendado)

Este paso es **opcional**. La app funciona igual sin hacerlo. Pero si te preocupa que la key se filtre (extensión del navegador, screenshot, etc), restringirla evita que alguien la use desde otro origen:

1. Entrá a <https://console.cloud.google.com/apis/credentials>
2. Elegí el proyecto que aparece arriba (el mismo donde se creó la key).
3. Click en tu API key.
4. **Application restrictions** → elegí **HTTP referrers** y agregá:
   - `http://localhost:5173/*` (para desarrollo)
   - `https://TU-DOMINIO/*` (si la hosteás en algún lado — Vercel, Netlify, etc).
5. **API restrictions** → **Restrict key** → marcá solo **Generative Language API**.
6. Guardar.

Opcional pero recomendado: en el menú **Quotas & System Limits** del proyecto, bajar la cuota diaria de Gemini a un número razonable (ej. 100 requests/día).

---

## Paso 2 — Crear tu Google Sheet

1. Entrá a <https://sheets.google.com> y creá una **planilla en blanco**.
2. Ponele el nombre que quieras (por ejemplo, *"Mis Tickets"*).
3. En la **primera fila** escribí estas cabeceras, una por columna, en este **orden exacto**:

| A | B | C | D | E | F |
|---|---|---|---|---|---|
| Fecha | Local | Producto | Cantidad | Precio Unitario | Precio Total |

4. Dejala abierta — la vamos a vincular con un script en el próximo paso.

---

## Paso 3 — Pegar el Google Apps Script

Apps Script es un mini-programa que vive **dentro de tu planilla**. Va a recibir los datos que extrae la IA y agregar una fila por cada producto.

1. En la planilla, abrí el menú **Extensiones → Apps Script**.
2. Se abre una pestaña nueva con un editor de código. **Borrá todo lo que esté escrito** y pegá exactamente esto:

```javascript
const MAX_PRODUCTS = 100;
const MAX_LEN = 200;

// Anti formula/CSV injection: si una celda empieza con = + - @ TAB CR,
// Sheets/Excel la evalúan como fórmula. Le agregamos un apóstrofo delante
// para que quede como texto literal.
function safeText(s) {
  if (typeof s !== 'string') s   = String(s == null ? '' : s);
  if (s.length > MAX_LEN) s = s.slice(0, MAX_LEN);
  return /^[=+\-@\t\r]/.test(s) ? "'" + s : s;
}

function safeNum(n) {
  const v = Number(n);
  return isFinite(v) ? v : 0;
}

function doPost(e) {
  try {
    const data = JSON.parse(e.postData.contents);

    // Token compartido — debe coincidir con el guardado en Script Properties.
    const expected = PropertiesService.getScriptProperties().getProperty('TOKEN');
    if (!expected || data.token !== expected) {
      return ContentService
        .createTextOutput(JSON.stringify({ ok: false, error: 'forbidden' }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    const productos = Array.isArray(data.productos) ? data.productos : [];
    if (productos.length === 0 || productos.length > MAX_PRODUCTS) {
      return ContentService
        .createTextOutput(JSON.stringify({ ok: false, error: 'invalid productos count' }))
        .setMimeType(ContentService.MimeType.JSON);
    }

    const sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
    const fecha = safeText(data.fecha);
    const local = safeText(data.local);

    productos.forEach(function (p) {
      sheet.appendRow([
        fecha,
        local,
        safeText(p && p.nombre),
        safeNum(p && p.cantidad),
        safeNum(p && p.precio_unitario),
        safeNum(p && p.precio_total)
      ]);
    });

    return ContentService
      .createTextOutput(JSON.stringify({ ok: true, rows: productos.length }))
      .setMimeType(ContentService.MimeType.JSON);
  } catch (err) {
    return ContentService
      .createTextOutput(JSON.stringify({ ok: false, error: String(err) }))
      .setMimeType(ContentService.MimeType.JSON);
  }
}
```

3. Hacé clic en el icono del disco (💾) o `Ctrl+S` para guardar. Cuando te pida nombre del proyecto, ponele `Ticket Receiver`.

### Configurar el token compartido

El script rechaza cualquier POST que no traiga un token secreto. Tenés que guardarlo dentro del script para que coincida con el que pongas en la PWA.

4. En el editor de Apps Script, menú izquierdo: **⚙ Configuración del proyecto** (engranaje).
5. Bajá hasta **Script properties** → **Add script property**.
   - **Property**: `TOKEN`
   - **Value**: una cadena larga y aleatoria. Podés generarla en la PWA en el Paso 4 con el botón **⚡ generar token aleatorio** y copiarla acá. O inventarla vos (mínimo 24 caracteres random, ej: `kJ7mN9pQ2rT4vW6xY8zA1bC3dE5fG7hI`).
6. Guardar. **Anotá ese token** — lo vas a pegar también en la PWA.

### Publicar como aplicación web

4. Arriba a la derecha hacé clic en **"Implementar" → "Nueva implementación"**.
5. En el icono del engranaje (⚙️) elegí **"Aplicación web"**.
6. Completá así:
   - **Descripción**: `Ticket Receiver v1` (opcional).
   - **Ejecutar como**: **Yo** (tu correo).
   - **Quién tiene acceso**: **Cualquier usuario** ⚠️ *Es importante este punto, si no la app no puede escribir.*
7. Hacé clic en **"Implementar"**.
8. Google te va a pedir **autorizar** el script:
   - Hacé clic en *"Autorizar acceso"*.
   - Elegí tu cuenta.
   - Si aparece un cartel *"Google no verificó esta aplicación"* hacé clic en **"Configuración avanzada"** y después en **"Ir a Ticket Receiver (no seguro)"**. El cartel aparece porque vos sos el autor del script y todavía no está verificado por Google — pero estás autorizando tu propio código en tu propia cuenta.
   - Hacé clic en **"Permitir"**.
9. Al terminar te muestra una **URL de aplicación web** que empieza con `https://script.google.com/macros/s/.../exec`. **Copiala y guardala** — esta es la segunda credencial que necesitás.

> Si en el futuro cambiás el script, vas a tener que hacer **"Implementar → Administrar implementaciones"** y editar la existente (no crear una nueva), así la URL no cambia.

---

## Paso 4 — Cargar las credenciales en la app

1. Abrí la PWA en tu navegador (idealmente en el celular).
2. La primera vez te va a llevar directo a la pestaña **Config**. Si no, tocá el botón **⚙ Config** arriba.
3. Pegá:
   - **Gemini API Key**: la clave del Paso 1 (`AIza...`).
   - **Google Sheets Web App URL**: la URL del Paso 3 (`https://script.google.com/macros/s/.../exec`).
   - **Sheets Token**: el mismo valor que pusiste en la propiedad `TOKEN` del Apps Script (Paso 3). Si todavía no lo generaste, tocá **⚡ generar token aleatorio**, copiá el valor, pegalo también en **Script properties** del Apps Script, y guardá las dos puntas.
4. Tocá **Guardar**. Las credenciales quedan en tu navegador (`localStorage`) — no se envían a ningún servidor que no sea Google.

---

## Paso 5 — Instalá la app en tu celular (recomendado)

Por seguridad **te recomendamos usar la app instalada en tu celular**, no en una pestaña de navegador de escritorio. Razones:

- En desktop, cualquier extensión de Chrome/Firefox con permisos sobre la página puede leer tu API key del `localStorage`. En el navegador móvil prácticamente no hay extensiones.
- En una compu compartida o ajena, tus credenciales quedan guardadas en el perfil del navegador.
- Instalada como PWA, la app corre aislada del resto de pestañas.

**Cómo instalarla:**
- **Android (Chrome)**: abrí la URL de la app → menú ⋮ → *"Instalar aplicación"* o *"Agregar a pantalla de inicio"*.
- **iOS (Safari)**: abrí la URL → botón Compartir → *"Agregar a pantalla de inicio"*.

Después la abrís desde el ícono como cualquier otra app. El banner de aviso que aparece arriba en la versión web va a desaparecer automáticamente.

---

## Paso 6 — Usar la app

1. Tocá **📷 Escanear ticket** y sacá la foto (o elegí una imagen de la galería).
2. Esperá unos segundos mientras Gemini lee el ticket.
3. Revisá los datos extraídos. Podés editarlos antes de enviar.
4. Tocá **Enviar a Sheets** — los productos van a aparecer como nuevas filas en tu planilla.

---

## Problemas comunes

| Síntoma | Causa probable | Solución |
|---|---|---|
| `Gemini API error: 400 ... API key not valid` | API Key mal copiada | Volvé al Paso 1 y pegala de nuevo, sin espacios. |
| El POST a Sheets falla con error de red / CORS (`No 'Access-Control-Allow-Origin' header`) | La implementación quedó como *"Cualquier usuario con cuenta de Google"* en vez de *"Cualquier usuario"* (anónimo) | Apps Script → **Implementar → Administrar implementaciones** → ✏️ editar la actual → **Quién tiene acceso: Cualquier usuario** → Actualizar. La URL no cambia. |
| `El Apps Script rechazó el token` | El token de la PWA no coincide con el de **Script properties** | Volvé a Apps Script → ⚙ Configuración del proyecto → Script properties. Copiá el valor de `TOKEN` y pegalo idéntico en la pestaña Config de la PWA. |
| `Sheets devolvió una respuesta inesperada (no es JSON)` | El deployment no es "Cualquier usuario" — Google devolvió HTML de login en vez del JSON del script | Apps Script → **Administrar implementaciones** → editar → **Quién tiene acceso: Cualquier usuario** → Actualizar. |
| No aparecen filas nuevas en la planilla | El script está en otra planilla, o no autorizaste | Asegurate de abrir Apps Script **desde la misma planilla** donde están las cabeceras, y de haber completado el flujo de autorización. |
| El JSON viene mal de la IA | Foto borrosa o muy oscura | Sacá la foto con buena luz, plana, y que se vea todo el ticket. |
