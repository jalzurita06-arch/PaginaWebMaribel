import { describe, expect, it } from 'vitest'
import { armarHojaExcelClientes } from './reporteClientesExcel.ts'
import type { FilaReporteCliente } from './reporteClientes.ts'

const ana: FilaReporteCliente = {
  nombre: 'Ana Pérez',
  codigo: 'ANA',
  activo: 'Activo',
  abono: 10,
  canasta: 0,
}

const bel: FilaReporteCliente = {
  nombre: 'Sin nombre',
  codigo: 'BEL',
  activo: 'Inactivo',
  abono: 4,
  canasta: 13.5,
}

describe('armarHojaExcelClientes', () => {
  it('pone título, filtros y montos como número', () => {
    expect(armarHojaExcelClientes([ana, bel], 'Activo, Con canasta')).toEqual({
      titulo: 'Clientes',
      filtros: 'Activo, Con canasta',
      encabezados: ['Nombre', 'Código', 'Activo', 'Abono', 'Canasta'],
      filas: [
        ['Ana Pérez', 'ANA', 'Activo', 10, 0],
        ['Sin nombre', 'BEL', 'Inactivo', 4, 13.5],
      ],
      totales: { abono: 14, canasta: 13.5 },
      filaTotales: ['Totales', '', '', 14, 13.5],
    })
  })
})
