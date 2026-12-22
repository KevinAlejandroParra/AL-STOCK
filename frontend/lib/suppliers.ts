// Funciones de fetching puras — sin "use client", importables desde cualquier contexto

import api, { HttpError } from "@/lib/api";
import type { Supplier } from "@/lib/types";

export async function fetchSupplier(id: number): Promise<Supplier> {
  const res = await api.get<Supplier>(`/suppliers/${id}`);
  if (!res.data) throw new HttpError("Proveedor no encontrado", 404);
  return res.data;
}

export async function createSupplier(name: string): Promise<Supplier> {
  const res = await api.post<Supplier>("/suppliers", { name });
  if (!res.data) throw new HttpError("Error al crear proveedor", 500);
  return res.data;
}

export async function updateSupplier(id: number, name: string): Promise<Supplier> {
  const res = await api.put<Supplier>(`/suppliers/${id}`, { name });
  if (!res.data) throw new HttpError("Error al actualizar proveedor", 500);
  return res.data;
}

export async function deleteSupplier(id: number): Promise<void> {
  await api.delete(`/suppliers/${id}`);
}
