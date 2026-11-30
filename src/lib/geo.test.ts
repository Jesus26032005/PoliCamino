import { describe, expect, it } from 'vitest'
import { CAMPUS } from '../data/campus'
import { dentroDeLimites, distanciaALinea, distanciaM } from './geo'

describe('dentroDeLimites', () => {
  const { limites } = CAMPUS.zacatenco
  it('reconoce un punto dentro del campus', () => {
    expect(dentroDeLimites(19.5019, -99.1402, limites)).toBe(true)
  })
  it('reconoce un punto lejano (Zócalo) como fuera', () => {
    expect(dentroDeLimites(19.4326, -99.1332, limites)).toBe(false)
  })
  it('la holgura amplía la caja', () => {
    expect(dentroDeLimites(19.514, -99.1402, limites)).toBe(false)
    expect(dentroDeLimites(19.514, -99.1402, limites, 0.01)).toBe(true)
  })
})

describe('cajaDeGeometria', () => {
  it('Polygon y MultiPolygon (varias parcelas)', async () => {
    const { cajaDeGeometria } = await import('./geo')
    const a = [
      [-99.2, 19.4],
      [-99.1, 19.4],
      [-99.1, 19.5],
      [-99.2, 19.4],
    ]
    expect(cajaDeGeometria({ type: 'Polygon', coordinates: [a] })).toEqual([
      -99.2, 19.4, -99.1, 19.5,
    ])
    const b = [
      [-98.0, 20.0],
      [-97.9, 20.0],
      [-97.9, 20.1],
      [-98.0, 20.0],
    ]
    expect(cajaDeGeometria({ type: 'MultiPolygon', coordinates: [[a], [b]] })).toEqual([
      -99.2, 19.4, -97.9, 20.1,
    ])
  })
})

describe('distanciaALinea', () => {
  // Línea de ~111 m hacia el norte, sobre la longitud -99.14 (orden [lng, lat]).
  const linea: [number, number][] = [
    [-99.14, 19.5],
    [-99.14, 19.501],
  ]
  it('es 0 sobre la línea y crece al alejarse de lado', () => {
    expect(distanciaALinea([19.5005, -99.14], linea)).toBeLessThan(0.5)
    // 0.0004° de longitud a 19.5° ≈ 42 m
    expect(distanciaALinea([19.5005, -99.1396], linea)).toBeCloseTo(42, 0)
  })
  it('más allá de un extremo, mide hasta ese extremo', () => {
    const d = distanciaALinea([19.5015, -99.14], linea)
    expect(d).toBeCloseTo(distanciaM([19.5015, -99.14], [19.501, -99.14]), 1)
  })
  it('sin línea no hay desvío medible', () => {
    expect(distanciaALinea([19.5, -99.14], [])).toBe(Infinity)
  })
})
