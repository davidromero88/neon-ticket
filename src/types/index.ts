export interface Producto {
  nombre: string;
  cantidad: number;
  precio_unitario: number;
  precio_total: number;
}

export interface Ticket {
  local: string;
  fecha: string;
  productos: Producto[];
}

export interface Credentials {
  geminiApiKey: string;
  sheetsWebAppUrl: string;
  sheetsToken: string;
}
