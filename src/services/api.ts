import type { Ticket } from '../types';

const GEMINI_MODEL = 'gemini-2.5-flash';
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const MAX_PRODUCTS = 100;
const MAX_STRING_LEN = 200;

const PROMPT = `Analiza esta imagen de un ticket de compra y extrae los datos.
Devuelve EXCLUSIVAMENTE un JSON crudo con esta estructura exacta, sin bloques markdown de código, sin texto adicional antes o después:

{
  "local": "Nombre del Comercio",
  "fecha": "DD/MM/AAAA",
  "productos": [
    { "nombre": "Producto", "cantidad": 1.0, "precio_unitario": 100.5, "precio_total": 100.5 }
  ]
}

Reglas:
- "local" es el nombre del comercio que emite el ticket.
- "fecha" siempre en formato DD/MM/AAAA.
- "cantidad", "precio_unitario" y "precio_total" son números (no strings), usando punto como separador decimal.
- Si un dato no es legible, usá "" para texto y 0 para números.
- No incluyas comentarios, ni explicaciones, ni bloques de código markdown.`;

function stripKey(text: string, apiKey: string): string {
  if (!apiKey) return text;
  return text.split(apiKey).join('***');
}

function clampStr(s: unknown): string {
  if (typeof s !== 'string') return '';
  return s.slice(0, MAX_STRING_LEN);
}

function toNum(n: unknown): number {
  const v = Number(n);
  return Number.isFinite(v) ? v : 0;
}

function validateTicket(raw: unknown): Ticket {
  if (!raw || typeof raw !== 'object') {
    throw new Error('La IA devolvió una respuesta vacía o inválida.');
  }
  const obj = raw as Record<string, unknown>;
  const productosRaw = Array.isArray(obj.productos) ? obj.productos : [];
  if (productosRaw.length > MAX_PRODUCTS) {
    throw new Error(`Demasiados productos (${productosRaw.length}). Límite: ${MAX_PRODUCTS}.`);
  }
  return {
    local: clampStr(obj.local),
    fecha: clampStr(obj.fecha),
    productos: productosRaw.map((p) => {
      const item = p && typeof p === 'object' ? (p as Record<string, unknown>) : {};
      return {
        nombre: clampStr(item.nombre),
        cantidad: toNum(item.cantidad),
        precio_unitario: toNum(item.precio_unitario),
        precio_total: toNum(item.precio_total),
      };
    }),
  };
}

export async function extractTicket(
  imageBase64: string,
  mimeType: string,
  apiKey: string,
): Promise<Ticket> {
  const body = {
    contents: [
      {
        parts: [
          { text: PROMPT },
          { inline_data: { mime_type: mimeType, data: imageBase64 } },
        ],
      },
    ],
    generationConfig: { responseMimeType: 'application/json' },
  };

  const res = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = stripKey(await res.text(), apiKey);
    if (res.status === 429) {
      const retry = errText.match(/retry in ([\d.]+)s/i)?.[1];
      throw new Error(
        `Cuota de Gemini agotada para el modelo ${GEMINI_MODEL}.` +
          (retry ? ` Reintentá en ~${Math.ceil(Number(retry))}s.` : '') +
          ' Si el límite figura como 0, revisá tu API Key en https://aistudio.google.com/app/apikey',
      );
    }
    throw new Error(`Gemini API error (${res.status}): ${errText}`);
  }

  const data = await res.json();
  const raw: string = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/```$/, '')
    .trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    throw new Error('La IA devolvió un JSON inválido. Probá con una foto más clara.');
  }
  return validateTicket(parsed);
}

export async function saveToSheet(
  ticket: Ticket,
  webAppUrl: string,
  token: string,
): Promise<void> {
  // text/plain evita el preflight CORS y permite leer la respuesta del
  // Apps Script deployado como "Cualquier usuario". Apps Script devuelve
  // CORS abierto en la respuesta final tras el 302 a googleusercontent.
  let res: Response;
  try {
    res = await fetch(webAppUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...ticket, token }),
    });
  } catch {
    throw new Error(
      'No se pudo conectar con Google Sheets. Revisá la URL del Apps Script y que el deployment sea "Cualquier usuario".',
    );
  }

  if (!res.ok) {
    throw new Error(`Sheets respondió ${res.status}. Revisá la URL del Apps Script.`);
  }

  let payload: { ok?: boolean; error?: string };
  try {
    payload = await res.json();
  } catch {
    throw new Error(
      'Sheets devolvió una respuesta inesperada (no es JSON). Probablemente el deployment no es "Cualquier usuario" o el script tiene un error.',
    );
  }

  if (!payload.ok) {
    if (payload.error === 'forbidden') {
      throw new Error(
        'El Apps Script rechazó el token. Asegurate de que el token de la PWA coincida con la propiedad TOKEN en Apps Script → Configuración del proyecto → Script properties.',
      );
    }
    throw new Error(`Sheets rechazó el envío: ${payload.error ?? 'error desconocido'}`);
  }
}

export function fileToBase64(file: File): Promise<{ base64: string; mimeType: string }> {
  if (!file.type.startsWith('image/')) {
    return Promise.reject(new Error('El archivo no es una imagen.'));
  }
  if (file.size > MAX_FILE_BYTES) {
    const mb = (file.size / 1024 / 1024).toFixed(1);
    return Promise.reject(new Error(`Imagen muy grande (${mb}MB). Límite: 5MB.`));
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      const base64 = result.split(',')[1] ?? '';
      resolve({ base64, mimeType: file.type || 'image/jpeg' });
    };
    reader.onerror = () => reject(new Error('No se pudo leer el archivo'));
    reader.readAsDataURL(file);
  });
}
