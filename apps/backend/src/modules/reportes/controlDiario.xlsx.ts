import ExcelJS from 'exceljs';
import prisma from '../../lib/prisma';
import { parseFecha } from '../../lib/periodo';
import { calcularCanal, ivaDeNeto, totalDeNeto } from '../../lib/fiscal';
import { OperarioJornada, separarOperarios } from '../../lib/operarios';
import { redondear2 } from '../../lib/money';

const PESOS = '"$" #,##0.00;-"$" #,##0.00;"$" "-"';
const FUENTE = 'Times New Roman';
const FINO = { style: 'thin' as const };
const MEDIO = { style: 'medium' as const };
const PUNTEADO = { style: 'dotted' as const };
const FILAS_MINIMAS = 18; // la planilla en papel trae filas de sobra para completar a mano

interface FilaControl {
  turno: number;
  hora: string;
  unidad: string;
  patente: string;
  propietario: string;
  lavado: string;
  orden: number | null;
  ef: number;
  transf: number;
  cc: number;
  sinFactura: number;
  monotributo: number;
  riNeto: number;
  riIva: number;
}

function ddmmyyyy(d: Date): string {
  return d.toLocaleDateString('es-AR', { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' });
}

// Datos de la planilla de un día: los lavados completados, uno por fila, con
// lo cobrado por forma de pago (EF / TRANSF / C/C) y cómo se factura
// ($ sin factura / monotributo / responsable inscripto con su IVA) — la misma
// regla fiscal que el cierre diario (ver lib/fiscal.ts).
export async function getControlDiario(fecha: string) {
  const fechaDate = parseFecha(fecha);
  const [turnos, horario, jornadaOps] = await Promise.all([
    prisma.turno.findMany({
      where: { fecha: fechaDate, estado: 'COMPLETADO' },
      include: { vehiculo: { include: { cliente: true } }, servicio: true },
      orderBy: [{ hora: 'asc' }, { id: 'asc' }],
    }),
    prisma.horarioDia.findUnique({ where: { diaSemana: fechaDate.getUTCDay() } }),
    prisma.jornadaOperario.findMany({ where: { fecha: fechaDate }, orderBy: [{ horaIngreso: 'asc' }, { id: 'asc' }] }),
  ]);

  const filas: FilaControl[] = turnos.map((t, i) => {
    const canal = calcularCanal({ esEmpresa: t.vehiculo.cliente.esEmpresa, formaPago: t.formaPago, facturar: t.facturar, canalManual: t.canalManual });
    const neto = t.precioNeto;
    const cobrado = totalDeNeto(canal, neto);
    return {
      turno: i + 1,
      hora: t.hora,
      unidad: `${t.vehiculo.tipo === 'CAMION' ? 'Camión' : 'Auto'} · ${t.vehiculo.subtipo}`,
      patente: t.vehiculo.patente ?? '',
      propietario: t.vehiculo.cliente.denominacion,
      lavado: t.servicio.nombre,
      orden: t.numeroOrden,
      ef: t.formaPago === 'EFECTIVO' || t.formaPago === 'CONTADO' ? cobrado : 0,
      transf: t.formaPago === 'TRANSFERENCIA' ? cobrado : 0,
      cc: t.formaPago === 'CUENTA_CORRIENTE' ? cobrado : 0,
      sinFactura: canal === 'EFECTIVO' ? neto : 0,
      monotributo: canal === 'MONOTRIBUTO' ? neto : 0,
      riNeto: canal === 'RESP_INSCRIPTO' ? neto : 0,
      riIva: ivaDeNeto(canal, neto),
    };
  });

  // Operarios del día con su horario (cargados en "Horarios del día"). Si no hay,
  // se precargan con el "responsable del servicio" de cada turno, sin horario.
  const deTurnos = [...new Set(turnos.flatMap((t) => separarOperarios(t.responsable)))];
  const operarios: OperarioJornada[] =
    jornadaOps.length > 0
      ? jornadaOps.map((o) => ({ nombre: o.nombre, horaIngreso: o.horaIngreso, horaSalida: o.horaSalida }))
      : deTurnos.map((nombre) => ({ nombre, horaIngreso: null, horaSalida: null }));
  return {
    fecha: fechaDate,
    horario: horario?.abierto ? `${horario.desde} a ${horario.hasta}` : '',
    operarios,
    filas,
  };
}

export async function generarControlDiarioXlsx(fecha: string): Promise<Buffer> {
  const { fecha: fechaDate, horario, operarios, filas } = await getControlDiario(fecha);

  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Control diario', {
    pageSetup: { orientation: 'landscape', paperSize: 9, fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.4, header: 0.2, footer: 0.2 } },
  });
  // A TURNO · B HORARIO · C TIPO DE UNIDAD · D PATENTE · E PROPIETARIO · F TIPO LAVADO ·
  // G ORDEN DE TRABAJO · H (separador) · I EF · J TRANSF · K C/C · L (separador) ·
  // M $ · N MONOT · O-P R. INSCRIPTO (neto | IVA)
  [10, 14, 26, 14, 30, 22, 18, 3, 14, 14, 14, 3, 14, 14, 14, 14].forEach((w, i) => (ws.getColumn(i + 1).width = w));

  const fuente = (size = 10, bold = false, underline = false) => ({ name: FUENTE, size, bold, underline });
  const texto = (addr: string, value: string, opts: { size?: number; bold?: boolean; underline?: boolean; align?: 'left' | 'center' | 'right' } = {}) => {
    const c = ws.getCell(addr);
    c.value = value;
    c.font = fuente(opts.size ?? 10, opts.bold ?? false, opts.underline ?? false);
    c.alignment = { horizontal: opts.align ?? 'left', vertical: 'middle' };
  };
  const punteado = (addr: string) => {
    ws.getCell(addr).border = { bottom: PUNTEADO };
  };

  // Encabezado
  texto('A1', 'LAVADERO BELLA ITALIA', { size: 16, bold: true, underline: true });
  texto('A3', 'PLANILLA DE CONTROL - TRABAJOS  DIARIOS', { size: 11, bold: true, underline: true });
  texto('A5', 'FECHA', { bold: true, underline: true });
  texto('B5', ddmmyyyy(fechaDate), { size: 11 });
  punteado('B5');
  texto('C5', 'TURNO/HORARIO', { bold: true, underline: true });
  ws.mergeCells('D5:F5');
  texto('D5', horario, { size: 11 });
  for (const a of ['D5', 'E5', 'F5']) punteado(a);

  // Ingreso / salida: una fila por operario (cada uno puede tener un horario distinto).
  // Responsable y operario son lo mismo. Sin horario cargado, la hora queda en blanco para completar a mano.
  ws.mergeCells('C7:D7');
  ws.mergeCells('E7:F7');
  texto('C7', 'INGRESO', { bold: true, underline: true, align: 'center' });
  texto('E7', 'SALIDA', { bold: true, underline: true, align: 'center' });
  ws.mergeCells('A8:B8');
  texto('A8', 'RESPONSABLE / OPERARIO', { bold: true, underline: true, align: 'center' });
  (['C8', 'D8', 'E8', 'F8'] as const).forEach((a, i) => texto(a, i % 2 === 0 ? 'FIRMA' : 'HORA', { align: 'center' }));
  for (const a of ['C7', 'D7', 'E7', 'F7', 'C8', 'D8', 'E8', 'F8']) {
    ws.getCell(a).border = { top: a.endsWith('7') ? MEDIO : FINO, bottom: FINO, left: a === 'C7' || a === 'C8' || a === 'E7' || a === 'E8' ? MEDIO : FINO, right: a === 'D7' || a === 'D8' || a === 'F7' || a === 'F8' ? MEDIO : FINO };
  }
  const filasOperarios = Math.max(8, operarios.length);
  for (let i = 0; i < filasOperarios; i++) {
    const r = 9 + i;
    const ultimaFila = i === filasOperarios - 1;
    const o = operarios[i];
    ws.mergeCells(`A${r}:B${r}`);
    texto(`A${r}`, o?.nombre ?? '', { size: 10 });
    texto(`D${r}`, o?.horaIngreso ?? '', { size: 10, align: 'center' });
    texto(`F${r}`, o?.horaSalida ?? '', { size: 10, align: 'center' });
    for (const col of ['A', 'B', 'C', 'D', 'E', 'F']) {
      ws.getCell(`${col}${r}`).border = {
        top: FINO,
        bottom: ultimaFila ? MEDIO : FINO,
        left: col === 'A' || col === 'C' || col === 'E' ? MEDIO : FINO,
        right: col === 'B' || col === 'D' || col === 'F' ? MEDIO : FINO,
      };
    }
  }

  // Tabla principal
  const filaForma = Math.max(20, 9 + filasOperarios + 2); // FORMA PAGO / FACTURACION
  const filaHead = filaForma + 1;
  ws.mergeCells(`I${filaForma}:K${filaForma}`);
  ws.mergeCells(`M${filaForma}:P${filaForma}`);
  texto(`I${filaForma}`, 'FORMA PAGO', { bold: true, align: 'center' });
  texto(`M${filaForma}`, 'FACTURACION', { bold: true, align: 'center' });
  for (const a of [`I${filaForma}`, `J${filaForma}`, `K${filaForma}`, `M${filaForma}`, `N${filaForma}`, `O${filaForma}`, `P${filaForma}`]) {
    ws.getCell(a).border = { top: MEDIO, left: a.startsWith('I') || a.startsWith('M') ? MEDIO : undefined, right: a.startsWith('K') || a.startsWith('P') ? MEDIO : undefined };
  }

  ws.mergeCells(`O${filaHead}:P${filaHead}`);
  const cabeceras: [string, string][] = [['A', 'TURNO'], ['B', 'HORARIO'], ['C', 'TIPO DE UNIDAD'], ['D', 'PATENTE'], ['E', 'PROPIETARIO'], ['F', 'TIPO LAVADO'], ['G', 'ORDEN DE TRABAJO'], ['I', 'EF'], ['J', 'TRANSF'], ['K', 'C/C'], ['M', '$'], ['N', 'MONOT'], ['O', 'R .INSCRIPTO']];
  cabeceras.forEach(([c, t]) => texto(`${c}${filaHead}`, t, { bold: true, align: 'center' }));
  const columnasTabla = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'I', 'J', 'K', 'M', 'N', 'O', 'P'];
  columnasTabla.forEach((c) => (ws.getCell(`${c}${filaHead}`).border = { top: FINO, bottom: MEDIO, left: MEDIO, right: MEDIO }));

  const primera = filaHead + 1;
  const total = Math.max(FILAS_MINIMAS, filas.length);
  for (let i = 0; i < total; i++) {
    const r = primera + i;
    const f = filas[i];
    columnasTabla.forEach((c) => {
      ws.getCell(`${c}${r}`).border = { top: FINO, bottom: i === total - 1 ? MEDIO : FINO, left: MEDIO, right: MEDIO };
      ws.getCell(`${c}${r}`).font = fuente(10);
      ws.getCell(`${c}${r}`).alignment = { vertical: 'middle', horizontal: ['A', 'B', 'D', 'G'].includes(c) ? 'center' : 'left' };
    });
    if (!f) continue;
    ws.getCell(`A${r}`).value = f.turno;
    ws.getCell(`B${r}`).value = f.hora;
    ws.getCell(`C${r}`).value = f.unidad;
    ws.getCell(`D${r}`).value = f.patente;
    ws.getCell(`E${r}`).value = f.propietario;
    ws.getCell(`F${r}`).value = f.lavado;
    if (f.orden !== null) ws.getCell(`G${r}`).value = f.orden;
    const montos: [string, number][] = [['I', f.ef], ['J', f.transf], ['K', f.cc], ['M', f.sinFactura], ['N', f.monotributo], ['O', f.riNeto], ['P', f.riIva]];
    montos.forEach(([c, v]) => {
      if (!v) return;
      ws.getCell(`${c}${r}`).value = v;
      ws.getCell(`${c}${r}`).numFmt = PESOS;
    });
  }

  // Totales (fórmulas) debajo de la tabla
  const ultima = primera + total - 1;
  const rt = ultima + 1;
  const sumas: [string, number][] = [
    ['I', filas.reduce((a, f) => a + f.ef, 0)],
    ['J', filas.reduce((a, f) => a + f.transf, 0)],
    ['K', filas.reduce((a, f) => a + f.cc, 0)],
    ['M', filas.reduce((a, f) => a + f.sinFactura, 0)],
    ['N', filas.reduce((a, f) => a + f.monotributo, 0)],
    ['O', filas.reduce((a, f) => a + f.riNeto, 0)],
    ['P', filas.reduce((a, f) => a + f.riIva, 0)],
  ];
  texto(`G${rt}`, 'TOTAL', { bold: true, align: 'right' });
  sumas.forEach(([c, v]) => {
    const cell = ws.getCell(`${c}${rt}`);
    cell.value = { formula: `SUM(${c}${primera}:${c}${ultima})`, result: redondear2(v) };
    cell.numFmt = PESOS;
    cell.font = fuente(10, true);
    cell.border = { top: FINO, bottom: { style: 'double' } };
  });

  return Buffer.from(await wb.xlsx.writeBuffer());
}
