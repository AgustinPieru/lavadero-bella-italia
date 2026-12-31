import prisma from '../../lib/prisma';
import { redondear2 } from '../../lib/money';
import { calcularCanal, ivaDeNeto } from '../../lib/fiscal';

export interface RangoInput {
  desde: string;
  hasta: string;
}

function parseFecha(fecha: string): Date {
  return new Date(`${fecha}T00:00:00.000Z`);
}

function diasEnRango(desde: Date, hasta: Date): Date[] {
  const out: Date[] = [];
  const d = new Date(desde);
  while (d <= hasta) {
    out.push(new Date(d));
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

// Agrega turnos, egresos y mano de obra del rango elegido — las mismas fuentes que usan
// Agenda y Gastos (Egresos / Mano de obra), así que el reporte siempre es consistente con lo cargado
// ahí (sin planillas ni cálculos aparte).
export async function computeReporte({ desde, hasta }: RangoInput) {
  const desdeDate = parseFecha(desde);
  const hastaDate = parseFecha(hasta);

  const [turnos, egresos, manoDeObra] = await Promise.all([
    prisma.turno.findMany({
      where: { fecha: { gte: desdeDate, lte: hastaDate } },
      include: { vehiculo: { include: { cliente: true } } },
    }),
    prisma.egreso.findMany({ where: { fecha: { gte: desdeDate, lte: hastaDate } }, include: { imputacion: true } }),
    prisma.manoDeObra.findMany({ where: { fechaPago: { gte: desdeDate, lte: hastaDate } } }),
  ]);

  const completados = turnos.filter((t) => t.estado === 'COMPLETADO');
  const cancelados = turnos.filter((t) => t.estado === 'CANCELADO');
  const noCancelados = turnos.filter((t) => t.estado !== 'CANCELADO');
  const ingresos = completados.reduce((a, t) => a + t.precioNeto, 0);
  const egresosTotal = redondear2(egresos.reduce((a, g) => a + g.monto, 0));
  const manoDeObraTotal = redondear2(manoDeObra.reduce((a, m) => a + m.sueldoNeto + m.cargasSociales + m.adicionales, 0));
  // Ganancia = ventas − egresos − mano de obra (el contador los lleva por
  // separado). gastosTotal queda como la suma de ambos.
  const gastosTotal = redondear2(egresosTotal + manoDeObraTotal);
  // precioNeto es siempre neto (ver Servicio.precio en schema.prisma) — el
  // 21% solo corresponde al canal responsable inscripto (empresas), mismo
  // criterio que cerrarDiario en facturas.service.ts.
  const ivaTotal = redondear2(
    completados.reduce((a, t) => {
      const canal = calcularCanal({ esEmpresa: t.vehiculo.cliente.esEmpresa, formaPago: t.formaPago, facturar: t.facturar, canalManual: t.canalManual });
      return a + ivaDeNeto(canal, t.precioNeto);
    }, 0)
  );

  const egresosPorImputacion: Record<string, number> = {};
  egresos.forEach((g) => {
    egresosPorImputacion[g.imputacion.nombre] = (egresosPorImputacion[g.imputacion.nombre] ?? 0) + g.monto;
  });

  const porFormaPago: Record<string, { cantidad: number; monto: number }> = {};
  completados.forEach((t) => {
    if (!porFormaPago[t.formaPago]) porFormaPago[t.formaPago] = { cantidad: 0, monto: 0 };
    porFormaPago[t.formaPago].cantidad++;
    porFormaPago[t.formaPago].monto += t.precioNeto;
  });

  // Ranking de clientes (empresas y particulares), por cliente y no por nombre.
  const porCliente = new Map<number, { nombre: string; esEmpresa: boolean; lavados: number; monto: number }>();
  completados.forEach((t) => {
    const c = t.vehiculo.cliente;
    const acc = porCliente.get(c.id) ?? { nombre: c.denominacion, esEmpresa: c.esEmpresa, lavados: 0, monto: 0 };
    acc.lavados++;
    acc.monto += t.precioNeto;
    porCliente.set(c.id, acc);
  });
  const topClientes = [...porCliente.values()].map((c) => ({ ...c, monto: redondear2(c.monto) })).sort((a, b) => b.monto - a.monto);

  const camiones = noCancelados.filter((t) => t.vehiculo.tipo === 'CAMION').length;
  const autos = noCancelados.filter((t) => t.vehiculo.tipo === 'AUTO').length;

  const lavadosPorDia = diasEnRango(desdeDate, hastaDate).map((d) => {
    const iso = d.toISOString().slice(0, 10);
    const cantidad = completados.filter((t) => t.fecha.toISOString().slice(0, 10) === iso).length;
    return { label: `${d.getUTCDate()}/${d.getUTCMonth() + 1}`, cantidad };
  });

  return {
    lavadosPorDia,
    ingresos,
    ivaTotal,
    egresosTotal,
    manoDeObraTotal,
    gastosTotal,
    egresosPorImputacion,
    porFormaPago,
    topClientes,
    camiones,
    autos,
    totalCount: turnos.length,
    completadosCount: completados.length,
    canceladosCount: cancelados.length,
  };
}

export type Reporte = Awaited<ReturnType<typeof computeReporte>>;
