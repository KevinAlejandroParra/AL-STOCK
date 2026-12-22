"use client";

import { useState, useEffect } from "react";
import api, { HttpError } from "@/lib/api";
import type { Supplier } from "@/lib/types";

/* ── Hook: lista completa (solo para Client Components) ──────── */

interface UseSuppliersReturn {
  suppliers: Supplier[];
  loading: boolean;
  error: string | null;
  reload: () => void;
}

export function useSuppliers(): UseSuppliersReturn {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState<string | null>(null);

  async function load() {
    setLoading(true);
    setError(null);
    let cancelled = false;
    try {
      const res = await api.get<Supplier[]>("/suppliers");
      if (!cancelled) setSuppliers(res.data ?? []);
    } catch (err) {
      if (!cancelled)
        setError(err instanceof HttpError ? err.message : "Error al cargar proveedores");
    } finally {
      if (!cancelled) setLoading(false);
    }
    return () => { cancelled = true; };
  }

  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return { suppliers, loading, error, reload: load };
}
