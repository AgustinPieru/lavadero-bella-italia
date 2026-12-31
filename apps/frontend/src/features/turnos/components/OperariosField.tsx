import { Autocomplete, Chip, TextField } from '@mui/material';

interface Props {
  value: string[];
  onChange: (v: string[]) => void;
  options: string[];
  label?: string;
  helperText?: string;
  autoFocus?: boolean;
}

// Se puede elegir de la lista o escribir un nombre nuevo (Enter o salir del campo
// lo agrega). Admite varios. No se separa por coma: los nombres van como
// "Apellido, Nombre".
export default function OperariosField({ value, onChange, options, label = 'Responsable del servicio', helperText, autoFocus }: Props) {
  return (
    <Autocomplete
      multiple
      freeSolo
      autoSelect
      options={options.filter((o) => !value.includes(o))}
      value={value}
      onChange={(_, v) => onChange([...new Set(v.map((x) => String(x).trim()).filter(Boolean))])}
      renderTags={(tags, getTagProps) => tags.map((o, i) => <Chip size="small" label={o} {...getTagProps({ index: i })} key={o} />)}
      renderInput={(params) => (
        <TextField {...params} autoFocus={autoFocus} label={label} placeholder={value.length ? 'Otro nombre + Enter' : 'Escribí un nombre y apretá Enter (podés cargar varios)'} helperText={helperText} InputLabelProps={{ shrink: true }} />
      )}
    />
  );
}
