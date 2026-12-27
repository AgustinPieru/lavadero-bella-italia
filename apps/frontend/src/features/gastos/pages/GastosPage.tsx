import { useState } from 'react';
import { Box, Tab, Tabs, Typography } from '@mui/material';
import EgresosTab from '../components/EgresosTab';
import ManoDeObraTab from '../components/ManoDeObraTab';

// Egresos (compras a proveedores) y mano de obra se llevan por separado, como
// en las planillas del contador: la ganancia es Ventas − Egresos − Mano de obra.
export default function GastosPage() {
  const [tab, setTab] = useState<'egresos' | 'mano-de-obra'>('egresos');

  return (
    <Box>
      <Typography variant="h4" fontWeight={800} mb={1}>
        Gastos
      </Typography>
      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 3, borderBottom: 1, borderColor: 'divider' }}>
        <Tab value="egresos" label="Egresos" />
        <Tab value="mano-de-obra" label="Mano de obra" />
      </Tabs>
      {tab === 'egresos' ? <EgresosTab /> : <ManoDeObraTab />}
    </Box>
  );
}
