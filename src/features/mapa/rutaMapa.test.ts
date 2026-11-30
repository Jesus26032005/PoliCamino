import { describe, expect, it } from 'vitest'
import mapaBase from '../../data/mapa-base.json'
import { RUTA_MAPA, urlMapa } from './rutaMapa'

describe('urlMapa', () => {
  it('por defecto, el PMTiles lo sirve el propio sitio', () => {
    expect(urlMapa('https://rutapoli.pages.dev', '')).toBe(
      `https://rutapoli.pages.dev${RUTA_MAPA}`,
    )
  })
  it('con una URL externa (R2) la usa, con la versión para renovar la copia', () => {
    expect(urlMapa('https://x', 'https://mapa.ejemplo.dev/ipn.pmtiles')).toBe(
      `https://mapa.ejemplo.dev/ipn.pmtiles?v=${mapaBase.build}`,
    )
    expect(urlMapa('https://x', 'https://m.dev/ipn.pmtiles?a=1')).toBe(
      `https://m.dev/ipn.pmtiles?a=1&v=${mapaBase.build}`,
    )
  })
})
