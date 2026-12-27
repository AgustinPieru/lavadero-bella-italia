import ExcelJS from 'exceljs';
import prisma from '../../lib/prisma';
import { etiquetaMes, rangoDeMes } from '../../lib/periodo';
import { redondear2 } from '../../lib/money';

const PESOS = '"$" #,##0.00;-"$" #,##0.00;"$" "-"';
const FINO = { style: 'thin' as const };
const GRUESO = { style: 'medium' as const };

const ORIGEN_LABEL = { LIBRO_IVA: 'L IVA', CAJA: 'CAJA', CAJA_EST: 'CAJA EST' } as const;
const ORIGEN_ORDEN = { LIBRO_IVA: 0, CAJA: 1, CAJA_EST: 2 } as const;

function letra(n: number): string {
  let s = '';
  for (let x = n; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + ((x - 1) % 26)) + s;
  return s;
}

// "Planilla imputación de egresos" del mes: una fila por proveedor con su
// total y el monto en la columna de la imputación correspondiente. Las
// columnas son el catálogo de imputaciones (más cualquiera inactiva que ese
// mes tenga movimientos). Totales y cruce como fórmulas.
export async function generarEgresosMensualXlsx(mes: string): Promise<Buffer> {
  const { desde, hasta } = rangoDeMes(mes);
  const [egresos, catalogo] = await Promise.all([
    prisma.egreso.findMany({ where: { fecha: { gte: desde, lte: hasta } }, include: { imputacion: true } }),
    prisma.imputacion.findMany({ orderBy: [{ orden: 'asc' }, { id: 'asc' }] }),
  ]);

  egresos.sort(
    (a, b) => ORIGEN_ORDEN[a.origen] - ORIGEN_ORDEN[b.origen] || a.fecha.getTime() - b.fecha.getTime() || a.id - b.id
  );
  const usadas = new Set(egresos.map((e) => e.imputacionId));
  const columnas = catalogo.filter((i) => i.activo || usadas.has(i.id));

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Imputación de egresos');
  const primeraImp = 5; // E
  const ultimaImp = primeraImp + Math.max(columnas.length, 1) - 1;
  ws.getColumn(1).width = 4;
  ws.getColumn(2).width = 40;
  ws.getColumn(3).width = 12;
  ws.getColumn(4).width = 18;
  for (let c = primeraImp; c <= ultimaImp; c++) ws.getColumn(c).width = 19;

  ws.getCell('A1').value = 'LAVADERO BELLA ITALIA';
  ws.getCell('A1').font = { bold: true, underline: true, size: 14 };
  ws.getCell('A2').value = 'Planilla imputacion de egresos';
  ws.getCell('A2').font = { bold: true, underline: true, size: 12 };
  ws.getCell('C2').value = etiquetaMes(mes);
  ws.getCell('C2').alignment = { horizontal: 'center' };

  // Encabezados (filas 8-9)
  ws.mergeCells(8, primeraImp, 8, ultimaImp);
  ws.getCell(8, primeraImp).value = 'IMPUTACIONES';
  ws.getCell(8, primeraImp).alignment = { horizontal: 'center' };
  ws.getCell(8, primeraImp).font = { bold: true };
  ws.getCell(9, 2).value = 'PROVEEDOR';
  ws.getCell(9, 3).value = 'O INF';
  ws.getCell(9, 4).value = 'TOTAL';
  columnas.forEach((imp, i) => (ws.getCell(9, primeraImp + i).value = imp.nombre));
  for (let c = 2; c <= ultimaImp; c++) {
    const cell = ws.getCell(9, c);
    cell.font = { bold: true };
    cell.border = { top: GRUESO, bottom: GRUESO, left: c >= primeraImp ? GRUESO : undefined, right: c >= primeraImp ? GRUESO : undefined };
  }

  const primera = 10;
  egresos.forEach((e, i) => {
    const r = primera + i;
    ws.getCell(r, 2).value = e.descripcion ? `${e.proveedor} (${e.descripcion})` : e.proveedor;
    ws.getCell(r, 3).value = ORIGEN_LABEL[e.origen];
    ws.getCell(r, 4).value = e.monto;
    ws.getCell(r, 4).numFmt = PESOS;
    const col = primeraImp + columnas.findIndex((c) => c.id === e.imputacionId);
    ws.getCell(r, col).value = e.monto;
    ws.getCell(r, col).numFmt = PESOS;
  });

  const ultima = primera + Math.max(egresos.length, 1) - 1;
  const rt = ultima + 1; // total de la columna TOTAL
  const rc = rt + 1; // totales por imputación (y su suma, como cruce)
  const total = redondear2(egresos.reduce((a, e) => a + e.monto, 0));
  const porImp = columnas.map((imp) => redondear2(egresos.filter((e) => e.imputacionId === imp.id).reduce((a, e) => a + e.monto, 0)));

  ws.getCell(rt, 4).value = { formula: `SUM(D${primera}:D${ultima})`, result: total };
  const cruce = `SUM(${letra(primeraImp)}${rc}:${letra(ultimaImp)}${rc})`;
  ws.getCell(rc, 4).value = { formula: cruce, result: total };
  [ws.getCell(rt, 4), ws.getCell(rc, 4)].forEach((c) => {
    c.numFmt = PESOS;
    c.font = { bold: true };
    c.border = { top: GRUESO, bottom: GRUESO, left: GRUESO, right: GRUESO };
  });
  columnas.forEach((_, i) => {
    const col = letra(primeraImp + i);
    const cell = ws.getCell(rc, primeraImp + i);
    cell.value = { formula: `SUM(${col}${primera}:${col}${ultima})`, result: porImp[i] };
    cell.numFmt = PESOS;
    cell.font = { bold: true };
    cell.border = { top: FINO, bottom: { style: 'double' } };
  });

  return Buffer.from(await wb.xlsx.writeBuffer());
}
