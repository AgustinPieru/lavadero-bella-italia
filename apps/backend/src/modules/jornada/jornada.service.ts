import prisma from '../../lib/prisma';
import { OperarioJornada, trabajaA, unirOperarios } from '../../lib/operarios';
import { parseFecha } from '../../lib/periodo';

export interface OperarioInput {
  nombre: string;
  horaIngreso?: string | null;
  horaSalida?: string | null;
}

export async function getOperariosDelDia(fecha: Date): Promise<OperarioJornada[]> {
  const filas = await prisma.jornadaOperario.findMany({ where: { fecha }, orderBy: [{ horaIngreso: 'asc' }, { id: 'asc' }] });
  return filas.map((f) => ({ nombre: f.nombre, horaIngreso: f.horaIngreso, horaSalida: f.horaSalida }));
}

export async function getJornada(fecha: string) {
  return { operarios: await getOperariosDelDia(parseFecha(fecha)) };
}

// Reemplaza la lista de operarios del día (con sus horarios).
export async function guardarJornada(fecha: string, operarios: OperarioInput[]) {
  const f = parseFecha(fecha);
  const vistos = new Set<string>();
  const filas = operarios
    .map((o) => ({ nombre: o.nombre.replace(/\//g, '-').trim(), horaIngreso: o.horaIngreso || null, horaSalida: o.horaSalida || null }))
    .filter((o) => o.nombre && !vistos.has(o.nombre) && !!vistos.add(o.nombre));
  await prisma.$transaction([
    prisma.jornadaOperario.deleteMany({ where: { fecha: f } }),
    prisma.jornadaOperario.createMany({ data: filas.map((o) => ({ fecha: f, ...o })) }),
  ]);

  // Los turnos reservados antes de cargar los horarios (p. ej. desde la web
  // pública) quedaron sin responsable: se les asigna el de su horario. Nunca se
  // pisa uno que ya tenga.
  const sinResponsable = await prisma.turno.findMany({ where: { fecha: f, responsable: null, estado: { not: 'CANCELADO' } } });
  for (const t of sinResponsable) {
    const nombres = unirOperarios(filas.filter((o) => trabajaA(o, t.hora)).map((o) => o.nombre));
    if (nombres) await prisma.turno.update({ where: { id: t.id }, data: { responsable: nombres } });
  }
  return { operarios: await getOperariosDelDia(f) };
}
