import React, { useEffect, useId, useRef, useState } from 'react';
import { HiOutlineLockClosed, HiOutlineX } from 'react-icons/hi';
import { formatDate } from '../../utils/formatters';
import { weekday, weekLabel } from './calendar';

export const blockedHours = ({ inicio, termino }) => inicio === '00:00:00' && termino === '24:00:00'
  ? 'Todo el día' : inicio.slice(0, 5) + '–' + termino.slice(0, 5);

const BlockDialog = ({ block, instructor, days, activeDay, onClose, onSave, onRemove }) => {
  const dialog = useRef(null);
  const title = useId();
  const [dates, setDates] = useState([activeDay]);
  const [allDay, setAllDay] = useState(false);
  const [start, setStart] = useState('08:15');
  const [end, setEnd] = useState('09:45');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const modal = dialog.current;
    modal.showModal();
    return () => modal.close();
  }, []);

  const close = () => {
    dialog.current.close();
    onClose();
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (!block && (!dates.length || (!allDay && end <= start))) {
      setError(!dates.length ? 'Selecciona al menos un día.' : 'La hora de término debe ser posterior a la de inicio.');
      return;
    }
    setBusy(true);
    try {
      if (block) await onRemove(block.id);
      else await onSave({
        fechas: [...dates].sort(), inicio: allDay ? '00:00' : start, termino: allDay ? '24:00' : end, motivo: reason.trim(),
      });
      close();
    } catch (failure) {
      setError(failure.response?.data?.error || 'No se pudo guardar el cambio. Intenta de nuevo.');
      setBusy(false);
    }
  };

  return (
    <dialog className="agenda-dialog agenda-block-dialog" ref={dialog} aria-labelledby={title} onCancel={(event) => {
      event.preventDefault();
      if (!busy) close();
    }}>
      <header className="agenda-dialog-header">
        <div>
          <h2 id={title}>{block ? 'Horario bloqueado' : 'Bloquear horario'}</h2>
          <p>{instructor} · {block ? formatDate(block.fecha) : weekLabel(days)}</p>
        </div>
        <button type="button" className="agenda-icon-button" disabled={busy} aria-label="Cerrar" onClick={close}><HiOutlineX /></button>
      </header>
      <form onSubmit={submit}>
        {error && <p className="agenda-error" role="alert">{error}</p>}
        {block ? (
          <div className="agenda-block-summary">
            <strong><HiOutlineLockClosed aria-hidden="true" /> {blockedHours(block)}</strong>
            {block.motivo && <p>{block.motivo}</p>}
          </div>
        ) : (
          <fieldset className="agenda-form-fields" disabled={busy}>
            <div>
              <p id={title + '-days'} className="label-field">Días de esta semana</p>
              <div className="agenda-pickers" role="group" aria-labelledby={title + '-days'}>
                {days.map((date) => (
                  <button type="button" key={date} aria-pressed={dates.includes(date)}
                    aria-label={weekday(date) + ' ' + Number(date.slice(-2))}
                    onClick={() => setDates((current) => current.includes(date)
                      ? current.filter((selected) => selected !== date) : [...current, date])}>
                    {weekday(date).slice(0, 3)} {Number(date.slice(-2))}
                  </button>
                ))}
              </div>
            </div>
            <label className="agenda-all-day">
              <input type="checkbox" checked={allDay} onChange={(event) => setAllDay(event.target.checked)} /> Todo el día
            </label>
            {!allDay && (
              <div className="agenda-block-times">
                <label><span className="label-field">Inicio</span>
                  <input type="time" className="input-field" required value={start} onChange={(event) => setStart(event.target.value)} />
                </label>
                <label><span className="label-field">Término</span>
                  <input type="time" className="input-field" required value={end} onChange={(event) => setEnd(event.target.value)} />
                </label>
              </div>
            )}
            <label><span className="label-field">Motivo (opcional)</span>
              <input type="text" className="input-field" maxLength={120} value={reason}
                onChange={(event) => setReason(event.target.value)} />
            </label>
          </fieldset>
        )}
        <footer className="agenda-dialog-footer">
          <button type="button" className="btn-secondary" onClick={close} disabled={busy}>Cerrar</button>
          <button type="submit" className="btn-primary" disabled={busy}>
            {busy ? 'Guardando…' : block ? 'Desbloquear horario' : 'Guardar bloqueo'}
          </button>
        </footer>
      </form>
    </dialog>
  );
};

export default BlockDialog;
