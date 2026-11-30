import { INFO_CATEGORIA } from './categorias'
import { esParada } from './lugares'
import type { Categoria, Lugar } from './tipos'

/** Minúsculas, sin acentos ni signos: "Cafetería #2" -> "cafeteria 2". */
export function normalizar(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

type Entrada = {
  lugar: Lugar
  nombre: string
  palabras: string[]
  alias: string[]
  categoria: string
  /** Las paradas pesan menos: con la misma coincidencia, primero lo demás. */
  peso: number
}

export type IndiceBusqueda = Entrada[]

export function crearIndice(lugares: Lugar[]): IndiceBusqueda {
  return lugares.map((lugar) => {
    const nombre = normalizar(lugar.nombre)
    return {
      lugar,
      nombre,
      palabras: nombre.split(' '),
      alias: (lugar.alias ?? []).map(normalizar),
      categoria: normalizar(INFO_CATEGORIA[lugar.categoria].etiqueta),
      peso: esParada(lugar) ? 0.8 : 1,
    }
  })
}

/**
 * Distancia de edición entre dos textos (inserción, borrado, cambio o dos letras
 * volteadas: «cafetira», «escon», «bilbioteca»). Deja de contar al pasar de `tope`.
 */
export function distanciaEdicion(a: string, b: string, tope = 2): number {
  if (Math.abs(a.length - b.length) > tope) return tope + 1
  let antes2: number[] = []
  let antes = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const fila = [i]
    let minFila = i
    for (let j = 1; j <= b.length; j++) {
      const costo = a[i - 1] === b[j - 1] ? 0 : 1
      let v = Math.min(antes[j] + 1, fila[j - 1] + 1, antes[j - 1] + costo)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1])
        v = Math.min(v, antes2[j - 2] + 1)
      fila.push(v)
      minFila = Math.min(minFila, v)
    }
    if (minFila > tope) return tope + 1
    antes2 = antes
    antes = fila
  }
  return antes[b.length]
}

/** Errores que se perdonan según el largo de lo escrito (las siglas cortas, ninguno). */
const toleranciaPara = (n: number) => (n < 4 ? 0 : n < 8 ? 1 : 2)

/**
 * ¿El token se parece al inicio de la palabra, con algún error? Compara contra el
 * prefijo del mismo largo (y uno más o menos), para que «bibliotek» encuentre
 * «biblioteca» y «escon» encuentre «escom».
 */
function pareceInicio(token: string, palabra: string, tol: number): boolean {
  for (let d = -1; d <= 1; d++) {
    const n = token.length + d
    if (n < 1 || n > palabra.length) continue
    if (distanciaEdicion(token, palabra.slice(0, n), tol) <= tol) return true
  }
  return false
}

/** Puntaje de un token contra una entrada; 0 = no coincide. */
function puntuar(token: string, e: Entrada): number {
  let mejor = 0
  for (const a of e.alias) {
    if (a === token) mejor = Math.max(mejor, 100)
    else if (a.startsWith(token)) mejor = Math.max(mejor, 80)
  }
  const i = e.palabras.findIndex((p) => p.startsWith(token))
  if (i >= 0) mejor = Math.max(mejor, i === 0 ? 70 : 60)
  else if (e.nombre.includes(token)) mejor = Math.max(mejor, 30)
  if (e.categoria.startsWith(token)) mejor = Math.max(mejor, 65)
  if (mejor) return mejor

  // Sin coincidencia exacta: se perdonan errores de dedo, con menos puntaje.
  const tol = toleranciaPara(token.length)
  if (!tol) return 0
  if (e.alias.some((a) => pareceInicio(token, a, tol))) return 45
  if (e.palabras.some((p) => pareceInicio(token, p, tol))) return 35
  if (pareceInicio(token, e.categoria, tol)) return 30
  return 0
}

/**
 * Busca por nombre, siglas/alias y categoría. Cada palabra de la consulta
 * debe coincidir con algo; el resultado se ordena por relevancia.
 */
export function buscar(indice: IndiceBusqueda, consulta: string, limite = 8): Lugar[] {
  const tokens = normalizar(consulta).split(' ').filter(Boolean)
  if (!tokens.length) return []
  const resultados: { lugar: Lugar; puntos: number; nombre: string }[] = []
  for (const e of indice) {
    let total = 0
    for (const t of tokens) {
      const p = puntuar(t, e)
      if (!p) {
        total = 0
        break
      }
      total += p
    }
    if (total)
      resultados.push({ lugar: e.lugar, puntos: total * e.peso, nombre: e.nombre })
  }
  resultados.sort(
    (a, b) =>
      b.puntos - a.puntos ||
      a.nombre.length - b.nombre.length ||
      a.nombre.localeCompare(b.nombre, 'es'),
  )
  return resultados.slice(0, limite).map((r) => r.lugar)
}

/** Aplica el filtro de categorías (vacío = todas). */
export function filtrarPorCategorias(
  lugares: Lugar[],
  activas: ReadonlySet<Categoria>,
): Lugar[] {
  return activas.size === 0 ? lugares : lugares.filter((l) => activas.has(l.categoria))
}

/** Quita los lugares de las categorías apagadas (vacío = se ve todo). */
export function ocultarCategorias(
  lugares: Lugar[],
  apagadas: ReadonlySet<Categoria>,
): Lugar[] {
  return apagadas.size === 0 ? lugares : lugares.filter((l) => !apagadas.has(l.categoria))
}
