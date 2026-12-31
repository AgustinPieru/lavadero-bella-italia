// Un turno puede tener varios operarios: se guardan unidos con " / " (ver
// backend/src/lib/operarios.ts).
export const separarOperarios = (v: string | null | undefined): string[] =>
  (v ?? '').split('/').map((s) => s.trim()).filter(Boolean);

export const unirOperarios = (n: string[]): string =>
  [...new Set(n.map((x) => x.replace(/\//g, '-').trim()).filter(Boolean))].join(' / ');

export interface OperarioJornada {
  nombre: string;
  horaIngreso: string | null;
  horaSalida: string | null;
}

// Mismo criterio que el backend: sin horario cargado se asume que está trabajando.
export function trabajaA(op: OperarioJornada, hora: string): boolean {
  if (op.horaIngreso && hora < op.horaIngreso) return false;
  if (op.horaSalida && hora >= op.horaSalida) return false; // a la hora de salida ya no está
  return true;
}

export function horasEntre(ingreso: string | null, salida: string | null): { texto: string; minutos: number } | null {
  if (!ingreso || !salida) return null;
  const [h1, m1] = ingreso.split(':').map(Number);
  const [h2, m2] = salida.split(':').map(Number);
  const minutos = h2 * 60 + m2 - (h1 * 60 + m1);
  if (minutos <= 0) return null;
  return { minutos, texto: `${Math.floor(minutos / 60)} h ${String(minutos % 60).padStart(2, '0')} min` };
}
