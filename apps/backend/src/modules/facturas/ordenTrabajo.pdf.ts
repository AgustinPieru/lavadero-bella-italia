import fs from 'fs';
import path from 'path';
import PDFDocument from 'pdfkit';
import { Response } from 'express';
import { calcularCanal, ivaDeNeto, totalDeNeto } from '../../lib/fiscal';

// Formulario "Orden de trabajo" del lavadero: UNA por vehículo (cada turno
// tiene su propio número de orden, ver Turno.numeroOrden). Si un cliente
// tuvo varios vehículos en el día, el PDF trae una página por cada uno.
// Los campos son exactamente los del formulario en papel; responsable del
// servicio y conformidad del cliente quedan en blanco para completarse y
// firmarse a mano. El nombre del responsable del servicio sale impreso si se
// cargó en el turno (Turno.responsable); la firma siempre queda en blanco.
interface TurnoOrden {
  hora: string;
  numeroOrden: number | null;
  responsable: string | null;
  formaPago: 'CONTADO' | 'TRANSFERENCIA' | 'EFECTIVO' | 'CUENTA_CORRIENTE';
  facturar: boolean;
  canalManual?: 'EFECTIVO' | 'MONOTRIBUTO' | 'RESP_INSCRIPTO' | null;
  precioNeto: number;
  vehiculo: { marca: string | null; modelo: string | null; patente: string | null };
  servicio: { nombre: string; descripcion: string | null };
}

interface OrdenTrabajo {
  fecha: Date;
  cliente: {
    denominacion: string;
    telefono: string;
    cuit: string | null;
    direccion: string | null;
    email: string | null;
    esEmpresa: boolean;
  };
  turnos: TurnoOrden[];
}

// apps/backend/assets/logo.png — la misma ruta relativa sirve corriendo desde
// src (ts-node) y desde dist (build), ambos a tres niveles de apps/backend.
const LOGO_PATH = path.resolve(__dirname, '../../../assets/logo.png');

const IZQ = 45;
const DER = 550;

function pesos(n: number): string {
  return `$${n.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fechaCorta(d: Date): string {
  return d.toLocaleDateString('es-AR', { timeZone: 'UTC', day: '2-digit', month: '2-digit', year: 'numeric' });
}

// Qué casillas de "servicios solicitados" corresponden a un servicio del
// catálogo. "Lavado completo" = exterior + interior; lo que el formulario no
// tiene como casilla (ej. chasis) va a "Otros - detallar".
export function serviciosDeTurno(s: { nombre: string; descripcion: string | null }) {
  const nombre = s.nombre.toLowerCase();
  const descripcion = (s.descripcion ?? '').toLowerCase();
  const completo = nombre.includes('completo');
  const exterior = completo || nombre.includes('exterior');
  const interior = completo || nombre.includes('interior');
  let otros = '';
  if (!exterior && !interior) otros = s.nombre;
  else if (completo && descripcion.includes('chasis')) otros = 'Lavado de chasis';
  return { exterior, interior, otros };
}

// pdfkit calcula mal el subrayado nativo cuando lineBreak es false, así que
// se dibuja a mano debajo del texto.
function subrayado(doc: PDFKit.PDFDocument, texto: string, x: number, y: number, size: number): void {
  const w = doc.widthOfString(texto);
  doc.save().lineWidth(0.7).moveTo(x, y + size + 1).lineTo(x + w, y + size + 1).stroke('black').restore();
}

function titulo(doc: PDFKit.PDFDocument, texto: string, x: number, y: number, size = 9): void {
  doc.font('Helvetica-Bold').fontSize(size).fillColor('black').text(texto, x, y, { lineBreak: false });
  subrayado(doc, texto, x, y, size);
}

// Etiqueta + valor sobre una línea punteada (como los "......" del papel).
function campo(doc: PDFKit.PDFDocument, label: string, valor: string, x: number, y: number, ancho: number, anchoLabel: number): void {
  doc.font('Helvetica').fontSize(8.5).fillColor('black').text(label, x, y, { lineBreak: false });
  const vx = x + anchoLabel;
  const vw = ancho - anchoLabel;
  if (valor) doc.font('Helvetica').fontSize(9.5).text(valor, vx + 2, y - 1, { width: vw - 4, height: 12, lineBreak: false, ellipsis: true });
  doc.save().lineWidth(0.6).dash(1, { space: 2 }).moveTo(vx, y + 10).lineTo(x + ancho, y + 10).stroke('#444444').undash().restore();
}

function casilla(doc: PDFKit.PDFDocument, label: string, x: number, y: number, marcada: boolean, anchoLabel: number, conSubrayado = false): void {
  doc.font('Helvetica').fontSize(8.5).fillColor('black').text(label, x, y + 3, { lineBreak: false });
  if (conSubrayado) subrayado(doc, label, x, y + 3, 8.5);
  const bx = x + anchoLabel;
  doc.save().lineWidth(1.2).rect(bx, y - 1, 70, 18).stroke('black').restore();
  if (marcada) doc.font('Helvetica-Bold').fontSize(14).text('X', bx, y + 1, { width: 70, align: 'center', lineBreak: false });
}

function pagina(doc: PDFKit.PDFDocument, fecha: Date, cliente: OrdenTrabajo['cliente'], t: TurnoOrden): void {
  // Encabezado: logo + nombre de la empresa a la izquierda, título del
  // documento a la derecha, y una línea que lo separa del formulario.
  const LOGO = 64;
  if (fs.existsSync(LOGO_PATH)) doc.image(LOGO_PATH, IZQ, 36, { width: LOGO, height: LOGO });
  const xNombre = IZQ + LOGO + 12;
  doc.font('Helvetica-Bold').fontSize(17).fillColor('black').text('LAVADERO', xNombre, 48, { lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(17).text('BELLA ITALIA', xNombre, 68, { lineBreak: false });
  doc.font('Helvetica-Bold').fontSize(15).text('ORDEN DE TRABAJO', 300, 62, { width: DER - 300, align: 'right', lineBreak: false });
  doc.save().lineWidth(1.2).moveTo(IZQ, 110).lineTo(DER, 110).stroke('black').restore();

  let y = 80;
  y += 50;
  campo(doc, 'FECHA:', fechaCorta(fecha), IZQ, y, 245, 40);
  campo(doc, 'NUMERO:', t.numeroOrden !== null ? String(t.numeroOrden) : '', 300, y, 250, 48);

  y += 38;
  titulo(doc, 'DATOS DEL CLIENTE', IZQ, y);
  y += 26;
  campo(doc, 'DENOMINACION:', cliente.denominacion, IZQ, y, 245, 75);
  campo(doc, 'TELEFONO:', cliente.telefono, 300, y, 125, 50);
  campo(doc, 'CUIT:', cliente.cuit ?? '', 435, y, 115, 28);
  y += 28;
  campo(doc, 'DIRECCION:', cliente.direccion ?? '', IZQ, y, 245, 75);
  campo(doc, 'CORREO ELECTRONICO:', cliente.email ?? '', 300, y, 250, 105);

  y += 38;
  titulo(doc, 'DATOS DEL VEHICULO', IZQ, y);
  y += 26;
  campo(doc, 'MARCA', t.vehiculo.marca ?? '', IZQ, y, 155, 38);
  campo(doc, 'MODELO', t.vehiculo.modelo ?? '', 210, y, 165, 42);
  campo(doc, 'PATENTE', t.vehiculo.patente ?? '', 385, y, 165, 45);

  y += 38;
  titulo(doc, 'SERVICIOS SOLICITADOS:', IZQ, y);
  const srv = serviciosDeTurno(t.servicio);
  y += 24;
  casilla(doc, 'LAVADO EXTERIOR', IZQ, y, srv.exterior, 130);
  y += 28;
  casilla(doc, 'LAVADO INTERIOR', IZQ, y, srv.interior, 130);
  y += 36;
  campo(doc, 'OTROS- DETALLAR', srv.otros, IZQ, y, DER - IZQ, 100);

  y += 38;
  titulo(doc, 'RESPONSABLE DEL SERVICIO', IZQ, y);
  y += 24;
  campo(doc, 'APELLIDO Y NOMBRE:', t.responsable ?? '', IZQ, y, 325, 100);
  campo(doc, 'FIRMA:', '', 385, y, 165, 35);

  y += 38;
  titulo(doc, 'CONFORMIDAD DEL CLIENTE', IZQ, y);
  y += 24;
  campo(doc, 'APELLIDO Y NOMBRE', '', IZQ, y, 325, 100);
  campo(doc, 'FIRMA :', '', 385, y, 165, 35);

  y += 38;
  titulo(doc, 'FORMA DE PAGO', IZQ, y);
  y += 24;
  // Lo que efectivamente cobra el lavadero: el neto más IVA solo si la venta
  // es del responsable inscripto (empresas) — misma regla que la facturación.
  const canal = calcularCanal({ esEmpresa: cliente.esEmpresa, formaPago: t.formaPago, facturar: t.facturar, canalManual: t.canalManual });
  const monto = totalDeNeto(canal, t.precioNeto);
  casilla(doc, 'CONTADO', IZQ, y, t.formaPago === 'CONTADO', 130, true);
  casilla(doc, 'CUENTA CORRIENTE :', 300, y, t.formaPago === 'CUENTA_CORRIENTE', 130, true);
  y += 30;
  campo(doc, 'TRANSFERENCIA  $', t.formaPago === 'TRANSFERENCIA' ? pesos(monto) : '', IZQ, y, 260, 100);
  y += 28;
  campo(doc, 'EFECTIVO  $', t.formaPago === 'EFECTIVO' ? pesos(monto) : '', IZQ, y, 260, 100);

  // Responsable inscripto: el importe sale discriminado, con el IVA cargado.
  // Cuenta corriente: no tiene renglón de monto arriba, se informa el total.
  if (canal === 'RESP_INSCRIPTO') {
    y += 28;
    campo(doc, 'IMPORTE NETO  $', pesos(t.precioNeto), IZQ, y, 260, 100);
    campo(doc, 'IVA 21%  $', pesos(ivaDeNeto(canal, t.precioNeto)), 300, y, 250, 70);
    y += 28;
    campo(doc, 'TOTAL CON IVA  $', pesos(monto), IZQ, y, 260, 100);
  } else if (t.formaPago === 'CUENTA_CORRIENTE') {
    y += 28;
    campo(doc, 'TOTAL  $', pesos(monto), IZQ, y, 260, 100);
  }
}

function escribir(doc: PDFKit.PDFDocument, orden: OrdenTrabajo): void {
  const turnos = [...orden.turnos].sort((a, b) => (a.numeroOrden ?? Infinity) - (b.numeroOrden ?? Infinity) || a.hora.localeCompare(b.hora));
  turnos.forEach((t, i) => {
    if (i > 0) doc.addPage();
    pagina(doc, orden.fecha, orden.cliente, t);
  });
}

export function generarOrdenTrabajoPdf(res: Response, orden: OrdenTrabajo): void {
  const doc = new PDFDocument({ margin: 45, size: 'A4' });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="orden-trabajo-${orden.fecha.toISOString().slice(0, 10)}.pdf"`);
  doc.pipe(res);
  escribir(doc, orden);
  doc.end();
}

export function generarOrdenTrabajoPdfBuffer(orden: OrdenTrabajo): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 45, size: 'A4' });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
    escribir(doc, orden);
    doc.end();
  });
}
