import ExcelJS from 'exceljs';
import { getManoDeObra } from '../manoDeObra/manoDeObra.service';
import { etiquetaMes } from '../../lib/periodo';

const PESOS = '"$" #,##0.00;-"$" #,##0.00;"$" "-"';

// "Resumen mensual mano de obra": una fila por mes del rango, con la
// dotación, sueldo neto, cargas sociales, adicionales y el total (fórmula).
export async function generarManoDeObraXlsx(desde: string, hasta: string): Promise<Buffer> {
  const filas = await getManoDeObra(desde, hasta);
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Mano de obra');
  [14, 20, 18, 18, 18, 18].forEach((width, i) => (ws.getColumn(i + 1).width = width));

  ws.getCell('A1').value = 'RESUMEN MENSUAL MANO DE OBRA';
  ws.getCell('A1').font = { bold: true, underline: true, size: 12 };

  const headers = ['MES', 'CATEGORIA', 'SUELDO NETO', 'L SOCIALES', 'ADICIONALES', 'TOTAL'];
  headers.forEach((h, i) => {
    const cell = ws.getCell(5, i + 1);
    cell.value = h;
    cell.font = { bold: true };
    cell.alignment = { horizontal: 'center' };
  });

  filas.forEach((f, i) => {
    const r = 7 + i;
    ws.getCell(r, 1).value = etiquetaMes(f.periodo);
    ws.getCell(r, 1).alignment = { horizontal: 'center' };
    ws.getCell(r, 2).value = f.dotacion;
    ws.getCell(r, 3).value = f.sueldoNeto;
    ws.getCell(r, 4).value = f.cargasSociales;
    ws.getCell(r, 5).value = f.adicionales;
    ws.getCell(r, 6).value = { formula: `C${r}+D${r}+E${r}`, result: f.total };
    for (let c = 3; c <= 6; c++) ws.getCell(r, c).numFmt = PESOS;
  });

  return Buffer.from(await wb.xlsx.writeBuffer());
}
