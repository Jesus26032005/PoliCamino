import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Boton } from './components/Boton'
import { Buscador } from './components/Buscador'
import { ChipFiltro } from './components/ChipFiltro'
import { Cifra } from './components/Cifra'
import { FiltroCategorias } from './components/FiltroCategorias'
import { ListaLugares } from './components/ListaLugares'
import { Icono } from './components/Icono'
import { NoticeBanner } from './components/NoticeBanner'
import { Panel, type EstadoHoja } from './components/Panel'
import { SelectorCampus } from './components/SelectorCampus'
import { CAMPUS, CAMPUS_INICIAL, CAMPUS_LISTA, esCampusId } from './data/campus'
import { TarjetaHoy } from './features/envivo/TarjetaHoy'
import { useEnVivo } from './features/envivo/useEnVivo'
import { useGuardados } from './features/lugares/useGuardados'
import { AvisosPWA } from './features/pwa/AvisosPWA'
import { DetalleLugar } from './features/lugares/DetalleLugar'
import type { Relleno } from './features/mapa/Mapa'
import {
  BYTES_MAPA,
  useEstadoMapaOffline,
  type EstadoMapaOffline,
} from './features/mapa/mapaOffline'
import {
  PanelRuta,
  type Origen,
  type Pestana as PestanaRuta,
  type PuntoRuta,
} from './features/ruta/PanelRuta'
import { useRuta } from './features/ruta/useRuta'
import { MENSAJE_UBICACION, useUbicacion } from './features/ubicacion/useUbicacion'
import { crearIndice, ocultarCategorias } from './lib/busqueda'
import { APP_NAME, DISCLAIMER_TEXT } from './lib/config'
import {
  busquedaCon,
  leerCampusDeUrl,
  leerLugarDeUrl,
  leerPestanaDeUrl,
} from './lib/enlaces'
import { lugaresDe } from './lib/guardados'
import { categoriaAqi, descripcionClima } from './lib/envivo'
import { dentroDeLimites, distanciaALinea } from './lib/geo'
import {
  cargarLimite,
  cargarLugares,
  esMetro,
  esParada,
  referenciasDeRepetidos,
  type LimiteGeoJSON,
} from './lib/lugares'
import { esEscritorioAhora, useEsAngosta, useEsEscritorio } from './lib/pantalla'
import { formatearDistancia, formatearDuracion, rutaAGeoJSON } from './lib/ruta'
import {
  esSilencioso,
  filtrarPorServicios,
  tieneEnchufes,
  type FiltroServicios,
} from './lib/servicios'
import type { CampusId, Categoria, LatLng, Lugar } from './lib/tipos'

type Carga =
  | { campusId: CampusId; fase: 'listo'; lugares: Lugar[]; limite: LimiteGeoJSON }
  | { campusId: CampusId; fase: 'error'; mensaje: string }

const SIN_LUGARES: Lugar[] = []

// MapLibre pesa ~1 MB: se carga aparte para que la interfaz se pinte antes que el mapa.
const Mapa = lazy(() => import('./features/mapa/Mapa').then((m) => ({ default: m.Mapa })))

const MB_MAPA = (BYTES_MAPA / 1_048_576).toFixed(1)
const TEXTO_MAPA_OFFLINE: Record<EstadoMapaOffline, string> = {
  'sin-soporte': '',
  pendiente: '',
  guardando: 'Guardando el mapa para usarlo sin conexión…',
  guardado: `Mapa guardado para usarlo sin conexión (${MB_MAPA} MB).`,
  ahorro:
    'Tienes activado el ahorro de datos: el mapa no se guardó para usarlo sin conexión.',
  error: 'No se pudo guardar el mapa para usarlo sin conexión.',
}

const CLAVE_AVISO = 'rutapoli-aviso-visto'

/** Al caminar una ruta: a cuántos metros de la línea se considera que te desviaste… */
const DESVIO_M = 40
/** …siempre que la lectura sea así de precisa (en interiores el GPS «brinca»). */
const PRECISION_PARA_DESVIO_M = 30

const PESTANAS = [
  { id: 'lugares', etiqueta: 'Lugares' },
  { id: 'llegar', etiqueta: 'Cómo llegar' },
  { id: 'hoy', etiqueta: 'Hoy' },
] as const
type PestanaPanel = (typeof PESTANAS)[number]['id']

/** Reescribe campus y lugar en la URL (el campus por defecto no se escribe). */
function escribirUrl(campusId: CampusId, lugarId: string | null) {
  const { pathname, search, hash } = window.location
  const nueva = busquedaCon(search, {
    campus: campusId === CAMPUS_INICIAL ? null : campusId,
    lugar: lugarId,
  })
  window.history.replaceState(null, '', pathname + nueva + hash)
}

/**
 * Píxeles del mapa que tapan la barra superior y el panel, según el tamaño de pantalla.
 * Deben acompañar a los tamaños de `.panel` en index.css.
 */
function rellenoDelMapa(hoja: EstadoHoja, plegado: boolean): Relleno {
  if (esEscritorioAhora())
    return { top: 88, right: 16, bottom: 16, left: plegado ? 16 : 430 }
  return {
    top: 100,
    right: 12,
    left: 12,
    bottom: hoja === 'min' ? 96 : Math.round(window.innerHeight * 0.36),
  }
}

export default function App() {
  // Campus y lugar que pide la URL al abrir (enlaces compartidos).
  const [campusId, setCampusId] = useState<CampusId>(() => {
    const c = leerCampusDeUrl(window.location.search)
    return esCampusId(c) ? c : CAMPUS_INICIAL
  })
  const campusEnUrl = useRef(esCampusId(leerCampusDeUrl(window.location.search)))
  const lugarPendiente = useRef<string | null>(leerLugarDeUrl(window.location.search))
  const campus = CAMPUS[campusId]
  const [carga, setCarga] = useState<Carga | null>(null)
  // Si lo cargado es de otro campus, se considera "cargando" (sin parpadeos de datos ajenos).
  const actual = carga?.campusId === campusId ? carga : null
  const lugares = actual?.fase === 'listo' ? actual.lugares : SIN_LUGARES
  const limite = actual?.fase === 'listo' ? actual.limite : null
  const [seleccionadoId, setSeleccionadoId] = useState<string | null>(null)
  // Categorías que la persona apagó (vacío = se ve todo).
  const [apagadas, setApagadas] = useState<ReadonlySet<Categoria>>(new Set())
  const [filtroServ, setFiltroServ] = useState<FiltroServicios>({
    enchufes: false,
    silencio: false,
  })
  // Las paradas de trolebús y autobús se ocultan hasta que se piden (tapan las escuelas).
  const [verParadas, setVerParadas] = useState(false)
  const enVivo = useEnVivo(campus.centro)
  const escritorio = useEsEscritorio()
  const angosta = useEsAngosta()
  // El aviso de «no oficial» se ve completo en la primera visita; después, en corto (móvil).
  const [avisoVisto] = useState(() => {
    try {
      return localStorage.getItem(CLAVE_AVISO) === '1'
    } catch {
      return false
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(CLAVE_AVISO, '1')
    } catch {
      /* sin almacenamiento: se sigue mostrando completo */
    }
  }, [])
  const mapaOffline = useEstadoMapaOffline()

  // El mapa (MapLibre, ~1 MB de JS) se monta cuando la interfaz ya se pintó con sus
  // tipografías y sus datos, y el navegador tiene un respiro: en celulares lentos,
  // evaluarlo antes retrasaba el primer pintado de todo lo demás.
  const [montarMapa, setMontarMapa] = useState(false)
  const cargado = actual !== null // lugares cargados (o error que mostrar)
  useEffect(() => {
    if (montarMapa || !cargado) return
    let vigente = true
    let cancelar = () => {}
    const montar = () => vigente && setMontarMapa(true)
    const enRespiro = () => {
      if ('requestIdleCallback' in window) {
        const id = window.requestIdleCallback(montar, { timeout: 1000 })
        cancelar = () => window.cancelIdleCallback(id)
      } else {
        const id = setTimeout(montar, 100) // Safari no tiene requestIdleCallback
        cancelar = () => clearTimeout(id)
      }
    }
    // Dos cuadros tras las fuentes: el segundo empieza cuando el primero ya se pintó.
    void document.fonts.ready.then(() =>
      requestAnimationFrame(() => requestAnimationFrame(() => vigente && enRespiro())),
    )
    return () => {
      vigente = false
      cancelar()
    }
  }, [montarMapa, cargado])

  // Panel: pestaña activa y altura de la hoja inferior (solo móvil).
  // La pestaña inicial puede venir de un acceso directo del ícono (?pestana=hoy).
  const [pestana, setPestana] = useState<PestanaPanel>(
    () => leerPestanaDeUrl(window.location.search) ?? 'lugares',
  )
  useEffect(() => {
    // Se quita de la URL: no debe viajar en los enlaces que se compartan después.
    const { pathname, search, hash } = window.location
    if (leerPestanaDeUrl(search))
      window.history.replaceState(
        null,
        '',
        pathname + busquedaCon(search, { pestana: null }) + hash,
      )
  }, [])
  const [hoja, setHoja] = useState<EstadoHoja>('medio')
  // Escritorio: el panel lateral se puede plegar para ver el mapa completo.
  const [plegado, setPlegado] = useState(false)
  const relleno = useRef({ hoja, plegado })
  useEffect(() => {
    relleno.current = { hoja, plegado }
  })
  const obtenerRelleno = useCallback(
    () => rellenoDelMapa(relleno.current.hoja, relleno.current.plegado),
    [],
  )
  const guardados = useGuardados()
  const { anotarReciente } = guardados
  // Lugar resaltado en el mapa al pasar el cursor por la lista (escritorio).
  const [resaltadoId, setResaltadoId] = useState<string | null>(null)

  // Cómo llegar: origen, destino y ruta a pie.
  const [pestanaRuta, setPestanaRuta] = useState<PestanaRuta>('llegar')
  const [origen, setOrigen] = useState<Origen>(null)
  const [destino, setDestino] = useState<PuntoRuta | null>(null)
  // Con una ruta desde «Mi ubicación», la ubicación se sigue mientras se camina.
  const ubic = useUbicacion(origen === 'ubicacion' && destino !== null)
  // Origen de esa ruta: la posición al pedirla. Se queda fija mientras se camina (si no,
  // cada lectura pediría otra ruta al servidor) y solo cambia si la persona se desvía.
  const [origenUbic, setOrigenUbic] = useState<LatLng | null>(null)
  const origenCoords = origen === 'ubicacion' ? origenUbic : (origen?.coordenadas ?? null)
  const estadoRuta = useRuta(
    origenCoords ? [...origenCoords] : null,
    destino?.coordenadas ?? null,
  )
  const rutaCalculada = estadoRuta.fase === 'listo' ? estadoRuta.ruta : null

  // Cada lectura nueva de la ubicación (patrón «ajustar estado al renderizar», sin efecto):
  // fija el origen si aún no hay, o lo mueve si la persona se salió de la ruta.
  const [ubicVista, setUbicVista] = useState(ubic.ubicacion)
  if (ubic.ubicacion !== ubicVista) {
    setUbicVista(ubic.ubicacion)
    const u = ubic.ubicacion
    if (origen === 'ubicacion' && u) {
      const aqui: LatLng = [u.lat, u.lng]
      const desviado =
        rutaCalculada !== null &&
        u.precisionM <= PRECISION_PARA_DESVIO_M &&
        distanciaALinea(aqui, rutaCalculada.coordenadas) > DESVIO_M
      if (origenUbic === null || u.centrar || desviado) setOrigenUbic(aqui)
    }
  }
  const [oLat, oLng] = origenCoords ?? [NaN, NaN]
  const [dLat, dLng] = destino?.coordenadas ?? [NaN, NaN]
  const rutaGeo = useMemo(
    () =>
      rutaCalculada ? rutaAGeoJSON(rutaCalculada, [oLat, oLng], [dLat, dLng]) : null,
    [rutaCalculada, oLat, oLng, dLat, dLng],
  )

  const indice = useMemo(() => crearIndice(lugares), [lugares])
  const referencias = useMemo(() => referenciasDeRepetidos(lugares), [lugares])
  const visibles = useMemo(
    () =>
      filtrarPorServicios(ocultarCategorias(lugares, apagadas), filtroServ).filter(
        (l) => verParadas || !esParada(l),
      ),
    [lugares, apagadas, filtroServ, verParadas],
  )
  const hayFiltros = apagadas.size > 0 || filtroServ.enchufes || filtroServ.silencio
  const quitarFiltros = () => {
    setApagadas(new Set())
    setFiltroServ({ enchufes: false, silencio: false })
  }
  const nEnchufes = useMemo(() => lugares.filter(tieneEnchufes).length, [lugares])
  const nSilencio = useMemo(() => lugares.filter(esSilencioso).length, [lugares])
  const nParadas = useMemo(() => lugares.filter(esParada).length, [lugares])
  // El interruptor de paradas solo tiene sentido con Transporte encendido.
  const nParadasChip = apagadas.has('transporte') ? 0 : nParadas
  const seleccionado = lugares.find((l) => l.id === seleccionadoId) ?? null

  const conteo = useMemo(() => {
    const c = new Map<Categoria, number>()
    for (const l of lugares) c.set(l.categoria, (c.get(l.categoria) ?? 0) + 1)
    return c
  }, [lugares])

  // Elegir (o quitar) un lugar mantiene la URL compartible: /?campus=...&lugar=id
  const elegir = useCallback(
    (id: string | null) => {
      setSeleccionadoId(id)
      escribirUrl(campusId, id)
      if (id) anotarReciente(id)
    },
    [campusId, anotarReciente],
  )

  // Carga perezosa: solo se descargan los datos del campus que se está viendo.
  useEffect(() => {
    let vigente = true
    async function cargar() {
      try {
        const [ls, lim] = await Promise.all([
          cargarLugares(campusId),
          cargarLimite(campusId),
        ])
        if (!vigente) return
        setCarga({ campusId, fase: 'listo', lugares: ls, limite: lim })
        const pendiente = lugarPendiente.current
        if (!pendiente) return
        if (ls.some((l) => l.id === pendiente)) {
          lugarPendiente.current = null
          setSeleccionadoId(pendiente)
          return
        }
        // Enlace sin campus: el lugar puede ser de otro campus; se busca en los demás.
        if (!campusEnUrl.current) {
          for (const otro of CAMPUS_LISTA) {
            if (otro.id === campusId) continue
            const otros = await cargarLugares(otro.id)
            if (!vigente) return
            if (otros.some((l) => l.id === pendiente)) {
              campusEnUrl.current = true
              setCampusId(otro.id)
              escribirUrl(otro.id, pendiente)
              return
            }
          }
        }
        lugarPendiente.current = null // el id no existe: se ignora
      } catch (e) {
        if (vigente)
          setCarga({
            campusId,
            fase: 'error',
            mensaje: e instanceof Error ? e.message : 'Error desconocido',
          })
      }
    }
    void cargar()
    return () => {
      vigente = false
    }
  }, [campusId])

  function cambiarCampus(id: CampusId) {
    if (id === campusId) return
    lugarPendiente.current = null
    // Lo que pertenece al campus anterior (selección, filtros, ruta) no se arrastra.
    setCampusId(id)
    setSeleccionadoId(null)
    quitarFiltros()
    setVerParadas(false)
    setOrigen(null)
    setDestino(null)
    setPestana('lugares')
    escribirUrl(id, null)
  }

  function alternarCategoria(c: Categoria) {
    setApagadas((previas) => {
      const nuevas = new Set(previas)
      if (!nuevas.delete(c)) nuevas.add(c)
      return nuevas
    })
  }

  /** Muestra la ficha de un lugar: pestaña Lugares y, en móvil, hoja a media altura. */
  function mostrarLugar(id: string) {
    setPestana('lugares')
    setHoja('medio')
    setPlegado(false)
    setResaltadoId(null)
    elegir(id)
  }

  function cambiarPestana(p: PestanaPanel) {
    setPestana(p)
    setPlegado(false)
    setHoja((h) => (h === 'min' ? 'medio' : h))
  }

  function alElegirDeBuscador(l: Lugar) {
    // Si el filtro ocultaba ese lugar, se quita para que se vea en el mapa.
    if (hayFiltros && !visibles.some((v) => v.id === l.id)) quitarFiltros()
    if (esParada(l)) setVerParadas(true)
    mostrarLugar(l.id)
  }

  function alSeleccionarEnMapa(id: string | null) {
    if (id) mostrarLugar(id)
    else elegir(null)
  }

  function comoLlegarA(l: Lugar) {
    setDestino({ nombre: l.nombre, coordenadas: l.coordenadas })
    setPestanaRuta('ruta')
    setPestana('llegar')
    setHoja('medio')
  }

  /** En la ficha de un lugar (escritorio) el buscador no está: se vuelve a la lista. */
  function enfocarBuscador() {
    const enfocar = () => document.getElementById('buscador')?.focus()
    if (document.getElementById('buscador')) return enfocar()
    setPestana('lugares')
    setPlegado(false)
    elegir(null)
    window.setTimeout(enfocar, 0)
  }
  function irAlBuscador(e: React.MouseEvent) {
    e.preventDefault()
    enfocarBuscador()
  }
  // «/» lleva al buscador (como en muchos sitios), salvo si se está escribiendo.
  const enfocarRef = useRef(enfocarBuscador)
  useEffect(() => {
    enfocarRef.current = enfocarBuscador
  })
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return
      const t = e.target as HTMLElement | null
      if (t?.closest('input, textarea, select, [contenteditable="true"]')) return
      e.preventDefault()
      enfocarRef.current()
    }
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
  }, [])

  function usarMiUbicacion() {
    setOrigen('ubicacion')
    setOrigenUbic(null) // la próxima lectura será el origen
    ubic.solicitar()
  }

  function quitarRuta() {
    setOrigen(null)
    setOrigenUbic(null)
    setDestino(null)
  }

  const fueraDelCampus =
    ubic.estado === 'listo' &&
    ubic.ubicacion !== null &&
    !dentroDeLimites(ubic.ubicacion.lat, ubic.ubicacion.lng, campus.limites, 0.02)
  const mensajeUbicacion = fueraDelCampus
    ? 'Parece que estás lejos del campus, así que no te mostramos en el mapa.'
    : MENSAJE_UBICACION[ubic.estado]

  // Al abrir una ficha, el foco pasa a su título (lectores de pantalla y teclado).
  useEffect(() => {
    if (seleccionadoId)
      document.getElementById('panel-titulo')?.focus({ preventScroll: true })
  }, [seleccionadoId])

  // Escape cierra la ficha abierta.
  useEffect(() => {
    if (!seleccionadoId) return
    const alTeclear = (e: KeyboardEvent) => e.key === 'Escape' && elegir(null)
    window.addEventListener('keydown', alTeclear)
    return () => window.removeEventListener('keydown', alTeclear)
  }, [seleccionadoId, elegir])

  const conteoDe = (c: Categoria) => conteo.get(c) ?? 0
  const nMetro = useMemo(() => lugares.filter(esMetro).length, [lugares])
  // Accesos rápidos a escuelas con siglas de uso común (barra en escritorio, panel en móvil).
  const atajos = useMemo(
    () => lugares.filter((l) => l.categoria === 'escuela' && l.alias?.length).slice(0, 8),
    [lugares],
  )
  const recientesLugares = useMemo(
    () => lugaresDe(guardados.recientes, lugares),
    [guardados.recientes, lugares],
  )
  const guardadosLugares = useMemo(
    () => lugaresDe(guardados.guardados, lugares),
    [guardados.guardados, lugares],
  )
  const resaltado = resaltadoId
    ? (lugares.find((l) => l.id === resaltadoId) ?? null)
    : null
  const clima = enVivo.clima.estado.fase === 'listo' ? enVivo.clima.estado.datos : null
  const aire = enVivo.aire.estado.fase === 'listo' ? enVivo.aire.estado.datos : null

  const cifras = (
    <div className="grid grid-cols-3 gap-2">
      <Cifra valor={lugares.length} texto="lugares en el mapa" />
      <Cifra valor={nMetro} texto="estaciones de Metro cerca" />
      <Cifra valor={conteoDe('acceso')} texto="accesos mapeados" />
    </div>
  )

  const buscador = (
    <Buscador
      key={campusId}
      indice={indice}
      onElegir={alElegirDeBuscador}
      referencias={referencias}
      enLinea={escritorio}
      flotante={!escritorio}
      listaAncha={!escritorio}
      idEntrada="buscador"
      recientes={recientesLugares}
      atajo={escritorio ? '/' : undefined}
      placeholder={escritorio ? undefined : angosta ? 'Buscar…' : 'Buscar lugar…'}
      className={escritorio ? '' : 'min-w-0 flex-1'}
    />
  )

  return (
    <div
      className="app relative h-full overflow-hidden"
      data-hoja={hoja}
      data-plegado={plegado || undefined}
    >
      {/* Barra superior flotante */}
      <header className="pointer-events-none absolute inset-x-3 top-3 z-30 flex flex-wrap items-center gap-2 *:pointer-events-auto desk:inset-x-3.5 desk:top-3.5 desk:gap-2.5">
        {/* Primer elemento con Tab: salta la barra y el panel hasta el buscador. */}
        <a
          href="#buscador"
          onClick={irAlBuscador}
          className="sr-only z-50 rounded-control bg-ink px-4 py-3 font-semibold text-on-ink focus:not-sr-only focus:absolute focus:left-0 focus:top-0"
        >
          Ir al buscador
        </a>
        {/* En móvil se omite el bloque del logo: deja espacio al buscador. */}
        {!escritorio && <h1 className="sr-only">{APP_NAME}</h1>}
        <div className="flotante hidden h-control items-center gap-2.5 rounded-card p-2 desk:flex desk:pr-4">
          <span className="flex size-9 items-center justify-center rounded-control bg-primary text-on-primary">
            <Icono nombre="ruta" tam={20} />
          </span>
          <h1 className="font-display text-body font-bold tracking-tight">{APP_NAME}</h1>
        </div>

        {escritorio ? (
          <>
            <SelectorCampus
              campus={campusId}
              opciones={CAMPUS_LISTA}
              onCambiar={cambiarCampus}
              className="flotante"
            />
            <nav
              aria-label="Ir a una escuela"
              className="desliza flex min-w-0 flex-1 gap-2 pr-8"
            >
              {atajos.map((l) => (
                <Boton
                  key={l.id}
                  variante="flotante"
                  onClick={() => mostrarLugar(l.id)}
                  title={l.nombre}
                  className="shrink-0 rounded-pill text-small"
                >
                  {l.alias![0]}
                </Boton>
              ))}
            </nav>
          </>
        ) : (
          buscador
        )}

        <div className="order-last flex basis-full desk:order-none desk:basis-auto">
          <NoticeBanner compacto={!escritorio && avisoVisto} />
        </div>

        <Boton
          variante="flotante"
          onClick={() => {
            setPestana('hoy')
            setHoja('max')
          }}
          className="h-touch shrink-0 gap-1.5! rounded-card px-3! desk:h-control desk:gap-2! desk:px-4!"
        >
          {/* En pantallas de 320 px se omite el ícono para que quepa el buscador. */}
          {!angosta && <Icono nombre="nube" tam={escritorio ? 20 : 18} />}
          {/* El nombre accesible incluye el texto visible (control por voz: «pulsa 15°»). */}
          <span className="sr-only">Hoy en el campus:</span>
          <span className="font-display text-body font-semibold">
            {clima ? `${Math.round(clima.temperaturaC)}°` : 'Hoy'}
          </span>
          {clima && <span className="sr-only">, {descripcionClima(clima.codigo)}</span>}
          {aire && (
            <span
              title={`Calidad del aire: ${categoriaAqi(aire.usAqi)}`}
              className="hidden rounded-pill bg-notice-bg px-2 py-0.5 text-mini font-semibold text-notice-text desk:inline"
            >
              AQI {Math.round(aire.usAqi)}
            </span>
          )}
        </Boton>
        <Boton
          variante="primario"
          onClick={ubic.solicitar}
          disabled={ubic.estado === 'buscando'}
          aria-label="¿Dónde estoy?"
          title="¿Dónde estoy?"
          className="size-touch shrink-0 rounded-card px-0 shadow-flotante desk:size-control"
        >
          <Icono nombre="ubicacion" />
        </Boton>
      </header>

      {/* Avisos y resumen de ruta, sobre el mapa */}
      <div className="bajo-barra pointer-events-none flex flex-col items-start gap-2 *:pointer-events-auto">
        <AvisosPWA />
        {rutaCalculada && (
          <div className="flex h-control items-center gap-3 rounded-card bg-ink pl-4 pr-1.5 text-on-ink shadow-flotante">
            <span role="status" className="flex items-baseline gap-2">
              <span className="font-display text-title font-bold leading-none">
                {formatearDuracion(rutaCalculada.duracionS)}
              </span>
              <span className="text-small">
                {formatearDistancia(rutaCalculada.distanciaM)} a pie
              </span>
            </span>
            <button
              type="button"
              onClick={quitarRuta}
              className="min-h-touch rounded-control border border-current px-3 text-small font-semibold"
            >
              Quitar ruta
            </button>
          </div>
        )}
        {actual === null && (
          <p role="status" className="flotante rounded-control px-3 py-2 text-small">
            Cargando lugares…
          </p>
        )}
        {actual?.fase === 'error' && (
          <p
            role="alert"
            className="rounded-control bg-notice-bg px-3 py-2 text-small text-notice-text"
          >
            No se pudieron cargar los lugares. {actual.mensaje}
          </p>
        )}
        {mensajeUbicacion && pestana !== 'llegar' && (
          <p role="status" className="flotante rounded-control px-3 py-2 text-small">
            {mensajeUbicacion}
          </p>
        )}
      </div>

      <Panel
        pestanas={PESTANAS}
        activa={pestana}
        onPestana={cambiarPestana}
        estado={hoja}
        onEstado={setHoja}
        onPlegar={() => setPlegado(true)}
      >
        {pestana === 'lugares' &&
          (seleccionado ? (
            <DetalleLugar
              key={seleccionado.id}
              lugar={seleccionado}
              onComoLlegar={() => comoLlegarA(seleccionado)}
              onVolver={() => elegir(null)}
              guardado={guardados.guardados.includes(seleccionado.id)}
              onGuardar={() => guardados.alternarGuardado(seleccionado.id)}
            />
          ) : (
            <>
              {escritorio ? (
                <div>
                  <h2 className="font-display text-display font-bold leading-tight tracking-tight">
                    {campus.nombre}
                  </h2>
                  <p className="text-small text-muted">{campus.nombreLargo}</p>
                </div>
              ) : (
                // Móvil: el selector ya dice en qué campus estás; el título grande sobraba.
                <div className="flex flex-col gap-2">
                  <h2 className="sr-only">
                    {campus.nombre}: {campus.nombreLargo}
                  </h2>
                  <SelectorCampus
                    campus={campusId}
                    opciones={CAMPUS_LISTA}
                    onCambiar={cambiarCampus}
                    className="self-start bg-soft"
                  />
                </div>
              )}

              {/* Móvil: atajos a escuelas (en escritorio están en la barra superior). */}
              {!escritorio && cargado && atajos.length > 0 && (
                <nav
                  aria-label="Ir a una escuela"
                  className="desliza -mx-4 flex shrink-0 gap-2 px-4 pr-8"
                >
                  {atajos.map((l) => (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() => mostrarLugar(l.id)}
                      title={l.nombre}
                      className="min-h-touch shrink-0 rounded-pill border border-border bg-surface px-4 text-small font-semibold"
                    >
                      {l.alias![0]}
                    </button>
                  ))}
                </nav>
              )}

              {escritorio && cifras}
              {escritorio && buscador}

              {/* Lo que depende de los lugares aparece cuando llegan, debajo de lo anterior:
                  así no empuja nada que ya estaba en pantalla (sin saltos al cargar). */}
              {cargado && (
                <>
                  {guardadosLugares.length > 0 && (
                    <section
                      aria-labelledby="tus-guardados"
                      className="flex flex-col gap-2"
                    >
                      <h3 id="tus-guardados" className="rotulo">
                        Tus guardados
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        {guardadosLugares.map((l) => (
                          <button
                            key={l.id}
                            type="button"
                            onClick={() => mostrarLugar(l.id)}
                            className="inline-flex min-h-touch max-w-full items-center gap-1.5 rounded-pill border border-border bg-surface px-3 text-small font-medium"
                          >
                            <Icono nombre="estrellaLlena" tam={14} />
                            <span className="truncate">{l.alias?.[0] ?? l.nombre}</span>
                          </button>
                        ))}
                      </div>
                    </section>
                  )}

                  <div className="flex flex-col gap-2">
                    <p className="rotulo">Categorías · enciende las que quieras ver</p>
                    <FiltroCategorias
                      conteo={conteo}
                      apagadas={apagadas}
                      onAlternar={alternarCategoria}
                    />
                  </div>

                  {(nEnchufes > 0 || nSilencio > 0 || nParadasChip > 0) && (
                    <div className="flex flex-wrap gap-2">
                      {nParadasChip > 0 && (
                        <ChipFiltro
                          etiqueta="Paradas de trolebús y autobús"
                          cantidad={nParadas}
                          activo={verParadas}
                          onClick={() => setVerParadas((v) => !v)}
                        />
                      )}
                      {nEnchufes > 0 && (
                        <ChipFiltro
                          etiqueta="Con enchufes"
                          cantidad={nEnchufes}
                          activo={filtroServ.enchufes}
                          onClick={() =>
                            setFiltroServ((f) => ({ ...f, enchufes: !f.enchufes }))
                          }
                        />
                      )}
                      {nSilencio > 0 && (
                        <ChipFiltro
                          etiqueta="Silencioso"
                          cantidad={nSilencio}
                          activo={filtroServ.silencio}
                          onClick={() =>
                            setFiltroServ((f) => ({ ...f, silencio: !f.silencio }))
                          }
                        />
                      )}
                    </div>
                  )}

                  {hayFiltros && (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p role="status" className="text-small text-muted">
                        Mostrando {visibles.length} de {lugares.length} lugares
                      </p>
                      <Boton onClick={quitarFiltros} className="text-small">
                        Mostrar todo
                      </Boton>
                    </div>
                  )}

                  <ListaLugares
                    lugares={visibles}
                    onElegir={mostrarLugar}
                    referencias={referencias}
                    onResaltar={escritorio ? setResaltadoId : undefined}
                  />

                  {/* En móvil las cifras van después de lo que más se usa (escuelas y categorías). */}
                  {/* Móvil: las cifras en una sola línea, sin tarjetas. */}
                  {!escritorio && (
                    <p className="text-small text-muted">
                      <strong className="font-semibold text-text">
                        {lugares.length}
                      </strong>{' '}
                      lugares ·{' '}
                      <strong className="font-semibold text-text">{nMetro}</strong>{' '}
                      estaciones de Metro cerca ·{' '}
                      <strong className="font-semibold text-text">
                        {conteoDe('acceso')}
                      </strong>{' '}
                      accesos
                    </p>
                  )}

                  <p className="mt-auto border-t border-border pt-3 text-mini leading-relaxed text-muted">
                    {/* En móvil el aviso de «no oficial» ya está en la barra superior. */}
                    {escritorio && <>{DISCLAIMER_TEXT} </>}Lugares tomados de
                    OpenStreetMap, sin verificar en campo.
                    {TEXTO_MAPA_OFFLINE[mapaOffline] && (
                      <span role="status" className="mt-1 block">
                        {TEXTO_MAPA_OFFLINE[mapaOffline]}
                      </span>
                    )}
                  </p>
                </>
              )}
            </>
          ))}

        {pestana === 'llegar' && (
          <PanelRuta
            lugares={lugares}
            pestana={pestanaRuta}
            onPestana={setPestanaRuta}
            origen={origen}
            destino={destino}
            onOrigen={setOrigen}
            onDestino={setDestino}
            estado={estadoRuta}
            mensajeUbicacion={mensajeUbicacion}
            siguiendo={ubic.siguiendo}
            onUsarUbicacion={usarMiUbicacion}
            onVerLugar={mostrarLugar}
          />
        )}

        {pestana === 'hoy' && (
          <>
            <div>
              <h2 className="font-display text-title font-bold leading-tight tracking-tight">
                Hoy en {campus.nombre}
              </h2>
              <p className="text-small text-muted">
                Clima, calidad del aire y sismos recientes
              </p>
            </div>
            <TarjetaHoy datos={enVivo} centro={campus.centro} />
          </>
        )}
      </Panel>

      {plegado && (
        <Boton
          variante="flotante"
          onClick={() => setPlegado(false)}
          className="absolute left-3.5 top-20 z-20 hidden gap-2 rounded-card desk:inline-flex"
        >
          <Icono nombre="panel" tam={20} />
          Mostrar panel
        </Boton>
      )}

      {/* El mapa va al final del documento: con Tab se llega antes a la barra y al panel. */}
      <main className="absolute inset-0">
        <Suspense
          fallback={
            <p role="status" className="sr-only">
              Cargando mapa…
            </p>
          }
        >
          {montarMapa && (
            <Mapa
              campus={campus}
              limite={limite}
              lugares={visibles}
              seleccionado={seleccionado}
              onSeleccionar={alSeleccionarEnMapa}
              ubicacion={ubic.ubicacion}
              ruta={rutaGeo}
              resaltado={resaltado}
              obtenerRelleno={obtenerRelleno}
            />
          )}
        </Suspense>
      </main>
    </div>
  )
}
