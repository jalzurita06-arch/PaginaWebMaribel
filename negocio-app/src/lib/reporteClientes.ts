import { redondear2 } from './dinero.ts'
import { fechaDiaLocal } from './reglas.ts'

export type FiltrosReporteClientes = {
  activo: boolean
  inactivo: boolean
  conCanasta: boolean
}

export type ClienteParaReporte = {
  codigo: string
  nombre: string | null
  estado: 'activo' | 'inactivo'
  saldoFavor: number
  prendas: number
  total: number
}

export type FilaReporteCliente = {
  nombre: string
  codigo: string
  activo: 'Activo' | 'Inactivo'
  abono: number
  canasta: number
}

export type TotalesReporteClientes = {
  abono: number
  canasta: number
}

export const COLUMNAS_REPORTE_CLIENTES = [
  'Nombre',
  'Código',
  'Activo',
  'Abono',
  'Canasta',
] as const

export const FILTROS_CLIENTES_INICIAL: FiltrosReporteClientes = {
  activo: true,
  inactivo: false,
  conCanasta: false,
}

const ETIQUETAS_FILTRO: { clave: keyof FiltrosReporteClientes; texto: string }[] = [
  { clave: 'activo', texto: 'Activo' },
  { clave: 'inactivo', texto: 'Inactivo' },
  { clave: 'conCanasta', texto: 'Con canasta' },
]

export function hayFiltroPrendido(filtros: FiltrosReporteClientes): boolean {
  return filtros.activo || filtros.inactivo || filtros.conCanasta
}

/** Unión: entra si cumple al menos un interruptor prendido. */
export function clienteEntraEnReporte(
  cliente: Pick<ClienteParaReporte, 'estado' | 'prendas'>,
  filtros: FiltrosReporteClientes,
): boolean {
  if (filtros.activo && cliente.estado === 'activo') return true
  if (filtros.inactivo && cliente.estado === 'inactivo') return true
  if (filtros.conCanasta && cliente.prendas > 0) return true
  return false
}

export function textoFiltrosReporte(filtros: FiltrosReporteClientes): string {
  return ETIQUETAS_FILTRO.filter((filtro) => filtros[filtro.clave])
    .map((filtro) => filtro.texto)
    .join(', ')
}

export function nombreArchivoReporteClientes(
  extension: 'pdf' | 'xlsx',
  ahora = new Date(),
): string {
  const dia = fechaDiaLocal(ahora.toISOString())
  return `clientes-${dia}.${extension}`
}

export function armarReporteClientes(
  clientes: ClienteParaReporte[],
  filtros: FiltrosReporteClientes,
): FilaReporteCliente[] {
  if (!hayFiltroPrendido(filtros)) return []
  return clientes.filter((cliente) => clienteEntraEnReporte(cliente, filtros)).map((cliente) => ({
    nombre: cliente.nombre?.trim() ? cliente.nombre : 'Sin nombre',
    codigo: cliente.codigo,
    activo: cliente.estado === 'activo' ? 'Activo' : 'Inactivo',
    abono: redondear2(cliente.saldoFavor),
    canasta: redondear2(cliente.total),
  }))
}

export function totalesReporteClientes(filas: FilaReporteCliente[]): TotalesReporteClientes {
  return {
    abono: redondear2(filas.reduce((suma, fila) => suma + redondear2(fila.abono), 0)),
    canasta: redondear2(filas.reduce((suma, fila) => suma + redondear2(fila.canasta), 0)),
  }
}
