import { describe, expect, it } from 'vitest'
import { alFrente, alternar, escribirIds, leerIds, lugaresDe } from './guardados'

function memoria(inicial: Record<string, string> = {}) {
  const datos = { ...inicial }
  return {
    getItem: (k: string) => datos[k] ?? null,
    setItem: (k: string, v: string) => void (datos[k] = v),
  }
}

describe('guardados y recientes', () => {
  it('alFrente pone el id primero, sin repetir, y recorta', () => {
    expect(alFrente(['a', 'b', 'c'], 'b')).toEqual(['b', 'a', 'c'])
    expect(alFrente(['a', 'b', 'c'], 'z', 3)).toEqual(['z', 'a', 'b'])
  })
  it('alternar agrega y quita', () => {
    expect(alternar(['a'], 'b')).toEqual(['b', 'a'])
    expect(alternar(['b', 'a'], 'b')).toEqual(['a'])
  })
  it('lee y escribe; ignora datos rotos y almacenamiento ausente', () => {
    const m = memoria()
    escribirIds('k', ['x', 'y'], m)
    expect(leerIds('k', m)).toEqual(['x', 'y'])
    expect(leerIds('k', memoria({ k: '{no es json' }))).toEqual([])
    expect(leerIds('k', memoria({ k: '[1, "a", null]' }))).toEqual(['a'])
    expect(leerIds('k', null)).toEqual([])
    expect(() => escribirIds('k', ['x'], null)).not.toThrow()
    const llena = {
      getItem: () => null,
      setItem: () => {
        throw new Error('lleno')
      },
    }
    expect(() => escribirIds('k', ['x'], llena)).not.toThrow()
  })
  it('lugaresDe respeta el orden y omite los de otro campus', () => {
    const ls = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
    expect(lugaresDe(['c', 'otro', 'a'], ls).map((l) => l.id)).toEqual(['c', 'a'])
  })
})
