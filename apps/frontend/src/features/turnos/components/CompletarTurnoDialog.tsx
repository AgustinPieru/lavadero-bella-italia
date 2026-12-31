import { useEffect, useState } from 'react';
import { Dialog, DialogTitle, DialogContent, DialogActions, Button, Typography } from '@mui/material';
import type { Turno } from '../api/useTurnos';
import { useJornada } from '../api/useJornada';
import OperariosField from './OperariosField';
import { separarOperarios, trabajaA, unirOperarios } from '@/lib/operarios';

interface Props {
  turno: Turno | null;
  onClose: () => void;
  onConfirm: (id: number, responsable: string) => void;
  saving?: boolean;
}

// Al completar un turno se puede anotar quién hizo el lavado (sale impreso en
// la orden de trabajo). Es opcional: se puede completar sin cargarlo.
export default function CompletarTurnoDialog({ turno, onClose, onConfirm, saving }: Props) {
  const [responsable, setResponsable] = useState<string[]>([]);
  const fecha = turno?.fecha.slice(0, 10) ?? '';
  const { data: jornada } = useJornada(fecha, !!turno);
  const nombresDia = (jornada?.operarios ?? []).map((o) => o.nombre);
  // Propuesta: quienes están trabajando a la hora del turno.
  const delDia = (jornada?.operarios ?? []).filter((o) => trabajaA(o, turno?.hora ?? '')).map((o) => o.nombre);

  // Si el turno no tiene responsable, se propone el de la jornada del día.
  useEffect(() => {
    const propio = separarOperarios(turno?.responsable);
    setResponsable(propio.length > 0 ? propio : delDia);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turno, jornada]);

  if (!turno) return null;

  const confirmar = () => onConfirm(turno.id, unirOperarios(responsable));

  return (
    <Dialog open onClose={onClose} maxWidth="xs" fullWidth>
      <DialogTitle>Completar turno</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" mb={2}>
          {turno.hora} · {turno.vehiculo.cliente.denominacion}
          {turno.vehiculo.patente ? ` · ${turno.vehiculo.patente}` : ''}
        </Typography>
        <OperariosField
          autoFocus
          value={responsable}
          onChange={setResponsable}
          options={[...new Set([...nombresDia, ...separarOperarios(turno.responsable)])]}
          helperText="Opcional. Podés elegir varios. Sale impreso en la orden de trabajo."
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
