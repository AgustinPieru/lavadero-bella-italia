// Grilla de 12 columnas para los formularios de carga: en pantallas chicas
// cada campo ocupa todo el ancho (o la mitad), y en escritorio se reparten
// en columnas iguales para que todo quede alineado.
export const formGridSx = {
  display: 'grid',
  gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(12, 1fr)' },
  gap: 2,
  alignItems: 'start',
} as const;

export const col = (md: number) => ({ gridColumn: { xs: 'auto', md: `span ${md}` } });

// Oculta las flechitas de los <input type="number"> (estorban y se tocan sin querer).
export const sinSpinner = {
  '& input[type=number]': { MozAppearance: 'textfield' },
  '& input[type=number]::-webkit-outer-spin-button, & input[type=number]::-webkit-inner-spin-button': {
    WebkitAppearance: 'none',
    margin: 0,
  },
} as const;
