const MES_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

export function validarMes(mes: string | undefined): string {
  if (!mes || !MES_RE.test(mes)) {
    throw { status: 422, message: 'Mes inválido (formato YYYY-MM)', code: 'VALIDATION_ERROR' };
  }
  return mes;
}

// Primer y último día del mes ('YYYY-MM'), como fechas UTC (@db.Date).
export function rangoDeMes(mes: string): { desde: Date; hasta: Date } {
  const [anio, m] = validarMes(mes).split('-').map(Number);
  return { desde: new Date(Date.UTC(anio, m - 1, 1)), hasta: new Date(Date.UTC(anio, m, 0)) };
}

// Como las escribe el contador en sus planillas: "jul-25", "sept-25".
const MES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];

export function etiquetaMes(mes: string): string {
  const [anio, m] = validarMes(mes).split('-').map(Number);
  return `${MES_CORTO[m - 1]}-${String(anio).slice(2)}`;
}

export function parseFecha(fecha: string): Date {
  return new Date(`${fecha}T00:00:00.000Z`);
}
