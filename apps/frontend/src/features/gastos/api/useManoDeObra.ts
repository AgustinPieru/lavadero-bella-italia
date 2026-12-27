import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/axios';
import { descargarArchivo } from '@/lib/download';
import type { MedioPago } from '@/features/caja/api/useCaja';

export interface ManoDeObra {
  id: number;
  periodo: string; // YYYY-MM
  dotacion: string;
  sueldoNeto: number;
  cargasSociales: number;
  adicionales: number;
  total: number;
  fechaPago: string;
  medioPago: MedioPago;
}

export interface ManoDeObraInput {
  periodo: string;
  dotacion: string;
  sueldoNeto: number;
  cargasSociales: number;
  adicionales: number;
  fechaPago: string;
  medioPago: MedioPago;
}

export function useManoDeObra(desde: string, hasta: string) {
  return useQuery({
    queryKey: ['mano-de-obra', desde, hasta],
    queryFn: async () => (await api.get<ManoDeObra[]>('/mano-de-obra', { params: { desde, hasta } })).data,
    enabled: !!desde && !!hasta,
  });
}

function useInvalidarManoDeObra() {
  const qc = useQueryClient();
  return () => {
    qc.invalidateQueries({ queryKey: ['mano-de-obra'] });
    qc.invalidateQueries({ queryKey: ['caja'] });
    qc.invalidateQueries({ queryKey: ['reporte'] });
  };
}

export function useGuardarManoDeObra() {
  const invalidar = useInvalidarManoDeObra();
  return useMutation({
    mutationFn: async ({ id, ...data }: ManoDeObraInput & { id?: number }) =>
      id ? (await api.put<ManoDeObra>(`/mano-de-obra/${id}`, data)).data : (await api.post<ManoDeObra>('/mano-de-obra', data)).data,
    onSuccess: invalidar,
  });
}

export function useDeleteManoDeObra() {
  const invalidar = useInvalidarManoDeObra();
  return useMutation({
    mutationFn: async (id: number) => api.delete(`/mano-de-obra/${id}`),
    onSuccess: invalidar,
  });
}

export function useDescargarManoDeObraXlsx() {
  return useMutation({
    mutationFn: async ({ desde, hasta }: { desde: string; hasta: string }) =>
      descargarArchivo('/reportes/mano-de-obra.xlsx', { desde, hasta }, `mano-de-obra-${desde}-a-${hasta}.xlsx`),
  });
}
