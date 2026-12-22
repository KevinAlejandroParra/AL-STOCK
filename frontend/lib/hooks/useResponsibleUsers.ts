"use client";

import { useState, useEffect, useCallback } from "react";
import api, { HttpError } from "@/lib/api";
import type { ResponsibleUser, ResponsibleUserPayload } from "@/lib/types";

interface UseResponsibleUsersOptions {
  q?: string;
}

interface UseResponsibleUsersReturn {
  users: ResponsibleUser[];
  loading: boolean;
  error: string | null;
  reload: () => void;
}

export function useResponsibleUsers(opts: UseResponsibleUsersOptions = {}): UseResponsibleUsersReturn {
  const [users, setUsers] = useState<ResponsibleUser[]>([]);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState<string | null>(null);

  const fetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (opts.q) params.set("q", opts.q);
      const qs = params.toString();
      const res = await api.get<ResponsibleUser[]>(`/responsible-users${qs ? `?${qs}` : ""}`);
      setUsers(res.data ?? []);
    } catch (err) {
      setError(err instanceof HttpError ? err.message : "Error al cargar usuarios responsables");
    } finally {
      setLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opts.q]);

  useEffect(() => { fetch(); }, [fetch]);

  return { users, loading, error, reload: fetch };
}

/* ── Acciones individuales ────────────────────────────────────── */

export async function fetchUser(id: number): Promise<ResponsibleUser> {
  const res = await api.get<ResponsibleUser>(`/responsible-users/${id}`);
  if (!res.data) throw new HttpError("Usuario no encontrado", 404);
  return res.data;
}

export async function createUser(payload: ResponsibleUserPayload): Promise<ResponsibleUser> {
  const res = await api.post<ResponsibleUser>("/responsible-users", payload);
  if (!res.data) throw new HttpError("Error al crear usuario", 500);
  return res.data;
}

export async function updateUser(id: number, payload: ResponsibleUserPayload): Promise<ResponsibleUser> {
  const res = await api.put<ResponsibleUser>(`/responsible-users/${id}`, payload);
  if (!res.data) throw new HttpError("Error al actualizar usuario", 500);
  return res.data;
}

export async function deleteUser(id: number): Promise<void> {
  await api.delete(`/responsible-users/${id}`);
}
