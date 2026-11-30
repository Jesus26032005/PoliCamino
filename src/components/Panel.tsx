import { useRef, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { alturaAlSoltar, topes, type EstadoHoja } from '../lib/hoja'
import { useEsEscritorio } from '../lib/pantalla'

export type { EstadoHoja }

type Props<T extends string> = {
  pestanas: readonly { id: T; etiqueta: string }[]
  activa: T
  onPestana: (id: T) => void
  estado: EstadoHoja
  onEstado: (e: EstadoHoja) => void
  /** Escritorio: oculta el panel para ver el mapa completo. */
  onPlegar?: () => void
  children: ReactNode
}

const SIGUIENTE: Record<EstadoHoja, EstadoHoja> = {
  min: 'medio',
  medio: 'max',
  max: 'min',
}
const ACCION: Record<EstadoHoja, string> = {
  min: 'Abrir panel',
  medio: 'Expandir panel',
  max: 'Contraer panel',
}

/** Movimiento mínimo (px) para que un toque se vuelva arrastre. */
const UMBRAL_PX = 6
type Arrastre = {
  id: number
  y0: number
  top0: number
  activo: boolean
  ultY: number
  ultT: number
  vel: number
}

/**
 * Contenedor principal de contenido: panel lateral en escritorio y hoja inferior
 * de tres alturas en móvil (los tamaños viven en `.panel`, en index.css).
 */
export function Panel<T extends string>({
  pestanas,
  activa,
  onPestana,
  estado,
  onEstado,
  onPlegar,
  children,
}: Props<T>) {
  const escritorio = useEsEscritorio()
  const oculto = !escritorio && estado === 'min'
  const seccion = useRef<HTMLElement>(null)
  const arrastre = useRef<Arrastre | null>(null)
  // Tras arrastrar, el clic que dispara el navegador al soltar no debe contar como toque.
  const ignorarClic = useRef(false)

  // El movimiento y la liberación se escuchan en `window`: con el mouse, un movimiento
  // rápido sale de la zona de arrastre antes de que el navegador avise.
  function alBajar(e: PointerEvent) {
    if (escritorio || !e.isPrimary || e.button !== 0 || !seccion.current) return
    arrastre.current = {
      id: e.pointerId,
      y0: e.clientY,
      top0: seccion.current.getBoundingClientRect().top,
      activo: false,
      ultY: e.clientY,
      ultT: e.timeStamp,
      vel: 0,
    }
    window.addEventListener('pointermove', alMover)
    window.addEventListener('pointerup', alSoltar)
    window.addEventListener('pointercancel', alSoltar)
  }

  function alMover(e: globalThis.PointerEvent) {
    const a = arrastre.current
    const el = seccion.current
    if (!a || !el || e.pointerId !== a.id) return
    const dy = e.clientY - a.y0
    if (!a.activo) {
      if (Math.abs(dy) < UMBRAL_PX) return
      a.activo = true
      el.dataset.arrastrando = ''
    }
    const t = topes()
    el.style.top = `${Math.min(Math.max(a.top0 + dy, t.max - 24), t.min + 24)}px`
    const dt = e.timeStamp - a.ultT
    if (dt > 0) a.vel = (e.clientY - a.ultY) / dt
    a.ultY = e.clientY
    a.ultT = e.timeStamp
  }

  function alSoltar(e: globalThis.PointerEvent) {
    const a = arrastre.current
    const el = seccion.current
    if (!a || e.pointerId !== a.id) return
    arrastre.current = null
    window.removeEventListener('pointermove', alMover)
    window.removeEventListener('pointerup', alSoltar)
    window.removeEventListener('pointercancel', alSoltar)
    if (!el || !a.activo) return
    ignorarClic.current = true
    window.setTimeout(() => (ignorarClic.current = false), 0)
    // Un movimiento viejo no cuenta como desliz (se detuvo antes de soltar).
    const vel = e.timeStamp - a.ultT > 100 ? 0 : a.vel
    const destino = alturaAlSoltar(el.getBoundingClientRect().top, vel, topes())
    // Se quita el top en línea: la transición de CSS lleva la hoja a su altura.
    delete el.dataset.arrastrando
    el.style.top = ''
    onEstado(destino)
  }

  function alTeclear(e: KeyboardEvent) {
    const paso = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
    if (!paso) return
    e.preventDefault()
    const i = pestanas.findIndex((p) => p.id === activa)
    const destino = pestanas[(i + paso + pestanas.length) % pestanas.length]
    onPestana(destino.id)
    document.getElementById(`pestana-${destino.id}`)?.focus()
  }

  return (
    <section
      ref={seccion}
      className="panel"
      data-estado={estado}
      aria-label="Panel de información"
    >
      {/* Manija y pestañas: zona para arrastrar la hoja en móvil. */}
      <div
        className="arrastre flex shrink-0 flex-col"
        onPointerDown={alBajar}
        onClickCapture={(e) => {
          if (ignorarClic.current) {
            e.stopPropagation()
            e.preventDefault()
          }
        }}
      >
        <button
          type="button"
          onClick={() => onEstado(SIGUIENTE[estado])}
          aria-label={ACCION[estado]}
          className="flex h-6 shrink-0 items-center justify-center desk:hidden"
        >
          <span className="h-1.5 w-10 rounded-pill bg-border-strong" />
        </button>

        <div
          role="tablist"
          aria-label="Secciones"
          onKeyDown={alTeclear}
          className="flex shrink-0 gap-1 border-b border-border px-2.5 pb-2.5 desk:pt-2.5"
        >
          {pestanas.map((p) => (
            <button
              key={p.id}
              id={`pestana-${p.id}`}
              type="button"
              role="tab"
              aria-selected={p.id === activa}
              aria-controls="panel-contenido"
              tabIndex={p.id === activa ? 0 : -1}
              onClick={() => onPestana(p.id)}
              className={`min-h-touch flex-1 whitespace-nowrap rounded-control px-2 text-small ${
                p.id === activa
                  ? 'bg-primary-soft font-semibold text-primary'
                  : 'font-medium text-muted'
              }`}
            >
              {p.etiqueta}
            </button>
          ))}
          {onPlegar && (
            <button
              type="button"
              onClick={onPlegar}
              aria-label="Ocultar panel"
              title="Ocultar panel"
              className="hidden min-h-touch shrink-0 items-center justify-center rounded-control px-2 text-muted hover:bg-soft desk:inline-flex"
            >
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                width={20}
                height={20}
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 5h16v14H4z M9 5v14 M16 10l-2 2 2 2" />
              </svg>
            </button>
          )}
        </div>
      </div>

      <div
        id="panel-contenido"
        role="tabpanel"
        aria-labelledby={`pestana-${activa}`}
        inert={oculto}
        className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4 desk:p-5"
      >
        {children}
      </div>
    </section>
  )
}
