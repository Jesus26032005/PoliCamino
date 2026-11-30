import { INFO_CATEGORIA } from '../lib/categorias'
import { CATEGORIAS, type Lugar } from '../lib/tipos'

type Props = {
  /** Lugares que se ven en el mapa (ya filtrados). */
  lugares: Lugar[]
  onElegir: (id: string) => void
  /** Para nombres repetidos: id → «cerca de ESIME». */
  referencias?: ReadonlyMap<string, string>
  /** Escritorio: al pasar el cursor (o el foco) por un lugar, se resalta en el mapa. */
  onResaltar?: (id: string | null) => void
}

/**
 * Lista de lugares agrupada por categoría, para llegar a ellos sin buscar ni tocar el
 * mapa. Cada grupo es un `<details>` cerrado: ocupa una línea hasta que se abre.
 */
export function ListaLugares({ lugares, onElegir, referencias, onResaltar }: Props) {
  const grupos = CATEGORIAS.map((c) => ({
    c,
    ls: lugares
      .filter((l) => l.categoria === c)
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
  })).filter((g) => g.ls.length > 0)
  if (!grupos.length) return null

  return (
    <section aria-labelledby="lista-lugares" className="flex flex-col gap-2">
      <h3 id="lista-lugares" className="rotulo">
        Lista de lugares
      </h3>
      <div className="flex flex-col divide-y divide-border rounded-control border border-border">
        {grupos.map(({ c, ls }) => (
          <details key={c} className="group">
            <summary className="flex min-h-touch cursor-pointer list-none items-center gap-2 px-3 text-small font-semibold [&::-webkit-details-marker]:hidden">
              <span
                aria-hidden="true"
                className="size-2.5 shrink-0 rounded-pill"
                style={{ backgroundColor: `var(--c-cat-${c})` }}
              />
              {INFO_CATEGORIA[c].etiqueta}
              <span className="text-mini font-normal text-muted">{ls.length}</span>
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                className="ml-auto size-4 text-muted transition-transform group-open:rotate-180"
                fill="none"
                stroke="currentColor"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M6 9l6 6 6-6" />
              </svg>
            </summary>
            <ul className="flex flex-col pb-1">
              {ls.map((l) => (
                <li key={l.id}>
                  <button
                    type="button"
                    onClick={() => onElegir(l.id)}
                    onPointerEnter={onResaltar && (() => onResaltar(l.id))}
                    onPointerLeave={onResaltar && (() => onResaltar(null))}
                    onFocus={onResaltar && (() => onResaltar(l.id))}
                    onBlur={onResaltar && (() => onResaltar(null))}
                    className="flex min-h-touch w-full flex-wrap items-center gap-x-1.5 px-3 py-1.5 pl-7 text-left text-small hover:bg-soft"
                  >
                    {l.nombre}
                    {referencias?.has(l.id) && (
                      <span className="text-muted">· {referencias.get(l.id)}</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </details>
        ))}
      </div>
    </section>
  )
}
