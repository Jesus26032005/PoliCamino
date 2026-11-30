import { useCallback, useEffect, useState } from 'react'
import {
  alFrente,
  alternar,
  CLAVE_GUARDADOS,
  CLAVE_RECIENTES,
  escribirIds,
  leerIds,
} from '../../lib/guardados'

/** Guardados y recientes de este navegador; se mantienen al día entre pestañas. */
export function useGuardados() {
  const [guardados, setGuardados] = useState(() => leerIds(CLAVE_GUARDADOS))
  const [recientes, setRecientes] = useState(() => leerIds(CLAVE_RECIENTES))

  // Otra pestaña cambió la lista: se relee (el evento solo llega a las demás pestañas).
  useEffect(() => {
    const alCambiar = (e: StorageEvent) => {
      if (e.key === CLAVE_GUARDADOS) setGuardados(leerIds(CLAVE_GUARDADOS))
      if (e.key === CLAVE_RECIENTES) setRecientes(leerIds(CLAVE_RECIENTES))
    }
    window.addEventListener('storage', alCambiar)
    return () => window.removeEventListener('storage', alCambiar)
  }, [])

  const alternarGuardado = useCallback((id: string) => {
    setGuardados((g) => {
      const nuevos = alternar(g, id)
      escribirIds(CLAVE_GUARDADOS, nuevos)
      return nuevos
    })
  }, [])

  const anotarReciente = useCallback((id: string) => {
    setRecientes((r) => {
      if (r[0] === id) return r
      const nuevos = alFrente(r, id)
      escribirIds(CLAVE_RECIENTES, nuevos)
      return nuevos
    })
  }, [])

  return { guardados, recientes, alternarGuardado, anotarReciente }
}
