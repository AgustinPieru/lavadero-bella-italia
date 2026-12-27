import { useState, MouseEvent } from 'react';
import {
  Box,
  Typography,
  Card,
  CardContent,
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  Chip,
  TextField,
  MenuItem,
  Menu,
  Button,
  IconButton,
  CircularProgress,
  Stack,
} from '@mui/material';
import { MedioPago } from '@/features/caja/api/useCaja';
import { Visibility as VisibilityIcon, CheckCircle as CheckCircleIcon } from '@mui/icons-material';
import { useFacturas, useMarcarPagada, useSaldoPendiente, comprobanteLabel, comprobanteColor, agruparFacturasPorClienteYDia } from '../api/useFacturas';
import { useClientes } from '@/features/clientes/api/useClientes';
import FacturaDetailDialog from '../components/FacturaDetailDialog';
import EmisoresDialog from '../components/EmisoresDialog';
import { formatPesos } from '@/lib/format';

export default function FacturasListPage() {
  const [clienteId, setClienteId] = useState<number | ''>('');
  const [detailId, setDetailId] = useState<number | undefined>(undefined);
  const [emisoresOpen, setEmisoresOpen] = useState(false);
  const [cobrarAnchor, setCobrarAnchor] = useState<HTMLElement | null>(null);
  const [cobrarIds, setCobrarIds] = useState<number[]>([]);

  const { data: clientes } = useClientes({ incluirInactivos: true });
  const { data: facturas, isLoading } = useFacturas(clienteId ? { clienteId } : {});
  const grupos = facturas ? agruparFacturasPorClienteYDia(facturas) : [];
  const { data: saldo } = useSaldoPendiente(clienteId || undefined);
  const marcarPagada = useMarcarPagada();

  const clienteSeleccionado = clientes?.find((c) => c.id === clienteId);

  const handleAbrirCobrar = (e: MouseEvent<HTMLElement>, ids: number[]) => {
    setCobrarAnchor(e.currentTarget);
    setCobrarIds(ids);
  };
  const handleCerrarCobrar = () => {
    setCobrarAnchor(null);
    setCobrarIds([]);
  };
  const handleCobrar = (medioPago: MedioPago) => {
    cobrarIds.forEach((id) => marcarPagada.mutate({ id, medioPago }));
    handleCerrarCobrar();
  };

  return (
    <Box>
      <Stack direction="row" justifyContent="space-between" alignItems="flex-start" mb={1}>
        <Typography variant="h4" fontWeight={800} gutterBottom>
          Facturación
        </Typography>
        <Button variant="outlined" onClick={() => setEmisoresOpen(true)}>
          Emisores
        </Button>
      </Stack>
      <Typography variant="body2" color="text.secondary" mb={3}>
        Las facturas se generan automáticamente al cerrar el control diario de cada fecha, desde la Agenda. Empresas → responsable
        inscripto (con IVA); transferencias de particulares → monotributo; efectivo → sin factura.
      </Typography>
      <EmisoresDialog open={emisoresOpen} onClose={() => setEmisoresOpen(false)} />

      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems={{ sm: 'center' }} mb={2}>
        <TextField
          select
          label="Cliente"
          value={clienteId}
          onChange={(e) => setClienteId(e.target.value ? Number(e.target.value) : '')}
          sx={{ minWidth: 260 }}
        >
          <MenuItem value="">Todos los clientes</MenuItem>
          {(clientes ?? []).map((c) => (
            <MenuItem key={c.id} value={c.id}>
              {c.denominacion}
            </MenuItem>
          ))}
        </TextField>

        {clienteSeleccionado?.cuentaCorrienteHabilitada && (
          <Chip
            label={`Saldo pendiente: ${formatPesos(saldo ?? 0)}`}
            color={(saldo ?? 0) > 0 ? 'warning' : 'success'}
            sx={{ fontWeight: 700 }}
          />
        )}
      </Stack>

      {isLoading || !facturas ? (
        <Box display="flex" justifyContent="center" py={6}>
          <CircularProgress />
        </Box>
      ) : (
        <Card>
          <CardContent sx={{ p: 0, '&:last-child': { pb: 0 } }}>
            {facturas.length === 0 ? (
              <Box py={6} textAlign="center" color="text.secondary">
                Sin facturas emitidas todavía (se generan al cerrar el control diario, en Agenda).
              </Box>
            ) : (
              <Box sx={{ overflowX: 'auto' }}>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>N°</TableCell>
                      <TableCell>Fecha</TableCell>
                      <TableCell>Cliente</TableCell>
                      <TableCell>Comprobante</TableCell>
                      <TableCell align="right">Total</TableCell>
                      <TableCell>Estado</TableCell>
                      <TableCell align="right">Acciones</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {grupos.map((g) => (
                      <TableRow key={`${g.clienteId}-${g.fecha}`} hover>
                        <TableCell sx={{ fontFamily: 'monospace' }}>{g.facturas.map((f) => f.numero).join(', ')}</TableCell>
                        <TableCell sx={{ fontFamily: 'monospace' }}>{g.fecha.slice(0, 10)}</TableCell>
                        <TableCell>
                          {g.cliente.denominacion}
                          {g.totalTurnos > 1 && (
                            <Typography variant="caption" display="block" color="text.secondary">
                              {g.totalTurnos} lavados, consolidado
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell>
                          {g.facturas.map((f) => (
                            <Box key={f.id} component="span" sx={{ display: 'inline-flex', mr: 0.5, mb: 0.5 }}>
                              <Chip label={comprobanteLabel(f)} color={comprobanteColor(f)} size="small" />
                              {f.cae && <Chip label="CAE" size="small" variant="outlined" sx={{ ml: 0.5 }} />}
                            </Box>
                          ))}
                        </TableCell>
                        <TableCell align="right" sx={{ fontFamily: 'monospace' }}>
                          {formatPesos(g.total)}
                        </TableCell>
                        <TableCell>
                          <Chip label={g.estado === 'PAGADA' ? 'Pagada' : 'Pendiente'} color={g.estado === 'PAGADA' ? 'success' : 'warning'} size="small" />
                        </TableCell>
                        <TableCell align="right">
                          <IconButton size="small" onClick={() => setDetailId(g.anchorId)} title="Ver">
                            <VisibilityIcon fontSize="small" />
                          </IconButton>
                          {g.estado === 'PENDIENTE' && (
                            <Button
                              size="small"
                              startIcon={<CheckCircleIcon fontSize="small" />}
                              onClick={(e) =>
                                handleAbrirCobrar(
                                  e,
                                  g.facturas.filter((f) => f.estado === 'PENDIENTE').map((f) => f.id)
                                )
                              }
                            >
                              Cobrar
                            </Button>
                          )}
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

      <FacturaDetailDialog open={!!detailId} onClose={() => setDetailId(undefined)} facturaId={detailId} />

      <Menu anchorEl={cobrarAnchor} open={!!cobrarAnchor} onClose={handleCerrarCobrar}>
        <Typography variant="caption" color="text.secondary" sx={{ px: 2, py: 0.5, display: 'block' }}>
          ¿Cómo se cobró?
        </Typography>
        <MenuItem onClick={() => handleCobrar('EFECTIVO')}>Efectivo</MenuItem>
        <MenuItem onClick={() => handleCobrar('CUENTA')}>Transferencia / cuenta</MenuItem>
      </Menu>
    </Box>
  );
}
