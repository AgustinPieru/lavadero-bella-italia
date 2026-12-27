import prisma from '../../lib/prisma';
import { MedioPago, OrigenEgreso } from '@prisma/client';
import { parseFecha, rangoDeMes } from '../../lib/periodo';

export interface EgresoInput {
  fecha: string;
  proveedor: string;
  origen: OrigenEgreso;
  imputacionId: number;
  monto: number;
  descripcion?: string;
  medioPago: MedioPago;
}

// Egresos de un mes ('YYYY-MM'), en orden de carga.
export async function getEgresosDelMes(mes: string) {
  const { desde, hasta } = rangoDeMes(mes);
  return prisma.egreso.findMany({
    where: { fecha: { gte: desde, lte: hasta } },
    include: { imputacion: true },
    orderBy: [{ fecha: 'asc' }, { id: 'asc' }],
  });
}

export async function createEgreso(input: EgresoInput) {
  const imputacion = await prisma.imputacion.findUnique({ where: { id: input.imputacionId } });
  if (!imputacion || !imputacion.activo) {
    throw { status: 422, message: 'Imputación inválida o inactiva', code: 'VALIDATION_ERROR' };
  }
  return prisma.egreso.create({
    data: {
      fecha: parseFecha(input.fecha),
      proveedor: input.proveedor.trim(),
      origen: input.origen,
      imputacionId: input.imputacionId,
      monto: input.monto,
      descripcion: input.descripcion?.trim() || null,
      medioPago: input.medioPago,
    },
    include: { imputacion: true },
  });
}

export async function deleteEgreso(id: number) {
  return prisma.egreso.delete({ where: { id } });
}

export async function getImputaciones(incluirInactivas = false) {
  return prisma.imputacion.findMany({
    where: incluirInactivas ? {} : { activo: true },
    orderBy: [{ orden: 'asc' }, { id: 'asc' }],
  });
}

export async function createImputacion(nombre: string) {
  const limpio = nombre.trim();
  const existente = await prisma.imputacion.findUnique({ where: { nombre: limpio } });
  if (existente) throw { status: 409, message: 'Ya existe una imputación con ese nombre', code: 'DUPLICADO' };
  const { _max } = await prisma.imputacion.aggregate({ _max: { orden: true } });
  return prisma.imputacion.create({ data: { nombre: limpio, orden: (_max.orden ?? 0) + 1 } });
}

// "Baja" = desactivar, no borrar: preserva los egresos históricos imputados.
export async function updateImputacion(id: number, data: { nombre?: string; activo?: boolean }) {
  try {
    return await prisma.imputacion.update({
      where: { id },
      data: { ...(data.nombre !== undefined ? { nombre: data.nombre.trim() } : {}), ...(data.activo !== undefined ? { activo: data.activo } : {}) },
    });
  } catch (err: any) {
    if (err?.code === 'P2002') throw { status: 409, message: 'Ya existe una imputación con ese nombre', code: 'DUPLICADO' };
    if (err?.code === 'P2025') throw { status: 404, message: 'Imputación no encontrada', code: 'NOT_FOUND' };
    throw err;
  }
}
