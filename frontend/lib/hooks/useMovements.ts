"use client";

import { useState, useEffect, useCallback } from "react";
import api, { HttpError } from "@/lib/api";
import type { InventoryMovement, MovementPayload } from "@/lib/types";

interface UseMovementsOptions {
  product_id?: number | null;
  type?: "entrada" | "salida" | "ajuste" | null;
  limit?: number;
  offset?: number;
}

interface UseMovementsMeta {
  total: number;
  limit: number;
  offset: number;
}

interface UseMovementsReturn {
  movements: InventoryMovement[];
  meta: UseMovementsMeta;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

export function useMovements(opts: UseMovementsOptions = {}): UseMovementsReturn {
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [meta, setMeta]           = useState<UseMovementsMeta>({ total: 0, limit: 50, offset: 0 });
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState<string | null>(null);

  const fetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (opts.product_id) params.set("product_id", String(opts.product_id));
      if (opts.type)        params.set("type", opts.type);
      if (opts.limit)       params.set("limit",  String(opts.limit));
      if (opts.offset)      params.set("offset", String(opts.offset));
      const qs = params.toString();

      const res = await api.get<InventoryMovement[]>(`/movements${qs ? `?${qs}` : ""}`);
      setMovements(res.data ?? []);
      if (res.meta) setMeta(res.meta);
    } catch (err) {
      setError(err instanceof HttpError ? err.message : "Error al cargar movimientos");
    } finally {
      setLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opts.product_id, opts.type, opts.limit, opts.offset]);

  useEffect(() => { fetch(); }, [fetch]);

  return { movements, meta, loading, error, reload: fetch };
}

/* ── Acción de escritura ─────────────────────────────────────── */

export async function createMovement(payload: MovementPayload): Promise<InventoryMovement> {
  const res = await api.post<InventoryMovement>("/movements", payload);
  if (!res.data) throw new HttpError("Error al registrar movimiento", 500);
  return res.data;
}
