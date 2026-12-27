import prisma from '../../lib/prisma';
import { CondicionFiscal } from '@prisma/client';

export function getEmisores() {
  return prisma.emisor.findMany({ orderBy: { condicion: 'asc' } });
}

export interface EmisorInput {
  nombre: string;
  cuit: string;
  puntoVenta?: number | null;
}

// Una sola fila por condición fiscal: cargar de nuevo la misma condición
// edita al socio existente.
export function guardarEmisor(condicion: CondicionFiscal, data: EmisorInput) {
  const cuit = data.cuit.replace(/\D/g, '');
  if (cuit.length !== 11) {
    throw { status: 422, message: 'El CUIL/CUIT debe tener 11 dígitos', code: 'VALIDATION_ERROR' };
  }
  const fields = { nombre: data.nombre.trim(), cuit, puntoVenta: data.puntoVenta ?? null };
  return prisma.emisor.upsert({ where: { condicion }, create: { condicion, ...fields }, update: fields });
}
