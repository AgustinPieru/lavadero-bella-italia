import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import api from '@/lib/axios';
import type { OperarioJornada } from '@/lib/operarios';

export interface Jornada {
  operarios: OperarioJornada[];
}

export function useJornada(fecha: string, enabled = true) {
  return useQuery({
    queryKey: ['jornada', fecha],
    enabled,
    queryFn: async () => (await api.get<Jornada>('/jornada', { params: { fecha } })).data,
  });
}

export function useGuardarJornada(fecha: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (operarios: OperarioJornada[]) => (await api.put<Jornada>('/jornada', { fecha, operarios })).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['jornada', fecha] }),
  });
}
