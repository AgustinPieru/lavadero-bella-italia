import { useState } from 'react';
import { Dialog, DialogTitle, DialogContent, DialogActions, Button, TextField, Stack, List, ListItem, ListItemText, Switch, Alert } from '@mui/material';
import { useImputaciones, useCreateImputacion, useUpdateImputacion } from '../api/useEgresos';

interface Props {
  open: boolean;
  onClose: () => void;
}

// Catálogo de imputaciones = las columnas de la planilla de egresos del
// contador. Dar de baja = desactivar (no aparece al cargar un egreso nuevo,
// pero los egresos viejos conservan su imputación).
export default function ImputacionesDialog({ open, onClose }: Props) {
  const { data: imputaciones } = useImputaciones(true);
  const crear = useCreateImputacion();
  const actualizar = useUpdateImputacion();
  const [nombre, setNombre] = useState('');
  const [error, setError] = useState<string | null>(null);

  const mensaje = (e: unknown) => (e as { response?: { data?: { error?: string } } })?.response?.data?.error ?? 'No se pudo guardar';

  const handleAgregar = () => {
    if (!nombre.trim()) return;
    setError(null);
    crear.mutate(nombre, {
      onSuccess: () => setNombre(''),
      onError: (e) => setError(mensaje(e)),
    });
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Imputaciones</DialogTitle>
      <DialogContent>
        <Stack direction="row" spacing={1} mt={1}>
          <TextField label="Nueva imputación" value={nombre} onChange={(e) => setNombre(e.target.value)} size="small" fullWidth />
          <Button variant="contained" onClick={handleAgregar} disabled={!nombre.trim() || crear.isPending}>
            Agregar
          </Button>
        </Stack>
        {error && (
          <Alert severity="error" sx={{ mt: 1 }}>
            {error}
          </Alert>
        )}
        <List dense sx={{ mt: 1 }}>
          {(imputaciones ?? []).map((i) => (
            <ListItem
              key={i.id}
              secondaryAction={<Switch edge="end" checked={i.activo} onChange={(_, activo) => actualizar.mutate({ id: i.id, activo })} />}
            >
              <ListItemText primary={i.nombre} secondary={i.activo ? undefined : 'Inactiva'} />
            </ListItem>
          ))}
        </List>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose}>Cerrar</Button>
      </DialogActions>
    </Dialog>
  );
}
