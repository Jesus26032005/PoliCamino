import { useCallback, useEffect, useState } from 'react'

export type Ubicacion = {
  lat: number
  lng: number
  precisionM: number
  /**
   * true si la pidió la persona (botón): el mapa se centra en ella. Las lecturas del
   * seguimiento solo mueven el punto, para no pelear con quien está moviendo el mapa.
   */
  centrar: boolean
}

export type EstadoUbicacion =
  'inactivo' | 'buscando' | 'listo' | 'denegado' | 'no-disponible' | 'tiempo-agotado'

export const MENSAJE_UBICACION: Record<EstadoUbicacion, string> = {
  inactivo: '',
  buscando: 'Buscando tu ubicación…',
  listo: '',
  denegado:
    'No diste permiso de ubicación. La app funciona igual; puedes activarlo en los ajustes del navegador.',
  'no-disponible': 'Tu dispositivo no pudo darnos su ubicación en este momento.',
  'tiempo-agotado': 'Tardó demasiado en encontrar tu ubicación. Intenta de nuevo.',
}

const estadoDeError = (e: GeolocationPositionError): EstadoUbicacion =>
  e.code === 1 ? 'denegado' : e.code === 3 ? 'tiempo-agotado' : 'no-disponible'

const leer = (p: GeolocationPosition, centrar: boolean): Ubicacion => ({
  lat: p.coords.latitude,
  lng: p.coords.longitude,
  precisionM: p.coords.accuracy,
  centrar,
})

/**
 * La ubicación solo se pide cuando se llama a `solicitar` (al tocar el botón).
 * Con `seguir` (una ruta a pie desde «Mi ubicación») se sigue leyendo mientras se camina;
 * se detiene en cuanto `seguir` vuelve a false, para no gastar batería.
 */
export function useUbicacion(seguir = false) {
  const [estado, setEstado] = useState<EstadoUbicacion>('inactivo')
  const [ubicacion, setUbicacion] = useState<Ubicacion | null>(null)
  const [siguiendo, setSiguiendo] = useState(false)

  const solicitar = useCallback(() => {
    if (!('geolocation' in navigator)) {
      setEstado('no-disponible')
      return
    }
    setEstado('buscando')
    navigator.geolocation.getCurrentPosition(
      (p) => {
        // Objeto nuevo cada vez: tocar el botón de nuevo vuelve a centrar el mapa.
        setUbicacion(leer(p, true))
        setEstado('listo')
      },
      (e) => setEstado(estadoDeError(e)),
      { enableHighAccuracy: true, timeout: 15000, maximumAge: 30000 },
    )
  }, [])

  // Solo se sigue si ya hubo permiso (estado «listo»): nunca se pide permiso por sorpresa.
  const activo = seguir && estado === 'listo' && 'geolocation' in navigator
  useEffect(() => {
    if (!activo) return
    const id = navigator.geolocation.watchPosition(
      (p) => {
        setUbicacion(leer(p, false))
        setSiguiendo(true)
      },
      (e) => {
        // Al caminar, perder la señal un momento es normal (dentro de un edificio, por
        // ejemplo): se espera la siguiente lectura. Solo un permiso retirado detiene todo.
        if (e.code === 1) setEstado('denegado')
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 },
    )
    return () => {
      navigator.geolocation.clearWatch(id)
      setSiguiendo(false)
    }
  }, [activo])

  return { estado, ubicacion, solicitar, siguiendo: activo && siguiendo }
}
