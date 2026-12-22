/**
 * Cliente HTTP centralizado para AlStock.
 *
 * La URL base se configura mediante la variable de entorno
 * NEXT_PUBLIC_API_URL definida en .env.local.
 *
 * Uso básico:
 *   import api from "@/lib/api";
 *   const data = await api.get("/products");
 *   const created = await api.post("/products", { name: "...", code: "..." });
 */

function getBaseUrl(): string {
  if (typeof window !== "undefined") {
    return process.env.NEXT_PUBLIC_API_URL || "/api";
  }
  return process.env.INTERNAL_API_URL || "http://127.0.0.1:5000/api";
}

/* ── Tipos de respuesta ──────────────────────────────────────── */

export interface ApiResponse<T = unknown> {
  success: boolean;
  message?: string;
  data?: T;
  /** Presente en endpoints paginados (ej: /movements) */
  meta?: {
    total: number;
    limit: number;
    offset: number;
  };
}

export interface ApiError {
  success: false;
  message: string;
  status: number;
}

/* ── Error tipado ────────────────────────────────────────────── */

export class HttpError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

/* ── Función base ────────────────────────────────────────────── */

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const baseUrl = getBaseUrl();
  const url = `${baseUrl}${path}`;

  const res = await fetch(url, {
    headers: {
      "Content-Type": "application/json",
      ...options.headers,
    },
    ...options,
  });

  // Intentamos parsear el cuerpo siempre
  let body: ApiResponse<T>;
  try {
    body = (await res.json()) as ApiResponse<T>;
  } catch {
    throw new HttpError("La respuesta del servidor no es JSON válido", res.status);
  }

  if (!res.ok) {
    throw new HttpError(
      body.message ?? `Error ${res.status}`,
      res.status
    );
  }

  return body;
}

/* ── Métodos de conveniencia ─────────────────────────────────── */

const api = {
  get<T>(path: string): Promise<ApiResponse<T>> {
    return request<T>(path, { method: "GET" });
  },

  post<T>(path: string, body: unknown): Promise<ApiResponse<T>> {
    return request<T>(path, {
      method: "POST",
      body: JSON.stringify(body),
    });
  },

  put<T>(path: string, body: unknown): Promise<ApiResponse<T>> {
    return request<T>(path, {
      method: "PUT",
      body: JSON.stringify(body),
    });
  },

  delete<T>(path: string): Promise<ApiResponse<T>> {
    return request<T>(path, { method: "DELETE" });
  },

  /**
   * Verifica que el backend esté disponible.
   * Retorna true si responde correctamente, false si no.
   */
  async healthCheck(): Promise<boolean> {
    try {
      const res = await request<null>("/health", { method: "GET" });
      return res.success === true;
    } catch {
      return false;
    }
  },
};

export default api;
