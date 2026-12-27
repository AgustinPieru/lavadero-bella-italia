import { useState } from 'react';
import {
  Alert, Box, Button, Card, CardContent, CircularProgress, IconButton, InputAdornment, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { Delete as DeleteIcon, Download as DownloadIcon, Edit as EditIcon } from '@mui/icons-material';
import { useManoDeObra, useGuardarManoDeObra, useDeleteManoDeObra, useDescargarManoDeObraXlsx, ManoDeObra } from '../api/useManoDeObra';
import type { MedioPago } from '@/features/caja/api/useCaja';
import { isoDate, formatPesos } from '@/lib/format';
import { col, formGridSx, sinSpinner } from './formLayout';

const PESOS_PROPS = {
  InputProps: { startAdornment: <InputAdornment position="start">$</InputAdornment> },
  inputProps: { step: '0.01', min: 0 },
  InputLabelProps: { shrink: true },
  placeholder: '0,00',
};
const MEDIO_LABEL: Record<MedioPago, string> = { EFECTIVO: 'Efectivo', CUENTA: 'Cuenta' };
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];

function etiqueta(periodo: string): string {
  const [y, m] = periodo.split('-').map(Number);
  return `${MESES[m - 1]}-${String(y).slice(2)}`;
}

function hace12Meses(): string {
  const d = new Date();
  d.setMonth(d.getMonth() - 12);
  return isoDate(d).slice(0, 7);
}

// Un registro por mes: sueldo neto + cargas sociales + adicionales. Resta de
// la caja en la fecha de pago y entra en la ganancia de Reportes.
export default function ManoDeObraTab() {
  const hoy = isoDate(new Date());
  const [desde, setDesde] = useState(hace12Meses());
  const [hasta, setHasta] = useState(hoy.slice(0, 7));

  const [editId, setEditId] = useState<number | undefined>(undefined);
  const [periodo, setPeriodo] = useState(hoy.slice(0, 7));
  const [dotacion, setDotacion] = useState('');
  const [sueldoNeto, setSueldoNeto] = useState('');
  const [cargas, setCargas] = useState('');
  const [adicionales, setAdicionales] = useState('');
  const [fechaPago, setFechaPago] = useState(hoy);
  const [medioPago, setMedioPago] = useState<MedioPago>('CUENTA');
  const [error, setError] = useState<string | null>(null);

  const { data: filas, isLoading } = useManoDeObra(desde, hasta);
  const guardar = useGuardarManoDeObra();
  const borrar = useDeleteManoDeObra();
  const descargar = useDescargarManoDeObraXlsx();

  const num = (v: string) => parseFloat(v) || 0;
  const totalForm = num(sueldoNeto) + num(cargas) + num(adicionales);
  const valido = !!periodo && !!dotacion.trim() && !!sueldoNeto && !!fechaPago;

  const limpiar = () => {
    setEditId(undefined);
    setDotacion('');
    setSueldoNeto('');
    setCargas('');
    setAdicionales('');
    setError(null);
  };

  const handleEditar = (f: ManoDeObra) => {
    setEditId(f.id);
    setPeriodo(f.periodo);
    setDotacion(f.dotacion);
    setSueldoNeto(String(f.sueldoNeto));
    setCargas(String(f.cargasSociales));
    setAdicionales(String(f.adicionales));
    setFechaPago(f.fechaPago.slice(0, 10));
    setMedioPago(f.medioPago);
    setError(null);
  };

  const handleGuardar = () => {
    setError(null);
    guardar.mutate(
      { id: editId, periodo, dotacion, sueldoNeto: num(sueldoNeto), cargasSociales: num(cargas), adicionales: num(adicionales), fechaPago, medioPago },
      {
        onSuccess: limpiar,
        onError: (e) => setError((e as { response?: { data?: { error?: string } } })?.response?.data?.error ?? 'No se pudo guardar'),
      }
    );
  };

  return (
    <Box>
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography fontWeight={700} mb={2}>
            {editId ? 'Editar mes' : 'Cargar mano de obra del mes'}
          </Typography>
          <Box sx={{ ...formGridSx, ...sinSpinner }}>
            <TextField
              label="Mes"
              type="month"
              size="small"
              fullWidth
              value={periodo}
              onChange={(e) => setPeriodo(e.target.value)}
              InputLabelProps={{ shrink: true }}
              sx={col(3)}
            />
            <TextField
              label="Dotación"
              size="small"
              fullWidth
              value={dotacion}
              onChange={(e) => setDotacion(e.target.value)}
              placeholder="Ej: 2 OPERARIOS"
              helperText="Cantidad de operarios del mes (ej. 2/3 OPERARIOS)"
              InputLabelProps={{ shrink: true }}
              sx={col(3)}
            />
            <TextField
              label="Fecha de pago"
              type="date"
              size="small"
              fullWidth
              value={fechaPago}
              onChange={(e) => setFechaPago(e.target.value)}
              InputLabelProps={{ shrink: true }}
              sx={col(3)}
            />
            <TextField
              select
              label="Medio de pago"
              size="small"
              fullWidth
              value={medioPago}
              onChange={(e) => setMedioPago(e.target.value as MedioPago)}
              sx={col(3)}
            >
              {Object.entries(MEDIO_LABEL).map(([v, l]) => (
                <MenuItem key={v} value={v}>
                  {l}
                </MenuItem>
              ))}
            </TextField>

            <TextField label="Sueldo neto" type="number" size="small" fullWidth value={sueldoNeto} onChange={(e) => setSueldoNeto(e.target.value)} {...PESOS_PROPS} sx={col(3)} />
            <TextField label="Cargas sociales" type="number" size="small" fullWidth value={cargas} onChange={(e) => setCargas(e.target.value)} {...PESOS_PROPS} sx={col(3)} />
            <TextField label="Adicionales" type="number" size="small" fullWidth value={adicionales} onChange={(e) => setAdicionales(e.target.value)} {...PESOS_PROPS} sx={col(3)} />
            <Box
              sx={{
                ...col(3),
                alignSelf: 'stretch',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'center',
                px: 2,
                py: 0.5,
                borderRadius: 1,
                bgcolor: 'action.hover',
              }}
            >
              <Typography variant="caption" color="text.secondary">
                Total del mes
              </Typography>
              <Typography variant="h6" fontWeight={800} lineHeight={1.2}>
                {formatPesos(totalForm)}
              </Typography>
            </Box>
          </Box>

          {error && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {error}
            </Alert>
          )}
          <Stack direction="row" spacing={1} justifyContent="flex-end" mt={2}>
            {editId && <Button onClick={limpiar}>Cancelar</Button>}
            <Button variant="contained" onClick={handleGuardar} disabled={!valido || guardar.isPending}>
              {editId ? 'Guardar cambios' : 'Agregar'}
            </Button>
          </Stack>
        </CardContent>
      </Card>

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} justifyContent="space-between" mb={2}>
        <Stack direction="row" spacing={1.5}>
          <TextField label="Desde" type="month" size="small" sx={{ width: 210 }} value={desde} onChange={(e) => setDesde(e.target.value)} InputLabelProps={{ shrink: true }} />
          <TextField label="Hasta" type="month" size="small" sx={{ width: 210 }} value={hasta} onChange={(e) => setHasta(e.target.value)} InputLabelProps={{ shrink: true }} />
        </Stack>
        <Button variant="outlined" startIcon={<DownloadIcon />} onClick={() => descargar.mutate({ desde, hasta })} disabled={descargar.isPending || !desde || !hasta}>
          Exportar Excel
        </Button>
      </Stack>

      {isLoading || !filas ? (
        <Box display="flex" justifyContent="center" py={6}>
          <CircularProgress />
        </Box>
      ) : (
        <Card>
          <CardContent sx={{ p: 0, '&:last-child': { pb: 0 } }}>
            {filas.length === 0 ? (
              <Box py={6} textAlign="center" color="text.secondary">
                No hay mano de obra cargada en este rango.
              </Box>
            ) : (
              <Box sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Mes</TableCell>
                      <TableCell>Dotación</TableCell>
                      <TableCell align="right">Sueldo neto</TableCell>
                      <TableCell align="right">L. sociales</TableCell>
                      <TableCell align="right">Adicionales</TableCell>
                      <TableCell align="right">Total</TableCell>
                      <TableCell>Pago</TableCell>
                      <TableCell align="right" />
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {filas.map((f) => (
                      <TableRow key={f.id} hover selected={f.id === editId}>
                        <TableCell sx={{ fontFamily: 'monospace' }}>{etiqueta(f.periodo)}</TableCell>
                        <TableCell>{f.dotacion}</TableCell>
                        <TableCell align="right" sx={{ fontFamily: 'monospace' }}>{formatPesos(f.sueldoNeto)}</TableCell>
                        <TableCell align="right" sx={{ fontFamily: 'monospace' }}>{formatPesos(f.cargasSociales)}</TableCell>
                        <TableCell align="right" sx={{ fontFamily: 'monospace' }}>{formatPesos(f.adicionales)}</TableCell>
                        <TableCell align="right" sx={{ fontFamily: 'monospace', fontWeight: 700 }}>{formatPesos(f.total)}</TableCell>
                        <TableCell>
                          {f.fechaPago.slice(0, 10)} · {MEDIO_LABEL[f.medioPago]}
                        </TableCell>
                        <TableCell align="right">
                          <IconButton size="small" onClick={() => handleEditar(f)} title="Editar">
                            <EditIcon fontSize="small" />
                          </IconButton>
                          <IconButton size="small" color="error" onClick={() => borrar.mutate(f.id)} title="Eliminar">
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
            )}
          </CardContent>
        </Card>
      )}
    </Box>
  );
}
