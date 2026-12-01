export const paymentMethods = [
  { value: 'efectivo', label: 'Efectivo' },
  { value: 'transferencia', label: 'Transferencia' },
  { value: 'tarjeta', label: 'Tarjeta' },
  { value: 'via_online', label: 'Vía Online' },
  { value: 'otro', label: 'Otro' },
];

export const paymentMethodLabel = (value) => paymentMethods.find((method) => method.value === value)?.label || value || '—';
