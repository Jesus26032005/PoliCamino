import { distanciaM } from './geo.ts'
import { aplicarServicios } from './servicios.ts'
import { CATEGORIAS, type CampusId, type Lugar } from './tipos.ts'

/** Estación del Metro (hay paraderos de autobús que también se llaman «Metro …»). */
export const esMetro = (l: Lugar) =>
  l.categoria === 'transporte' && (l.descripcion ?? '').startsWith('Estación del Metro')

/**
 * Parada de trolebús o autobús. Son muchas (en Zacatenco, un tercio de los lugares) y
 * tapan las escuelas, así que el mapa las oculta hasta que se piden.
 */
export const esParada = (l: Lugar) =>
  l.categoria === 'transporte' && (l.descripcion ?? '').startsWith('Parada ')

/**
 * Hay nombres que se repiten en un mismo campus (en Zacatenco hay dos «Edificio 1», a
 * 1.4 km uno del otro) y así no se sabe cuál es cuál. Para esos lugares devuelve
 * id → «cerca de ESIME», con la escuela con siglas más cercana. Sale de las coordenadas:
 * no quiere decir que el edificio sea de esa escuela.
 */
export function referenciasDeRepetidos(lugares: Lugar[]): Map<string, string> {
  // Las paradas repetidas son la misma parada en ambos sentidos de la calle: se omiten.
  const porNombre = new Map<string, Lugar[]>()
  for (const l of lugares) {
    if (esParada(l)) continue
    porNombre.set(l.nombre, [...(porNombre.get(l.nombre) ?? []), l])
  }
  const conSiglas = lugares.filter((l) => l.categoria === 'escuela' && l.alias?.length)
  const refs = new Map<string, string>()
  for (const grupo of porNombre.values()) {
    if (grupo.length < 2) continue
    for (const l of grupo) {
      let mejor: Lugar | null = null
      let dMejor = Infinity
      for (const e of conSiglas) {
        if (e.id === l.id) continue
        const d = distanciaM(l.coordenadas, e.coordenadas)
        if (d < dMejor) [mejor, dMejor] = [e, d]
      }
      if (mejor) refs.set(l.id, `cerca de ${mejor.alias![0]}`)
    }
  }
  return refs
}

/** Devuelve la lista de problemas de un lugar (vacía si es válido). */
export function validarLugar(x: unknown): string[] {
  const e: string[] = []
  if (typeof x !== 'object' || x === null) return ['no es un objeto']
  const l = x as Record<string, unknown>
  const id = typeof l.id === 'string' && l.id ? l.id : '?'
  const err = (m: string) => e.push(`${id}: ${m}`)

  if (typeof l.id !== 'string' || !l.id) err('falta id')
  if (typeof l.nombre !== 'string' || !l.nombre.trim()) err('falta nombre')
  if (l.campusId !== 'zacatenco' && l.campusId !== 'santo-tomas') err('campusId inválido')
  if (!CATEGORIAS.includes(l.categoria as never)) err('categoría inválida')
  const c = l.coordenadas
  if (
    !Array.isArray(c) ||
    c.length !== 2 ||
    !c.every((n) => typeof n === 'number' && Number.isFinite(n)) ||
    Math.abs(c[0]) > 90 ||
    Math.abs(c[1]) > 180
  )
    err('coordenadas inválidas')
  if (typeof l.verificado !== 'boolean') err('falta verificado')
  // Regla del proyecto: ningún dato sin fuente.
  const fuente = typeof l.fuente === 'string' && l.fuente.trim() !== ''
  if (l.verificado === true && !fuente) err('verificado sin fuente')
  if (l.horario !== undefined && !fuente) err('horario sin fuente')
  if (
    l.alias !== undefined &&
    !(Array.isArray(l.alias) && l.alias.every((a) => typeof a === 'string'))
  )
    err('alias inválido')
  return e
}

/** Valida una lista completa; lanza un error con todos los problemas. */
export function validarLugares(x: unknown): Lugar[] {
  if (!Array.isArray(x)) throw new Error('Los lugares deben ser una lista')
  const problemas = x.flatMap(validarLugar)
  const vistos = new Set<string>()
  for (const l of x as Lugar[]) {
    if (vistos.has(l.id)) problemas.push(`${l.id}: id repetido`)
    vistos.add(l.id)
  }
  if (problemas.length)
    throw new Error(`Datos de lugares inválidos:\n${problemas.join('\n')}`)
  return x as Lugar[]
}

/** Carga perezosa por campus: cada campus es su propio archivo. */
type Cargador = () => Promise<{ default: unknown }>
const CARGADORES: Record<CampusId, Cargador> = {
  zacatenco: () => import('../data/zacatenco.lugares.json'),
  'santo-tomas': () => import('../data/santo-tomas.lugares.json'),
}

const CARGADORES_SERVICIOS: Record<CampusId, Cargador> = {
  zacatenco: () => import('../data/zacatenco.servicios.json'),
  'santo-tomas': () => import('../data/santo-tomas.servicios.json'),
}

const CARGADORES_LIMITE: Record<CampusId, Cargador> = {
  zacatenco: () => import('../data/zacatenco.limite.json'),
  'santo-tomas': () => import('../data/santo-tomas.limite.json'),
}

export type LimiteGeoJSON = {
  type: 'Feature'
  properties: Record<string, unknown>
  geometry:
    | { type: 'Polygon'; coordinates: number[][][] }
    | { type: 'MultiPolygon'; coordinates: number[][][][] }
}

/** Polígono del campus (GeoJSON), cargado solo cuando se necesita. */
export async function cargarLimite(campusId: CampusId): Promise<LimiteGeoJSON> {
  const limite = (await CARGADORES_LIMITE[campusId]()).default as LimiteGeoJSON
  if (!limite?.geometry || !['Polygon', 'MultiPolygon'].includes(limite.geometry.type))
    throw new Error(`El polígono del campus "${campusId}" no es válido`)
  return limite
}

export async function cargarLugares(campusId: CampusId): Promise<Lugar[]> {
  const cargar = CARGADORES[campusId]
  if (!cargar) throw new Error(`Aún no hay datos para el campus "${campusId}"`)
  const [lugares, servicios] = await Promise.all([
    cargar(),
    CARGADORES_SERVICIOS[campusId](),
  ])
  return aplicarServicios(validarLugares(lugares.default), servicios.default)
}

export type LugaresGeoJSON = {
  type: 'FeatureCollection'
  features: {
    type: 'Feature'
    id: number
    geometry: { type: 'Point'; coordinates: [number, number] }
    properties: {
      id: string
      nombre: string
      /** Texto corto para el mapa: la sigla si la hay (ESCOM), si no el nombre. */
      etiqueta: string
      categoria: string
      verificado: boolean
    }
  }[]
}

/** Largo máximo de un nombre bajo su ícono; los más largos se recortan con «…». */
export const MAX_ETIQUETA = 22

/**
 * Texto corto para el mapa: la sigla si la hay (ESCOM); si no, el nombre sin la
 * referencia «cerca de …» (que solo ubica, y ya se ve en el mapa) y recortado por palabras.
 */
export function etiquetaMapa(l: Pick<Lugar, 'nombre' | 'alias'>): string {
  if (l.alias?.[0]) return l.alias[0]
  const nombre = l.nombre.replace(/\s+cerca de\s+«[^»]*»/i, '').trim()
  if (nombre.length <= MAX_ETIQUETA) return nombre
  const corte = nombre.slice(0, MAX_ETIQUETA).replace(/[\s,;:/·-]+\S*$/, '')
  return `${corte || nombre.slice(0, MAX_ETIQUETA)}…`
}

/** GeoJSON usa [lng, lat], al revés que nuestras coordenadas. */
export function lugaresAGeoJSON(lugares: Lugar[]): LugaresGeoJSON {
  return {
    type: 'FeatureCollection',
    features: lugares.map((l, i) => ({
      type: 'Feature',
      id: i,
      geometry: { type: 'Point', coordinates: [l.coordenadas[1], l.coordenadas[0]] },
      properties: {
        id: l.id,
        nombre: l.nombre,
        etiqueta: etiquetaMapa(l),
        categoria: l.categoria,
        verificado: l.verificado,
      },
    })),
  }
}
