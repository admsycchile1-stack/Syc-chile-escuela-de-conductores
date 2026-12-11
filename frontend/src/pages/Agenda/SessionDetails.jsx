import React, { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { HiOutlineCheckCircle, HiOutlineMail, HiOutlinePhone, HiOutlineX } from 'react-icons/hi';
import { formatDate } from '../../utils/formatters';
import { sessionDurationLabel, sessionName, todayInChile, weekday } from './calendar';

const SessionDetails = ({ session, instructor, onClose, onEdit, onRealization, onDelete, psicotecnicos }) => {
  const dialog = useRef(null);
  const titleId = useId();
  const { alumno, fecha, inicio, termino, realizada, no_asistio, observaciones } = session;
  const label = psicotecnicos ? 'Cita' : 'Clase';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const email = alumno?.email?.trim();
  const phone = alumno?.telefono?.trim();
  const dial = phone?.replace(/[^\d+]/g, '');

  useEffect(() => {
    const modal = dialog.current;
    modal.showModal();
    return () => modal.close();
  }, []);

  const close = (action) => {
    dialog.current.close();
    action();
  };

  const changeRealization = async (status) => {
    setBusy(true);
    setError('');
    try {
      await onRealization(status);
    } catch (failure) {
      setError(failure.response?.data?.error || 'No se pudo actualizar la ' + label.toLowerCase() + '.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setError('');
    try {
      await onDelete();
      close(onClose);
    } catch (failure) {
      setError(failure.response?.data?.error || 'No se pudo eliminar el horario.');
      setBusy(false);
    }
  };

  return (
    <dialog className="agenda-dialog agenda-session-details" ref={dialog} aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        if (!busy) close(onClose);
      }}>
      <header className="agenda-dialog-header">
        <div>
          <h2 id={titleId}>{sessionName(session, psicotecnicos)}</h2>
          <p>{weekday(fecha)} {formatDate(fecha)} · {inicio.slice(0, 5)}–{termino.slice(0, 5)} · {sessionDurationLabel(session)}</p>
          {!alumno && session.nombre_particular && <p>{psicotecnicos ? 'Atención particular' : 'Alumno sin registrar'}</p>}
        </div>
        <button type="button" className="agenda-icon-button" onClick={() => close(onClose)} disabled={busy} aria-label="Cerrar"><HiOutlineX /></button>
      </header>
      {(alumno || instructor || observaciones) && (
        <dl className="agenda-contact">
          {alumno && (
            <>
              <div>
                <dt><HiOutlineMail aria-hidden="true" /> Correo electrónico</dt>
                <dd>{email ? (
                  <a href={'mailto:' + encodeURIComponent(email).replace('%40', '@')}>{email}</a>
                ) : 'Sin correo registrado'}</dd>
              </div>
              <div>
                <dt><HiOutlinePhone aria-hidden="true" /> Teléfono</dt>
                <dd>{dial && /^\+?\d+$/.test(dial) ? (
                  <a href={'tel:' + dial}>{phone}</a>
                ) : phone || 'Sin teléfono registrado'}</dd>
              </div>
            </>
          )}
          {instructor && <div><dt>Instructor de la clase</dt><dd>{instructor}</dd></div>}
          {observaciones && <div><dt>Observaciones</dt><dd className="whitespace-pre-wrap">{observaciones}</dd></div>}
        </dl>
      )}
      <div className="agenda-realization">
        <p role="status">
          {no_asistio ? <HiOutlineX aria-hidden="true" /> : <HiOutlineCheckCircle aria-hidden="true" />}
          {no_asistio ? 'No asistió' : label + (realizada ? ' realizada' : ' agendada')}
        </p>
        {fecha <= todayInChile() && (
          <div className="agenda-realization-actions" aria-busy={busy}>
            <button type="button" className="btn-secondary" onClick={() => changeRealization({ realizada: !realizada })} disabled={busy}>
              {busy ? 'Guardando…' : realizada ? 'Quitar confirmación' : 'Marcar como realizada'}
            </button>
            {!psicotecnicos && (
              <button type="button" className="btn-secondary" onClick={() => changeRealization({ no_asistio: !no_asistio })} disabled={busy}>
                {no_asistio ? 'Quitar inasistencia' : 'Marcar como no asistió'}
              </button>
            )}
          </div>
        )}
      </div>
      {error && <p className="agenda-error" role="alert">{error}</p>}
      {confirmDelete ? (
        <footer className="agenda-dialog-footer">
          <p className="w-full">¿Eliminar este horario y liberar el cupo?</p>
          <button type="button" className="btn-secondary" onClick={() => setConfirmDelete(false)} disabled={busy}>Volver</button>
          <button type="button" className="btn-danger" onClick={remove} disabled={busy}>Confirmar eliminación</button>
        </footer>
      ) : (
        <footer className="agenda-dialog-footer agenda-session-actions">
          {alumno && <Link to={'/alumnos/' + alumno.id} className="text-primary-600 underline">Ver ficha del alumno</Link>}
          <div>
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => close(() => onEdit(false))}>Editar horario</button>
            <button type="button" className="btn-primary" disabled={busy} onClick={() => close(() => onEdit(true))}>Mover horario</button>
            <button type="button" className="text-red-800 hover:underline" disabled={busy}
              onClick={() => setConfirmDelete(true)}>Eliminar horario</button>
          </div>
        </footer>
      )}
    </dialog>
  );
};

export default SessionDetails;
