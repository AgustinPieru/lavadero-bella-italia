import { useEffect, useState } from 'react';
import { Alert, Autocomplete, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Stack, TextField, Typography } from '@mui/material';
import { Add as AddIcon, DeleteOutline as DeleteIcon } from '@mui/icons-material';
import { horasEntre, type OperarioJornada } from '@/lib/operarios';
import { useGuardarJornada, useJornada } from '../api/useJornada';

interface Props {
  open: boolean;
  onClose: () => void;
  fecha: string;
  fechaLabel: string;
  // Responsables ya cargados en los turnos del día: se ofrecen como sugerencia.
  sugeridos: string[];
}

const vacio = (base?: OperarioJornada): OperarioJornada => ({ nombre: '', horaIngreso: base?.horaIngreso ?? '', horaSalida: base?.horaSalida ?? '' });

// Quiénes trabajan el día y a qué hora entra y sale cada uno (pueden ser
// horarios distintos). Sale en la planilla de control diario y sirve para
// calcular el pago. Responsable y operario son lo mismo.
export default function JornadaDialog({ open, onClose, fecha, fechaLabel, sugeridos }: Props) {
  const { data, isLoading } = useJornada(fecha, open);
  const guardar = useGuardarJornada(fecha);
  const [filas, setFilas] = useState<OperarioJornada[]>([]);

  useEffect(() => {
    if (!open || !data) return;
    setFilas(data.operarios.length > 0 ? data.operarios.map((o) => ({ ...o, horaIngreso: o.horaIngreso ?? '', horaSalida: o.horaSalida ?? '' })) : sugeridos.length > 0 ? sugeridos.map((n) => ({ ...vacio(), nombre: n })) : [vacio()]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, data]);

  const cambiar = (i: number, parche: Partial<OperarioJornada>) => setFilas((fs) => fs.map((f, k) => (k === i ? { ...f, ...parche } : f)));
  const agregar = () => setFilas((fs) => [...fs, vacio(fs[fs.length - 1])]); // copia el horario del anterior
  const quitar = (i: number) => setFilas((fs) => fs.filter((_, k) => k !== i));

  const validas = filas.filter((f) => f.nombre.trim());
  const totalMin = validas.reduce((acc, f) => acc + (horasEntre(f.horaIngreso, f.horaSalida)?.minutos ?? 0), 0);

  const onSave = () =>
    guardar.mutate(
      validas.map((f) => ({ nombre: f.nombre.trim(), horaIngreso: f.horaIngreso || null, horaSalida: f.horaSalida || null })),
      { onSuccess: onClose }
    );

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Horarios del día</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" mb={2}>
          {fechaLabel}. Cargá quién trabaja y a qué hora entra y sale cada uno. Sale en la planilla diaria.
        </Typography>
        <Stack spacing={1.5} mt={1}>
          {filas.map((f, i) => {
            const h = horasEntre(f.horaIngreso, f.horaSalida);
            const invalida = !!f.horaIngreso && !!f.horaSalida && !h;
            return (
              <Stack key={i} direction="row" spacing={1.5} alignItems="flex-start">
                <Autocomplete
                  freeSolo
                  autoSelect
                  sx={{ flex: 2 }}
                  options={sugeridos}
                  inputValue={f.nombre}
                  onInputChange={(_, v) => cambiar(i, { nombre: v })}
                  renderInput={(params) => <TextField {...params} label="Responsable / operario" placeholder="Apellido, Nombre" InputLabelProps={{ shrink: true }} />}
                />
                <TextField sx={{ flex: 1 }} type="time" label="Ingreso" value={f.horaIngreso ?? ''} onChange={(e) => cambiar(i, { horaIngreso: e.target.value })} InputLabelProps={{ shrink: true }} />
                <TextField sx={{ flex: 1 }} type="time" label="Salida" value={f.horaSalida ?? ''} onChange={(e) => cambiar(i, { horaSalida: e.target.value })} InputLabelProps={{ shrink: true }} error={invalida} helperText={invalida ? 'Anterior al ingreso' : h?.texto ?? ' '} />
                <IconButton onClick={() => quitar(i)} title="Quitar" disabled={filas.length === 1 && !f.nombre} sx={{ mt: 0.5 }}>
                  <DeleteIcon />
                </IconButton>
              </Stack>
            );
          })}
          <Box>
            <Button startIcon={<AddIcon />} onClick={agregar} disabled={isLoading}>
              Agregar operario
            </Button>
          </Box>
          {totalMin > 0 && <Chip label={`Total de horas del día: ${Math.floor(totalMin / 60)} h ${String(totalMin % 60).padStart(2, '0')} min`} color="primary" variant="outlined" sx={{ alignSelf: 'flex-start' }} />}
          {guardar.isError && <Alert severity="error">No se pudo guardar. Revisá los datos e intentá de nuevo.</Alert>}
        </Stack>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button onClick={onClose}>Cancelar</Button>
        <Button variant="contained" onClick={onSave} disabled={guardar.isPending || isLoading}>
          Guardar
        </Button>
      </DialogActions>
    </Dialog>
  );
}
