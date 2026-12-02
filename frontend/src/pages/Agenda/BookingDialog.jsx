import React, { useEffect, useId, useRef, useState } from 'react';
import { HiOutlinePlus, HiOutlineX, HiOutlineTrash } from 'react-icons/hi';
import StudentPicker from './StudentPicker';
import { addDays, blockLabel, classTypes, endTime, hoursForDate, weekday } from './calendar';

const sessionRow = (session, key) => ({
  key, fecha: session.fecha, inicio: session.inicio.slice(0, 5), bloques: session.bloques,
});

const BookingDialog = ({ booking, selectedInstructor, days, options, onClose, onSave, onDelete, psicotecnicos }) => {
  const dialog = useRef(null);
  const nextKey = useRef(1);
  const titleId = useId();
  const editing = Boolean(booking.id);
  const moving = Boolean(booking.moveOnly);
  const [student, setStudent] = useState(String(booking.alumno_id || ''));
  const hasStudents = Boolean(options?.alumnos.length);
  const [particular, setParticular] = useState(() => editing ? !booking.alumno_id : !booking.alumno_id && !hasStudents);
  const [guestName, setGuestName] = useState(booking.nombre_particular || '');
  const [classType, setClassType] = useState(booking.tipo_clase || 'regular');
  const [instructor, setInstructor] = useState(String(booking.instructor_id || selectedInstructor));
  const [notes, setNotes] = useState(booking.observaciones || '');
  const [rows, setRows] = useState(() => [sessionRow(booking, 0)]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const fixedMinutes = classTypes[classType].minutes;
  const minutesPerBlock = fixedMinutes || 45;

  useEffect(() => {
    const modal = dialog.current;
    modal.showModal();
    return () => modal.close();
  }, []);

  const addDay = (date) => {
    const inicio = psicotecnicos ? hoursForDate(options.horario, date).inicio : '08:15';
    setRows([...rows, { key: nextKey.current++, fecha: date, inicio, bloques: psicotecnicos ? 1 : 2 }]);
  };

  const toggleDay = (date) => {
    const included = rows.some(({ fecha }) => fecha === date);
    if (included && rows.length > 1) setRows(rows.filter(({ fecha }) => fecha !== date));
    if (!included && rows.length < 6) addDay(date);
  };

  const addOtherDay = () => {
    const usedDates = new Set(rows.map(({ fecha }) => fecha));
    let date = days[0];
    const isClosed = (day) => psicotecnicos ? !hoursForDate(options.horario, day) : weekday(day) === 'domingo';
    while (usedDates.has(date) || isClosed(date)) date = addDays(date, 1);
    addDay(date);
  };

  const changeRow = (key, field, value) => {
    setRows(rows.map((row) => row.key === key ? { ...row, [field]: value } : row));
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!particular && !student) {
      setError('Selecciona un alumno de los resultados.');
      return;
    }
    const sesiones = rows.map(({ fecha, inicio, bloques }) => ({ fecha, inicio, bloques: fixedMinutes ? 1 : Number(bloques) }));
    if (sesiones.some(({ inicio, bloques }) => !endTime(inicio, bloques, minutesPerBlock))) {
      setError((psicotecnicos ? 'Cada cita' : 'Cada clase') + ' debe terminar el mismo día y tener al menos un bloque.');
      return;
    }
    if (new Set(sesiones.map(({ fecha }) => fecha)).size !== sesiones.length) {
      setError('Indica una sola hora de inicio por día y suma allí los bloques consecutivos.');
      return;
    }
    if (psicotecnicos) {
      for (const { fecha, inicio, bloques } of sesiones) {
        const hours = hoursForDate(options.horario, fecha);
        if (!hours) {
          setError('Las citas de psicotécnico se agendan de lunes a viernes.');
          return;
        }
        if (inicio < hours.inicio || endTime(inicio, bloques) > hours.termino) {
          setError('La cita del ' + fecha + ' debe quedar entre las ' + hours.inicio + ' y las ' + hours.termino + '.');
          return;
        }
      }
    }
    setBusy(true);
    setError('');
    try {
      const person = particular ? { particular: true, nombre_particular: guestName.trim() } : { alumno_id: Number(student) };
      const data = { ...person, sesiones };
      if (!psicotecnicos) {
        data.instructor_id = Number(instructor);
        data.tipo_clase = classType;
        if (!moving) data.observaciones = notes.trim() || null;
      }
      await onSave(data);
    } catch (failure) {
      setError(failure.response?.data?.error || 'No se pudo guardar. Intenta de nuevo.');
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setError('');
    try {
      await onDelete();
    } catch (failure) {
      setError(failure.response?.data?.error || (psicotecnicos ? 'No se pudo cancelar la cita.' : 'No se pudo cancelar la clase.'));
      setBusy(false);
    }
  };

  const total = fixedMinutes ? rows.length : rows.reduce((sum, { bloques }) => sum + Number(bloques || 0), 0);

  return (
    <dialog className="agenda-dialog" ref={dialog} aria-labelledby={titleId} onCancel={(event) => {
      event.preventDefault();
      if (!busy) onClose();
    }}>
      <header className="agenda-dialog-header">
        <div>
          <h2 id={titleId}>{moving ? 'Mover horario' : editing ? 'Editar horario' : psicotecnicos ? 'Agendar psicotécnico' : 'Agendar clases'}</h2>
          <p>{moving ? (psicotecnicos ? 'Elige la nueva fecha y hora de la cita.' : 'Elige la nueva fecha, hora o instructor para esta clase.') :
            fixedMinutes ? 'Duración por clase: ' + fixedMinutes + ' minutos.' :
              'Cada bloque dura 45 minutos. Los bloques del mismo día son seguidos.'}</p>
        </div>
        <button className="agenda-icon-button" type="button" onClick={onClose} disabled={busy} aria-label="Cerrar"><HiOutlineX /></button>
      </header>
      <form onSubmit={submit} className="agenda-form">
        {error && <p className="agenda-error" role="alert">{error}</p>}
        <fieldset disabled={busy} className="agenda-form-fields">
          <label>
            <span className="label-field">{psicotecnicos ? 'Tipo de cita' : 'Tipo de alumno'}</span>
            <select className="select-field" value={particular ? 'particular' : 'alumno'} disabled={moving}
              onChange={(event) => {
                setParticular(event.target.value === 'particular');
                setError('');
              }}>
              <option value="alumno" disabled={!hasStudents}>Alumno registrado</option>
              <option value="particular">{psicotecnicos ? 'Atención particular' : 'Alumno sin registrar'}</option>
            </select>
          </label>
          <div className={psicotecnicos ? undefined : 'agenda-form-people'}>
            {particular ? (
              <label>
                <span className="label-field">Nombre (opcional)</span>
                <input type="text" className="input-field" value={guestName} readOnly={moving} maxLength={150}
                  onChange={(event) => setGuestName(event.target.value)} />
              </label>
            ) : (
              <StudentPicker students={options.alumnos} disabled={moving} value={student} onChange={(id) => {
                setStudent(id);
                setError('');
              }} />
            )}
            {!psicotecnicos && (
              <div>
                <label className="label-field" htmlFor="agenda-instructor">Instructor</label>
                <select className="select-field" id="agenda-instructor" required value={instructor} onChange={(event) => setInstructor(event.target.value)}>
                  {options.instructores.map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
                </select>
              </div>
            )}
          </div>
          {!psicotecnicos && (
            <label>
              <span className="label-field">Tipo de clase</span>
              <select className="select-field" value={classType} disabled={moving} onChange={(event) => {
                setClassType(event.target.value);
                setError('');
              }}>
                {Object.entries(classTypes).map(([value, { label, minutes }]) => (
                  <option key={value} value={value}>{label}{minutes ? ' · ' + minutes + ' min' : ''}</option>
                ))}
              </select>
            </label>
          )}
          {!editing && (
            <div>
              <p className="label-field">Días de esta semana</p>
              <div className="agenda-pickers">
                {days.map((date) => {
                  const picked = rows.some(({ fecha }) => fecha === date);
                  return <button key={date} type="button" aria-pressed={picked} onClick={() => toggleDay(date)}
                    disabled={picked ? rows.length === 1 : rows.length >= 6}>{weekday(date).slice(0, 3)} {Number(date.slice(-2))}</button>;
                })}
              </div>
            </div>
          )}
          <div className="agenda-form-sessions">
            {rows.map(({ key, fecha, inicio, bloques }, index) => (
              <div className="agenda-form-session" key={key}>
                <label><span className="label-field">Fecha</span><input type="date" className="input-field" required value={fecha}
                  onChange={(event) => changeRow(key, 'fecha', event.target.value)} /></label>
                <label><span className="label-field">Inicio</span><input type="time" className="input-field" required value={inicio}
                  onChange={(event) => changeRow(key, 'inicio', event.target.value)} /></label>
                {fixedMinutes ? (
                  <p className="agenda-end"><span className="label-field">Duración</span><output>{fixedMinutes} min</output></p>
                ) : (
                  <label><span className="label-field">Bloques</span><input type="number" className="input-field" required min="1" max="31" value={bloques} readOnly={moving}
                    onChange={(event) => changeRow(key, 'bloques', event.target.value)} /></label>
                )}
                <p className="agenda-end"><span className="label-field">Término</span>
                  <output>{endTime(inicio, fixedMinutes ? 1 : bloques, minutesPerBlock) || '—'}</output>
                </p>
                <button type="button" className="agenda-icon-button" aria-label={'Quitar día ' + (index + 1)} disabled={rows.length === 1}
                  onClick={() => setRows(rows.filter((row) => row.key !== key))}><HiOutlineX /></button>
              </div>
            ))}
          </div>
          {!editing && (
            <button type="button" className="agenda-add-day" onClick={addOtherDay} disabled={rows.length >= 6}>
              <HiOutlinePlus aria-hidden="true" /> Añadir otra fecha
            </button>
          )}
          {!psicotecnicos && !moving && (
            <div>
              <label className="label-field" htmlFor={titleId + '-notes'}>Observaciones (opcional)</label>
              <textarea id={titleId + '-notes'} className="input-field resize-y" rows={3} maxLength={500} value={notes}
                placeholder="Ej. Clase particular o refuerzo de estacionamiento"
                aria-describedby={rows.length > 1 ? titleId + '-notes-help' : undefined}
                onChange={(event) => setNotes(event.target.value)} />
              {rows.length > 1 && <p className="agenda-export-range" id={titleId + '-notes-help'}>
                La observación se guardará en todas las clases seleccionadas.
              </p>}
            </div>
          )}
        </fieldset>
        <footer className="agenda-dialog-footer">
          {editing && !moving ? (
            confirmDelete ? (
              <button type="button" className="btn-danger" onClick={remove} disabled={busy}>Confirmar cancelación</button>
            ) : (
              <button type="button" className="agenda-cancel-class" onClick={() => setConfirmDelete(true)} disabled={busy}>
                <HiOutlineTrash aria-hidden="true" /> {psicotecnicos ? 'Cancelar cita' : 'Cancelar clase'}
              </button>
            )
          ) : (
            <p>{fixedMinutes ? total + (total === 1 ? ' clase' : ' clases') : blockLabel(total)} · {total * minutesPerBlock} min</p>
          )}
          <button type="submit" className="btn-primary" disabled={busy}>{busy ? 'Procesando…' :
            moving ? 'Mover horario' : 'Guardar ' + (editing ? 'cambios' : psicotecnicos ? 'citas' : 'clases')}</button>
        </footer>
      </form>
    </dialog>
  );
};

export default BookingDialog;
