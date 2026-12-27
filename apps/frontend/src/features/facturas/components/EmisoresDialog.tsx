import { useEffect, useState } from 'react';
import { Box, Dialog, DialogTitle, DialogContent, DialogActions, Button, TextField, Stack, Typography, Alert, Divider } from '@mui/material';
import { useEmisores, useGuardarEmisor, CondicionFiscal } from '../api/useFacturas';

interface Props {
  open: boolean;
  onClose: () => void;
}

interface Form {
  nombre: string;
  cuit: string;
  puntoVenta: string;
}

const VACIO: Form = { nombre: '', cuit: '', puntoVenta: '' };

const SECCIONES: { condicion: CondicionFiscal; titulo: string; detalle: string }[] = [
  { condicion: 'MONOTRIBUTO', titulo: 'Monotributista', detalle: 'Factura las transferencias de particulares (Factura C, sin IVA).' },
  { condicion: 'RESP_INSCRIPTO', titulo: 'Responsable inscripto', detalle: 'Factura todo lo de empresas (Factura A, neto + 21% de IVA).' },
];

// Los dos socios que facturan, cada uno con su propio CUIL/CUIT y punto de
// venta. El certificado de ARCA de cada uno se configura por variables de
// entorno en el servidor (ver apps/backend/src/lib/arca/config.ts).
export default function EmisoresDialog({ open, onClose }: Props) {
  const { data: emisores } = useEmisores();
  const guardar = useGuardarEmisor();
  const [forms, setForms] = useState<Record<CondicionFiscal, Form>>({ MONOTRIBUTO: VACIO, RESP_INSCRIPTO: VACIO });
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !emisores) return;
    setForms({
      MONOTRIBUTO: toForm(emisores.find((e) => e.condicion === 'MONOTRIBUTO')),
      RESP_INSCRIPTO: toForm(emisores.find((e) => e.condicion === 'RESP_INSCRIPTO')),
    });
    setError(null);
  }, [open, emisores]);

  const set = (c: CondicionFiscal, campo: keyof Form, valor: string) => setForms((f) => ({ ...f, [c]: { ...f[c], [campo]: valor } }));

  const handleGuardar = async () => {
    setError(null);
    try {
      for (const { condicion } of SECCIONES) {
        const f = forms[condicion];
        if (!f.nombre.trim() && !f.cuit.trim()) continue; // sección sin completar: se saltea
        await guardar.mutateAsync({
          condicion,
          nombre: f.nombre,
          cuit: f.cuit,
          puntoVenta: f.puntoVenta ? Number(f.puntoVenta) : null,
        });
      }
      onClose();
    } catch (e) {
      setError((e as { response?: { data?: { error?: string } } })?.response?.data?.error ?? 'No se pudo guardar');
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Emisores (socios que facturan)</DialogTitle>
      <DialogContent>
        <Stack spacing={2} mt={1}>
          {SECCIONES.map((s, i) => (
            <Stack key={s.condicion} spacing={1.5}>
              {i > 0 && <Divider />}
              <Box>
                <Typography fontWeight={700}>{s.titulo}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {s.detalle}
                </Typography>
              </Box>
              <TextField label="Nombre / razón social" value={forms[s.condicion].nombre} onChange={(e) => set(s.condicion, 'nombre', e.target.value)} fullWidth />
              <Stack direction="row" spacing={2}>
                <TextField label="CUIL / CUIT" value={forms[s.condicion].cuit} onChange={(e) => set(s.condicion, 'cuit', e.target.value)} fullWidth />
                <TextField
                  label="Punto de venta"
                  type="number"
                  value={forms[s.condicion].puntoVenta}
                  onChange={(e) => set(s.condicion, 'puntoVenta', e.target.value)}
                  sx={{ maxWidth: 160 }}
                />
              </Stack>
            </Stack>
          ))}
          {error && <Alert severity="error">{error}</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose}>Cancelar</Button>
        <Button variant="contained" onClick={handleGuardar} disabled={guardar.isPending}>
          Guardar
        </Button>
      </DialogActions>
    </Dialog>
  );
}

function toForm(e?: { nombre: string; cuit: string; puntoVenta: number | null }): Form {
  return e ? { nombre: e.nombre, cuit: e.cuit, puntoVenta: e.puntoVenta?.toString() ?? '' } : VACIO;
}
