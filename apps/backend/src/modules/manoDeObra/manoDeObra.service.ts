import prisma from '../../lib/prisma';
import { MedioPago } from '@prisma/client';
import { parseFecha, validarMes } from '../../lib/periodo';
import { redondear2 } from '../../lib/money';

export interface ManoDeObraInput {
  periodo: string;
  dotacion: string;
  sueldoNeto: number;
  cargasSociales: number;
  adicionales?: number;
  fechaPago: string;
  medioPago: MedioPago;
}

const conTotal = <T extends { sueldoNeto: number; cargasSociales: number; adicionales: number }>(r: T) => ({
  ...r,
  total: redondear2(r.sueldoNeto + r.cargasSociales + r.adicionales),
});

// Registros mensuales entre dos períodos ('YYYY-MM', inclusive), del más
// viejo al más nuevo — así se lee en la planilla del contador.
export async function getManoDeObra(desde: string, hasta: string) {
  validarMes(desde);
  validarMes(hasta);
  const rows = await prisma.manoDeObra.findMany({
    where: { periodo: { gte: desde, lte: hasta } },
    orderBy: { periodo: 'asc' },
  });
  return rows.map(conTotal);
}

function datos(input: ManoDeObraInput) {
  return {
    periodo: validarMes(input.periodo),
    dotacion: input.dotacion.trim(),
    sueldoNeto: input.sueldoNeto,
    cargasSociales: input.cargasSociales,
    adicionales: input.adicionales ?? 0,
    fechaPago: parseFecha(input.fechaPago),
    medioPago: input.medioPago,
  };
}

function traducir(err: any): never {
  if (err?.code === 'P2002') throw { status: 409, message: 'Ya hay mano de obra cargada para ese mes', code: 'DUPLICADO' };
  if (err?.code === 'P2025') throw { status: 404, message: 'Registro no encontrado', code: 'NOT_FOUND' };
  throw err;
}

export async function createManoDeObra(input: ManoDeObraInput) {
  try {
    return conTotal(await prisma.manoDeObra.create({ data: datos(input) }));
  } catch (err) {
    return traducir(err);
  }
}

export async function updateManoDeObra(id: number, input: ManoDeObraInput) {
  try {
    return conTotal(await prisma.manoDeObra.update({ where: { id }, data: datos(input) }));
  } catch (err) {
    return traducir(err);
  }
}

export async function deleteManoDeObra(id: number) {
  try {
    return await prisma.manoDeObra.delete({ where: { id } });
  } catch (err) {
    return traducir(err);
  }
}
