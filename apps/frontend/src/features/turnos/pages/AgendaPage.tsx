import { useMemo, useState } from 'react';
import {
  Box,
  Typography,
  IconButton,
  Button,
  Card,
  CardContent,
  Table,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
  Chip,
  Menu,
  MenuItem,
  Tooltip,
  CircularProgress,
  Stack,
} from '@mui/material';
import {
  ChevronLeft,
  ChevronRight,
  Add as AddIcon,
  Edit as EditIcon,
  CheckCircle as CheckCircleIcon,
  Replay as ReplayIcon,
  Cancel as CancelIcon,
  ReceiptLong as ReceiptLongIcon,
  Download as DownloadIcon,
  AccessTime as AccessTimeIcon,
} from '@mui/icons-material';
import {
  useTurnosDelDia,
  useCompletarTurno,
  useReabrirTurno,
  useCancelarTurno,
  useTogglePago,
  useSetCanalFiscal,
  Turno,
  EstadoTurno,
} from '../api/useTurnos';
import ControlDiarioDialog from '@/features/facturas/components/ControlDiarioDialog';
import FacturaDetailDialog from '@/features/facturas/components/FacturaDetailDialog';
import TurnoFormDialog from '../components/TurnoFormDialog';
import { useDescargarControlDiarioXlsx } from '@/features/reportes/api/useReportes';
import { separarOperarios } from '@/lib/operarios';
import JornadaDialog from '../components/JornadaDialog';
import CompletarTurnoDialog from '../components/CompletarTurnoDialog';
import TurnoStatTiles from '../components/TurnoStatTiles';
import { isoDate, formatFechaAgenda, formatPesos } from '@/lib/format';
import { CANAL_LABEL, CANAL_COLOR, calcularCanal } from '@/lib/fiscal';

const canalDe = (t: Turno) => calcularCanal(t.vehiculo.cliente.esEmpresa, t.formaPago, t.facturar, t.canalManual);

const ESTADO_LABEL: Record<EstadoTurno, string> = {
  RESERVADO: 'Reservado',
  COMPLETADO: 'Completado',
  CANCELADO: 'Cancelado',
};
const ESTADO_COLOR: Record<EstadoTurno, 'warning' | 'success' | 'error'> = {
  RESERVADO: 'warning',
  COMPLETADO: 'success',
  CANCELADO: 'error',
};

export default function AgendaPage() {
  const [offset, setOffset] = useState(0);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingTurno, setEditingTurno] = useState<Turno | undefined>(undefined);

  const fechaDate = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    return d;
  }, [offset]);
  const fecha = isoDate(fechaDate);

  const { data: turnos, isLoading } = useTurnosDelDia(fecha);
  const completar = useCompletarTurno(fecha);
  const descargarControl = useDescargarControlDiarioXlsx();
  const reabrir = useReabrirTurno(fecha);
  const cancelar = useCancelarTurno(fecha);
  const togglePago = useTogglePago(fecha);
  const setCanalFiscal = useSetCanalFiscal(fecha);
  const [canalMenu, setCanalMenu] = useState<{ el: HTMLElement; turno: Turno } | null>(null);
  const [completarTurno, setCompletarTurno] = useState<Turno | null>(null);
  const [controlDiarioOpen, setControlDiarioOpen] = useState(false);
  const [jornadaOpen, setJornadaOpen] = useState(false);
  const [facturaDetailId, setFacturaDetailId] = useState<number | undefined>(undefined);

  const openNuevo = () => {
    setEditingTurno(undefined);
    setDialogOpen(true);
  };
  const openEditar = (t: Turno) => {
    setEditingTurno(t);
    setDialogOpen(true);
  };

  return (
    <Box>
      <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} spacing={2} mb={3}>
        <Box>
          <Typography variant="h4" fontWeight={800}>
            Agenda
          </Typography>
          <Stack direction="row" alignItems="center" spacing={1} mt={0.5}>
            <IconButton size="small" onClick={() => setOffset((o) => o - 1)} aria-label="Día anterior">
              <ChevronLeft fontSize="small" />
            </IconButton>
            <Typography fontWeight={600}>{formatFechaAgenda(fechaDate)}</Typography>
            <IconButton size="small" onClick={() => setOffset((o) => o + 1)} aria-label="Día siguiente">
              <ChevronRight fontSize="small" />
            </IconButton>
            {offset !== 0 && (
              <Button size="small" onClick={() => setOffset(0)}>
                Volver a hoy
              </Button>
            )}
          </Stack>
        </Box>
        <Stack direction="row" spacing={1}>
          <Button variant="outlined" startIcon={<AccessTimeIcon />} onClick={() => setJornadaOpen(true)}>
            Horarios del día
          </Button>
          <Button variant="outlined" startIcon={<DownloadIcon />} onClick={() => descargarControl.mutate(fecha)} disabled={descargarControl.isPending}>
            Planilla diaria
          </Button>
          <Button variant="outlined" startIcon={<ReceiptLongIcon />} onClick={() => setControlDiarioOpen(true)} disabled={!turnos}>
            Cerrar control diario
          </Button>
          <Button variant="contained" startIcon={<AddIcon />} onClick={openNuevo}>
            Nuevo turno
          </Button>
        </Stack>
      </Stack>

      {isLoading || !turnos ? (
        <Box display="flex" justifyContent="center" py={6}>
          <CircularProgress />
        </Box>
      ) : (
        <>
          <TurnoStatTiles turnos={turnos} />

          <Card>
            <CardContent sx={{ p: 0, '&:last-child': { pb: 0 } }}>
              {turnos.length === 0 ? (
                <Box py={6} textAlign="center" color="text.secondary">
                  No hay turnos cargados para este día.
                  <br />
                  Podés agregar uno con &quot;Nuevo turno&quot;.
                </Box>
              ) : (
                <Box sx={{ overflowX: 'auto' }}>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Hora</TableCell>
                        <TableCell>Línea</TableCell>
                        <TableCell>Vehículo</TableCell>
                        <TableCell>Cliente</TableCell>
                        <TableCell>Servicio</TableCell>
                        <TableCell>Responsable</TableCell>
                        <TableCell>Estado</TableCell>
                        <TableCell>Pago</TableCell>
                        <TableCell>Facturación</TableCell>
                        <TableCell align="right">Acciones</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {turnos.map((t) => (
                        <TableRow key={t.id} hover>
                          <TableCell sx={{ fontFamily: 'monospace' }}>{t.hora}</TableCell>
                          <TableCell>
                            <Chip label={t.linea} size="small" variant="outlined" />
                          </TableCell>
                          <TableCell>
                            {t.vehiculo.tipo === 'CAMION' ? '🚛' : '🚗'} {t.vehiculo.subtipo}
                          </TableCell>
                          <TableCell>
                            {t.vehiculo.cliente.denominacion}
                            <Typography variant="caption" display="block" color="text.secondary">
                              {t.vehiculo.patente}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            {t.servicio.nombre}
                            <Typography variant="caption" display="block" color="text.secondary">
                              {t.precioNeto !== t.servicio.precio && (
                                <Box component="span" sx={{ textDecoration: 'line-through', mr: 0.75 }}>
                                  {formatPesos(t.servicio.precio)}
                                </Box>
                              )}
                              {formatPesos(t.precioNeto)}
                            </Typography>
                          </TableCell>
                          <TableCell>{t.responsable ?? '—'}</TableCell>
                          <TableCell>
                            <Chip label={ESTADO_LABEL[t.estado]} color={ESTADO_COLOR[t.estado]} size="small" />
                          </TableCell>
                          <TableCell>
                            <Chip
                              label={t.pagado ? 'Pagado' : 'Pendiente'}
                              color={t.pagado ? 'success' : 'warning'}
                              size="small"
                              onClick={() => togglePago.mutate(t.id)}
                              sx={{ cursor: 'pointer' }}
                            />
                          </TableCell>
                          <TableCell>
                            <Tooltip
                              title={
                                t.facturaId
                                  ? 'Ya facturado en el cierre diario'
                                  : t.canalManual || !t.facturar
                                    ? 'Elegido a mano — click para cambiar'
                                    : 'Automático — click para cambiar'
                              }
                            >
                              <Chip
                                label={t.facturar ? CANAL_LABEL[canalDe(t)] : 'Sin factura'}
                                color={t.facturar ? CANAL_COLOR[canalDe(t)] : 'warning'}
                                variant={t.canalManual || !t.facturar ? 'outlined' : 'filled'}
                                size="small"
                                onClick={t.facturaId ? undefined : (e) => setCanalMenu({ el: e.currentTarget, turno: t })}
                                sx={{ cursor: t.facturaId ? 'default' : 'pointer' }}
                              />
                            </Tooltip>
                          </TableCell>
                          <TableCell align="right">
                            <IconButton size="small" onClick={() => openEditar(t)} title="Editar">
                              <EditIcon fontSize="small" />
                            </IconButton>
                            {t.estado === 'RESERVADO' && (
                              <IconButton size="small" color="primary" onClick={() => setCompletarTurno(t)} title="Completar">
                                <CheckCircleIcon fontSize="small" />
                              </IconButton>
                            )}
                            {t.estado === 'COMPLETADO' && (
                              <IconButton size="small" onClick={() => reabrir.mutate(t.id)} title="Reabrir">
                                <ReplayIcon fontSize="small" />
                              </IconButton>
                            )}
                            {t.estado !== 'CANCELADO' && (
                              <IconButton size="small" color="error" onClick={() => cancelar.mutate(t.id)} title="Cancelar">
                                <CancelIcon fontSize="small" />
                              </IconButton>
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
        </>
      )}

      <Menu anchorEl={canalMenu?.el} open={!!canalMenu} onClose={() => setCanalMenu(null)}>
        {(
          [
            { canal: null, label: 'Automático (según cliente y forma de pago)' },
            { canal: 'EFECTIVO', label: 'Efectivo (sin factura)' },
            { canal: 'MONOTRIBUTO', label: 'Monotributo' },
            { canal: 'RESP_INSCRIPTO', label: 'Responsable Inscripto (con IVA)' },
          ] as const
        ).map((op) => {
          const t = canalMenu?.turno;
          const actual = !t ? false : op.canal === null ? !t.canalManual && t.facturar : op.canal === 'EFECTIVO' ? !t.facturar : t.facturar && t.canalManual === op.canal;
          return (
            <MenuItem
              key={op.label}
              selected={actual}
              onClick={() => {
                if (t) setCanalFiscal.mutate({ id: t.id, canal: op.canal });
                setCanalMenu(null);
              }}
            >
              {op.label}
            </MenuItem>
          );
        })}
      </Menu>

      <JornadaDialog
        open={jornadaOpen}
        onClose={() => setJornadaOpen(false)}
        fecha={fecha}
        fechaLabel={formatFechaAgenda(fechaDate)}
        sugeridos={[...new Set((turnos ?? []).flatMap((t) => separarOperarios(t.responsable)))]}
      />

      <CompletarTurnoDialog
        turno={completarTurno}
        onClose={() => setCompletarTurno(null)}
        saving={completar.isPending}
        onConfirm={(id, responsable) => completar.mutate({ id, responsable }, { onSuccess: () => setCompletarTurno(null) })}
      />

      <TurnoFormDialog open={dialogOpen} onClose={() => setDialogOpen(false)} fecha={fecha} turno={editingTurno} />

      {turnos && (
        <ControlDiarioDialog
          open={controlDiarioOpen}
          onClose={() => setControlDiarioOpen(false)}
          fecha={fecha}
          fechaDate={fechaDate}
          turnos={turnos}
          onVerFactura={(id) => setFacturaDetailId(id)}
        />
      )}
      <FacturaDetailDialog open={!!facturaDetailId} onClose={() => setFacturaDetailId(undefined)} facturaId={facturaDetailId} />
    </Box>
  );
}
