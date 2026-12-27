import { CanalFiscal, FormaPago } from '@prisma/client';
import { redondear2 } from './money';

export const IVA_TASA = 0.21;

export interface DatosFiscalesTurno {
  esEmpresa: boolean;
  formaPago: FormaPago;
  // false = excepción manual "se cobra pero no se emite comprobante".
  facturar: boolean;
}

// Única fuente de verdad de la regla del contador:
//  - Empresas: SIEMPRE responsable inscripto (neto + IVA 21% discriminado),
//    sin importar cómo paguen (incluida cuenta corriente).
//  - Particulares que pagan por transferencia (o a crédito): monotributo,
//    sin IVA.
//  - Particulares que pagan en efectivo/contado: sin factura ni IVA.
// `facturar=false` fuerza EFECTIVO (sin comprobante) como excepción manual.
export function calcularCanal({ esEmpresa, formaPago, facturar }: DatosFiscalesTurno): CanalFiscal {
  if (!facturar) return 'EFECTIVO';
  if (esEmpresa) return 'RESP_INSCRIPTO';
  if (formaPago === 'TRANSFERENCIA' || formaPago === 'CUENTA_CORRIENTE') return 'MONOTRIBUTO';
  return 'EFECTIVO';
}

export function ivaDeNeto(canal: CanalFiscal, neto: number): number {
  return canal === 'RESP_INSCRIPTO' ? redondear2(neto * IVA_TASA) : 0;
}

// Lo que efectivamente paga el cliente: el neto más el IVA solo en RI.
export function totalDeNeto(canal: CanalFiscal, neto: number): number {
  return redondear2(neto + ivaDeNeto(canal, neto));
}
