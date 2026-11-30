/** Id de lugar pedido en la URL (`?lugar=id`), o null. */
export function leerLugarDeUrl(busqueda: string): string | null {
  const id = new URLSearchParams(busqueda).get('lugar')?.trim()
  return id ? id : null
}

/** Campus pedido en la URL (`?campus=id`), o null. Quien lo usa valida que exista. */
export function leerCampusDeUrl(busqueda: string): string | null {
  const id = new URLSearchParams(busqueda).get('campus')?.trim()
  return id ? id : null
}

/** Pestañas del panel que se pueden abrir desde la URL (accesos directos del ícono). */
export const PESTANAS_URL = ['lugares', 'llegar', 'hoy'] as const
export type PestanaUrl = (typeof PESTANAS_URL)[number]

/** Pestaña pedida en la URL (`?pestana=llegar`), o null si no es una válida. */
export function leerPestanaDeUrl(busqueda: string): PestanaUrl | null {
  const p = new URLSearchParams(busqueda).get('pestana')?.trim()
  return PESTANAS_URL.find((x) => x === p) ?? null
}

/** URL compartible de un lugar. Solo lleva ids públicos (campus y lugar). */
export function enlaceDeLugar(
  id: string,
  base: { origin: string; pathname: string },
  campus?: string,
): string {
  const p = new URLSearchParams()
  if (campus) p.set('campus', campus)
  p.set('lugar', id)
  return `${base.origin}${base.pathname}?${p}`
}

/**
 * Nueva `search` para la URL actual: pone o quita `lugar`, `campus` o `pestana` sin tocar otros
 * parámetros. `undefined` = no cambiar; `null` = quitar.
 */
export function busquedaCon(
  busquedaActual: string,
  cambios: { lugar?: string | null; campus?: string | null; pestana?: string | null },
): string {
  const p = new URLSearchParams(busquedaActual)
  for (const [clave, valor] of Object.entries(cambios)) {
    if (valor === undefined) continue
    if (valor) p.set(clave, valor)
    else p.delete(clave)
  }
  const s = p.toString()
  return s ? `?${s}` : ''
}
