import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type MouseEvent } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { PanelDesplegable, transicionDesplegar, VistaAnimada } from '../components/PanelDesplegable.tsx'
import { ChevronDown, ChevronUp, Plus } from 'lucide-react'
import { Aviso } from '../components/Aviso.tsx'
import { DetalleCliente } from '../components/DetalleCliente.tsx'
import {
  BotonEtiquetaEstado,
  MenuEstadoFlotante,
  OpcionesEstadoCliente,
} from '../components/MenuEstadoCliente.tsx'
import { FormularioAbono } from '../components/FormularioAbono.tsx'
import { FormularioCliente } from '../components/FormularioCliente.tsx'
import { IndicadorCarga } from '../components/IndicadorCarga.tsx'
import { Layout } from '../components/Layout.tsx'
import { secciones } from '../config/secciones.ts'
import { useBurbuja } from '../context/useBurbuja.ts'
import { useConexion } from '../context/useConexion.ts'
import { CLAVE_CLIENTES, invalidarCachesTrasCambio, reemplazarCache } from '../lib/cacheLectura.ts'
import { coincideCliente } from '../lib/busqueda.ts'
import { MENSAJE_FALLO_RED } from '../lib/conexion.ts'
import { mensajeErrorDescarga } from '../lib/errores.ts'
import { avisoPersistente } from '../lib/feedback.ts'
import { subirAlInicio } from '../lib/dispositivo.ts'
import { useDatos } from '../lib/useDatos.ts'
import type { DatosEdicionCliente, DatosNuevoCliente } from '../lib/clienteFormulario.ts'
import { formatearDolares } from '../lib/dinero.ts'
import {
  excedenteAbono,
  mensajeAbonoRegistrado,
  ordenarClientesPorEstado,
  ordenarPorCanasta,
  totalCanasta,
  type OrdenEstadoCliente,
} from '../lib/reglas.ts'
import {
  armarReporteClientes,
  FILTROS_CLIENTES_INICIAL,
  hayFiltroPrendido,
  textoFiltrosReporte,
  type FiltrosReporteClientes,
} from '../lib/reporteClientes.ts'
import { descargarReporteClientesExcel } from '../lib/reporteClientesExcel.ts'
import { descargarReporteClientesPdf } from '../lib/reporteClientesPdf.ts'
import {
  actualizarCliente,
  agregarAbono,
  cambiarEstadoCliente,
  crearCliente,
  eliminarCliente,
  listarCanastaCliente,
  listarClientes,
  listarClientesConItems,
  obtenerCliente,
  resumenAbonosDe,
  type Cliente,
  type ClienteVenta,
  type EstadoCliente,
  type PrendaCanasta,
  type Resultado,
} from '../services/clientes.ts'

type AvisoEstado = { texto: string; tono: 'ok' | 'error' }

type Vista =
  | { nombre: 'lista' }
  | { nombre: 'crear' }
  | { nombre: 'detalle'; cliente: Cliente }
  | { nombre: 'editar'; cliente: Cliente }
  | { nombre: 'abonar'; cliente: Cliente }
  | {
      nombre: 'confirmar'
      cliente: Cliente
      prendas: PrendaCanasta[] | null
      origen: 'lista' | 'detalle'
      motivo: 'eliminar' | 'bloquear'
    }

const toque = { scale: 0.97 }
const consultaPc = '(min-width: 1024px)'
const botonDescarga =
  'toque-activo inline-flex min-h-12 w-full touch-manipulation items-center justify-center rounded-full px-4 py-3 text-center text-base [-webkit-tap-highlight-color:transparent] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black disabled:opacity-50'

function usePantallaPc() {
  const [esPc, setEsPc] = useState(() => window.matchMedia(consultaPc).matches)

  useEffect(() => {
    const media = window.matchMedia(consultaPc)
    const alCambiar = () => setEsPc(media.matches)
    media.addEventListener('change', alCambiar)
    return () => media.removeEventListener('change', alCambiar)
  }, [])

  return esPc
}

export function Clientes() {
  const { nombre, subtitulo, acento } = secciones.clientes
  const { enLinea } = useConexion()
  const avisar = useBurbuja()
  const esPc = usePantallaPc()
  const reducirMovimiento = useReducedMotion()
  const idBusqueda = useId()
  const [busqueda, setBusqueda] = useState('')
  const [ordenEstado, setOrdenEstado] = useState<OrdenEstadoCliente>('activos')
  const [recarga, setRecarga] = useState(0)
  const lista = useDatos(CLAVE_CLIENTES, () => listarClientes(), recarga)
  const [parche, setParche] = useState<ClienteVenta[] | null>(null)
  const consulta = busqueda.trim()
  const origen = parche ?? lista.datos ?? []
  const clientes = useMemo(
    () =>
      ordenarClientesPorEstado(
        origen.filter((cliente) => coincideCliente(consulta, cliente.codigo, cliente.nombre)),
        ordenEstado,
      ),
    [consulta, origen, ordenEstado],
  )
  const cargandoLista = lista.esperando && clientes.length === 0
  const [aviso, setAviso] = useState<AvisoEstado | null>(null)
  const [vista, setVista] = useState<Vista>({ nombre: 'lista' })
  const [ocupado, setOcupado] = useState(false)
  const [cambiandoId, setCambiandoId] = useState<string | null>(null)
  const [menuId, setMenuId] = useState<string | null>(null)
  const [descargando, setDescargando] = useState(false)
  const accion = useRef(false)

  useEffect(() => {
    setParche(null)
  }, [lista.datos])

  function listaLocal(): ClienteVenta[] {
    return parche ?? lista.datos ?? []
  }

  function publicarLista(siguiente: ClienteVenta[]) {
    const ordenada = ordenarPorCanasta(siguiente)
    reemplazarCache(CLAVE_CLIENTES, ordenada)
    setParche(ordenada)
    setRecarga((valor) => valor + 1)
  }

  function anotarCliente(cliente: Cliente) {
    publicarLista(
      listaLocal().map((item) => (item.id === cliente.id ? { ...item, ...cliente } : item)),
    )
  }

  useEffect(() => {
    if (!lista.error) {
      setAviso((actual) => (actual?.tono === 'error' ? null : actual))
      return
    }
    setAviso({ texto: lista.error, tono: 'error' })
  }, [lista.error])

  function mostrar(texto: string, tono: AvisoEstado['tono']) {
    setAviso(avisoPersistente(texto, tono))
    avisar(texto, tono)
    subirAlInicio()
  }

  function volverALista() {
    setOcupado(false)
    setVista({ nombre: 'lista' })
  }

  function volverAtras() {
    if (vista.nombre === 'editar' || vista.nombre === 'abonar') {
      setVista({ nombre: 'detalle', cliente: vista.cliente })
      return
    }
    if (vista.nombre === 'confirmar' && vista.origen === 'detalle') {
      setVista({ nombre: 'detalle', cliente: vista.cliente })
      return
    }
    volverALista()
  }

  async function abrirDetalle(cliente: Cliente) {
    setMenuId(null)
    setAviso(null)
    setVista({ nombre: 'detalle', cliente })
    const resultado = await obtenerCliente(cliente.id)
    if (!resultado.ok) {
      mostrar(resultado.mensaje, 'error')
      return
    }
    setVista((actual) =>
      actual.nombre === 'detalle' && actual.cliente.id === cliente.id
        ? { nombre: 'detalle', cliente: resultado.datos }
        : actual,
    )
  }

  async function guardarNuevo(datos: DatosNuevoCliente): Promise<Resultado<Cliente>> {
    setOcupado(true)
    const resultado = await crearCliente(datos)
    setOcupado(false)
    if (!resultado.ok) return resultado

    setVista({ nombre: 'lista' })
    invalidarCachesTrasCambio(resultado.datos.id, { conservar: [CLAVE_CLIENTES] })
    publicarLista([...listaLocal(), { ...resultado.datos, prendas: 0 }])
    mostrar(
      datos.abonoInicial == null
        ? 'Cliente agregado.'
        : 'Cliente agregado. El abono inicial quedó en su saldo a favor.',
      'ok',
    )
    return resultado
  }

  async function guardarEdicion(datos: DatosEdicionCliente): Promise<Resultado<Cliente>> {
    if (vista.nombre !== 'editar') {
      return { ok: false, mensaje: 'No se pudo guardar el cliente. Inténtalo de nuevo.' }
    }

    setOcupado(true)
    const resultado = await actualizarCliente(vista.cliente.id, datos)
    setOcupado(false)
    if (!resultado.ok) return resultado

    setVista({ nombre: 'detalle', cliente: resultado.datos })
    invalidarCachesTrasCambio(resultado.datos.id, { conservar: [CLAVE_CLIENTES] })
    anotarCliente(resultado.datos)
    mostrar('Cliente actualizado.', 'ok')
    return resultado
  }

  async function elegirEstado(cliente: Cliente, estado: EstadoCliente) {
    setMenuId(null)
    if (!enLinea) {
      mostrar(MENSAJE_FALLO_RED, 'error')
      return
    }
    if (accion.current || cliente.estado === estado) return
    accion.current = true
    setCambiandoId(cliente.id)
    setOcupado(true)
    const resultado = await cambiarEstadoCliente(cliente.id, estado)
    accion.current = false
    setCambiandoId(null)
    setOcupado(false)
    if (!resultado.ok) {
      mostrar(resultado.mensaje, 'error')
      return
    }
    invalidarCachesTrasCambio(resultado.datos.id, { conservar: [CLAVE_CLIENTES] })
    anotarCliente(resultado.datos)
    setVista((actual) => {
      if (
        (actual.nombre === 'detalle' || actual.nombre === 'editar' || actual.nombre === 'confirmar') &&
        actual.cliente.id === resultado.datos.id
      ) {
        return { ...actual, cliente: resultado.datos }
      }
      return actual
    })
    mostrar(
      resultado.datos.estado === 'activo'
        ? `${resultado.datos.codigo} ahora está activo.`
        : `${resultado.datos.codigo} ahora está inactivo.`,
      'ok',
    )
  }

  async function prepararBorrado(
    cliente: Cliente,
    origen: 'lista' | 'detalle',
    motivo: 'eliminar' | 'bloquear',
  ) {
    if (!enLinea) {
      mostrar(MENSAJE_FALLO_RED, 'error')
      return
    }
    if (accion.current) return
    accion.current = true
    setMenuId(null)
    setAviso(null)
    setVista({ nombre: 'confirmar', cliente, prendas: null, origen, motivo })
    const resultado = await listarCanastaCliente(cliente.id)
    accion.current = false
    if (!resultado.ok) {
      setVista((actual) =>
        actual.nombre === 'confirmar' && actual.cliente.id === cliente.id
          ? origen === 'lista'
            ? { nombre: 'lista' }
            : { nombre: 'detalle', cliente }
          : actual,
      )
      mostrar(resultado.mensaje, 'error')
      return
    }
    setVista((actual) =>
      actual.nombre === 'confirmar' && actual.cliente.id === cliente.id
        ? { nombre: 'confirmar', cliente, prendas: resultado.datos, origen, motivo }
        : actual,
    )
  }

  async function guardarAbono(monto: number, fecha: string): Promise<Resultado<Cliente>> {
    if (vista.nombre !== 'abonar') {
      return { ok: false, mensaje: 'No se pudo registrar el abono. Inténtalo de nuevo.' }
    }

    const estabaInactivo = vista.cliente.estado === 'inactivo'
    const saldoAntes = vista.cliente.saldo_favor
    setOcupado(true)
    const [resultado, canasta] = await Promise.all([
      agregarAbono(vista.cliente.id, monto, fecha),
      listarCanastaCliente(vista.cliente.id),
    ])
    setOcupado(false)
    if (!resultado.ok) return resultado

    invalidarCachesTrasCambio(resultado.datos.id, { conservar: [CLAVE_CLIENTES] })
    anotarCliente(resultado.datos)
    setVista({ nombre: 'lista' })
    const reactivo = estabaInactivo && resultado.datos.estado === 'activo'
    const excedente = canasta.ok ? excedenteAbono(totalCanasta(canasta.datos), saldoAntes, monto) : 0
    if (excedente > 0) {
      mostrar(mensajeAbonoRegistrado(excedente, reactivo), 'ok')
      return resultado
    }
    const saldo = `Abono agregado. El saldo a favor de ${resultado.datos.codigo} quedó en ${formatearDolares(resultado.datos.saldo_favor)}.`
    mostrar(reactivo ? `${saldo} El cliente volvió a estar activo.` : saldo, 'ok')
    return resultado
  }

  async function confirmarEliminar() {
    if (accion.current || vista.nombre !== 'confirmar' || vista.prendas == null) return
    if (!enLinea) {
      mostrar(MENSAJE_FALLO_RED, 'error')
      return
    }
    accion.current = true
    setOcupado(true)
    const resultado = await eliminarCliente(vista.cliente.id)
    accion.current = false
    setOcupado(false)
    if (!resultado.ok) {
      mostrar(resultado.mensaje, 'error')
      return
    }
    setVista({ nombre: 'lista' })
    invalidarCachesTrasCambio(vista.cliente.id, { conservar: [CLAVE_CLIENTES] })
    publicarLista(listaLocal().filter((item) => item.id !== vista.cliente.id))
    mostrar(vista.motivo === 'bloquear' ? 'Cliente bloqueado.' : 'Cliente eliminado.', 'ok')
  }

  function buscarAhora(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
  }

  async function descargarClientes(formato: 'pdf' | 'excel', filtros: FiltrosReporteClientes) {
    if (!hayFiltroPrendido(filtros)) {
      mostrar('Elige al menos un filtro para descargar.', 'error')
      return
    }
    if (descargando) return
    setDescargando(true)
    const resultado = await listarClientesConItems()
    if (!resultado.ok) {
      setDescargando(false)
      mostrar(resultado.mensaje, 'error')
      return
    }
    const filas = armarReporteClientes(
      resumenAbonosDe(resultado.datos).map((fila) => ({
        codigo: fila.codigo,
        nombre: fila.nombre,
        estado: fila.estado,
        saldoFavor: fila.saldo_favor,
        prendas: fila.prendas,
        total: fila.total,
      })),
      filtros,
    )
    if (filas.length === 0) {
      setDescargando(false)
      mostrar('Ningún cliente coincide con esos filtros.', 'error')
      return
    }
    const resumenFiltros = textoFiltrosReporte(filtros)
    try {
      if (formato === 'excel') await descargarReporteClientesExcel(filas, resumenFiltros)
      else await descargarReporteClientesPdf(filas, resumenFiltros)
      mostrar(formato === 'excel' ? 'Excel descargado.' : 'PDF descargado.', 'ok')
    } catch {
      mostrar(mensajeErrorDescarga(formato), 'error')
    }
    setDescargando(false)
  }

  const sinResultados = !cargandoLista && clientes.length === 0 && aviso?.tono !== 'error'

  return (
    <Layout
      titulo={nombre}
      subtitulo={subtitulo}
      acento={acento}
      onAtras={vista.nombre !== 'lista' ? volverAtras : undefined}
    >
      <AnimatePresence>
        {aviso ? (
          <Aviso key={aviso.texto} tono={aviso.tono}>
            {aviso.texto}
          </Aviso>
        ) : null}
      </AnimatePresence>

      <VistaAnimada vistaKey={vista.nombre === 'confirmar' ? 'detalle' : vista.nombre}>
      {vista.nombre === 'lista' ? (
        <>
        <div className="flex flex-col gap-4 pb-24">
          <form onSubmit={buscarAhora} className="flex flex-col gap-2">
            <label className="text-sm" htmlFor={idBusqueda}>
              Buscar
            </label>
            <div className="flex flex-nowrap items-center gap-2">
              <input
                id={idBusqueda}
                type="search"
                enterKeyHint="search"
                value={busqueda}
                placeholder="Código o nombre"
                onChange={(evento) => setBusqueda(evento.target.value)}
                className="min-w-0 flex-1 rounded-full bg-white px-3 py-2.5 text-sm shadow-sm outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black lg:px-5 lg:py-4 lg:text-base"
              />
              <BotonOrdenEstado
                chico
                className="lg:hidden"
                orden={ordenEstado}
                onAlternar={() => setOrdenEstado(ordenEstado === 'activos' ? 'inactivos' : 'activos')}
              />
              <MenuDescargaClientes
                acento={acento}
                puedeDescargar={!cargandoLista}
                descargando={descargando}
                reducirMovimiento={reducirMovimiento}
                onDescargar={(formato, filtros) => void descargarClientes(formato, filtros)}
              />
            </div>
          </form>

          {cargandoLista ? <IndicadorCarga variante="lista">Cargando clientes…</IndicadorCarga> : null}

          {aviso?.tono === 'error' && clientes.length === 0 ? (
            <button
              type="button"
              onClick={() => setRecarga((valor) => valor + 1)}
              className="min-h-12 rounded-full bg-black px-5 py-3 text-base text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
            >
              Reintentar
            </button>
          ) : null}

          {sinResultados ? (
            <p className={esPc ? 'text-base' : 'rounded-3xl bg-white px-5 py-8 text-center shadow-sm'}>
              {consulta ? 'Ningún cliente coincide con la búsqueda.' : 'Aún no hay clientes'}
            </p>
          ) : null}

          {clientes.length > 0 && esPc ? (
            <TablaClientes
              clientes={clientes}
              acento={acento}
              ordenEstado={ordenEstado}
              onOrdenEstado={() => setOrdenEstado(ordenEstado === 'activos' ? 'inactivos' : 'activos')}
              menuId={menuId}
              cambiandoId={cambiandoId}
              enLinea={enLinea}
              onAbrirDetalle={(cliente) => void abrirDetalle(cliente)}
              onAlternarMenu={(id) => setMenuId(menuId === id ? null : id)}
              onElegirEstado={(cliente, estado) => void elegirEstado(cliente, estado)}
              onBloquear={(cliente) => void prepararBorrado(cliente, 'lista', 'bloquear')}
              onAbonar={(cliente) => {
                setMenuId(null)
                setAviso(null)
                setVista({ nombre: 'abonar', cliente })
              }}
            />
          ) : null}

          {clientes.length > 0 && !esPc ? (
          <ul className="flex flex-col gap-3">
            {clientes.map((cliente) => (
              <li
                key={cliente.id}
                className="flex flex-col gap-4 rounded-3xl bg-white p-5 shadow-sm"
              >
                <div className="flex items-start justify-between gap-4">
                <motion.button
                  type="button"
                  onClick={() => void abrirDetalle(cliente)}
                  whileTap={reducirMovimiento ? undefined : toque}
                  transition={{ duration: 0.15 }}
                  className="min-w-0 flex-1 touch-manipulation text-left [-webkit-tap-highlight-color:transparent] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
                >
                  <span className="block break-words font-display text-2xl uppercase leading-none tracking-wide lg:text-4xl">
                    {cliente.codigo}
                  </span>
                  {cliente.nombre ? (
                    <span className="mt-2 block break-words text-sm">{cliente.nombre}</span>
                  ) : null}
                  <span className="mt-3 block text-sm text-black/60">Saldo a favor</span>
                  <span className="text-lg">{formatearDolares(cliente.saldo_favor)}</span>
                </motion.button>
                <div className="flex w-36 shrink-0 flex-col gap-2">
                  <BotonEtiquetaEstado
                    codigo={cliente.codigo}
                    estado={cliente.estado}
                    abierto={menuId === cliente.id}
                    guardando={cambiandoId === cliente.id}
                    disabled={cambiandoId !== null}
                    panelId={`estado-${cliente.id}`}
                    anchoCompleto
                    onClick={() => setMenuId(menuId === cliente.id ? null : cliente.id)}
                  />
                  <button
                    type="button"
                    disabled={!enLinea}
                    onClick={() => {
                      setMenuId(null)
                      setAviso(null)
                      setVista({ nombre: 'abonar', cliente })
                    }}
                    className="min-h-11 rounded-full bg-black/5 px-3 text-sm leading-tight focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black disabled:opacity-50"
                  >
                    Agregar abono
                  </button>
                </div>
                </div>
                <PanelDesplegable abierto={menuId === cliente.id}>
                  <OpcionesEstadoCliente
                    id={`estado-${cliente.id}`}
                    codigo={cliente.codigo}
                    estado={cliente.estado}
                    enLinea={enLinea}
                    onElegirEstado={(estado) => void elegirEstado(cliente, estado)}
                    onBloquear={() => void prepararBorrado(cliente, 'lista', 'bloquear')}
                  />
                </PanelDesplegable>
              </li>
            ))}
          </ul>
          ) : null}
        </div>
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] lg:px-10">
          <div className="mx-auto flex w-full max-w-lg items-center justify-end gap-3 lg:max-w-6xl">
            <motion.button
              type="button"
              onClick={() => {
                setAviso(null)
                setVista({ nombre: 'crear' })
              }}
              whileTap={reducirMovimiento ? undefined : toque}
              transition={{ duration: 0.15 }}
              className="pointer-events-auto inline-flex min-h-12 touch-manipulation items-center gap-2 rounded-full bg-black px-5 text-base text-white shadow-sm [-webkit-tap-highlight-color:transparent] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
            >
              <Plus aria-hidden size={18} strokeWidth={2} />
              Agregar cliente
            </motion.button>
          </div>
        </div>
        </>
      ) : null}

      {vista.nombre === 'crear' ? (
        <FormularioCliente
          modo="crear"
          guardando={ocupado}
          acento={acento}
          onCancelar={volverALista}
          onCrear={guardarNuevo}
          onEditar={guardarEdicion}
        />
      ) : null}

      {vista.nombre === 'editar' ? (
        <FormularioCliente
          modo="editar"
          cliente={vista.cliente}
          guardando={ocupado}
          acento={acento}
          onCancelar={() => {
            setVista({ nombre: 'detalle', cliente: vista.cliente })
          }}
          onCrear={guardarNuevo}
          onEditar={guardarEdicion}
        />
      ) : null}

      {vista.nombre === 'abonar' ? (
        <FormularioAbono
          cliente={vista.cliente}
          acento={acento}
          guardando={ocupado}
          onCancelar={volverALista}
          onGuardar={guardarAbono}
        />
      ) : null}

      {vista.nombre === 'detalle' || vista.nombre === 'confirmar' ? (
        <DetalleCliente
          cliente={vista.cliente}
          acento={acento}
          ocupado={ocupado}
          confirmacion={vista.nombre === 'confirmar' ? vista : null}
          onEditar={() => {
            if (vista.nombre !== 'detalle') return
            setAviso(null)
            setVista({ nombre: 'editar', cliente: vista.cliente })
          }}
          onCambiarEstado={() => {
            if (vista.nombre !== 'detalle') return
            const siguiente = vista.cliente.estado === 'activo' ? 'inactivo' : 'activo'
            void elegirEstado(vista.cliente, siguiente)
          }}
          onPedirEliminar={() => {
            if (vista.nombre !== 'detalle') return
            void prepararBorrado(vista.cliente, 'detalle', 'eliminar')
          }}
          onConfirmarEliminar={() => void confirmarEliminar()}
          onCancelarEliminar={() => {
            if (vista.nombre !== 'confirmar') return
            if (vista.origen === 'lista') setVista({ nombre: 'lista' })
            else setVista({ nombre: 'detalle', cliente: vista.cliente })
          }}
        />
      ) : null}
      </VistaAnimada>
    </Layout>
  )
}

function MenuDescargaClientes({
  acento,
  puedeDescargar,
  descargando,
  reducirMovimiento,
  onDescargar,
}: {
  acento: string
  puedeDescargar: boolean
  descargando: boolean
  reducirMovimiento: boolean | null
  onDescargar: (formato: 'pdf' | 'excel', filtros: FiltrosReporteClientes) => void
}) {
  const panelId = useId()
  const tituloId = useId()
  const refBoton = useRef<HTMLButtonElement>(null)
  const refPanel = useRef<HTMLDivElement>(null)
  const [abierto, setAbierto] = useState(false)
  const [filtros, setFiltros] = useState<FiltrosReporteClientes>(FILTROS_CLIENTES_INICIAL)
  const salto = reducirMovimiento === true
  const transicion = salto ? { duration: 0 } : transicionDesplegar

  function cerrar() {
    setAbierto(false)
  }

  function alternar(clave: keyof FiltrosReporteClientes) {
    setFiltros((actual) => ({ ...actual, [clave]: !actual[clave] }))
  }

  function elegir(formato: 'pdf' | 'excel') {
    onDescargar(formato, filtros)
    cerrar()
  }

  useEffect(() => {
    if (!abierto) return
    refPanel.current?.querySelector('button')?.focus()
  }, [abierto])

  useEffect(() => {
    if (!abierto) return
    function cerrarTecla(evento: KeyboardEvent) {
      if (evento.key === 'Escape') cerrar()
    }
    window.addEventListener('keydown', cerrarTecla)
    return () => window.removeEventListener('keydown', cerrarTecla)
  }, [abierto])

  useEffect(() => {
    if (!abierto) return
    const boton = refBoton.current
    return () => boton?.focus()
  }, [abierto])

  const panel = createPortal(
    <AnimatePresence>
      {abierto ? (
        <motion.div
          key="descarga-clientes"
          className="fixed inset-0 z-50 flex items-end justify-center lg:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby={tituloId}
          initial={salto ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={salto ? undefined : { opacity: 0 }}
          transition={transicion}
        >
          <button
            type="button"
            aria-label="Cerrar descarga"
            onClick={cerrar}
            className="absolute inset-0 bg-black/25"
          />
          <motion.div
            ref={refPanel}
            id={panelId}
            role="group"
            aria-label="Descargar clientes"
            initial={salto ? false : { opacity: 0, y: 28 }}
            animate={{ opacity: 1, y: 0 }}
            exit={salto ? undefined : { opacity: 0, y: 28 }}
            transition={transicion}
            className="relative z-10 mx-auto flex max-h-[min(92dvh,40rem)] w-full max-w-md flex-col gap-3 overflow-y-auto rounded-t-3xl bg-white p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-md lg:rounded-3xl lg:p-5"
          >
            <p id={tituloId} className="px-2 pb-1 text-sm text-black/60">
              Quién entra en el archivo
            </p>
            <InterruptorFiltro
              etiqueta="Activo"
              prendido={filtros.activo}
              acento={acento}
              onAlternar={() => alternar('activo')}
            />
            <InterruptorFiltro
              etiqueta="Inactivo"
              prendido={filtros.inactivo}
              acento={acento}
              onAlternar={() => alternar('inactivo')}
            />
            <InterruptorFiltro
              etiqueta="Con canasta"
              prendido={filtros.conCanasta}
              acento={acento}
              onAlternar={() => alternar('conCanasta')}
            />
            <p className="px-2 text-sm text-black/60">Descargar como</p>
            <button
              type="button"
              disabled={descargando}
              onClick={() => elegir('pdf')}
              className={`${botonDescarga} bg-black text-white`}
            >
              PDF
            </button>
            <button
              type="button"
              disabled={descargando}
              onClick={() => elegir('excel')}
              className={`${botonDescarga} bg-black/5`}
            >
              Excel
            </button>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body,
  )

  return (
    <div className="relative shrink-0">
      <button
        ref={refBoton}
        type="button"
        disabled={!puedeDescargar || descargando}
        aria-expanded={abierto}
        aria-controls={panelId}
        aria-haspopup="dialog"
        onClick={() => (abierto ? cerrar() : setAbierto(true))}
        className="toque-activo inline-flex min-h-11 shrink-0 touch-manipulation items-center justify-center gap-1 whitespace-nowrap rounded-full bg-white px-3 py-2 text-center text-sm shadow-sm [-webkit-tap-highlight-color:transparent] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black disabled:opacity-50 lg:min-h-12 lg:px-5 lg:text-base"
      >
        Descargar
        {abierto ? <ChevronUp aria-hidden size={18} /> : <ChevronDown aria-hidden size={18} />}
      </button>
      {panel}
    </div>
  )
}

function InterruptorFiltro({
  etiqueta,
  prendido,
  acento,
  onAlternar,
}: {
  etiqueta: string
  prendido: boolean
  acento: string
  onAlternar: () => void
}) {
  const reducirMovimiento = useReducedMotion()
  return (
    <button
      type="button"
      role="switch"
      aria-checked={prendido}
      onClick={onAlternar}
      className="flex min-h-16 w-full touch-manipulation items-center justify-between rounded-full px-5 text-left text-lg [-webkit-tap-highlight-color:transparent] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
      style={{ backgroundColor: prendido ? acento : '#F5F0E8' }}
    >
      <span>{etiqueta}</span>
      <span
        className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full ${
          prendido ? 'bg-black' : 'bg-black/20'
        }`}
      >
        <motion.span
          aria-hidden
          className="inline-block size-6 rounded-full bg-white"
          initial={false}
          animate={{ x: prendido ? 28 : 4 }}
          transition={reducirMovimiento ? { duration: 0 } : { duration: 0.15 }}
        />
      </span>
    </button>
  )
}

function BotonOrdenEstado({
  orden,
  onAlternar,
  chico = false,
  className = '',
}: {
  orden: OrdenEstadoCliente
  onAlternar: () => void
  chico?: boolean
  className?: string
}) {
  const activosPrimero = orden === 'activos'
  return (
    <button
      type="button"
      onClick={onAlternar}
      aria-label={activosPrimero ? 'Mostrar inactivos primero' : 'Mostrar activos primero'}
      title={activosPrimero ? 'Inactivos primero' : 'Activos primero'}
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-black/10 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black ${
        chico ? 'min-h-11 gap-0.5 px-2.5 text-xs' : 'min-h-11 gap-1 px-3 text-sm'
      } ${className}`}
    >
      Estado
      {activosPrimero ? (
        <ChevronUp aria-hidden size={chico ? 16 : 22} strokeWidth={2} />
      ) : (
        <ChevronDown aria-hidden size={chico ? 16 : 22} strokeWidth={2} />
      )}
    </button>
  )
}

function TablaClientes({
  clientes,
  acento,
  ordenEstado,
  onOrdenEstado,
  menuId,
  cambiandoId,
  enLinea,
  onAbrirDetalle,
  onAlternarMenu,
  onElegirEstado,
  onBloquear,
  onAbonar,
}: {
  clientes: Cliente[]
  acento: string
  ordenEstado: OrdenEstadoCliente
  onOrdenEstado: () => void
  menuId: string | null
  cambiandoId: string | null
  enLinea: boolean
  onAbrirDetalle: (cliente: Cliente) => void
  onAlternarMenu: (id: string) => void
  onElegirEstado: (cliente: Cliente, estado: EstadoCliente) => void
  onBloquear: (cliente: Cliente) => void
  onAbonar: (cliente: Cliente) => void
}) {
  return (
    <div className="overflow-hidden rounded-3xl bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[880px] border-collapse text-left lg:[&_td]:px-5 lg:[&_td]:py-4 lg:[&_th]:px-5 lg:[&_th]:py-4">
          <caption className="sr-only">Clientes</caption>
          <thead>
            <tr className="text-sm" style={{ backgroundColor: acento }}>
              <th scope="col" className="px-4 py-3 font-semibold">
                Código
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                Nombre
              </th>
              <th scope="col" className="px-4 py-3 font-semibold">
                Teléfono
              </th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">
                Saldo a favor
              </th>
              <th scope="col" className="whitespace-nowrap px-4 py-3 text-center font-semibold">
                <div className="flex justify-center">
                  <BotonOrdenEstado orden={ordenEstado} onAlternar={onOrdenEstado} />
                </div>
              </th>
              <th scope="col" className="px-4 py-3 text-right font-semibold">
                <span className="sr-only">Acciones</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {clientes.map((cliente) => (
              <FilasCliente
                key={cliente.id}
                cliente={cliente}
                menuAbierto={menuId === cliente.id}
                guardando={cambiandoId === cliente.id}
                menuBloqueado={cambiandoId !== null}
                enLinea={enLinea}
                onAbrirDetalle={() => onAbrirDetalle(cliente)}
                onAlternarMenu={() => onAlternarMenu(cliente.id)}
                onElegirEstado={(estado) => onElegirEstado(cliente, estado)}
                onBloquear={() => onBloquear(cliente)}
                onAbonar={() => onAbonar(cliente)}
              />
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

function FilasCliente({
  cliente,
  menuAbierto,
  guardando,
  menuBloqueado,
  enLinea,
  onAbrirDetalle,
  onAlternarMenu,
  onElegirEstado,
  onBloquear,
  onAbonar,
}: {
  cliente: Cliente
  menuAbierto: boolean
  guardando: boolean
  menuBloqueado: boolean
  enLinea: boolean
  onAbrirDetalle: () => void
  onAlternarMenu: () => void
  onElegirEstado: (estado: EstadoCliente) => void
  onBloquear: () => void
  onAbonar: () => void
}) {
  const menuPanelId = `estado-${cliente.id}`
  const refEstado = useRef<HTMLButtonElement>(null)

  function abrirSiEsDato(evento: MouseEvent<HTMLTableRowElement>) {
    const destino = evento.target
    if (!(destino instanceof Element)) return
    if (destino.closest('a, button')) return
    onAbrirDetalle()
  }

  return (
    <>
      <tr
        className={`border-b border-black/10 align-top ${menuAbierto ? 'bg-black/[0.03]' : 'hover:bg-black/[0.03]'}`}
        onClick={abrirSiEsDato}
      >
        <td className="px-4 py-3">
          <button
            type="button"
            onClick={onAbrirDetalle}
            className="break-words text-left font-display text-2xl uppercase leading-none tracking-wide focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
          >
            {cliente.codigo}
          </button>
        </td>
        <td className="px-4 py-3">{cliente.nombre ?? 'Sin nombre'}</td>
        <td className="px-4 py-3">
          <a
            href={`tel:${cliente.telefono}`}
            className="underline decoration-black/30 underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black"
          >
            {cliente.telefono}
          </a>
        </td>
        <td className="px-4 py-3 text-right tabular-nums">{formatearDolares(cliente.saldo_favor)}</td>
        <td className="px-4 py-3 text-center">
          <BotonEtiquetaEstado
            botonRef={refEstado}
            codigo={cliente.codigo}
            estado={cliente.estado}
            abierto={menuAbierto}
            guardando={guardando}
            disabled={menuBloqueado}
            panelId={menuPanelId}
            onClick={onAlternarMenu}
          />
        </td>
        <td className="px-4 py-3 text-right">
          <button
            type="button"
            disabled={!enLinea}
            onClick={onAbonar}
            className="inline-flex min-h-10 items-center justify-center whitespace-nowrap rounded-full bg-black/5 px-4 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-black disabled:opacity-50"
          >
            Agregar abono
          </button>
        </td>
      </tr>
      <MenuEstadoFlotante
        abierto={menuAbierto}
        panelId={menuPanelId}
        anclaRef={refEstado}
        onCerrar={onAlternarMenu}
      >
        <OpcionesEstadoCliente
          codigo={cliente.codigo}
          estado={cliente.estado}
          enLinea={enLinea}
          compacto
          onElegirEstado={onElegirEstado}
          onBloquear={onBloquear}
        />
      </MenuEstadoFlotante>
    </>
  )
}
