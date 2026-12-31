import { useEffect, useMemo, useState } from 'react';
import { useJornada } from '../api/useJornada';
import OperariosField from './OperariosField';
import { separarOperarios, trabajaA, unirOperarios } from '@/lib/operarios';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  MenuItem,
  Stack,
  Alert,
  Divider,
  Typography,
} from '@mui/material';
import { useClientes, Cliente } from '@/features/clientes/api/useClientes';
import { useUpdateVehiculo } from '@/features/clientes/api/useVehiculos';
import VehiculoFormDialog from '@/features/clientes/components/VehiculoFormDialog';
import ClienteFormDialog from '@/features/clientes/components/ClienteFormDialog';
import { useServicios } from '@/features/servicios/api/useServicios';
import { useCreateTurno, useUpdateTurno, Turno, Linea, FormaPago } from '../api/useTurnos';
import { HORAS_AGENDA, horaInicialAgenda } from '@/lib/timeSlots';
import { formatPesos } from '@/lib/format';

const NUEVO_CLIENTE = '__nuevo__';
const NUEVO_VEHICULO = '__nuevo_vehiculo__';

const FORMA_PAGO_LABEL: Record<FormaPago, string> = {
  CONTADO: 'Contado',
  TRANSFERENCIA: 'Transferencia',
  EFECTIVO: 'Efectivo',
  CUENTA_CORRIENTE: 'Cuenta corriente',
};

interface Props {
  open: boolean;
  onClose: () => void;
  fecha: string;
  turno?: Turno; // si viene, es edición
}

export default function TurnoFormDialog({ open, onClose, fecha, turno }: Props) {
  const editing = !!turno;
  const { data: clientes } = useClientes();
  const createTurno = useCreateTurno(fecha);
  const updateTurno = useUpdateTurno(fecha);

  const [clienteId, setClienteId] = useState<number | ''>('');
  const [vehiculoId, setVehiculoId] = useState<number | ''>('');
  const [patente, setPatente] = useState('');
  const [servicioId, setServicioId] = useState<number | ''>('');
  const [hora, setHora] = useState(() => horaInicialAgenda(fecha));
  const [linea, setLinea] = useState<Linea>('A');
  const [formaPago, setFormaPago] = useState<FormaPago>('CONTADO');
  const [pagado, setPagado] = useState(false);
  const [facturar, setFacturar] = useState(true);
  const [responsable, setResponsable] = useState<string[]>([]);
  const { data: jornada } = useJornada(fecha, open);
  const nombresDia = (jornada?.operarios ?? []).map((o) => o.nombre);
  const [responsableEditado, setResponsableEditado] = useState(false);
  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [nuevoVehiculoOpen, setNuevoVehiculoOpen] = useState(false);
  const [error, setError] = useState('');

  const clienteSeleccionado = clientes?.find((c) => c.id === clienteId);
  const vehiculosDelCliente = useMemo(
    () => (clienteSeleccionado?.vehiculos ?? []).filter((v) => v.activo),
    [clienteSeleccionado]
  );
  const vehiculoSeleccionado = vehiculosDelCliente.find((v) => v.id === vehiculoId);

  const updateVehiculo = useUpdateVehiculo(clienteSeleccionado?.id ?? 0);
  const patenteBloqueada = !!vehiculoSeleccionado?.patente;

  const { data: servicios } = useServicios(vehiculoSeleccionado?.tipo, vehiculoSeleccionado?.subtipo);

  // La patente pertenece al vehículo. Acá solo se carga la primera vez (si el
  // vehículo todavía no tiene); una vez cargada no se pisa desde el turno,
  // porque reescribiría el historial de todos sus turnos. Para otro vehículo
  // se usa "+ Nuevo vehículo"; para corregir un error, la ficha del cliente.
  useEffect(() => {
    if (!open) return;
    setPatente(vehiculoSeleccionado?.patente ?? '');
  }, [open, vehiculoId, vehiculoSeleccionado?.patente]);

  // Reinicia (o precarga, si es edición) el formulario cada vez que se abre.
  useEffect(() => {
    if (!open) return;
    setError('');
    if (turno) {
      setClienteId(turno.vehiculo.clienteId);
      setVehiculoId(turno.vehiculoId);
      setServicioId(turno.servicioId);
      setHora(turno.hora);
      setLinea(turno.linea);
      setFormaPago(turno.formaPago);
      setPagado(turno.pagado);
      setFacturar(turno.facturar);
      setResponsable(separarOperarios(turno.responsable));
    } else {
      setClienteId('');
      setVehiculoId('');
      setServicioId('');
      setHora(horaInicialAgenda(fecha));
      setLinea('A');
      setFormaPago('CONTADO');
      setPagado(false);
      setFacturar(true);
      setResponsable([]);
    }
  }, [open, turno, fecha]);

  // Alta de turno: se propone el responsable de la jornada del día (si ya lo cargaron).
  useEffect(() => {
    if (!open || turno || responsableEditado) return;
    setResponsable((jornada?.operarios ?? []).filter((o) => trabajaA(o, hora)).map((o) => o.nombre));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, turno, jornada, hora]);

  useEffect(() => {
    if (open) setResponsableEditado(false);
  }, [open, turno]);

  const handleClienteChange = (value: string) => {
    if (value === NUEVO_CLIENTE) {
      setQuickCreateOpen(true);
      return;
    }
    setClienteId(Number(value));
    setVehiculoId('');
    setServicioId('');
  };

  const handleClienteCreado = (cliente: Cliente) => {
    setQuickCreateOpen(false);
    setClienteId(cliente.id);
    setVehiculoId(cliente.vehiculos[0]?.id ?? '');
    setServicioId('');
  };

  const handleSubmit = async () => {
    setError('');
    if (!vehiculoId || !servicioId) {
      setError('Completá cliente, vehículo y servicio');
      return;
    }
    if (!patente.trim()) {
      setError('Completá la patente del vehículo');
      return;
    }
    const data = {
      hora,
      linea,
      vehiculoId: Number(vehiculoId),
      servicioId: Number(servicioId),
      formaPago,
      pagado,
      facturar,
      responsable: unirOperarios(responsable),
    };
    try {
      if (vehiculoSeleccionado && !patenteBloqueada) {
        await updateVehiculo.mutateAsync({
          id: vehiculoSeleccionado.id,
          data: {
            tipo: vehiculoSeleccionado.tipo,
            subtipo: vehiculoSeleccionado.subtipo,
            marca: vehiculoSeleccionado.marca ?? undefined,
            modelo: vehiculoSeleccionado.modelo ?? undefined,
            patente: patente.trim(),
          },
        });
      }
      if (editing) {
        await updateTurno.mutateAsync({ id: turno.id, data });
      } else {
        await createTurno.mutateAsync({ ...data, fecha });
      }
      onClose();
    } catch {
      setError('No se pudo guardar el turno');
    }
  };

  const saving = createTurno.isPending || updateTurno.isPending || updateVehiculo.isPending;
  const servicioSeleccionado = servicios?.find((s) => s.id === servicioId);
  const precioEmpresa =
    clienteSeleccionado?.esEmpresa && servicioId
      ? clienteSeleccionado.preciosEmpresa.find((p) => p.servicioId === servicioId)
      : undefined;
  const precioFinal = precioEmpresa?.precio ?? servicioSeleccionado?.precio ?? 0;

  return (
    <>
      <Dialog open={open} onClose={onClose} maxWidth="xs" fullWidth>
        <DialogTitle>{editing ? 'Editar turno' : 'Nuevo turno presencial'}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 0.5 }}>
            {error && <Alert severity="error">{error}</Alert>}

            <TextField select label="Cliente" value={clienteId} onChange={(e) => handleClienteChange(e.target.value)} fullWidth>
              {(clientes ?? []).map((c) => (
                <MenuItem key={c.id} value={c.id}>
                  {c.denominacion}
                </MenuItem>
              ))}
              <Divider component="li" />
              <MenuItem value={NUEVO_CLIENTE} sx={{ color: 'primary.main', fontWeight: 600 }}>
                + Nuevo cliente
              </MenuItem>
            </TextField>

            <TextField
              select
              label="Vehículo"
              value={vehiculoId}
              onChange={(e) => {
                if (e.target.value === NUEVO_VEHICULO) {
                  setNuevoVehiculoOpen(true);
                  return;
                }
                setVehiculoId(Number(e.target.value));
                setServicioId('');
              }}
              fullWidth
              disabled={!clienteSeleccionado}
              helperText={clienteSeleccionado && !vehiculosDelCliente.length ? 'Este cliente no tiene vehículos activos' : ' '}
            >
              {vehiculosDelCliente.map((v) => (
                <MenuItem key={v.id} value={v.id}>
                  {v.tipo === 'CAMION' ? '🚛' : '🚗'} {v.subtipo} · {v.patente || 'sin patente'}
                </MenuItem>
              ))}
              <Divider component="li" />
              <MenuItem value={NUEVO_VEHICULO} sx={{ color: 'primary.main', fontWeight: 600 }}>
                + Nuevo vehículo
              </MenuItem>
            </TextField>

            <TextField
              label="Patente"
              value={patente}
              onChange={(e) => setPatente(e.target.value)}
              required
              fullWidth
              disabled={!vehiculoId || patenteBloqueada}
              helperText={
                patenteBloqueada
                  ? 'Si es otro vehículo, elegí "+ Nuevo vehículo". Para corregir la patente, editá el vehículo en Clientes.'
                  : 'Este vehículo aún no tiene patente: se guarda en el vehículo.'
              }
            />

            <TextField
              select
              label="Servicio"
              value={servicioId}
              onChange={(e) => setServicioId(Number(e.target.value))}
              fullWidth
              disabled={!servicios?.length}
            >
              {(servicios ?? []).map((s) => (
                <MenuItem key={s.id} value={s.id}>
                  {s.nombre} · {formatPesos(s.precio)}
                </MenuItem>
              ))}
            </TextField>
            {servicioSeleccionado && (
              <Typography variant="caption" color="text.secondary" mt={-1.5}>
                Precio neto, sin IVA.
                {precioEmpresa && (
                  <>
                    {' '}
                    Precio diferencial de empresa: <strong>{formatPesos(precioFinal)}</strong>.
                  </>
                )}
              </Typography>
            )}

            <TextField select label="Hora" value={hora} onChange={(e) => setHora(e.target.value)} fullWidth>
              {HORAS_AGENDA.map((h) => (
                <MenuItem key={h} value={h}>
                  {h}
                </MenuItem>
              ))}
            </TextField>

            <TextField select label="Línea" value={linea} onChange={(e) => setLinea(e.target.value as Linea)} fullWidth>
              <MenuItem value="A">Línea A</MenuItem>
              <MenuItem value="B">Línea B (contingencia)</MenuItem>
            </TextField>

            <TextField select label="Forma de pago" value={formaPago} onChange={(e) => setFormaPago(e.target.value as FormaPago)} fullWidth>
              {Object.entries(FORMA_PAGO_LABEL).map(([value, label]) => (
                <MenuItem key={value} value={value}>
                  {label}
                </MenuItem>
              ))}
            </TextField>

            <OperariosField
              value={responsable}
              onChange={(v) => {
                setResponsableEditado(true);
                setResponsable(v);
              }}
              options={nombresDia}
              helperText={
                !turno && !responsableEditado && responsable.length === 0
                  ? nombresDia.length === 0
                    ? `No hay operarios cargados para este día. Cargalos en “Horarios del día” y se proponen solos. (Podés elegir varios.)`
                    : `Nadie figura trabajando a las ${hora} según “Horarios del día”. Elegí uno a mano o cambiá la hora.`
                  : 'Quién hace el lavado (podés elegir varios). Se propone quien esté trabajando a esa hora según “Horarios del día”. Sale impreso en la orden de trabajo.'
              }
            />

            <TextField select label="Estado de pago" value={pagado ? 'si' : 'no'} onChange={(e) => setPagado(e.target.value === 'si')} fullWidth>
              <MenuItem value="si">Pagado</MenuItem>
              <MenuItem value="no">Pendiente</MenuItem>
            </TextField>

            <TextField select label="Facturación" value={facturar ? 'si' : 'no'} onChange={(e) => setFacturar(e.target.value === 'si')} fullWidth>
              <MenuItem value="si">Automática (según cliente y forma de pago)</MenuItem>
              <MenuItem value="no">Sin comprobante (excepción)</MenuItem>
            </TextField>
            <Typography variant="caption" color="text.secondary" mt={-1.5}>
              Automática: efectivo → sin factura; transferencia → monotributo; cuenta corriente → responsable inscripto (con IVA).
            </Typography>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={onClose}>Cancelar</Button>
          <Button variant="contained" onClick={handleSubmit} disabled={saving}>
            Guardar turno
          </Button>
        </DialogActions>
      </Dialog>

      {clienteSeleccionado && (
        <VehiculoFormDialog
          open={nuevoVehiculoOpen}
          onClose={() => setNuevoVehiculoOpen(false)}
          clienteId={clienteSeleccionado.id}
          onSaved={(v) => {
            setVehiculoId(v.id);
            setServicioId('');
          }}
        />
      )}

      <ClienteFormDialog open={quickCreateOpen} onClose={() => setQuickCreateOpen(false)} onSaved={handleClienteCreado} />
    </>
  );
}
