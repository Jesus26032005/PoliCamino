import { useId, useMemo, useRef, useState } from 'react'
import { buscar, type IndiceBusqueda } from '../lib/busqueda'
import { INFO_CATEGORIA } from '../lib/categorias'
import type { Lugar } from '../lib/tipos'

type Props = {
  indice: IndiceBusqueda
  onElegir: (lugar: Lugar) => void
  className?: string
  /** Etiqueta accesible (oculta a la vista). */
  etiqueta?: string
  placeholder?: string
  /** Texto con el que arranca el campo; cambia `key` para reiniciarlo. */
  valorInicial?: string
  /** La lista de resultados ocupa espacio en la página en vez de flotar encima. */
  enLinea?: boolean
  /** Campo flotante sobre el mapa (barra superior en móvil). */
  flotante?: boolean
  /** id fijo del campo (para el enlace «Ir al buscador»). */
  idEntrada?: string
  /**
   * La lista flotante se ancla al contenedor posicionado más cercano (la barra superior)
   * en vez de al campo: en móvil usa todo el ancho y los nombres largos no se apilan.
   */
  listaAncha?: boolean
  /** Para nombres repetidos: id → «cerca de ESIME». */
  referencias?: ReadonlyMap<string, string>
  /** Se muestran al enfocar el campo vacío (lugares vistos hace poco). */
  recientes?: Lugar[]
  /** Tecla que lleva a este campo; se indica dentro de él mientras está vacío. */
  atajo?: string
}

/** Buscador con lista de resultados (patrón ARIA "combobox con listbox"). */
export function Buscador({
  indice,
  onElegir,
  className = '',
  etiqueta = 'Buscar lugar en el campus',
  placeholder = 'Buscar: ESCOM, biblioteca, cafetería…',
  valorInicial = '',
  enLinea = false,
  flotante = false,
  idEntrada,
  listaAncha = false,
  referencias,
  recientes = [],
  atajo,
}: Props) {
  const id = useId()
  const entradaId = idEntrada ?? `${id}-entrada`
  const listaId = `${id}-lista`
  const entrada = useRef<HTMLInputElement>(null)
  const [consulta, setConsulta] = useState(valorInicial)
  const [abierto, setAbierto] = useState(false)
  const [activo, setActivo] = useState(0)

  const resultados = useMemo(() => buscar(indice, consulta), [indice, consulta])
  const hayTexto = consulta.trim() !== ''
  // Con texto, los resultados; con el campo vacío, los recientes (si hay).
  const opciones = hayTexto ? resultados : recientes
  const mostrar = abierto && (hayTexto || recientes.length > 0)

  function elegir(lugar: Lugar) {
    onElegir(lugar)
    setConsulta(lugar.nombre)
    setAbierto(false)
    entrada.current?.blur()
  }

  function alTeclear(e: React.KeyboardEvent) {
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setAbierto(true)
      setActivo((a) => Math.min(a + 1, opciones.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActivo((a) => Math.max(a - 1, 0))
    } else if (e.key === 'Enter' && mostrar && opciones[activo]) {
      e.preventDefault()
      elegir(opciones[activo])
    } else if (e.key === 'Escape') {
      setAbierto(false)
    }
  }

  return (
    <div role="search" className={`${listaAncha ? '' : 'relative'} ${className}`}>
      <label htmlFor={entradaId} className="sr-only">
        {etiqueta}
      </label>
      <div className={atajo ? 'relative' : 'contents'}>
        <input
          ref={entrada}
          id={entradaId}
          type="search"
          role="combobox"
          aria-expanded={mostrar}
          aria-controls={listaId}
          aria-autocomplete="list"
          aria-activedescendant={
            mostrar && opciones[activo] ? `${id}-op-${activo}` : undefined
          }
          autoComplete="off"
          placeholder={placeholder}
          value={consulta}
          onChange={(e) => {
            setConsulta(e.target.value)
            setAbierto(true)
            setActivo(0)
          }}
          onFocus={() => {
            setAbierto(true)
            setActivo(0)
          }}
          // Las opciones evitan el blur con onMouseDown, así que un clic en ellas sí cuenta.
          onBlur={() => setAbierto(false)}
          onKeyDown={alTeclear}
          className={`w-full px-4 text-body text-text placeholder:text-muted ${
            atajo ? 'pr-11' : ''
          } ${
            flotante
              ? 'flotante h-touch rounded-card desk:h-control'
              : 'min-h-touch rounded-control border border-border-strong bg-soft'
          }`}
        />
        {atajo && !hayTexto && (
          <kbd
            aria-hidden="true"
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 rounded-[6px] border border-border-strong px-1.5 font-sans text-mini text-muted"
          >
            {atajo}
          </kbd>
        )}
      </div>

      {mostrar && (
        <div
          className={`mt-1 rounded-control border border-border bg-surface ${
            enLinea
              ? 'overflow-hidden'
              : 'absolute inset-x-0 top-full z-30 max-h-[60vh] overflow-y-auto shadow-flotante'
          }`}
        >
          {!hayTexto && (
            <p aria-hidden="true" className="rotulo px-4 pt-3 pb-1">
              Vistos hace poco
            </p>
          )}
          <ul
            id={listaId}
            role="listbox"
            aria-label={hayTexto ? 'Resultados' : 'Vistos hace poco'}
          >
            {opciones.map((l, i) => (
              <li
                key={l.id}
                id={`${id}-op-${i}`}
                role="option"
                aria-selected={i === activo}
                // onMouseDown evita que el input pierda el foco antes del clic.
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => elegir(l)}
                className={`flex min-h-touch cursor-pointer flex-col justify-center px-4 py-2 ${
                  i === activo ? 'bg-bg' : ''
                }`}
              >
                <span>{l.nombre}</span>
                <span className="text-small text-muted">
                  {INFO_CATEGORIA[l.categoria].etiqueta}
                  {l.alias ? ` · ${l.alias.join(', ')}` : ''}
                  {referencias?.has(l.id) ? ` · ${referencias.get(l.id)}` : ''}
                </span>
              </li>
            ))}
          </ul>
          {hayTexto && resultados.length === 0 && (
            <p role="status" className="px-4 py-3 text-muted">
              Sin resultados para «{consulta.trim()}».
            </p>
          )}
        </div>
      )}
    </div>
  )
}
