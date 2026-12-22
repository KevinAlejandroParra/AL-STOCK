"use client";

import { useState, useEffect, useCallback } from "react";
import api, { HttpError } from "@/lib/api";
import type { Product, ProductPayload } from "@/lib/types";

interface UseProductsOptions {
  q?: string;
  supplier_id?: number | null;
}

interface UseProductsReturn {
  products: Product[];
  loading: boolean;
  error: string | null;
  reload: () => void;
}

export function useProducts(opts: UseProductsOptions = {}): UseProductsReturn {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState<string | null>(null);

  const fetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (opts.q)           params.set("q", opts.q);
      if (opts.supplier_id) params.set("supplier_id", String(opts.supplier_id));
      const qs = params.toString();
      const res = await api.get<Product[]>(`/products${qs ? `?${qs}` : ""}`);
      setProducts(res.data ?? []);
    } catch (err) {
      setError(err instanceof HttpError ? err.message : "Error al cargar productos");
    } finally {
      setLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opts.q, opts.supplier_id]);

  useEffect(() => { fetch(); }, [fetch]);

  return { products, loading, error, reload: fetch };
}

/* ── Acciones individuales (sin estado global) ────────────────── */

export async function fetchProduct(id: number): Promise<Product> {
  const res = await api.get<Product>(`/products/${id}`);
  if (!res.data) throw new HttpError("Producto no encontrado", 404);
  return res.data;
}

export async function createProduct(payload: ProductPayload): Promise<Product> {
  const res = await api.post<Product>("/products", payload);
  if (!res.data) throw new HttpError("Error al crear producto", 500);
  return res.data;
}

export async function updateProduct(id: number, payload: ProductPayload): Promise<Product> {
  const res = await api.put<Product>(`/products/${id}`, payload);
  if (!res.data) throw new HttpError("Error al actualizar producto", 500);
  return res.data;
}

export async function deactivateProduct(id: number): Promise<void> {
  await api.delete(`/products/${id}`);
}

export async function findProductByCode(code: string): Promise<Product | null> {
  const trimmed = code.trim();
  if (!trimmed) return null;
  const res = await api.get<Product[]>(`/products?q=${encodeURIComponent(trimmed)}`);
  const list = res.data ?? [];
  const exact = list.find(
    (p) =>
      p.barcode.toLowerCase() === trimmed.toLowerCase() ||
      (p.supplier_ref && p.supplier_ref.toLowerCase() === trimmed.toLowerCase())
  );
  return exact || (list.length === 1 ? list[0] : null);
}

export async function findProductBySupplierRef(reference: string): Promise<Product | null> {
  const trimmed = reference.trim();
  if (!trimmed) return null;

  const res = await api.get<Product[]>(`/products?q=${encodeURIComponent(trimmed)}`);
  return (res.data ?? []).find(
    (product) => product.supplier_ref?.trim().toLowerCase() === trimmed.toLowerCase()
  ) ?? null;
}
