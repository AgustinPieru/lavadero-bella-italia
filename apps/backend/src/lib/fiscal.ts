import { CanalFiscal, FormaPago } from '@prisma/client';
import { redondear2 } from './money';

export const IVA_TASA = 0.21;

export interface DatosFiscalesTurno {
  esEmpresa: boolean;
  formaPago: FormaPago;
  // false = excepción manual "se cobra pero no se emite comprobante".
  facturar: boolean;
  // Canal elegido a mano para este turno (MONOTRIBUTO / RESP_INSCRIPTO). Pisa la regla automática.
  canalManual?: CanalFiscal | null;
}

// Única fuente de verdad de la regla del contador:
//  - Efectivo/contado: SIEMPRE sin factura ni IVA (también las empresas).
//  - Transferencia: SIEMPRE monotributo, sin IVA (también las empresas).
//  - Cuenta corriente: SIEMPRE responsable inscripto (neto + IVA 21%
//    discriminado), sea empresa o particular.
// Excepciones manuales: `facturar=false` fuerza EFECTIVO (sin comprobante) y
// `canalManual` fuerza MONOTRIBUTO o RESP_INSCRIPTO.
export function calcularCanal({ formaPago, facturar, canalManual }: DatosFiscalesTurno): CanalFiscal {
  if (!facturar) return 'EFECTIVO';
  if (canalManual) return canalManual;
  if (formaPago === 'CONTADO' || formaPago === 'EFECTIVO') return 'EFECTIVO';
  if (formaPago === 'TRANSFERENCIA') return 'MONOTRIBUTO';
  return 'RESP_INSCRIPTO';
}

export function ivaDeNeto(canal: CanalFiscal, neto: number): number {
  return canal === 'RESP_INSCRIPTO' ? redondear2(neto * IVA_TASA) : 0;
}

// Lo que efectivamente paga el cliente: el neto más el IVA solo en RI.
export function totalDeNeto(canal: CanalFiscal, neto: number): number {
  return redondear2(neto + ivaDeNeto(canal, neto));
}
