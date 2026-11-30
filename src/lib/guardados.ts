/**
 * Lugares guardados (favoritos) y vistos hace poco. Viven solo en este navegador
 * (localStorage): no salen del dispositivo. Si no hay almacenamiento (modo privado,
 * datos bloqueados), todo funciona igual y simplemente no se recuerda.
 */
export const CLAVE_GUARDADOS = 'rutapoli-guardados'
export const CLAVE_RECIENTES = 'rutapoli-recientes'
export const MAX_RECIENTES = 6
const MAX_GUARDADOS = 50

type Almacen = Pick<Storage, 'getItem' | 'setItem'>

function almacen(): Almacen | null {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

/** Lista de ids guardada en `clave`; ignora lo que no sea una lista de textos. */
export function leerIds(clave: string, a: Almacen | null = almacen()): string[] {
  try {
    const x: unknown = JSON.parse(a?.getItem(clave) ?? '[]')
    return Array.isArray(x) ? x.filter((v): v is string => typeof v === 'string') : []
  } catch {
    return []
  }
}

export function escribirIds(clave: string, ids: string[], a: Almacen | null = almacen()) {
  try {
    a?.setItem(clave, JSON.stringify(ids))
  } catch {
    /* sin espacio o sin permiso: no se recuerda */
  }
}

/** Pone `id` al principio (sin repetir) y recorta a `max`. */
export function alFrente(ids: string[], id: string, max = MAX_RECIENTES): string[] {
  return [id, ...ids.filter((x) => x !== id)].slice(0, max)
}

/** Agrega o quita `id` de los guardados (los nuevos van al principio). */
export function alternar(ids: string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : alFrente(ids, id, MAX_GUARDADOS)
}

/** Los lugares de `ids` que existen en este campus, en el orden de `ids`. */
export function lugaresDe<L extends { id: string }>(ids: string[], lugares: L[]): L[] {
  const porId = new Map(lugares.map((l) => [l.id, l]))
  return ids.flatMap((id) => porId.get(id) ?? [])
}
