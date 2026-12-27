import prisma from '../../lib/prisma';
import { redondear2 } from '../../lib/money';
import { calcularCanal, ivaDeNeto, IVA_TASA } from '../../lib/fiscal';

// Una fila por día con actividad — es la "Planilla resumen mensual de
// ventas" que lleva el contador. Cada columna de plata es la venta del día
// en su canal fiscal (ver lib/fiscal.ts):
//   efectivo       → cobrado en efectivo, sin factura
//   monotributo    → transferencias de particulares, factura del monotributista
//   riNeto + ivaDf → empresas, factura del responsable inscripto
export interface FilaPlanilla {
  orden: number;
  fecha: string; // YYYY-MM-DD
  ordenDesde: number | null; // primer N° de orden de trabajo del día
  ordenHasta: number | null;
  cantidad: number;
  efectivo: number;
  monotributo: number;
  riNeto: number;
  ivaDf: number;
  total: number;
  // Solo en la última fila de cada semana: suma de `total` de esa semana.
  subtotalSemana: number | null;
}

export interface PlanillaMensual {
  mes: string; // YYYY-MM
  filas: FilaPlanilla[];
  totales: { cantidad: number; efectivo: number; monotributo: number; riNeto: number; ivaDf: number; total: number };
  porcentajes: { efectivo: number; monotributo: number; riNeto: number };
  ventaMensual: number; // efectivo + monotributo + riNeto (sin IVA)
  ventaDiaria: number; // ventaMensual / días con actividad
  ventaPorUnidad: number; // ventaMensual / lavados
}

const MES_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export function validarMes(mes: string | undefined): string {
  if (!mes || !MES_RE.test(mes)) {
    throw { status: 422, message: 'Mes inválido (formato YYYY-MM)', code: 'VALIDATION_ERROR' };
  }
  return mes;
}

// Lunes de la semana de una fecha (UTC), como clave YYYY-MM-DD.
function lunesDe(iso: string): string {
  const d = new Date(`${iso}T00:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

export async function computePlanillaMensual(mesInput: string): Promise<PlanillaMensual> {
  const mes = validarMes(mesInput);
  const [anio, m] = mes.split('-').map(Number);
  const desde = new Date(Date.UTC(anio, m - 1, 1));
  const hasta = new Date(Date.UTC(anio, m, 0)); // último día del mes

  const turnos = await prisma.turno.findMany({
    where: { estado: 'COMPLETADO', fecha: { gte: desde, lte: hasta } },
    include: { vehiculo: { include: { cliente: true } } },
    orderBy: [{ fecha: 'asc' }, { hora: 'asc' }],
  });

  const porDia = new Map<string, typeof turnos>();
  turnos.forEach((t) => {
    const iso = t.fecha.toISOString().slice(0, 10);
    porDia.set(iso, [...(porDia.get(iso) ?? []), t]);
  });

  const filas: FilaPlanilla[] = [...porDia.entries()].map(([fecha, ts], i) => {
    let efectivo = 0;
    let monotributo = 0;
    let riNeto = 0;
    ts.forEach((t) => {
      const canal = calcularCanal({ esEmpresa: t.vehiculo.cliente.esEmpresa, formaPago: t.formaPago, facturar: t.facturar });
      if (canal === 'EFECTIVO') efectivo += t.precioNeto;
      else if (canal === 'MONOTRIBUTO') monotributo += t.precioNeto;
      else riNeto += t.precioNeto;
    });
    efectivo = redondear2(efectivo);
    monotributo = redondear2(monotributo);
    riNeto = redondear2(riNeto);
    const ivaDf = ivaDeNeto('RESP_INSCRIPTO', riNeto);
    const numeros = ts.map((t) => t.numeroOrden).filter((n): n is number => n !== null);
    return {
      orden: i + 1,
      fecha,
      ordenDesde: numeros.length ? Math.min(...numeros) : null,
      ordenHasta: numeros.length ? Math.max(...numeros) : null,
      cantidad: ts.length,
      efectivo,
      monotributo,
      riNeto,
      ivaDf,
      total: redondear2(efectivo + monotributo + riNeto + ivaDf),
      subtotalSemana: null,
    };
  });

  // Subtotal semanal (lunes a domingo). Si el mes no arranca un lunes, la
  // semana corta del principio se suma a la siguiente — como lo arma el
  // contador a mano (ej. octubre 2025: 1–11/10 en un solo subtotal).
  const arrancaLunes = new Date(Date.UTC(anio, m - 1, 1)).getUTCDay() === 1;
  const claves = filas.map((f) => lunesDe(f.fecha));
  const distintas = [...new Set(claves)];
  const claveSemana = (k: string) => (!arrancaLunes && distintas.length > 1 && k === distintas[0] ? distintas[1] : k);
  filas.forEach((f, i) => {
    const k = claveSemana(claves[i]);
    const esUltima = i === filas.length - 1 || claveSemana(claves[i + 1]) !== k;
    if (!esUltima) return;
    f.subtotalSemana = redondear2(
      filas.reduce((a, g, j) => (claveSemana(claves[j]) === k ? a + g.total : a), 0)
    );
  });

  const suma = (campo: 'cantidad' | 'efectivo' | 'monotributo' | 'riNeto' | 'ivaDf' | 'total') =>
    redondear2(filas.reduce((a, f) => a + f[campo], 0));
  const totales = {
    cantidad: suma('cantidad'),
    efectivo: suma('efectivo'),
    monotributo: suma('monotributo'),
    riNeto: suma('riNeto'),
    ivaDf: suma('ivaDf'),
    total: suma('total'),
  };
  const ventaMensual = redondear2(totales.efectivo + totales.monotributo + totales.riNeto);
  const pct = (n: number) => (ventaMensual ? Math.round((n / ventaMensual) * 100) : 0);

  return {
    mes,
    filas,
    totales,
    porcentajes: { efectivo: pct(totales.efectivo), monotributo: pct(totales.monotributo), riNeto: pct(totales.riNeto) },
    ventaMensual,
    ventaDiaria: filas.length ? redondear2(ventaMensual / filas.length) : 0,
    ventaPorUnidad: totales.cantidad ? redondear2(ventaMensual / totales.cantidad) : 0,
  };
}

export { IVA_TASA };
