import { useState } from 'react';
import { Box, Card, CardContent, Typography, Stack, TextField, Button, Table, TableHead, TableBody, TableRow, TableCell, CircularProgress } from '@mui/material';
import { Download as DownloadIcon } from '@mui/icons-material';
import { usePlanillaMensual, useDescargarPlanillaXlsx } from '../api/useReportes';
import { formatPesos, isoDate } from '@/lib/format';

const mono = { fontFamily: 'monospace' } as const;

function ddmmyy(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${Number(d)}/${Number(m)}/${y.slice(2)}`;
}

// Misma planilla que arma el contador a mano: una fila por día con las ventas
// separadas por canal (efectivo / monotributo / responsable inscripto con IVA
// discriminado). Se puede bajar en .xlsx con el mismo formato.
export default function PlanillaMensualCard() {
  const [mes, setMes] = useState(isoDate(new Date()).slice(0, 7));
  const { data: p, isLoading } = usePlanillaMensual(mes);
  const descargar = useDescargarPlanillaXlsx();

  return (
    <Card sx={{ mb: 3 }}>
      <CardContent>
        <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} spacing={2} mb={2}>
          <Box>
            <Typography variant="h6" fontWeight={700}>
              Planilla resumen mensual de ventas
            </Typography>
            <Typography variant="caption" color="text.secondary">
              Para el contador: efectivo, monotributo y responsable inscripto (neto + IVA)
            </Typography>
          </Box>
          <Stack direction="row" spacing={1.5}>
            <TextField label="Mes" type="month" size="small" value={mes} onChange={(e) => setMes(e.target.value)} InputLabelProps={{ shrink: true }} />
            <Button variant="outlined" startIcon={<DownloadIcon />} onClick={() => descargar.mutate(mes)} disabled={!p || descargar.isPending}>
              Exportar Excel
            </Button>
          </Stack>
        </Stack>

        {isLoading || !p ? (
          <Box display="flex" justifyContent="center" py={4}>
            <CircularProgress />
          </Box>
        ) : p.filas.length === 0 ? (
          <Typography color="text.secondary">Sin lavados completados en este mes.</Typography>
        ) : (
          <Box sx={{ overflowX: 'auto' }}>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Orden</TableCell>
                  <TableCell>Fecha</TableCell>
                  <TableCell>N° OT</TableCell>
                  <TableCell align="right">Cant.</TableCell>
                  <TableCell align="right">Efectivo</TableCell>
                  <TableCell align="right">Monotributo</TableCell>
                  <TableCell align="right">RI neto</TableCell>
                  <TableCell align="right">IVA DF</TableCell>
                  <TableCell align="right">Total</TableCell>
                  <TableCell align="right">Semana</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {p.filas.map((f) => (
                  <TableRow key={f.fecha} hover>
                    <TableCell>{f.orden}</TableCell>
                    <TableCell sx={mono}>{ddmmyy(f.fecha)}</TableCell>
                    <TableCell sx={mono}>
                      {f.ordenDesde === null ? '—' : f.ordenDesde === f.ordenHasta ? f.ordenDesde : `${f.ordenDesde} a ${f.ordenHasta}`}
                    </TableCell>
                    <TableCell align="right">{f.cantidad}</TableCell>
                    <TableCell align="right" sx={mono}>{formatPesos(f.efectivo)}</TableCell>
                    <TableCell align="right" sx={mono}>{formatPesos(f.monotributo)}</TableCell>
                    <TableCell align="right" sx={mono}>{formatPesos(f.riNeto)}</TableCell>
                    <TableCell align="right" sx={mono}>{formatPesos(f.ivaDf)}</TableCell>
                    <TableCell align="right" sx={mono}>{formatPesos(f.total)}</TableCell>
                    <TableCell align="right" sx={{ ...mono, fontWeight: 700 }}>{f.subtotalSemana !== null ? formatPesos(f.subtotalSemana) : ''}</TableCell>
                  </TableRow>
                ))}
                <TableRow sx={{ '& td': { fontWeight: 800, borderTop: 2 } }}>
                  <TableCell colSpan={3}>TOTAL</TableCell>
                  <TableCell align="right">{p.totales.cantidad}</TableCell>
                  <TableCell align="right" sx={mono}>{formatPesos(p.totales.efectivo)}</TableCell>
                  <TableCell align="right" sx={mono}>{formatPesos(p.totales.monotributo)}</TableCell>
                  <TableCell align="right" sx={mono}>{formatPesos(p.totales.riNeto)}</TableCell>
                  <TableCell align="right" sx={mono}>{formatPesos(p.totales.ivaDf)}</TableCell>
                  <TableCell align="right" sx={mono}>{formatPesos(p.totales.total)}</TableCell>
                  <TableCell />
                </TableRow>
                <TableRow sx={{ '& td': { color: 'text.secondary' } }}>
                  <TableCell colSpan={4} />
                  <TableCell align="right">{p.porcentajes.efectivo}%</TableCell>
                  <TableCell align="right">{p.porcentajes.monotributo}%</TableCell>
                  <TableCell align="right">{p.porcentajes.riNeto}%</TableCell>
                  <TableCell colSpan={3} />
                </TableRow>
              </TableBody>
            </Table>
            <Stack direction="row" spacing={4} mt={2} flexWrap="wrap">
              <Resumen label="VENTA MENSUAL" value={p.ventaMensual} />
              <Resumen label="VENTA DIARIA" value={p.ventaDiaria} />
              <Resumen label="VENTA X UNIDAD" value={p.ventaPorUnidad} />
            </Stack>
          </Box>
        )}
      </CardContent>
    </Card>
  );
}

function Resumen({ label, value }: { label: string; value: number }) {
  return (
    <Box>
      <Typography variant="caption" sx={{ fontFamily: 'monospace', color: 'text.secondary' }}>
        {label}
      </Typography>
      <Typography variant="h6" fontWeight={800}>
        {formatPesos(value)}
      </Typography>
    </Box>
  );
}
