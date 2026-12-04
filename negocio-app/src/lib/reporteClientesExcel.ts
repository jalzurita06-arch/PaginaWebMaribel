import type ExcelJS from 'exceljs'
import { formatearDolares, redondear2 } from './dinero.ts'
import {
  COLUMNAS_REPORTE_CLIENTES,
  nombreArchivoReporteClientes,
  totalesReporteClientes,
  type FilaReporteCliente,
  type TotalesReporteClientes,
} from './reporteClientes.ts'

export type HojaReporteClientes = {
  titulo: string
  filtros: string
  encabezados: string[]
  filas: (string | number)[][]
  totales: TotalesReporteClientes
  filaTotales: (string | number)[]
}

export function armarHojaExcelClientes(
  filas: FilaReporteCliente[],
  filtros: string,
): HojaReporteClientes {
  const totales = totalesReporteClientes(filas)
  return {
    titulo: 'Clientes',
    filtros,
    encabezados: [...COLUMNAS_REPORTE_CLIENTES],
    filas: filas.map((fila) => [
      fila.nombre,
      fila.codigo,
      fila.activo,
      redondear2(fila.abono),
      redondear2(fila.canasta),
    ]),
    totales,
    filaTotales: ['Totales', '', '', totales.abono, totales.canasta],
  }
}

export async function descargarReporteClientesExcel(filas: FilaReporteCliente[], filtros: string) {
  const libro = await armarLibroExcelClientes(filas, filtros)
  const buffer = await libro.xlsx.writeBuffer()
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  const url = URL.createObjectURL(blob)
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = nombreArchivoReporteClientes('xlsx')
  document.body.appendChild(enlace)
  enlace.click()
  enlace.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
}

export async function armarLibroExcelClientes(
  filas: FilaReporteCliente[],
  filtros: string,
): Promise<ExcelJS.Workbook> {
  const ExcelJS = (await import('exceljs')).default
  const libro = new ExcelJS.Workbook()
  const hoja = libro.addWorksheet('Clientes')
  const datos = armarHojaExcelClientes(filas, filtros)

  hoja.getCell('A1').value = datos.titulo
  hoja.getCell('A1').font = { bold: true, size: 14 }
  hoja.getCell('A2').value = datos.filtros
  hoja.getCell('A2').font = { italic: true, size: 11, color: { argb: 'FF787878' } }
  ponerTotalesCabecera(hoja, datos.totales)

  hoja.addTable({
    name: 'TablaClientes',
    ref: 'A3',
    headerRow: true,
    totalsRow: false,
    style: {
      theme: 'TableStyleMedium2',
      showRowStripes: false,
    },
    columns: datos.encabezados.map((nombre) => ({ name: nombre, filterButton: true })),
    rows: datos.filas,
  })

  hoja.getColumn(1).width = 32
  hoja.getColumn(2).width = 12
  hoja.getColumn(3).width = 14
  hoja.getColumn(4).width = 14
  hoja.getColumn(5).width = 14

  filas.forEach((_, indice) => {
    const row = hoja.getRow(indice + 4)
    row.getCell(4).numFmt = '"$"#,##0.00'
    row.getCell(5).numFmt = '"$"#,##0.00'
  })

  const filaTotales = hoja.getRow(filas.length + 4)
  datos.filaTotales.forEach((valor, indice) => {
    filaTotales.getCell(indice + 1).value = valor
  })
  filaTotales.font = { bold: true }
  filaTotales.getCell(1).border = { top: { style: 'thin', color: { argb: 'FF909090' } } }
  for (let col = 4; col <= 5; col++) {
    const celda = filaTotales.getCell(col)
    celda.numFmt = '"$"#,##0.00'
    celda.border = { top: { style: 'thin', color: { argb: 'FF909090' } } }
  }

  hoja.views = [{ state: 'frozen', ySplit: 3 }]
  return libro
}

function ponerTotalesCabecera(hoja: ExcelJS.Worksheet, totales: TotalesReporteClientes) {
  const celdas: [string, string, string][] = [
    ['D2', 'Abono', formatearDolares(totales.abono)],
    ['E2', 'Canasta', formatearDolares(totales.canasta)],
  ]
  for (const [celda, etiqueta, valor] of celdas) {
    hoja.getCell(celda).value = {
      richText: [
        { font: { italic: true, size: 9, color: { argb: 'FF787878' } }, text: `${etiqueta} ` },
        { font: { bold: true, size: 9, color: { argb: 'FF000000' } }, text: valor },
      ],
    }
  }
}
