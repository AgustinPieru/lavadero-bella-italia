import prisma from '../../lib/prisma';
import { MedioPago } from '@prisma/client';
import * as wsfev1 from '../../lib/arca/wsfev1';
import { getArcaCredenciales } from '../../lib/arca/config';
import { calcularCanal, ivaDeNeto, IVA_TASA } from '../../lib/fiscal';
import { enviarDocumento } from '../../lib/whatsapp/client';
import { generarOrdenTrabajoPdfBuffer } from './ordenTrabajo.pdf';
import { redondear2 } from '../../lib/money';
import * as cuentaCorrienteService from '../cuentaCorriente/cuentaCorriente.service';

const FACTURA_INCLUDE = {
  cliente: true,
  emisor: true,
  turnos: { include: { vehiculo: true, servicio: true } },
} as const;

function parseFecha(fecha: string): Date {
  return new Date(`${fecha}T00:00:00.000Z`);
}

export { IVA_TASA };

// Se llama desde "Cerrar control diario" en la Agenda. Agrupa los turnos
// COMPLETADOs del día por cliente, canal fiscal y forma de pago. Es
// idempotente: un turno que ya tiene facturaId no se vuelve a tomar, así que
// cerrar el mismo día dos veces no duplica nada.
//
// El canal fiscal sale de la regla del contador (ver lib/fiscal.ts):
//   - empresa                      → RESP_INSCRIPTO (neto + 21% IVA)
//   - particular, transferencia    → MONOTRIBUTO    (sin IVA)
//   - particular, efectivo/contado → EFECTIVO       (sin comprobante ni IVA)
// No se pueden mezclar canales en un mismo total (cambia el emisor y el IVA),
// ni formas de pago (una va a cuenta corriente y otra no), por eso un mismo
// cliente puede terminar con más de un comprobante el mismo día.
//
// Además se asigna el número de orden de trabajo correlativo (el que usa la
// planilla mensual) a los turnos completados del día, en orden de hora.
export async function cerrarDiario(fecha: string) {
  const fechaDate = parseFecha(fecha);

  const turnos = await prisma.turno.findMany({
    where: { fecha: fechaDate, estado: 'COMPLETADO', facturaId: null },
    include: { vehiculo: { include: { cliente: true } } },
    orderBy: [{ hora: 'asc' }, { id: 'asc' }],
  });

  await asignarNumerosOrden(turnos.filter((t) => t.numeroOrden === null).map((t) => t.id));

  const emisores = await prisma.emisor.findMany();
  const emisorPorCondicion = new Map(emisores.map((e) => [e.condicion, e]));

  const conCanal = turnos.map((t) => ({
    turno: t,
    canal: calcularCanal({ esEmpresa: t.vehiculo.cliente.esEmpresa, formaPago: t.formaPago, facturar: t.facturar, canalManual: t.canalManual }),
  }));

  const grupos = new Map<string, typeof conCanal>();
  conCanal.forEach((item) => {
    const key = `${item.turno.vehiculo.clienteId}:${item.canal}:${item.turno.formaPago}`;
    const list = grupos.get(key) ?? [];
    list.push(item);
    grupos.set(key, list);
  });

  let seq = (await prisma.factura.count({ where: { fecha: fechaDate } })) + 1;
  const nuevas = [];

  for (const items of grupos.values()) {
    const cliente = items[0].turno.vehiculo.cliente;
    const canal = items[0].canal;
    const formaPago = items[0].turno.formaPago;
    const clienteId = cliente.id;
    const neto = redondear2(items.reduce((a, i) => a + i.turno.precioNeto, 0));
    const iva = ivaDeNeto(canal, neto);
    const total = redondear2(neto + iva);
    const facturar = canal !== 'EFECTIVO';
    // Monotributo se emite siempre contra ARCA; RI respeta la configuración
    // de la empresa (ARCA o interna); efectivo no tiene comprobante.
    const comprobante =
      canal === 'MONOTRIBUTO' || (canal === 'RESP_INSCRIPTO' && cliente.facturacion !== 'INTERNA') ? 'ARCA' : 'INTERNA';
    const emisorId = canal === 'EFECTIVO' ? null : emisorPorCondicion.get(canal)?.id ?? null;
    const estado = formaPago === 'CUENTA_CORRIENTE' ? 'PENDIENTE' : 'PAGADA';
    const numero = `F-${fecha.replace(/-/g, '')}-${seq++}`;

    const factura = await prisma.factura.create({
      data: { numero, fecha: fechaDate, clienteId, comprobante, canal, emisorId, facturar, neto, iva, total, formaPago, estado },
    });
    await prisma.turno.updateMany({
      where: { id: { in: items.map((i) => i.turno.id) } },
      data: { facturaId: factura.id },
    });
    // Cuenta corriente: solo las facturas a crédito generan deuda — las que
    // se cobran el mismo día (CONTADO/EFECTIVO/TRANSFERENCIA) nunca pasan
    // por el ledger (ver Etapa 3i en schema.prisma).
    if (formaPago === 'CUENTA_CORRIENTE') {
      await cuentaCorrienteService.registrarMovimiento({
        clienteId,
        fecha: fechaDate,
        descripcion: `Factura ${numero}`,
        debe: total,
        facturaId: factura.id,
      });
    }
    nuevas.push(await prisma.factura.findUniqueOrThrow({ where: { id: factura.id }, include: FACTURA_INCLUDE }));
  }

  return nuevas;
}

// Primer número de orden si todavía no hay ninguno asignado (ej. para seguir
// la numeración que ya venía llevando el contador). Después, siempre max + 1.
function ordenInicial(): number {
  const n = parseInt(process.env.ORDEN_TRABAJO_INICIAL || '1', 10);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

// Se corre dentro de una transacción serializable para que dos cierres
// simultáneos no repartan el mismo número (además numero_orden es UNIQUE).
async function asignarNumerosOrden(turnoIds: number[]) {
  if (turnoIds.length === 0) return;
  await prisma.$transaction(
    async (tx) => {
      const { _max } = await tx.turno.aggregate({ _max: { numeroOrden: true } });
      let next = _max.numeroOrden !== null ? _max.numeroOrden + 1 : ordenInicial();
      for (const id of turnoIds) {
        await tx.turno.update({ where: { id }, data: { numeroOrden: next++ } });
      }
    },
    { isolationLevel: 'Serializable' }
  );
}

export async function getFacturas(filters: { fecha?: string; clienteId?: number } = {}) {
  return prisma.factura.findMany({
    where: {
      ...(filters.fecha ? { fecha: parseFecha(filters.fecha) } : {}),
      ...(filters.clienteId ? { clienteId: filters.clienteId } : {}),
    },
    include: FACTURA_INCLUDE,
    orderBy: { id: 'desc' },
  });
}

async function findOrThrow(id: number) {
  const factura = await prisma.factura.findUnique({ where: { id }, include: FACTURA_INCLUDE });
  if (!factura) {
    throw { status: 404, message: 'Factura no encontrada', code: 'NOT_FOUND' };
  }
  return factura;
}

export async function getFactura(id: number) {
  return findOrThrow(id);
}

// Cuenta corriente: marca una factura pendiente como cobrada. El chequeo de
// "ya estaba pendiente" se hace sobre el estado ANTES del update — si se
// llama dos veces sobre la misma factura (doble click, retry), la segunda
// vez el update es un no-op pero no vuelve a postear el pago en el ledger.
export async function marcarPagada(id: number, medioPago: MedioPago) {
  const factura = await findOrThrow(id);
  const yaEstabaPendiente = factura.estado === 'PENDIENTE';
  const updated = await prisma.factura.update({ where: { id }, data: { estado: 'PAGADA' }, include: FACTURA_INCLUDE });
  if (yaEstabaPendiente && factura.formaPago === 'CUENTA_CORRIENTE') {
    await cuentaCorrienteService.registrarMovimiento({
      clienteId: factura.clienteId,
      fecha: new Date(),
      descripcion: `Pago factura ${factura.numero}`,
      haber: factura.total,
      facturaId: factura.id,
      medioPago,
    });
  }
  return updated;
}

// La orden de trabajo es por cliente y día, no por comprobante: un cliente
// con turnos facturados y no facturados el mismo día tiene DOS Facturas
// (ver cerrarDiario, por el IVA) pero tiene que recibir UNA sola orden de
// trabajo con todos sus lavados juntos. Por eso se buscan todas las
// facturas de ese cliente para esa fecha y se consolidan sus turnos y
// montos, en vez de usar solo los de la factura por la que se entró.
// Se expone también la lista de esas facturas (no solo el total ya sumado)
// para que el frontend pueda mostrar el detalle contable de cada una
// (comprobante, estado, CAE) junto a la orden consolidada — ver
// FacturaDetailDialog, que ya no muestra una sola factura aislada.
export async function getOrdenTrabajoDelDia(facturaId: number) {
  const factura = await findOrThrow(facturaId);
  const facturasDelDia = await prisma.factura.findMany({
    where: { clienteId: factura.clienteId, fecha: factura.fecha },
    include: FACTURA_INCLUDE,
    orderBy: { id: 'asc' },
  });
  const turnos = facturasDelDia
    .flatMap((f) => f.turnos)
    .sort((a, b) => a.hora.localeCompare(b.hora));
  return {
    fecha: factura.fecha,
    cliente: factura.cliente,
    turnos,
    neto: redondear2(facturasDelDia.reduce((a, f) => a + f.neto, 0)),
    iva: redondear2(facturasDelDia.reduce((a, f) => a + f.iva, 0)),
    total: redondear2(facturasDelDia.reduce((a, f) => a + f.total, 0)),
    facturas: facturasDelDia,
  };
}

// Manual, a diferencia de las notificaciones de confirmación/encuesta: si
// WhatsApp no está configurado o el número no está registrado, el error se
// propaga tal cual (ver controller) para que quien lo pidió sepa que no salió.
export async function enviarOrdenTrabajo(id: number) {
  const factura = await findOrThrow(id);
  const orden = await getOrdenTrabajoDelDia(id);
  const buffer = await generarOrdenTrabajoPdfBuffer(orden);
  await enviarDocumento(
    factura.cliente.telefono,
    buffer,
    `orden-trabajo-${factura.fecha.toISOString().slice(0, 10)}.pdf`,
    'Te enviamos la orden de trabajo de *Lavadero Bella Italia* con el detalle de los trabajos realizados.'
  );
  return factura;
}

// El saldo de cuenta corriente vive en el ledger (movimientos_cuenta_corriente),
// no en la suma de Facturas PENDIENTE: ese ledger arranca con la carga
// histórica (deuda de antes de este sistema, que nunca tiene una Factura
// real detrás) y de ahí en más se alimenta de cerrarDiario/marcarPagada —
// así Facturación muestra el saldo real, histórico + actual, en un solo número.
export async function saldoPendientePorCliente(clienteId: number) {
  return cuentaCorrienteService.getSaldoPorCliente(clienteId);
}

// Pide el CAE real contra ARCA para una factura tipo ARCA. Mientras no haya
// certificado configurado (ver arca/config.ts), esto corta con
// ARCA_NO_CONFIGURADO — a propósito, no hay fallback silencioso.
export async function emitirEnArca(id: number) {
  const factura = await findOrThrow(id);
  if (factura.comprobante !== 'ARCA' || factura.canal === 'EFECTIVO') {
    throw { status: 400, message: 'Esta factura no es de tipo ARCA', code: 'NO_ES_ARCA' };
  }
  if (factura.cae) {
    throw { status: 400, message: 'Esta factura ya tiene CAE asignado', code: 'YA_EMITIDA' };
  }
  const emisor = factura.emisor ?? (await prisma.emisor.findUnique({ where: { condicion: factura.canal } }));
  if (!emisor) {
    throw {
      status: 409,
      message: `Falta cargar el emisor ${factura.canal === 'MONOTRIBUTO' ? 'monotributista' : 'responsable inscripto'} (Facturación → Emisores).`,
      code: 'EMISOR_NO_CONFIGURADO',
    };
  }
  const creds = getArcaCredenciales(emisor.condicion, emisor);

  const esRI = factura.canal === 'RESP_INSCRIPTO';
  const docNro = factura.cliente.cuit?.replace(/-/g, '') || '0';
  const result = await wsfev1.solicitarCae(creds, {
    // RI → Factura A (neto + IVA discriminado). Monotributo → Factura C (sin IVA).
    cbteTipo: esRI ? wsfev1.CBTE_TIPO.FACTURA_A : wsfev1.CBTE_TIPO.FACTURA_C,
    docTipo: factura.cliente.cuit ? wsfev1.DOC_TIPO.CUIT : wsfev1.DOC_TIPO.CONSUMIDOR_FINAL,
    docNro,
    impNeto: esRI ? factura.neto : factura.total,
    impIVA: esRI ? factura.iva : 0,
    impTotal: factura.total,
  });

  if (result.resultado !== 'A' || !result.cae) {
    throw {
      status: 502,
      message: `ARCA rechazó el comprobante: ${result.errores.map((e) => e.msg).join('; ') || 'sin detalle'}`,
      code: 'ARCA_RECHAZADO',
    };
  }

  return prisma.factura.update({
    where: { id },
    data: {
      emisorId: emisor.id,
      cae: result.cae,
      caeFchVto: result.caeFchVto ? new Date(result.caeFchVto) : null,
      puntoVenta: creds.puntoVenta,
      numeroArca: result.cbteNro,
    },
    include: FACTURA_INCLUDE,
  });
}
