/**
 * Unit conversion for health exports. Apple writes HealthKit unit strings, which follow the phone's own
 * settings (kg or lb, cm or in), so every unit HealthKit allows for mass, length and time is accepted.
 * HealthKit unit strings: developer.apple.com/documentation/healthkit/hkunit/init(from:)
 */
const MASS_KG: Record<string, number> = {
  kg: 1,
  g: 0.001,
  mg: 1e-6,
  lb: 0.45359237,
  oz: 0.028349523125,
  st: 6.35029318,
}
const LENGTH_M: Record<string, number> = {
  m: 1,
  km: 1000,
  cm: 0.01,
  mm: 0.001,
  in: 0.0254,
  ft: 0.3048,
  yd: 0.9144,
  mi: 1609.344,
}
const TIME_MIN: Record<string, number> = { min: 1, s: 1 / 60, ms: 1 / 60_000, hr: 60, h: 60, d: 1440 }

const convert = (table: Record<string, number>, value: number, unit: string | undefined): number | null => {
  const factor = unit === undefined ? undefined : table[unit.trim()]
  return factor === undefined || !Number.isFinite(value) ? null : value * factor
}

export const toKg = (value: number, unit: string | undefined) => convert(MASS_KG, value, unit)
export const toCm = (value: number, unit: string | undefined) => {
  const m = convert(LENGTH_M, value, unit)
  return m === null ? null : m * 100
}
export const toKm = (value: number, unit: string | undefined) => {
  const m = convert(LENGTH_M, value, unit)
  return m === null ? null : m / 1000
}
export const toMinutes = (value: number, unit: string | undefined) => convert(TIME_MIN, value, unit)
