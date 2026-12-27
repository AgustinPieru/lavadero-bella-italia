import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/axios';
import { descargarArchivo } from '@/lib/download';
import type { MedioPago } from '@/features/caja/api/useCaja';

export type OrigenEgreso = 'LIBRO_IVA' | 'CAJA' | 'CAJA_EST';

export interface Imputacion {
  id: number;
  nombre: string;
  orden: number;
  activo: boolean;
}

export interface Egreso {
  id: number;
  fecha: string;
  proveedor: string;
  origen: OrigenEgreso;
  imputacionId: number;
  imputacion: Imputacion;
  monto: number;
  descripcion: string | null;
  medioPago: MedioPago | null;
}

export interface EgresoInput {
  fecha: string;
  proveedor: string;
  origen: OrigenEgreso;
  imputacionId: number;
  monto: number;
  descripcion?: string;
  medioPago: MedioPago;
}

export function useEgresosDelMes(mes: string) {
  return useQuery({
    queryKey: ['egresos', mes],
    queryFn: async () => (await api.get<Egreso[]>('/egresos', { params: { mes } })).data,
  });
}

// Los egresos mueven la caja y la ganancia de Reportes.
function useInvalidarEgresos() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['egresos'] });
    qc.invalidateQueries({ queryKey: ['caja'] });
    qc.invalidateQueries({ queryKey: ['reporte'] });
  };
}

export function useCreateEgreso() {
  const invalidar = useInvalidarEgresos();
  return useMutation({
    mutationFn: async (data: EgresoInput) => (await api.post<Egreso>('/egresos', data)).data,
    onSuccess: invalidar,
  });
}

export function useDeleteEgreso() {
  const invalidar = useInvalidarEgresos();
  return useMutation({
    mutationFn: async (id: number) => api.delete(`/egresos/${id}`),
    onSuccess: invalidar,
  });
}

export function useImputaciones(incluirInactivas = false) {
  return useQuery({
    queryKey: ['imputaciones', incluirInactivas],
    queryFn: async () => (await api.get<Imputacion[]>('/egresos/imputaciones', { params: { incluirInactivas } })).data,
  });
}

export function useCreateImputacion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (nombre: string) => (await api.post<Imputacion>('/egresos/imputaciones', { nombre })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['imputaciones'] }),
  });
}

export function useUpdateImputacion() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...data }: { id: number; nombre?: string; activo?: boolean }) =>
      (await api.patch<Imputacion>(`/egresos/imputaciones/${id}`, data)).data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['imputaciones'] });
      qc.invalidateQueries({ queryKey: ['egresos'] });
    },
  });
}

export function useDescargarEgresosXlsx() {
  return useMutation({
    mutationFn: async (mes: string) => descargarArchivo('/reportes/egresos-mensual.xlsx', { mes }, `imputacion-egresos-${mes}.xlsx`),
  });
}
