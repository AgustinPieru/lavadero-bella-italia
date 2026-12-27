import { useEffect, useState } from 'react';
import { Dialog, DialogTitle, DialogContent, DialogActions, Button, TextField, Typography } from '@mui/material';
import type { Turno } from '../api/useTurnos';

interface Props {
  turno: Turno | null;
  onClose: () => void;
  onConfirm: (id: number, responsable: string) => void;
  saving?: boolean;
}

// Al completar un turno se puede anotar quién hizo el lavado (sale impreso en
// la orden de trabajo). Es opcional: se puede completar sin cargarlo.
export default function CompletarTurnoDialog({ turno, onClose, onConfirm, saving }: Props) {
  const [responsable, setResponsable] = useState('');

  useEffect(() => {
    setResponsable(turno?.responsable ?? '');
  }, [turno]);

  if (!turno) return null;

  const confirmar = () => onConfirm(turno.id, responsable);

  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Completar turno</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" mb={2}>
          {turno.hora} · {turno.vehiculo.cliente.denominacion}
          {turno.vehiculo.patente ? ` · ${turno.vehiculo.patente}` : ''}
        </Typography>
        <TextField
          autoFocus
          fullWidth
          label="Responsable del servicio"
          placeholder="Apellido y nombre"
          helperText="Opcional. Sale impreso en la orden de trabajo."
          value={responsable}
          onChange={(e) => setResponsable(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && !saving && confirmar()}
          inputProps={{ maxLength: 120 }}
          InputLabelProps={{ shrink: true }}
        />
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose}>Cancelar</Button>
        <Button variant="contained" onClick={confirmar} disabled={saving}>
          Completar
        </Button>
      </DialogActions>
    </Dialog>
  );
}
