import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/axios';
import type { Cliente, Vehiculo } from '@/features/clientes/api/useClientes';
import type { Servicio } from '@/features/servicios/api/useServicios';

export type Linea = 'A' | 'B';
export type EstadoTurno = 'RESERVADO' | 'COMPLETADO' | 'CANCELADO';
export type FormaPago = 'CONTADO' | 'TRANSFERENCIA' | 'EFECTIVO' | 'CUENTA_CORRIENTE';

export interface Turno {
  id: number;
  fecha: string;
  hora: string;
  linea: Linea;
  vehiculoId: number;
  servicioId: number;
  precioNeto: number; // ya con el descuento de empresa aplicado, calculado al crear/editar
  estado: EstadoTurno;
  formaPago: FormaPago;
  pagado: boolean;
  facturar: boolean;
  canalManual: 'MONOTRIBUTO' | 'RESP_INSCRIPTO' | null; // null = automático
  facturaId: number | null; // null hasta que el cierre diario lo factura
  numeroOrden: number | null; // N° de orden de trabajo, asignado en el cierre diario
  responsable: string | null; // quién hizo el lavado (texto libre, opcional)
  vehiculo: Vehiculo & { cliente: Cliente };
  servicio: Servicio;
}

export interface TurnoInput {
  fecha: string;
  hora: string;
  linea: Linea;
  vehiculoId: number;
  servicioId: number;
  formaPago: FormaPago;
  pagado: boolean;
  facturar: boolean;
  responsable?: string;
}

function turnosKey(fecha: string) {
  return ['turnos', fecha] as const;
}

export function useTurnosDelDia(fecha: string) {
  return useQuery({
    queryKey: turnosKey(fecha),
    queryFn: async () => (await api.get<Turno[]>('/turnos', { params: { fecha } })).data,
  });
}

function useInvalidateTurnos(fecha: string) {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: turnosKey(fecha) });
}

export function useCreateTurno(fecha: string) {
  const invalidate = useInvalidateTurnos(fecha);
  return useMutation({
    mutationFn: async (data: TurnoInput) => (await api.post<Turno>('/turnos', data)).data,
    onSuccess: invalidate,
  });
}

export function useUpdateTurno(fecha: string) {
  const invalidate = useInvalidateTurnos(fecha);
  return useMutation({
    mutationFn: async ({ id, data }: { id: number; data: Omit<TurnoInput, 'fecha'> }) =>
      (await api.put<Turno>(`/turnos/${id}`, data)).data,
    onSuccess: invalidate,
  });
}

function useTurnoAction(fecha: string, action: string) {
  const invalidate = useInvalidateTurnos(fecha);
  return useMutation({
    mutationFn: async (id: number) => (await api.patch<Turno>(`/turnos/${id}/${action}`)).data,
    onSuccess: invalidate,
  });
}

// Completar acepta un responsable opcional: si va vacío, el turno se completa
// igual (no bloquea).
export function useCompletarTurno(fecha: string) {
  const invalidate = useInvalidateTurnos(fecha);
  return useMutation({
    mutationFn: async ({ id, responsable }: { id: number; responsable?: string }) =>
      (await api.patch<Turno>(`/turnos/${id}/completar`, { responsable })).data,
    onSuccess: invalidate,
  });
}
export function useReabrirTurno(fecha: string) {
  return useTurnoAction(fecha, 'reabrir');
}
export function useCancelarTurno(fecha: string) {
  return useTurnoAction(fecha, 'cancelar');
}
export function useTogglePago(fecha: string) {
  return useTurnoAction(fecha, 'pago');
}
// canal=null vuelve al cálculo automático.
export function useSetCanalFiscal(fecha: string) {
  const invalidate = useInvalidateTurnos(fecha);
  return useMutation({
    mutationFn: async ({ id, canal }: { id: number; canal: 'EFECTIVO' | 'MONOTRIBUTO' | 'RESP_INSCRIPTO' | null }) =>
      (await api.patch<Turno>(`/turnos/${id}/canal-fiscal`, { canal })).data,
    onSuccess: invalidate,
  });
}
export function useToggleFacturar(fecha: string) {
  return useTurnoAction(fecha, 'facturar');
}
