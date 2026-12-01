import React, { useEffect, useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { HiOutlineCheckCircle, HiOutlineMail, HiOutlinePhone, HiOutlineX } from 'react-icons/hi';
import { formatDate } from '../../utils/formatters';
import { blockLabel, todayInChile, weekday } from './calendar';

const SessionDetails = ({ session, instructor, onClose, onEdit, onRealization }) => {
  const dialog = useRef(null);
  const titleId = useId();
  const { alumno, fecha, inicio, termino, bloques, realizada } = session;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const email = alumno.email?.trim();
  const phone = alumno.telefono?.trim();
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

  const changeRealization = async () => {
    setBusy(true);
    setError('');
    try {
      await onRealization(!realizada);
    } catch (failure) {
      setError(failure.response?.data?.error || 'No se pudo actualizar la clase.');
    } finally {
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
          <h2 id={titleId}>{alumno.nombre}</h2>
          <p>{weekday(fecha)} {formatDate(fecha)} · {inicio.slice(0, 5)}–{termino.slice(0, 5)} · {blockLabel(bloques)}</p>
        </div>
        <button type="button" className="agenda-icon-button" onClick={() => close(onClose)} disabled={busy} aria-label="Cerrar"><HiOutlineX /></button>
      </header>
      <dl className="agenda-contact">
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
        {instructor && <div><dt>Instructor de la clase</dt><dd>{instructor}</dd></div>}
      </dl>
      <div className="agenda-realization">
        <p role="status"><HiOutlineCheckCircle aria-hidden="true" /> {realizada ? 'Clase realizada' : 'Clase agendada'}</p>
        {fecha <= todayInChile() && (
          <button type="button" className="btn-secondary" onClick={changeRealization} disabled={busy}>
            {busy ? 'Guardando…' : realizada ? 'Quitar confirmación' : 'Marcar como realizada'}
          </button>
        )}
      </div>
      {error && <p className="agenda-error" role="alert">{error}</p>}
      <footer className="agenda-dialog-footer">
        <Link to={'/alumnos/' + alumno.id} className="btn-secondary">Ver ficha del alumno</Link>
        <button type="button" className="btn-primary" onClick={() => close(onEdit)}>Editar clase</button>
      </footer>
    </dialog>
  );
};

export default SessionDetails;
