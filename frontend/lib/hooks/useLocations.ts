"use client";

import { useState, useEffect, useCallback } from "react";
import api, { HttpError } from "@/lib/api";
import type { Location, LocationPayload } from "@/lib/types";

interface UseLocationsOptions {
  q?: string;
}

interface UseLocationsReturn {
  locations: Location[];
  loading: boolean;
  error: string | null;
  reload: () => void;
}

export function useLocations(opts: UseLocationsOptions = {}): UseLocationsReturn {
  const [locations, setLocations] = useState<Location[]>([]);
  const [loading, setLoading]   = useState(true);
  const [error, setError]       = useState<string | null>(null);

  const fetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (opts.q) params.set("q", opts.q);
      const qs = params.toString();
      const res = await api.get<Location[]>(`/locations${qs ? `?${qs}` : ""}`);
      setLocations(res.data ?? []);
    } catch (err) {
      setError(err instanceof HttpError ? err.message : "Error al cargar ubicaciones");
    } finally {
      setLoading(false);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [opts.q]);

  useEffect(() => { fetch(); }, [fetch]);

  return { locations, loading, error, reload: fetch };
}

/* ── Acciones individuales ────────────────────────────────────── */

export async function fetchLocation(id: number): Promise<Location> {
  const res = await api.get<Location>(`/locations/${id}`);
  if (!res.data) throw new HttpError("Ubicación no encontrada", 404);
  return res.data;
}

export async function createLocation(payload: LocationPayload): Promise<Location> {
  const res = await api.post<Location>("/locations", payload);
  if (!res.data) throw new HttpError("Error al crear ubicación", 500);
  return res.data;
}

export async function updateLocation(id: number, payload: LocationPayload): Promise<Location> {
  const res = await api.put<Location>(`/locations/${id}`, payload);
  if (!res.data) throw new HttpError("Error al actualizar ubicación", 500);
  return res.data;
}

export async function deleteLocation(id: number): Promise<void> {
  await api.delete(`/locations/${id}`);
}
