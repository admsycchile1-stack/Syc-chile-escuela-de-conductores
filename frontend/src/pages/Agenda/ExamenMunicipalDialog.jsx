import React, { useEffect, useId, useRef, useState } from 'react';
import { HiOutlineX } from 'react-icons/hi';
import StudentPicker from './StudentPicker';
import { addDays, mondayOf, todayInChile, weekday } from './calendar';

const nextSaturday = () => {
  const today = todayInChile();
  const saturday = addDays(mondayOf(today), 5);
  return saturday < today ? addDays(saturday, 7) : saturday;
};

const ExamenMunicipalDialog = ({ action, students, onClose, onSave }) => {
  const dialog = useRef(null);
  const titleId = useId();
  const { type, title, student, description } = action;
  const exam = student?.examen_municipal;
  const [studentId, setStudentId] = useState('');
  const [date, setDate] = useState(() => exam?.fecha || nextSaturday());
  const [time, setTime] = useState(() => exam?.hora?.slice(0, 5) || '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const modal = dialog.current;
    modal.showModal();
    return () => modal.close();
  }, []);

  const submit = async (event) => {
    event.preventDefault();
    if (type === 'add' && !studentId) {
      setError('Selecciona un alumno de los resultados.');
      return;
    }
    if (type === 'schedule' && (!date || weekday(date) !== 'sábado')) {
      setError('Selecciona un sábado para el examen práctico municipal.');
      return;
    }

    setBusy(true);
    setError('');
    try {
      await onSave({ studentId, fecha: date, hora: time });
    } catch (failure) {
      setError(failure.response?.data?.error || 'No se pudo guardar el cambio. Intenta de nuevo.');
      setBusy(false);
    }
  };

  return (
    <dialog ref={dialog} className="agenda-dialog municipal-dialog" aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) onClose();
      }}>
      <header className="agenda-dialog-header">
        <div>
          <h2 id={titleId}>{title}</h2>
          {student && <p>{student.nombre}</p>}
        </div>
        <button className="agenda-icon-button" type="button" onClick={onClose} disabled={busy} aria-label="Cerrar">
          <HiOutlineX aria-hidden="true" />
        </button>
      </header>
      <form onSubmit={submit}>
        {error && <p className="agenda-error" role="alert">{error}</p>}
        <fieldset className="agenda-form-fields" disabled={busy}>
          {description && <p className="agenda-export-range">{description}</p>}
          {type === 'add' && <StudentPicker students={students} value={studentId} onChange={setStudentId} />}
          {type === 'schedule' && (
            <div className="agenda-block-times">
              <label>
                <span className="label-field">Fecha (sábado)</span>
                <input type="date" className="input-field" required value={date} onChange={(event) => setDate(event.target.value)} />
              </label>
              <label>
                <span className="label-field">Hora</span>
                <input type="time" className="input-field" required value={time} onChange={(event) => setTime(event.target.value)} />
              </label>
            </div>
          )}
        </fieldset>
        <footer className="agenda-dialog-footer">
          <button type="button" className="btn-secondary" onClick={onClose} disabled={busy}>Volver</button>
          <button type="submit" className={type === 'remove' ? 'btn-danger' : 'btn-primary'} disabled={busy}>
            {busy ? 'Guardando…' : action.submit || title}
          </button>
        </footer>
      </form>
    </dialog>
  );
};

export default ExamenMunicipalDialog;
