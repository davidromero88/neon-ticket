# NEON Ticket Scanner

PWA **client-side only** para escanear tickets de compra con la cámara, extraer los datos con la API de **Gemini Vision** y guardarlos en un **Google Sheet** personal vía Google Apps Script.

No hay backend, ni base de datos, ni servicios de terceros: todo corre en el navegador. Las credenciales del usuario se guardan en `localStorage` y los datos extraídos se envían directamente al Apps Script que cada usuario despliega en su propia cuenta de Google.

## Stack

- **React + TypeScript** (componentes funcionales, estado local).
- **Vite** como dev server / bundler.
- **Tailwind CSS** para estilos (estética retro 80s neon / synthwave).
- **Gemini API** (`gemini-2.0-flash`) para visión.
- **Google Apps Script** como destino del POST con los datos.

## Arquitectura

Tres capas, sin sobre-ingeniería:

```
src/
├── types/index.ts         # Dominio: interfaces Ticket, Producto, Credentials
├── services/api.ts        # Infraestructura: fetch a Gemini + POST a Apps Script
└── App.tsx                # UI: captura, vista previa, edición, envío, config
```

## Correr en local

Requisitos: Node 18+.

```bash
npm install
npm run dev
```

Abrí la URL que imprime Vite (por defecto `http://localhost:5173`). En la primera visita la app te llevará a la pestaña **Config**: ahí cargás tu API Key de Gemini y la URL del Apps Script. Quedan guardadas en `localStorage`.

## Configuración

La app no funciona sin dos credenciales que cada usuario obtiene por su cuenta:

1. Una **API Key de Gemini** (gratuita en Google AI Studio).
2. Una **URL de despliegue** de un Google Apps Script que escriba en tu propio Google Sheet.

Los pasos detallados están en **[SETUP_GUIDE.md](./SETUP_GUIDE.md)** — está escrito para usuarios sin background técnico.

## Build de producción

```bash
npm run build
npm run preview
```

El bundle es estático: podés servirlo desde GitHub Pages, Netlify, Vercel, o cualquier hosting de archivos planos.

## Privacidad

- La imagen del ticket se envía **directamente desde tu navegador** a la API de Gemini.
- Los datos extraídos se envían **directamente desde tu navegador** a tu propio Google Apps Script.
- No hay servidor intermedio. No hay analytics. No hay tracking.

## Recomendación de uso

Por seguridad, **instalá la PWA en tu celular** (Chrome/Safari → *Agregar a pantalla de inicio*) en lugar de usarla en una pestaña de escritorio. Las extensiones del navegador son el vector más realista para filtrar la API key guardada en `localStorage`, y en mobile prácticamente no existen. La app muestra un banner recordatorio cuando no está instalada como PWA.
