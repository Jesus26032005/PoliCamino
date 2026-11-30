import mapaBase from '../../data/mapa-base.json'

/**
 * Archivo del mapa base; la versión cambia la URL y renueva la copia sin conexión.
 * Vive aparte de estilo.ts para que el bundle inicial (que la usa para la copia sin
 * conexión) no arrastre @protomaps/basemaps, que solo necesita el mapa.
 */
export const RUTA_MAPA = `/mapa/ipn.pmtiles?v=${mapaBase.build}`

/**
 * URL completa del PMTiles. Por defecto lo sirve el propio sitio. Con `VITE_URL_MAPA`
 * (p. ej. un bucket de Cloudflare R2 que sí responde rangos) se lee de ahí y la primera
 * visita baja solo las teselas que se ven, no el archivo entero. Ver README.
 */
export function urlMapa(origen: string, externa = import.meta.env.VITE_URL_MAPA): string {
  if (!externa) return `${origen}${RUTA_MAPA}`
  const sep = externa.includes('?') ? '&' : '?'
  return `${externa}${sep}v=${mapaBase.build}`
}
