import api from '@/lib/axios';

// Baja un archivo del backend (responseType blob) y lo entrega al navegador.
export async function descargarArchivo(url: string, params: Record<string, string>, nombre: string): Promise<void> {
  const res = await api.get(url, { params, responseType: 'blob' });
  const href = URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = href;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(href);
}
