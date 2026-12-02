/**
 * Lectura de configuración en tiempo de ejecución desde la tabla `config`.
 *
 * El panel de administración (`/admin/configuracion`) escribe en esta tabla vía
 * `PATCH /api/admin/config`. Aquí se leen esos valores para aplicarlos en el
 * servidor. Siempre es "fail-soft": si la BD no está disponible o no hay
 * `DATABASE_URL`, se devuelve el valor por defecto sin romper la petición.
 */

import { getConfig } from "@/lib/db";

async function readRawConfig(key: string): Promise<string | null> {
  // Sin DATABASE_URL no hay nada que leer (tests unitarios, builds sin BD).
  if (!process.env.DATABASE_URL) return null;
  try {
    return await getConfig(key);
  } catch {
    return null;
  }
}

export async function getStringConfig(key: string, fallback = ""): Promise<string> {
  const raw = await readRawConfig(key);
  if (raw === null || raw.trim() === "") return fallback;
  return raw;
}

/**
 * Lee un valor numérico. `fallback` se usa si la clave no existe, está vacía o
 * no es un número finito. `min`/`max` acotan el resultado.
 */
export async function getNumberConfig(
  key: string,
  fallback: number,
  opts?: { min?: number; max?: number },
): Promise<number> {
  const raw = await readRawConfig(key);
  const parsed = raw === null || raw.trim() === "" ? NaN : Number(raw);
  let value = Number.isFinite(parsed) ? parsed : fallback;
  if (opts?.min !== undefined) value = Math.max(opts.min, value);
  if (opts?.max !== undefined) value = Math.min(opts.max, value);
  return value;
}

/**
 * Lee un booleano. Acepta "true"/"false", "1"/"0", "on"/"off", "yes"/"no".
 * `fallback` se usa si la clave no existe o el valor no se reconoce.
 */
export async function getBooleanConfig(key: string, fallback: boolean): Promise<boolean> {
  const raw = await readRawConfig(key);
  if (raw === null || raw.trim() === "") return fallback;
  const v = raw.trim().toLowerCase();
  if (v === "true" || v === "1" || v === "yes" || v === "on") return true;
  if (v === "false" || v === "0" || v === "no" || v === "off") return false;
  return fallback;
}
