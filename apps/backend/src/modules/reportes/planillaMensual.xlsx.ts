import ExcelJS from 'exceljs';
import { PlanillaMensual } from './planillaMensual.service';
import { IVA_TASA } from '../../lib/fiscal';

const PESOS = '"$" #,##0.00;-"$" #,##0.00;"$" "-"';
const BORDE_FINO = { style: 'thin' as const };
const BORDE_GRUESO = { style: 'medium' as const };

function ddmmyy(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${Number(d)}/${Number(m)}/${y.slice(2)}`;
}

// Genera la planilla con el mismo layout que la del contador (columnas A–J,
// encabezados combinados, fila de totales, % de mezcla y venta
// mensual/diaria/por unidad). Los totales, el IVA y los subtotales van como
// FÓRMULAS (con el resultado ya cacheado), para que el contador pueda seguir
// ajustando valores y que todo se recalcule.
export async function generarPlanillaXlsx(p: PlanillaMensual): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Resumen mensual', { views: [{ showGridLines: true }] });

  ws.columns = [
    { width: 9 },
    { width: 11 },
    { width: 14 },
    { width: 11 },
    { width: 18 },
    { width: 16 },
    { width: 17 },
    { width: 16 },
    { width: 18 },
    { width: 18 },
  ];

  ws.getCell('A1').value = 'LAVADERO BELLA ITALIA';
  ws.getCell('A1').font = { bold: true, underline: true, size: 14 };
  ws.getCell('A3').value = 'PLANILLA RESUMEN MENSUAL DE VENTAS';
  ws.getCell('A3').font = { bold: true, underline: true, size: 12 };

  // Encabezados (filas 5-6)
  ws.mergeCells('A5:A6');
  ws.mergeCells('B5:B6');
  ws.mergeCells('C5:D5');
  ws.mergeCells('E5:E6');
  ws.mergeCells('G5:H5');
  ws.mergeCells('I5:I6');
  ws.getCell('A5').value = 'ORDEN';
  ws.getCell('B5').value = 'FECHA';
  ws.getCell('C5').value = 'ORDEN TRABAJO';
  ws.getCell('C6').value = 'NUMERO';
  ws.getCell('D6').value = 'CANTIDAD';
  ws.getCell('E5').value = 'VENTAS EFECTIVO';
  ws.getCell('F5').value = 'MONOTRIBUTO';
  ws.getCell('F6').value = 'VENTAS';
  ws.getCell('G5').value = 'RESP INSCRIPTO';
  ws.getCell('G6').value = 'VENTAS NETAS';
  ws.getCell('H6').value = 'IVA DF';
  ws.getCell('I5').value = 'TOTAL';
  for (let r = 5; r <= 6; r++) {
    for (let c = 1; c <= 9; c++) {
      const cell = ws.getCell(r, c);
      cell.font = { bold: true };
      cell.alignment = { horizontal: 'center', vertical: 'middle' };
      cell.border = { top: BORDE_GRUESO, bottom: r === 6 ? BORDE_GRUESO : undefined, left: BORDE_GRUESO, right: BORDE_GRUESO };
    }
  }

  // Filas de datos
  const primera = 7;
  let semanaDesde = primera;
  p.filas.forEach((f, i) => {
    const r = primera + i;
    ws.getCell(r, 1).value = f.orden;
    ws.getCell(r, 2).value = ddmmyy(f.fecha);
    ws.getCell(r, 3).value =
      f.ordenDesde === null ? '' : f.ordenDesde === f.ordenHasta ? String(f.ordenDesde) : `${f.ordenDesde} a ${f.ordenHasta}`;
    ws.getCell(r, 4).value = f.cantidad;
    ws.getCell(r, 5).value = f.efectivo;
    ws.getCell(r, 6).value = f.monotributo;
    ws.getCell(r, 7).value = f.riNeto;
    ws.getCell(r, 8).value = { formula: `ROUND(G${r}*${IVA_TASA},2)`, result: f.ivaDf };
    ws.getCell(r, 9).value = { formula: `E${r}+F${r}+G${r}+H${r}`, result: f.total };
    if (f.subtotalSemana !== null) {
      ws.getCell(r, 10).value = { formula: `SUM(I${semanaDesde}:I${r})`, result: f.subtotalSemana };
      ws.getCell(r, 10).numFmt = PESOS;
      semanaDesde = r + 1;
    }
    for (let c = 1; c <= 4; c++) ws.getCell(r, c).alignment = { horizontal: c === 1 ? 'center' : 'right' };
    for (let c = 5; c <= 9; c++) ws.getCell(r, c).numFmt = PESOS;
  });

  const ultima = primera + p.filas.length - 1;
  const rt = ultima + 1; // fila de totales
  const sumar = (col: string) => (p.filas.length ? `SUM(${col}${primera}:${col}${ultima})` : '0');

  ws.getCell(rt, 4).value = { formula: sumar('D'), result: p.totales.cantidad };
  ws.getCell(rt, 5).value = { formula: sumar('E'), result: p.totales.efectivo };
  ws.getCell(rt, 6).value = { formula: sumar('F'), result: p.totales.monotributo };
  ws.getCell(rt, 7).value = { formula: sumar('G'), result: p.totales.riNeto };
  ws.getCell(rt, 8).value = { formula: sumar('H'), result: p.totales.ivaDf };
  ws.getCell(rt, 9).value = { formula: sumar('I'), result: p.totales.total };
  for (let c = 4; c <= 9; c++) {
    const cell = ws.getCell(rt, c);
    cell.font = { bold: true };
    cell.border = { top: BORDE_FINO, bottom: { style: 'double' } };
    if (c >= 5) cell.numFmt = PESOS;
  }
  ws.getCell(rt, 4).alignment = { horizontal: 'center' };
  ws.getCell(rt, 4).border = { top: BORDE_GRUESO, bottom: BORDE_GRUESO, left: BORDE_GRUESO, right: BORDE_GRUESO };

  // % de mezcla sobre la venta mensual (sin IVA)
  const rm = rt + 3; // venta mensual
  ws.getCell(rt + 1, 5).value = { formula: `IF($E$${rm}=0,0,E${rt}/$E$${rm})`, result: p.porcentajes.efectivo / 100 };
  ws.getCell(rt + 1, 6).value = { formula: `IF($E$${rm}=0,0,F${rt}/$E$${rm})`, result: p.porcentajes.monotributo / 100 };
  ws.getCell(rt + 1, 7).value = { formula: `IF($E$${rm}=0,0,G${rt}/$E$${rm})`, result: p.porcentajes.riNeto / 100 };
  for (let c = 5; c <= 7; c++) {
    ws.getCell(rt + 1, c).numFmt = '0%';
    ws.getCell(rt + 1, c).alignment = { horizontal: 'center' };
  }

  const resumen: [number, string, { formula: string; result: number }][] = [
    [rm, 'venta mensual', { formula: `E${rt}+F${rt}+G${rt}`, result: p.ventaMensual }],
    [rm + 2, 'venta diaria', { formula: `IF(COUNT(A${primera}:A${ultima})=0,0,E${rm}/COUNT(A${primera}:A${ultima}))`, result: p.ventaDiaria }],
    [rm + 4, 'venta x unidad', { formula: `IF(D${rt}=0,0,E${rm}/D${rt})`, result: p.ventaPorUnidad }],
  ];
  resumen.forEach(([r, label, value]) => {
    ws.getCell(r, 4).value = label;
    ws.getCell(r, 5).value = value;
    ws.getCell(r, 5).numFmt = PESOS;
    ws.getCell(r, 5).font = { bold: true };
    ws.getCell(r, 5).border = { bottom: { style: 'double' } };
  });

  const out = await wb.xlsx.writeBuffer();
  return Buffer.from(out);
}
