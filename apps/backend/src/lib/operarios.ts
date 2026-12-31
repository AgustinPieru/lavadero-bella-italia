// Un turno puede tener varios operarios. Se guardan en Turno.responsable como
// texto unido con " / " (así la orden de trabajo y los reportes lo muestran
// tal cual, sin cambiar el modelo).
export const SEP_OPERARIOS = ' / ';

export function separarOperarios(valor: string | null | undefined): string[] {
  return (valor ?? '').split('/').map((s) => s.trim()).filter(Boolean);
}

export function unirOperarios(nombres: string[]): string {
  return [...new Set(nombres.map((n) => n.replace(/\//g, '-').trim()).filter(Boolean))].join(SEP_OPERARIOS);
}

export interface OperarioJornada {
  nombre: string;
  horaIngreso: string | null;
  horaSalida: string | null;
}

// ¿El operario está trabajando a esa hora ('HH:MM')? Sin horario cargado se
// asume que sí (no hay con qué descartarlo).
export function trabajaA(op: OperarioJornada, hora: string): boolean {
  if (op.horaIngreso && hora < op.horaIngreso) return false;
  if (op.horaSalida && hora >= op.horaSalida) return false; // a la hora de salida ya no está
  return true;
}
