import { useMutation, useQuery } from '@tanstack/react-query';
import api from '@/lib/axios';
import { descargarArchivo } from '@/lib/download';

export interface Reporte {
  lavadosPorDia: { label: string; cantidad: number }[];
  ingresos: number;
  ivaTotal: number;
  egresosTotal: number;
  manoDeObraTotal: number;
  gastosTotal: number;
  egresosPorImputacion: Record<string, number>;
  porFormaPago: Record<string, { cantidad: number; monto: number }>;
  topClientes: { nombre: string; esEmpresa: boolean; lavados: number; monto: number }[];
  camiones: number;
  autos: number;
  totalCount: number;
  completadosCount: number;
  canceladosCount: number;
}

export function useReporte(desde: string, hasta: string) {
  return useQuery({
    queryKey: ['reporte', desde, hasta],
    queryFn: async () => (await api.get<Reporte>('/reportes', { params: { desde, hasta } })).data,
    enabled: !!desde && !!hasta,
  });
}

export function useDescargarReportePdf() {
  return useMutation({
    mutationFn: async ({ desde, hasta }: { desde: string; hasta: string }) => {
      const res = await api.get('/reportes/pdf', { params: { desde, hasta }, responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `reporte-${desde}-a-${hasta}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    },
  });
}

export interface FilaPlanilla {
  orden: number;
  fecha: string;
  ordenDesde: number | null;
  ordenHasta: number | null;
  cantidad: number;
  efectivo: number;
  monotributo: number;
  riNeto: number;
  ivaDf: number;
  total: number;
  subtotalSemana: number | null;
}

export interface PlanillaMensual {
  mes: string;
  filas: FilaPlanilla[];
  totales: { cantidad: number; efectivo: number; monotributo: number; riNeto: number; ivaDf: number; total: number };
  porcentajes: { efectivo: number; monotributo: number; riNeto: number };
  ventaMensual: number;
  ventaDiaria: number;
  ventaPorUnidad: number;
}

export function usePlanillaMensual(mes: string) {
  return useQuery({
    queryKey: ['planilla-mensual', mes],
    queryFn: async () => (await api.get<PlanillaMensual>('/reportes/planilla-mensual', { params: { mes } })).data,
    enabled: /^\d{4}-\d{2}$/.test(mes),
  });
}

export function useDescargarPlanillaXlsx() {
  return useMutation({
    mutationFn: async (mes: string) => {
      const res = await api.get('/reportes/planilla-mensual.xlsx', { params: { mes }, responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `planilla-ventas-${mes}.xlsx`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    },
  });
}

// Planilla de control - trabajos diarios (Excel) del día elegido.
export function useDescargarControlDiarioXlsx() {
  return useMutation({
    mutationFn: async (fecha: string) => descargarArchivo('/reportes/control-diario.xlsx', { fecha }, `control-diario-${fecha}.xlsx`),
  });
}
