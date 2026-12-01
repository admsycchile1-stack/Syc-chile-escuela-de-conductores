import React, { useId, useState } from 'react';
import api from '../../api/axios';
import Modal from '../../components/common/Modal';
import { formatNumberInput, parseNumberInput } from '../../utils/formatters';
import { todayInChile } from '../Agenda/calendar';
import { paymentMethodLabel, paymentMethods } from './paymentMethods';

const fields = [
  { key: 'nombre', label: 'Nombre completo', max: 150 },
  { key: 'rut', label: 'RUT', max: 20 },
  { key: 'telefono', label: 'Teléfono', type: 'tel', max: 50 },
  { key: 'email', label: 'Correo electrónico', type: 'email', max: 150 },
  { key: 'direccion', label: 'Dirección', max: 255 },
];

const ContractDialog = ({ alumno, onClose, onGenerated }) => {
  const listId = useId();
  const [info, setInfo] = useState(() => ({
    nombre: alumno.nombre || '',
    rut: alumno.rut || '',
    telefono: alumno.telefono || '',
    email: alumno.email || '',
    direccion: alumno.direccion || '',
    medio_pago: alumno.medio_pago && alumno.medio_pago !== 'otro' ? paymentMethodLabel(alumno.medio_pago) : '',
    valor_curso: alumno.valor_curso == null ? '' : formatNumberInput(alumno.valor_curso),
    fecha: todayInChile(),
  }));
  const [confirmed, setConfirmed] = useState(false);
  const [requireConfirmation, setRequireConfirmation] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const amount = parseNumberInput(info.valor_curso);
  const paid = (alumno.pagos || []).reduce((total, payment) =>
    payment.fecha <= info.fecha ? total + Number(payment.monto) : total, 0);
  const needsConfirmation = requireConfirmation || (amount > 0 && paid < amount);

  const change = (field, value) => {
    setInfo((current) => ({ ...current, [field]: value }));
    setError('');
    if (['fecha', 'valor_curso', 'medio_pago'].includes(field)) {
      setConfirmed(false);
      setRequireConfirmation(false);
    }
  };

  const generate = async (event) => {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      const { data } = await api.post('/alumnos/' + alumno.id + '/contrato', {
        ...info, valor_curso: amount, pago_confirmado: confirmed,
      }, { responseType: 'blob' });
      const url = URL.createObjectURL(data);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'contrato-diurno-' + alumno.id + '-' + info.fecha + '.docx';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      onGenerated();
      onClose();
    } catch (failure) {
      try {
        const details = JSON.parse(await failure.response.data.text());
        if (details.requiresPaymentConfirmation) setRequireConfirmation(true);
        setError(details.fields?.length ? details.error + ' ' + details.fields.join(', ') + '.' : details.error);
      } catch {
        setError('No se pudo generar el contrato. Vuelve a intentar.');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal isOpen title="Generar contrato diurno" size="lg" onClose={() => { if (!busy) onClose(); }}>
      <p className="text-dark-400 text-sm mb-4">Revisa los datos del alumno y completa los campos pendientes para descargar el contrato Word.</p>
      {error && <p className="student-upload-error mb-4" role="alert">{error}</p>}
      <form onSubmit={generate} className="space-y-4">
        <fieldset disabled={busy} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {fields.map(({ key, label, type = 'text', max }) => (
            <label key={key} className={key === 'direccion' ? 'sm:col-span-2' : undefined}>
              <span className="label-field">{label}</span>
              <input type={type} className="input-field" maxLength={max} value={info[key]}
                onChange={(event) => change(key, event.target.value)} required />
            </label>
          ))}
          <label><span className="label-field">Fecha de firma</span>
            <input type="date" className="input-field" value={info.fecha} onChange={(event) => change('fecha', event.target.value)} required />
          </label>
          <label><span className="label-field">Valor del curso (CLP)</span>
            <input type="text" inputMode="numeric" className="input-field" maxLength={10} value={info.valor_curso}
              onChange={(event) => change('valor_curso', formatNumberInput(event.target.value))} required />
          </label>
          <label className="sm:col-span-2"><span className="label-field">Método de pago</span>
            <input type="text" className="input-field" list={listId} maxLength={50} value={info.medio_pago}
              onChange={(event) => change('medio_pago', event.target.value)} required />
            <datalist id={listId}>
              {paymentMethods.filter(({ value }) => value !== 'otro').map(({ label }) => <option key={label} value={label} />)}
            </datalist>
          </label>
          {needsConfirmation && (
            <label className="sm:col-span-2 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <input type="checkbox" className="mt-1" checked={confirmed}
                onChange={(event) => { setConfirmed(event.target.checked); setError(''); }} required />
              Confirmo que el curso está pagado en su totalidad a la fecha de firma.
            </label>
          )}
        </fieldset>
        <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-dark-700">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>Cancelar</button>
          <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Generando…' : 'Descargar contrato Word'}</button>
        </div>
      </form>
    </Modal>
  );
};

export default ContractDialog;
