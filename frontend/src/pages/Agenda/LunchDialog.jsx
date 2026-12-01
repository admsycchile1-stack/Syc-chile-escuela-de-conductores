import React, { useEffect, useId, useRef, useState } from 'react';
import { HiOutlineX } from 'react-icons/hi';
import { weekLabel } from './calendar';

const LunchDialog = ({ instructor, days, lunch, onClose, onSave }) => {
  const modal = useRef(null);
  const title = useId();
  const [start, setStart] = useState(lunch.inicio.slice(0, 5));
  const [end, setEnd] = useState(lunch.termino.slice(0, 5));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const dialog = modal.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  const close = () => {
    modal.current.close();
    onClose();
  };

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (end <= start) {
      setError('La hora de término debe ser posterior a la de inicio.');
      return;
    }
    setBusy(true);
    try {
      await onSave({ inicio: start, termino: end });
      close();
    } catch (failure) {
      setError(failure.response?.data?.error || 'No se pudo guardar la colación.');
      setBusy(false);
    }
  };

  return (
    <dialog className="agenda-dialog agenda-block-dialog" ref={modal} aria-labelledby={title} onCancel={(event) => {
      event.preventDefault();
      if (!busy) close();
    }}>
      <header className="agenda-dialog-header">
        <div>
          <h2 id={title}>Modificar colación</h2>
          <p>{instructor} · {weekLabel(days)}</p>
        </div>
        <button type="button" className="agenda-icon-button" onClick={close} disabled={busy} aria-label="Cerrar"><HiOutlineX /></button>
      </header>
      <form onSubmit={submit}>
        {error && <p className="agenda-error" role="alert">{error}</p>}
        <fieldset className="agenda-form-fields" disabled={busy}>
          <p className="agenda-export-range">El horario se aplica de lunes a sábado de esta semana.</p>
          <div className="agenda-block-times">
            <label><span className="label-field">Inicio</span>
              <input type="time" className="input-field" required value={start} onChange={(event) => setStart(event.target.value)} />
            </label>
            <label><span className="label-field">Término</span>
              <input type="time" className="input-field" required value={end} onChange={(event) => setEnd(event.target.value)} />
            </label>
          </div>
        </fieldset>
        <footer className="agenda-dialog-footer">
          <button type="button" className="btn-secondary" disabled={busy} onClick={() => {
            setStart(lunch.predeterminada.inicio.slice(0, 5));
            setEnd(lunch.predeterminada.termino.slice(0, 5));
            setError('');
          }}>Usar horario habitual</button>
          <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Guardando…' : 'Guardar colación'}</button>
        </footer>
      </form>
    </dialog>
  );
};

export default LunchDialog;
