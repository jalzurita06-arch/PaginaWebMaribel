import { describe, expect, it } from 'vitest'
import { redondear2 } from './dinero.ts'
import { totalCanasta } from './reglas.ts'
import {
  armarReporteClientes,
  clienteEntraEnReporte,
  hayFiltroPrendido,
  nombreArchivoReporteClientes,
  textoFiltrosReporte,
  totalesReporteClientes,
  type ClienteParaReporte,
  type FiltrosReporteClientes,
} from './reporteClientes.ts'

const ana: ClienteParaReporte = {
  codigo: 'ANA',
  nombre: 'Ana Pérez',
  estado: 'activo',
  saldoFavor: 10,
  prendas: 0,
  total: 0,
}

const bel: ClienteParaReporte = {
  codigo: 'BEL',
  nombre: null,
  estado: 'inactivo',
  saldoFavor: 4,
  prendas: 3,
  total: totalCanasta([
    { precio: 5, cantidad: 2 },
    { precio: 3.5, cantidad: 1 },
  ]),
}

const car: ClienteParaReporte = {
  codigo: 'CAR',
  nombre: '  ',
  estado: 'activo',
  saldoFavor: 2.105,
  prendas: 2,
  total: totalCanasta([{ precio: 6, cantidad: 2 }]),
}

const dan: ClienteParaReporte = {
  codigo: 'DAN',
  nombre: 'Daniela',
  estado: 'inactivo',
  saldoFavor: 0,
  prendas: 0,
  total: 0,
}

const todos = [ana, bel, car, dan]

function filtros(parcial: Partial<FiltrosReporteClientes>): FiltrosReporteClientes {
  return { activo: false, inactivo: false, conCanasta: false, ...parcial }
}

describe('clienteEntraEnReporte', () => {
  it('solo Activo entra todos los activos, con o sin canasta', () => {
    const f = filtros({ activo: true })
    expect(todos.filter((cliente) => clienteEntraEnReporte(cliente, f)).map((c) => c.codigo)).toEqual([
      'ANA',
      'CAR',
    ])
  })

  it('Activo + Con canasta entra activos y los inactivos que ya tienen canasta', () => {
    const f = filtros({ activo: true, conCanasta: true })
    expect(todos.filter((cliente) => clienteEntraEnReporte(cliente, f)).map((c) => c.codigo)).toEqual([
      'ANA',
      'BEL',
      'CAR',
    ])
  })

  it('los tres interruptores entran todos', () => {
    const f = filtros({ activo: true, inactivo: true, conCanasta: true })
    expect(todos.filter((cliente) => clienteEntraEnReporte(cliente, f)).map((c) => c.codigo)).toEqual([
      'ANA',
      'BEL',
      'CAR',
      'DAN',
    ])
  })

  it('solo Con canasta entra quienes tienen prendas', () => {
    const f = filtros({ conCanasta: true })
    expect(todos.filter((cliente) => clienteEntraEnReporte(cliente, f)).map((c) => c.codigo)).toEqual([
      'BEL',
      'CAR',
    ])
  })

  it('solo Inactivo entra inactivos con o sin canasta', () => {
    const f = filtros({ inactivo: true })
    expect(todos.filter((cliente) => clienteEntraEnReporte(cliente, f)).map((c) => c.codigo)).toEqual([
      'BEL',
      'DAN',
    ])
  })
})

describe('armarReporteClientes', () => {
  it('sin interruptores prendidos no arma filas', () => {
    expect(hayFiltroPrendido(filtros({}))).toBe(false)
    expect(armarReporteClientes(todos, filtros({}))).toEqual([])
  })

  it('pone Sin nombre si no hay nombre y Canasta es el total, no la cantidad', () => {
    expect(bel.total).toBe(13.5)
    expect(armarReporteClientes([bel], filtros({ conCanasta: true }))).toEqual([
      {
        nombre: 'Sin nombre',
        codigo: 'BEL',
        activo: 'Inactivo',
        abono: 4,
        canasta: 13.5,
      },
    ])
  })

  it('trata el nombre en blanco como Sin nombre', () => {
    expect(armarReporteClientes([car], filtros({ activo: true }))[0]?.nombre).toBe('Sin nombre')
  })

  it('no deja un archivo vacío si los filtros no coinciden', () => {
    expect(armarReporteClientes([ana, dan], filtros({ conCanasta: true }))).toEqual([])
  })
})

describe('totalesReporteClientes', () => {
  it('suma Abono y Canasta de las filas que entran', () => {
    const filas = armarReporteClientes(todos, filtros({ activo: true, conCanasta: true }))
    expect(filas.map((fila) => fila.codigo)).toEqual(['ANA', 'BEL', 'CAR'])
    expect(totalesReporteClientes(filas)).toEqual({
      abono: redondear2(10 + 4 + 2.105),
      canasta: redondear2(0 + 13.5 + 12),
    })
  })

  it('redondea los montos a dos decimales', () => {
    expect(
      totalesReporteClientes([
        { nombre: 'A', codigo: 'A', activo: 'Activo', abono: 1.005, canasta: 10.105 },
        { nombre: 'B', codigo: 'B', activo: 'Inactivo', abono: 1.005, canasta: 10.105 },
      ]),
    ).toEqual({ abono: 2.02, canasta: 20.22 })
  })
})

describe('textoFiltrosReporte', () => {
  it('lista solo los interruptores prendidos', () => {
    expect(textoFiltrosReporte(filtros({ activo: true, conCanasta: true }))).toBe(
      'Activo, Con canasta',
    )
    expect(textoFiltrosReporte(filtros({ inactivo: true }))).toBe('Inactivo')
  })
})

describe('nombreArchivoReporteClientes', () => {
  it('usa la fecha de Ecuador en el nombre', () => {
    expect(nombreArchivoReporteClientes('pdf', new Date('2026-12-04T16:00:00.000Z'))).toBe(
      'clientes-2026-12-04.pdf',
    )
    expect(nombreArchivoReporteClientes('xlsx', new Date('2026-12-04T16:00:00.000Z'))).toBe(
      'clientes-2026-12-04.xlsx',
    )
  })
})
