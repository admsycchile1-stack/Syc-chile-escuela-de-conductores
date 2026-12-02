import React, { useEffect, useId, useRef, useState } from 'react';
import { HiOutlineDownload, HiOutlineShare, HiOutlineX } from 'react-icons/hi';
import api from '../../api/axios';
import { addDays, dateRangeLabel, mondayOf } from './calendar';
import { scheduleImage } from './scheduleImage';

const periodRange = (period, week, firstDate, count, month) => {
  if (period === 'month') {
    if (!/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month)) return null;
    const [year, number] = month.split('-').map(Number);
    return { start: month + '-01', end: new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10) };
  }
  if (period === 'weeks' && (!/^[1-9]\d{3}-\d{2}-\d{2}$/.test(firstDate)
    || Number.isNaN(new Date(firstDate + 'T00:00:00Z').getTime())
    || !Number.isInteger(Number(count)) || count < 2 || count > 12)) return null;
  const start = period === 'weeks' ? mondayOf(firstDate) : week;
  return { start, end: addDays(start, period === 'weeks' ? (Number(count) - 1) * 7 + 5 : 5) };
};

const fileName = (instructor, start, end) => {
  const slug = instructor.normalize('NFD').toLowerCase().replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'instructor';
  return 'horario-' + slug + '-' + start + '-a-' + end + '.png';
};

const ExportScheduleDialog = ({ instructor, instructorId, week, activeDay, onClose, endpoint, paletteId, psicotecnicos }) => {
  const modal = useRef(null);
  const title = useId();
  const [period, setPeriod] = useState('week');
  const [firstDate, setFirstDate] = useState(week);
  const [count, setCount] = useState(2);
  const [month, setMonth] = useState(activeDay.slice(0, 7));
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const range = periodRange(period, week, firstDate, count, month);
  const scheduleTitle = psicotecnicos ? 'Horario de psicotécnicos' : 'Horario de prácticas';

  useEffect(() => {
    const dialog = modal.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useEffect(() => {
    if (!preview) return undefined;
    return () => URL.revokeObjectURL(preview.url);
  }, [preview]);

  const close = () => {
    modal.current.close();
    onClose();
  };

  const change = (setter) => (event) => {
    setter(event.target.value);
    setPreview(null);
    setError('');
  };

  const generate = async (event) => {
    event.preventDefault();
    if (!range) return;
    setBusy(true);
    setPreview(null);
    setError('');
    try {
      const { start, end } = range;
      const { data } = await api.get(endpoint + '/exportacion', {
        params: { desde: start, hasta: end, ...(psicotecnicos ? {} : { instructor_id: instructorId }) },
      });
      if (!data.clases.length) {
        setError(psicotecnicos ? 'No hay citas agendadas en este período.' : 'El instructor no tiene clases agendadas en este período.');
        return;
      }
      const image = await scheduleImage(data, range, paletteId, scheduleTitle, psicotecnicos ? 'cita' : 'clase');
      const file = new File([image], fileName(data.instructor, start, end), { type: 'image/png' });
      setPreview({ file, url: URL.createObjectURL(image) });
    } catch (failure) {
      setError(failure.response?.data?.error || failure.message || 'No se pudo generar el horario.');
    } finally {
      setBusy(false);
    }
  };

  const share = async () => {
    setError('');
    try {
      await navigator.share({ files: [preview.file], title: scheduleTitle });
    } catch (failure) {
      if (failure.name !== 'AbortError') setError('No se pudo compartir la imagen. Puedes descargarla y adjuntarla.');
    }
  };

  const canShare = preview && navigator.share && navigator.canShare?.({ files: [preview.file] });

  return (
    <dialog className="agenda-dialog agenda-export-dialog" ref={modal} aria-labelledby={title} onCancel={(event) => {
      event.preventDefault();
      if (!busy) close();
    }}>
      <header className="agenda-dialog-header">
        <div><h2 id={title}>Exportar horario</h2><p>{instructor}</p></div>
        <button type="button" className="agenda-icon-button" onClick={close} disabled={busy} aria-label="Cerrar"><HiOutlineX /></button>
      </header>
      <form onSubmit={generate}>
        <fieldset className="agenda-form-fields" disabled={busy}>
          <label>
            <span className="label-field">Período</span>
            <select className="select-field" value={period} onChange={change(setPeriod)}>
              <option value="week">Semana visible</option>
              <option value="weeks">Varias semanas</option>
              <option value="month">Mes completo</option>
            </select>
          </label>
          {period === 'weeks' && (
            <div className="agenda-block-times">
              <label><span className="label-field">Fecha de la primera semana</span>
                <input type="date" className="input-field" required value={firstDate} onChange={change(setFirstDate)} />
              </label>
              <label><span className="label-field">Cantidad de semanas</span>
                <input type="number" className="input-field" required min="2" max="12" value={count} onChange={change(setCount)} />
              </label>
            </div>
          )}
          {period === 'month' && (
            <label><span className="label-field">Mes</span>
              <input type="month" className="input-field" required placeholder="AAAA-MM" value={month} onChange={change(setMonth)} />
            </label>
          )}
          {range && <p className="agenda-export-range">{dateRangeLabel(range.start, range.end)}</p>}
          {error && <p className="agenda-error agenda-export-error" role="alert">{error}</p>}
          {preview && (
            <div className="agenda-export-preview" tabIndex={0} role="region" aria-label="Vista previa desplazable">
              <img src={preview.url} alt={psicotecnicos ? scheduleTitle : scheduleTitle + ' del instructor ' + instructor} />
            </div>
          )}
        </fieldset>
        <footer className="agenda-dialog-footer agenda-export-actions">
          <button type="submit" className={preview ? 'btn-secondary' : 'btn-primary'} disabled={busy || !range}>
            {busy ? 'Generando…' : preview ? 'Actualizar imagen' : 'Generar imagen'}
          </button>
          {preview && (
            <a className="btn-primary" href={preview.url} download={preview.file.name}>
              <HiOutlineDownload aria-hidden="true" /> Descargar PNG
            </a>
          )}
          {canShare && <button type="button" className="btn-secondary" onClick={share}>
            <HiOutlineShare aria-hidden="true" /> Compartir imagen
          </button>}
        </footer>
      </form>
    </dialog>
  );
};

export default ExportScheduleDialog;
