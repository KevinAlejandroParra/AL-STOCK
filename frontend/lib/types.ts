/* ── Tipos derivados directamente del esquema SQL ─────────────── */

export interface Supplier {
  id: number;
  name: string;
  created_at: string;
}

export interface Location {
  id: number;
  name: string;
}

export interface LocationPayload {
  name: string;
}

export interface ResponsibleUser {
  id: number;
  name: string;
}

export interface ResponsibleUserPayload {
  name: string;
}

export interface Product {
  id: number;
  barcode: string;
  supplier_ref: string | null;
  name: string;
  description: string | null;
  supplier_id: number | null;
  supplier_name: string | null;
  quantity: string; // decimal(12,2) llega como string desde MySQL
  location: string | null;
  image: string | null;
  active: number; // 0 | 1
  created_at: string;
  updated_at: string;
}

export interface InventoryMovement {
  id: number;
  product_id: number;
  barcode: string;
  product_name: string;
  type: "entrada" | "salida" | "ajuste";
  quantity: string;
  previous_quantity: string;
  new_quantity: string;
  location_id: number | null;
  location_name: string | null;
  responsible_user_id: number | null;
  responsible_user_name: string | null;
  notes: string | null;
  created_at: string;
}

export interface DashboardStats {
  products:       number;
  suppliers:      number;
  movements:      number;
  monthMovements: number;
  lastMovements: Array<{
    id: number;
    type: "entrada" | "salida" | "ajuste";
    quantity: string;
    new_quantity: string;
    created_at: string;
    product_name: string;
    barcode: string;
  }>;
}

/* ── Payloads de escritura ────────────────────────────────────── */

export interface ProductPayload {
  barcode: string;
  name: string;
  supplier_ref?: string;
  description?: string;
  supplier_id?: number | null;
  quantity?: number;
  location?: string;
  image?: string;
}

export interface MovementPayload {
  product_id: number;
  type: "entrada" | "salida" | "ajuste";
  quantity: number;
  location_id?: number | null;
  responsible_user_id?: number | null;
  notes?: string;
}
