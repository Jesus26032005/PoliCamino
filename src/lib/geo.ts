import type { LatLng } from './tipos.ts'

/** ¿El punto cae dentro de la caja [suroeste, noreste], con holgura opcional en grados? */
export function dentroDeLimites(
  lat: number,
  lng: number,
  limites: [LatLng, LatLng],
  holgura = 0,
): boolean {
  const [[s, o], [n, e]] = limites
  return (
    lat >= s - holgura && lat <= n + holgura && lng >= o - holgura && lng <= e + holgura
  )
}

type Geometria =
  | { type: 'Polygon'; coordinates: number[][][] }
  | { type: 'MultiPolygon'; coordinates: number[][][][] }

/** Caja [oeste, sur, este, norte] de un Polygon o MultiPolygon de GeoJSON. */
export function cajaDeGeometria(g: Geometria): [number, number, number, number] {
  const puntos = g.type === 'Polygon' ? g.coordinates.flat() : g.coordinates.flat(2)
  const lngs = puntos.map((p) => p[0])
  const lats = puntos.map((p) => p[1])
  return [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)]
}

/** Distancia en metros entre dos puntos cercanos (aproximación plana, escala de campus). */
export function distanciaM(a: LatLng, b: LatLng): number {
  const m = 111_320
  const dy = (a[0] - b[0]) * m
  const dx = (a[1] - b[1]) * m * Math.cos((a[0] * Math.PI) / 180)
  return Math.hypot(dx, dy)
}

/**
 * Distancia en metros de un punto a una línea (vértices [lng, lat], orden GeoJSON).
 * Sirve para saber si alguien se salió de su ruta.
 */
export function distanciaALinea(p: LatLng, linea: [number, number][]): number {
  if (linea.length === 0) return Infinity
  // Plano local en metros alrededor del punto.
  const m = 111_320
  const kx = m * Math.cos((p[0] * Math.PI) / 180)
  const xy = ([lng, lat]: [number, number]) => [(lng - p[1]) * kx, (lat - p[0]) * m]
  let mejor = Infinity
  for (let i = 0; i < linea.length; i++) {
    const [ax, ay] = xy(linea[i])
    if (i === linea.length - 1) {
      mejor = Math.min(mejor, Math.hypot(ax, ay))
      break
    }
    const [bx, by] = xy(linea[i + 1])
    const dx = bx - ax
    const dy = by - ay
    const largo2 = dx * dx + dy * dy
    // Proyección del punto (el origen del plano) sobre el segmento, acotada a sus extremos.
    const t = largo2 === 0 ? 0 : Math.min(1, Math.max(0, -(ax * dx + ay * dy) / largo2))
    mejor = Math.min(mejor, Math.hypot(ax + t * dx, ay + t * dy))
  }
  return mejor
}
