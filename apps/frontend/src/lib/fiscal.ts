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

// Misma regla que apps/backend/src/lib/fiscal.ts (calcularCanal): efectivo →
// sin factura; transferencia → monotributo; cuenta corriente → responsable
// inscripto (empresa o particular). `facturar=false`
// fuerza "sin factura". Solo para mostrar en pantalla — el backend es el que decide.
export function calcularCanal(
  _esEmpresa: boolean, // ya no influye en la regla; se mantiene por compatibilidad de llamadas
  formaPago: FormaPago,
  facturar: boolean,
  canalManual?: CanalFiscal | null
): CanalFiscal {
  if (!facturar) return 'EFECTIVO';
  if (canalManual) return canalManual;
  if (formaPago === 'CONTADO' || formaPago === 'EFECTIVO') return 'EFECTIVO';
  if (formaPago === 'TRANSFERENCIA') return 'MONOTRIBUTO';
  return 'RESP_INSCRIPTO';
}
