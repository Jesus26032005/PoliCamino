import { useMemo, useState } from 'react'
import { Boton } from '../../components/Boton'
import { Buscador } from '../../components/Buscador'
import { crearIndice } from '../../lib/busqueda'
import {
  formatearDistancia,
  formatearDuracion,
  type Giro,
  type Paso,
} from '../../lib/ruta'
import type { LatLng, Lugar } from '../../lib/tipos'
import type { EstadoRuta } from './useRuta'

export type PuntoRuta = { nombre: string; coordenadas: LatLng }
export type Origen = PuntoRuta | 'ubicacion' | null
export type Pestana = 'llegar' | 'ruta'

type Props = {
  lugares: Lugar[]
  pestana: Pestana
  onPestana: (p: Pestana) => void
  origen: Origen
  destino: PuntoRuta | null
  onOrigen: (o: Origen) => void
  onDestino: (d: PuntoRuta | null) => void
  estado: EstadoRuta
  /** Mensaje sobre la ubicación (permiso, búsqueda…); vacío si no hay. */
  mensajeUbicacion: string
  /** La ubicación se está siguiendo mientras se camina la ruta. */
  siguiendo: boolean
  onUsarUbicacion: () => void
  onVerLugar: (id: string) => void
}

const aPunto = (l: Lugar): PuntoRuta => ({ nombre: l.nombre, coordenadas: l.coordenadas })

function Pestanas({ pestana, onPestana }: Pick<Props, 'pestana' | 'onPestana'>) {
  const opciones: [Pestana, string][] = [
    ['llegar', 'Llegar al campus'],
    ['ruta', 'Ruta a pie'],
  ]
  return (
    // Control segmentado (como el selector de campus): elige qué ver, no es una acción.
    <div
      role="tablist"
      aria-label="Cómo llegar"
      className="flex gap-1 rounded-control bg-soft p-1"
    >
      {opciones.map(([id, texto]) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={pestana === id}
          onClick={() => onPestana(id)}
          className={`min-h-touch flex-1 whitespace-nowrap rounded-control px-2 text-small ${
            pestana === id ? 'bg-ink font-semibold text-on-ink' : 'font-medium text-muted'
          }`}
        >
          {texto}
        </button>
      ))}
    </div>
  )
}

function Grupo({
  titulo,
  items,
  abierto = false,
  onVer,
  onDesdeAqui,
}: {
  titulo: string
  items: Lugar[]
  abierto?: boolean
  onVer: (id: string) => void
  onDesdeAqui: (l: Lugar) => void
}) {
  if (items.length === 0) return null
  return (
    <details open={abierto} className="rounded-control border border-border">
      <summary className="min-h-touch cursor-pointer px-4 py-3 font-medium">
        {titulo} <span className="text-muted">({items.length})</span>
      </summary>
      <ul className="divide-y divide-border border-t border-border">
        {items.map((l) => (
          <li key={l.id} className="flex flex-col gap-1 px-4 py-3">
            <span className="font-medium">{l.nombre}</span>
            {l.descripcion && (
              <span className="text-small text-muted">{l.descripcion}</span>
            )}
            <span className="text-small text-muted">
              {l.verificado ? 'Verificado' : 'Sin verificar'} · {l.fuente}
            </span>
            <div className="mt-1 flex flex-wrap gap-2">
              <Boton onClick={() => onVer(l.id)} className="text-small">
                Ver en el mapa
              </Boton>
              <Boton onClick={() => onDesdeAqui(l)} className="text-small">
                Ruta desde aquí
              </Boton>
            </div>
          </li>
        ))}
      </ul>
    </details>
  )
}

/** Ángulo de la flecha de cada giro (0 = hacia arriba, sentido horario). */
const ANGULO: Partial<Record<Giro, number>> = {
  derecho: 0,
  'ligera-derecha': 45,
  derecha: 90,
  'cerrada-derecha': 135,
  'vuelta-u': 180,
  'cerrada-izquierda': -135,
  izquierda: -90,
  'ligera-izquierda': -45,
}

function IconoGiro({ giro }: { giro: Giro }) {
  const trazo =
    giro === 'llegada'
      ? 'M12 21s-6-5.3-6-10a6 6 0 0 1 12 0c0 4.7-6 10-6 10z M12 9.5v.01' // marcador
      : giro === 'salida'
        ? 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z' // punto de partida
        : giro === 'glorieta'
          ? 'M12 7a5 5 0 1 0 5 5 M17 7v5h-5'
          : 'M12 20V5 M6 11l6-6 6 6' // flecha, se gira según ANGULO
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="size-5 shrink-0 text-primary"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ transform: `rotate(${ANGULO[giro] ?? 0}deg)` }}
    >
      <path d={trazo} />
    </svg>
  )
}

function Pasos({ pasos }: { pasos: Paso[] }) {
  if (pasos.length === 0) return null
  return (
    <section aria-labelledby="pasos-ruta" className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 id="pasos-ruta" className="rotulo">
          Indicaciones
        </h3>
        <button
          type="button"
          onClick={() => window.print()}
          className="no-imprimir min-h-touch rounded-control px-2 text-small font-semibold text-primary underline"
        >
          Imprimir
        </button>
      </div>
      <ol className="flex flex-col divide-y divide-border rounded-control border border-border">
        {pasos.map((p, i) => (
          <li key={i} className="flex min-h-touch items-center gap-3 px-3 py-2">
            <IconoGiro giro={p.giro} />
            <span className="flex-1 text-small">{p.texto}</span>
            {p.giro !== 'llegada' && (
              <span className="shrink-0 text-small text-muted">
                {formatearDistancia(p.distanciaM)}
              </span>
            )}
          </li>
        ))}
      </ol>
    </section>
  )
}

function ResultadoRuta({ estado, trayecto }: { estado: EstadoRuta; trayecto: string }) {
  if (estado.fase === 'inactivo')
    return <p className="text-muted">Elige un origen y un destino para ver la ruta.</p>
  if (estado.fase === 'cargando') return <p role="status">Calculando ruta…</p>
  if (estado.fase === 'error')
    return (
      <p role="alert" className="rounded-control bg-notice-bg p-3 text-notice-text">
        {estado.mensaje}. Revisa tu conexión e intenta de nuevo.
      </p>
    )
  return (
    <div className="flex flex-col gap-1">
      <p className="solo-imprimir font-display text-title font-bold">{trayecto}</p>
      <p role="status" className="font-display text-title font-bold leading-tight">
        {formatearDistancia(estado.ruta.distanciaM)} ·{' '}
        {formatearDuracion(estado.ruta.duracionS)} a pie
      </p>
      <p className="text-small text-muted">
        Tiempo aproximado a paso normal; no considera tráfico, pendientes ni puertas
        cerradas. La ruta sigue los caminos que OpenStreetMap tiene registrados.
      </p>
      <div className="mt-2">
        <Pasos pasos={estado.ruta.pasos} />
      </div>
    </div>
  )
}

/** Contenido de la hoja "Cómo llegar": accesos al campus y ruta a pie entre dos puntos. */
export function PanelRuta(p: Props) {
  const indice = useMemo(() => crearIndice(p.lugares), [p.lugares])
  const [giros, setGiros] = useState(0) // cambia la key de los buscadores al invertir

  const grupos = useMemo(() => {
    const t = p.lugares.filter((l) => l.categoria === 'transporte')
    return {
      metro: t.filter((l) => l.nombre.startsWith('Metro ')),
      estaciones: t.filter(
        (l) => !l.nombre.startsWith('Metro ') && !l.nombre.startsWith('Parada '),
      ),
      paradas: t.filter((l) => l.nombre.startsWith('Parada ')),
      accesos: p.lugares.filter((l) => l.categoria === 'acceso'),
    }
  }, [p.lugares])

  const desdeAqui = (l: Lugar) => {
    p.onOrigen(aPunto(l))
    setGiros((g) => g + 1)
    p.onPestana('ruta')
  }

  const puedeInvertir =
    p.origen !== null && p.origen !== 'ubicacion' && p.destino !== null
  const invertir = () => {
    if (!puedeInvertir) return
    const o = p.origen as PuntoRuta
    p.onOrigen(p.destino)
    p.onDestino(o)
    setGiros((g) => g + 1)
  }

  const textoOrigen = p.origen === 'ubicacion' ? 'Mi ubicación' : (p.origen?.nombre ?? '')

  return (
    <>
      <Pestanas pestana={p.pestana} onPestana={p.onPestana} />

      {p.pestana === 'llegar' ? (
        <div role="tabpanel" className="flex flex-col gap-3">
          <p className="text-small text-muted">
            Datos de OpenStreetMap (© colaboradores, ODbL). Todos están sin verificar en
            campo. Aún no incluimos líneas del Metro ni rutas de trolebús: OSM no las trae
            para estos puntos y no las inventamos.
          </p>
          <Grupo
            titulo="Metro"
            items={grupos.metro}
            abierto
            onVer={p.onVerLugar}
            onDesdeAqui={desdeAqui}
          />
          <Grupo
            titulo="Estaciones de autobuses"
            items={grupos.estaciones}
            onVer={p.onVerLugar}
            onDesdeAqui={desdeAqui}
          />
          <Grupo
            titulo="Accesos (puertas en OSM)"
            items={grupos.accesos}
            onVer={p.onVerLugar}
            onDesdeAqui={desdeAqui}
          />
          <Grupo
            titulo="Paradas de camión cercanas"
            items={grupos.paradas}
            onVer={p.onVerLugar}
            onDesdeAqui={desdeAqui}
          />
        </div>
      ) : (
        <div role="tabpanel" className="flex flex-col gap-3">
          <div className="flex flex-col gap-2">
            <p className="no-imprimir text-small text-muted">Origen</p>
            <Buscador
              key={`o-${giros}-${textoOrigen}`}
              indice={indice}
              enLinea
              etiqueta="Origen de la ruta"
              placeholder="¿Desde dónde sales?"
              valorInicial={textoOrigen}
              onElegir={(l) => p.onOrigen(aPunto(l))}
            />
            <div className="flex flex-wrap items-center gap-2">
              <Boton onClick={p.onUsarUbicacion} className="text-small">
                Usar mi ubicación
              </Boton>
              <Boton onClick={invertir} disabled={!puedeInvertir} className="text-small">
                ⇅ Invertir
              </Boton>
            </div>
            {p.siguiendo && (
              <p role="status" className="flex items-center gap-2 text-small">
                <span aria-hidden="true" className="punto-usuario-mini" />
                Siguiendo tu ubicación: si te sales del camino, la ruta se recalcula.
              </p>
            )}
            {p.mensajeUbicacion && (
              <p role="status" className="text-small text-muted">
                {p.mensajeUbicacion}
              </p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <p className="no-imprimir text-small text-muted">Destino</p>
            <Buscador
              key={`d-${giros}-${p.destino?.nombre ?? ''}`}
              indice={indice}
              enLinea
              etiqueta="Destino de la ruta"
              placeholder="¿A dónde vas?"
              valorInicial={p.destino?.nombre ?? ''}
              onElegir={(l) => p.onDestino(aPunto(l))}
            />
          </div>

          <ResultadoRuta
            estado={p.estado}
            trayecto={`Ruta a pie: de ${textoOrigen || 'tu ubicación'} a ${p.destino?.nombre ?? ''}`}
          />

          <p className="text-small text-muted">
            Ruta calculada con OSRM (servidor de FOSSGIS) sobre datos de OpenStreetMap. Al
            calcularla, las coordenadas de origen y destino se envían a ese servidor.{' '}
            <a
              href="https://www.openstreetmap.org/fixthemap"
              target="_blank"
              rel="noopener noreferrer"
              className="text-primary underline"
            >
              Corregir el mapa
            </a>
            .
          </p>
        </div>
      )}
    </>
  )
}
