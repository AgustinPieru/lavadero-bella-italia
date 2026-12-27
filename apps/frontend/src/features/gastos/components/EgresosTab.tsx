import { useState } from 'react';
import {
  Box, Button, Card, CardContent, Chip, CircularProgress, IconButton, InputAdornment, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { Add as AddIcon, ChevronLeft, ChevronRight, Delete as DeleteIcon, Download as DownloadIcon, Settings as SettingsIcon } from '@mui/icons-material';
import {
  useEgresosDelMes, useCreateEgreso, useDeleteEgreso, useImputaciones, useDescargarEgresosXlsx, OrigenEgreso,
} from '../api/useEgresos';
import type { MedioPago } from '@/features/caja/api/useCaja';
import ImputacionesDialog from './ImputacionesDialog';
import { col, formGridSx, sinSpinner } from './formLayout';
import { isoDate, formatPesos } from '@/lib/format';

const ORIGEN_LABEL: Record<OrigenEgreso, string> = { LIBRO_IVA: 'L IVA', CAJA: 'CAJA', CAJA_EST: 'CAJA EST' };
const MEDIO_LABEL: Record<MedioPago, string> = { EFECTIVO: 'Efectivo', CUENTA: 'Cuenta' };

function moverMes(mes: string, delta: number): string {
  const [y, m] = mes.split('-').map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

// Compras y pagos a proveedores, imputados a una cuenta del catálogo. Se
// navega por mes porque así los trabaja el contador (planilla de imputación
// de egresos mensual).
export default function EgresosTab() {
  const hoy = isoDate(new Date());
  const [mes, setMes] = useState(hoy.slice(0, 7));
  const [fecha, setFecha] = useState(hoy);
  const [proveedor, setProveedor] = useState('');
  const [origen, setOrigen] = useState<OrigenEgreso>('LIBRO_IVA');
  const [imputacionId, setImputacionId] = useState<number | ''>('');
  const [monto, setMonto] = useState('');
  const [medioPago, setMedioPago] = useState<MedioPago>('CUENTA');
  const [descripcion, setDescripcion] = useState('');
  const [imputacionesOpen, setImputacionesOpen] = useState(false);

  const { data: egresos, isLoading } = useEgresosDelMes(mes);
  const { data: imputaciones } = useImputaciones();
  const crear = useCreateEgreso();
  const borrar = useDeleteEgreso();
  const descargar = useDescargarEgresosXlsx();

  const total = (egresos ?? []).reduce((a, e) => a + e.monto, 0);
  const porImputacion = new Map<string, number>();
  (egresos ?? []).forEach((e) => porImputacion.set(e.imputacion.nombre, (porImputacion.get(e.imputacion.nombre) ?? 0) + e.monto));

  const montoNum = parseFloat(monto);
  const valido = !!proveedor.trim() && !!imputacionId && montoNum > 0 && !!fecha;

  const handleAgregar = () => {
    if (!valido || !imputacionId) return;
    crear.mutate(
      { fecha, proveedor, origen, imputacionId, monto: montoNum, medioPago, descripcion: descripcion.trim() || undefined },
      {
        onSuccess: () => {
          setProveedor('');
          setMonto('');
          setDescripcion('');
          setMes(fecha.slice(0, 7));
        },
      }
    );
  };

  return (
    <Box>
      <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} spacing={2} mb={2}>
        <Stack direction="row" alignItems="center" spacing={1}>
          <IconButton size="small" onClick={() => setMes((m) => moverMes(m, -1))} aria-label="Mes anterior">
            <ChevronLeft fontSize="small" />
          </IconButton>
          <TextField type="month" size="small" sx={{ width: 210 }} value={mes} onChange={(e) => e.target.value && setMes(e.target.value)} />
          <IconButton size="small" onClick={() => setMes((m) => moverMes(m, 1))} aria-label="Mes siguiente">
            <ChevronRight fontSize="small" />
          </IconButton>
        </Stack>
        <Stack direction="row" spacing={1}>
          <Button startIcon={<SettingsIcon />} onClick={() => setImputacionesOpen(true)}>
            Imputaciones
          </Button>
          <Button variant="outlined" startIcon={<DownloadIcon />} onClick={() => descargar.mutate(mes)} disabled={descargar.isPending}>
            Exportar Excel
          </Button>
        </Stack>
      </Stack>
      <ImputacionesDialog open={imputacionesOpen} onClose={() => setImputacionesOpen(false)} />

      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography fontWeight={700} mb={2}>
            Cargar egreso
          </Typography>
          <Box sx={{ ...formGridSx, ...sinSpinner }}>
            <TextField
              label="Fecha"
              type="date"
              size="small"
              fullWidth
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
              InputLabelProps={{ shrink: true }}
              sx={col(3)}
            />
            <TextField
              label="Proveedor"
              size="small"
              fullWidth
              value={proveedor}
              onChange={(e) => setProveedor(e.target.value)}
              InputLabelProps={{ shrink: true }}
              placeholder="Ej: BIG - DIS"
              sx={col(6)}
            />
            <TextField
              select
              label="Origen"
              size="small"
              fullWidth
              value={origen}
              onChange={(e) => setOrigen(e.target.value as OrigenEgreso)}
              sx={col(3)}
            >
              {Object.entries(ORIGEN_LABEL).map(([v, l]) => (
                <MenuItem key={v} value={v}>
                  {l}
                </MenuItem>
              ))}
            </TextField>

            <TextField
              select
              label="Imputación"
              size="small"
              fullWidth
              value={imputacionId}
              onChange={(e) => setImputacionId(Number(e.target.value))}
              sx={col(4)}
            >
              {(imputaciones ?? []).map((i) => (
                <MenuItem key={i.id} value={i.id}>
                  {i.nombre}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              label="Monto"
              type="number"
              size="small"
              fullWidth
              value={monto}
              onChange={(e) => setMonto(e.target.value)}
              InputProps={{ startAdornment: <InputAdornment position="start">$</InputAdornment> }}
              inputProps={{ step: '0.01', min: 0 }}
              InputLabelProps={{ shrink: true }}
              placeholder="0,00"
              sx={col(4)}
            />
            <TextField
              select
              label="Medio de pago"
              size="small"
              fullWidth
              value={medioPago}
              onChange={(e) => setMedioPago(e.target.value as MedioPago)}
              sx={col(4)}
            >
              {Object.entries(MEDIO_LABEL).map(([v, l]) => (
                <MenuItem key={v} value={v}>
                  {l}
                </MenuItem>
              ))}
            </TextField>

            <TextField
              label="Detalle (opcional)"
              size="small"
              fullWidth
              value={descripcion}
              onChange={(e) => setDescripcion(e.target.value)}
              InputLabelProps={{ shrink: true }}
              sx={col(12)}
            />
          </Box>
          <Stack direction="row" justifyContent="flex-end" mt={2}>
            <Button variant="contained" startIcon={<AddIcon />} onClick={handleAgregar} disabled={!valido || crear.isPending}>
              Agregar egreso
            </Button>
          </Stack>
        </CardContent>
      </Card>

      {isLoading || !egresos ? (
        <Box display="flex" justifyContent="center" py={6}>
          <CircularProgress />
        </Box>
      ) : (
        <Card>
          <CardContent sx={{ p: 0, '&:last-child': { pb: 0 } }}>
            {egresos.length === 0 ? (
              <Box py={6} textAlign="center" color="text.secondary">
                No hay egresos cargados en este mes.
              </Box>
            ) : (
              <Box sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Fecha</TableCell>
                      <TableCell>Proveedor</TableCell>
                      <TableCell>Origen</TableCell>
                      <TableCell>Imputación</TableCell>
                      <TableCell>Medio</TableCell>
                      <TableCell align="right">Monto</TableCell>
                      <TableCell align="right" />
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {egresos.map((e) => (
                      <TableRow key={e.id} hover>
                        <TableCell sx={{ fontFamily: 'monospace' }}>{e.fecha.slice(0, 10)}</TableCell>
                        <TableCell>
                          {e.proveedor}
                          {e.descripcion && (
                            <Typography variant="caption" display="block" color="text.secondary">
                              {e.descripcion}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell>
                          <Chip label={ORIGEN_LABEL[e.origen]} size="small" variant="outlined" />
                        </TableCell>
                        <TableCell>{e.imputacion.nombre}</TableCell>
                        <TableCell>{e.medioPago ? MEDIO_LABEL[e.medioPago] : '—'}</TableCell>
                        <TableCell align="right" sx={{ fontFamily: 'monospace' }}>{formatPesos(e.monto)}</TableCell>
                        <TableCell align="right">
                          <IconButton size="small" color="error" onClick={() => borrar.mutate(e.id)} title="Eliminar">
                            <DeleteIcon fontSize="small" />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
            )}
            <Box sx={{ p: 2, borderTop: egresos.length ? '1px solid' : 'none', borderColor: 'divider' }}>
              <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap mb={1}>
                {[...porImputacion.entries()].map(([nombre, v]) => (
                  <Chip key={nombre} size="small" label={`${nombre}: ${formatPesos(v)}`} />
                ))}
              </Stack>
              <Typography fontWeight={800} textAlign="right">
                Total del mes: {formatPesos(total)}
              </Typography>
            </Box>
          </CardContent>
        </Card>
      )}
    </Box>
  );
}
