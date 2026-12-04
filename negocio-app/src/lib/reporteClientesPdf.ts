import { formatearDolares } from './dinero.ts'
import {
  COLUMNAS_REPORTE_CLIENTES,
  nombreArchivoReporteClientes,
  totalesReporteClientes,
  type FilaReporteCliente,
  type TotalesReporteClientes,
} from './reporteClientes.ts'

const MARGEN = 14
const ALTO_FILA = 7
const ALTO_NOMBRE = 4.2
const COL_CODIGO = 22
const COL_ACTIVO = 22
const COL_CIFRA = 24
const OPACIDAD_LINEA = 0.28

type Documento = import('jspdf').jsPDF
type ClaseEstado = typeof import('jspdf').GState

export async function descargarReporteClientesPdf(filas: FilaReporteCliente[], filtros: string) {
  const { jsPDF, GState } = await import('jspdf')
  const doc = new jsPDF({ unit: 'mm', format: 'letter' })
  const ancho = doc.internal.pageSize.getWidth()
  const alto = doc.internal.pageSize.getHeight()
  const limite = alto - MARGEN
  const anchoUtil = ancho - MARGEN * 2
  const colNombre = anchoUtil - COL_CODIGO - COL_ACTIVO - COL_CIFRA * 2
  const xCifras = [
    MARGEN + colNombre,
    MARGEN + colNombre + COL_CODIGO,
    MARGEN + colNombre + COL_CODIGO + COL_ACTIVO,
    MARGEN + colNombre + COL_CODIGO + COL_ACTIVO + COL_CIFRA,
  ]
  let y = MARGEN
  const totales = totalesReporteClientes(filas)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(14)
  doc.setTextColor(0, 0, 0)
  doc.text('Clientes', MARGEN, y)
  const yResumen = dibujarResumenTotales(doc, totales, ancho - MARGEN, y)
  y += 6
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(120, 120, 120)
  doc.text(filtros, MARGEN, y)
  y = Math.max(y + 8, yResumen + 5)
  y = dibujarEncabezado(doc, y, xCifras, colNombre, GState)

  for (const fila of filas) {
    const lineasNombre = lineasDeNombre(doc, fila.nombre, colNombre)
    const extraNombre = Math.max(0, lineasNombre.length - 1) * ALTO_NOMBRE
    const altoFila = ALTO_FILA + extraNombre
    if (y > MARGEN + 10 && y + altoFila > limite) {
      doc.addPage()
      y = MARGEN
      y = dibujarEncabezado(doc, y, xCifras, colNombre, GState)
    }
    dibujarFila(doc, fila, y, xCifras, lineasNombre)
    dibujarLineaFila(doc, y + 3.2 + extraNombre, anchoUtil, GState)
    y += altoFila
  }

  if (y > MARGEN + 10 && y + ALTO_FILA > limite) {
    doc.addPage()
    y = MARGEN
    y = dibujarEncabezado(doc, y, xCifras, colNombre, GState)
  }
  dibujarFilaTotales(doc, totales, y, xCifras, anchoUtil, GState)

  doc.save(nombreArchivoReporteClientes('pdf'))
}

function dibujarEncabezado(
  doc: Documento,
  y: number,
  xCifras: number[],
  colNombre: number,
  Estado: ClaseEstado,
): number {
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.setTextColor(80, 80, 80)
  doc.text(COLUMNAS_REPORTE_CLIENTES[0], MARGEN, y)
  doc.text(COLUMNAS_REPORTE_CLIENTES[1], xCifras[0]!, y)
  doc.text(COLUMNAS_REPORTE_CLIENTES[2], xCifras[1]!, y)
  doc.text(COLUMNAS_REPORTE_CLIENTES[3], xCifras[2]! + COL_CIFRA, y, { align: 'right' })
  doc.text(COLUMNAS_REPORTE_CLIENTES[4], xCifras[3]! + COL_CIFRA, y, { align: 'right' })
  y += 2.2
  dibujarLineaFila(doc, y, colNombre + COL_CODIGO + COL_ACTIVO + COL_CIFRA * 2, Estado)
  doc.setTextColor(0, 0, 0)
  return y + 4.2
}

function dibujarResumenTotales(
  doc: Documento,
  totales: TotalesReporteClientes,
  xDerecha: number,
  y: number,
): number {
  const lineas: [string, string][] = [
    ['Abono', formatearDolares(totales.abono)],
    ['Canasta', formatearDolares(totales.canasta)],
  ]
  const alto = 4
  lineas.forEach(([etiqueta, valor], indice) => {
    const yy = y + indice * alto
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.setTextColor(0, 0, 0)
    doc.text(valor, xDerecha, yy, { align: 'right' })
    const anchoValor = doc.getTextWidth(valor)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(120, 120, 120)
    doc.text(`${etiqueta}  `, xDerecha - anchoValor, yy, { align: 'right' })
  })
  return y + (lineas.length - 1) * alto
}

function dibujarFilaTotales(
  doc: Documento,
  totales: TotalesReporteClientes,
  y: number,
  xCifras: number[],
  anchoUtil: number,
  Estado: ClaseEstado,
) {
  dibujarLineaFila(doc, y - 3.2, anchoUtil, Estado)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.setTextColor(0, 0, 0)
  doc.text('Totales', MARGEN, y)
  doc.setFontSize(10)
  doc.text(formatearDolares(totales.abono), xCifras[2]! + COL_CIFRA, y, { align: 'right' })
  doc.text(formatearDolares(totales.canasta), xCifras[3]! + COL_CIFRA, y, { align: 'right' })
}

function dibujarFila(
  doc: Documento,
  fila: FilaReporteCliente,
  y: number,
  xCifras: number[],
  lineasNombre: string[],
) {
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  if (lineasNombre.length > 0) doc.text(lineasNombre, MARGEN, y)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.text(fila.codigo.toUpperCase(), xCifras[0]!, y)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.text(fila.activo, xCifras[1]!, y)
  doc.setFont('helvetica', 'bold')
  doc.text(formatearDolares(fila.abono), xCifras[2]! + COL_CIFRA, y, { align: 'right' })
  doc.text(formatearDolares(fila.canasta), xCifras[3]! + COL_CIFRA, y, { align: 'right' })
}

function dibujarLineaFila(doc: Documento, y: number, anchoUtil: number, Estado: ClaseEstado) {
  doc.saveGraphicsState()
  doc.setGState(new Estado({ opacity: OPACIDAD_LINEA, 'stroke-opacity': OPACIDAD_LINEA }))
  doc.setDrawColor(90, 90, 90)
  doc.setLineWidth(0.2)
  doc.line(MARGEN, y, MARGEN + anchoUtil, y)
  doc.restoreGraphicsState()
}

function lineasDeNombre(doc: Documento, nombre: string, colNombre: number): string[] {
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9)
  return doc.splitTextToSize(nombre, colNombre - 2)
}
