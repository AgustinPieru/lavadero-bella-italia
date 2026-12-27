import type { FormaPago } from '@/features/turnos/api/useTurnos';

export type CanalFiscal = 'EFECTIVO' | 'MONOTRIBUTO' | 'RESP_INSCRIPTO';

export const CANAL_LABEL: Record<CanalFiscal, string> = {
  EFECTIVO: 'Efectivo',
  MONOTRIBUTO: 'Monotributo',
  RESP_INSCRIPTO: 'Resp. Inscripto',
};

export const CANAL_COLOR: Record<CanalFiscal, 'default' | 'info' | 'success'> = {
  EFECTIVO: 'default',
  MONOTRIBUTO: 'info',
  RESP_INSCRIPTO: 'success',
};

// Misma regla que apps/backend/src/lib/fiscal.ts (calcularCanal): empresa →
// responsable inscripto; particular por transferencia/crédito → monotributo;
// particular en efectivo/contado → sin factura. `facturar=false` fuerza
// "sin factura". Solo para mostrar en pantalla — el backend es el que decide.
export function calcularCanal(esEmpresa: boolean, formaPago: FormaPago, facturar: boolean): CanalFiscal {
  if (!facturar) return 'EFECTIVO';
  if (esEmpresa) return 'RESP_INSCRIPTO';
  if (formaPago === 'TRANSFERENCIA' || formaPago === 'CUENTA_CORRIENTE') return 'MONOTRIBUTO';
  return 'EFECTIVO';
}
