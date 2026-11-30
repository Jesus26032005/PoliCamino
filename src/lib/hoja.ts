/** Altura de la hoja inferior en móvil. En escritorio no aplica (panel lateral fijo). */
export type EstadoHoja = 'min' | 'medio' | 'max'

/** Velocidad (px/ms) a partir de la cual un desliz avanza una altura, sin importar dónde se suelte. */
const VEL_DESLIZ = 0.4
/** Alturas de arriba hacia abajo. */
const ORDEN: EstadoHoja[] = ['max', 'medio', 'min']

/** Posición (top, en px) de cada altura; debe acompañar a `.panel[data-estado]` en index.css. */
export function topes(): Record<EstadoHoja, number> {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
  const alto = window.innerHeight
  return { max: 6.25 * rem, medio: alto * 0.64, min: alto - 5.5 * rem }
}

/**
 * A qué altura va la hoja al soltarla. Despacio: la más cercana a donde se soltó.
 * Con un desliz rápido: la siguiente en la dirección del gesto a partir de ahí (si se
 * arrastró hasta un extremo, se queda en él).
 */
export function alturaAlSoltar(
  top: number,
  velocidad: number,
  t: Record<EstadoHoja, number>,
): EstadoHoja {
  const cercana = (ks: EstadoHoja[]) =>
    ks.reduce((m, k) => (Math.abs(t[k] - top) < Math.abs(t[m] - top) ? k : m))
  if (Math.abs(velocidad) >= VEL_DESLIZ) {
    const adelante = ORDEN.filter((k) => (velocidad < 0 ? t[k] < top : t[k] > top))
    if (adelante.length) return cercana(adelante)
  }
  return cercana(ORDEN)
}
