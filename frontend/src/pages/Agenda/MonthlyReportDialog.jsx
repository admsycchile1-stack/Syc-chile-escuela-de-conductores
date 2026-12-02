import React, { useEffect, useId, useRef, useState } from 'react';
import { HiOutlineX } from 'react-icons/hi';
import api from '../../api/axios';

const monthPattern = /^[1-9]\d{3}-(0[1-9]|1[0-2])$/;
const formatBlocks = new Intl.NumberFormat('es-CL');

const MonthlyReportDialog = ({ initialMonth, onClose, endpoint, psicotecnicos }) => {
  const modal = useRef(null);
  const title = useId();
  const [month, setMonth] = useState(initialMonth);
  const [result, setResult] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const validMonth = monthPattern.test(month);
  const current = result?.month === month && result.attempt === attempt ? result : null;

  useEffect(() => {
    const dialog = modal.current;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  useEffect(() => {
    if (!validMonth) return undefined;
    const controller = new AbortController();
    api.get(endpoint + '/reporte-mensual', { params: { mes: month }, signal: controller.signal })
      .then(({ data }) => { if (!controller.signal.aborted) setResult({ month, attempt, rows: data }); })
      .catch(() => { if (!controller.signal.aborted) setResult({ month, attempt, error: true }); });
    return () => controller.abort();
  }, [month, attempt, validMonth, endpoint]);

  const close = () => {
    modal.current.close();
    onClose();
  };

  const rows = current?.rows;
  const totals = rows?.reduce((sum, row) => ({
    realized: sum.realized + row.bloques_realizados,
    scheduled: sum.scheduled + row.bloques_agendados,
  }), { realized: 0, scheduled: 0 });

  return (
    <dialog className="agenda-dialog agenda-export-dialog" ref={modal} aria-labelledby={title} onCancel={(event) => {
      event.preventDefault();
      close();
    }}>
      <header className="agenda-dialog-header">
        <div>
          <h2 id={title}>{psicotecnicos ? 'Bloques de psicotécnicos' : 'Bloques por instructor'}</h2>
          <p>Los bloques realizados corresponden a {psicotecnicos ? 'citas' : 'clases'} confirmadas en la agenda.</p>
        </div>
        <button type="button" className="agenda-icon-button" onClick={close} aria-label="Cerrar"><HiOutlineX /></button>
      </header>
      <div className="agenda-form-fields">
        <label><span className="label-field">Mes</span>
          <input type="month" className="input-field" value={month} placeholder="AAAA-MM" onChange={(event) => setMonth(event.target.value)} />
        </label>
        {!validMonth && <p className="agenda-export-range">Selecciona un mes para consultar el reporte.</p>}
        {validMonth && !current && <p role="status" className="agenda-export-range">Cargando reporte…</p>}
        {current?.error && (
          <div>
            <p role="alert" className="agenda-export-range">No se pudo cargar el reporte.</p>
            <button type="button" className="btn-secondary mt-2" onClick={() => setAttempt((value) => value + 1)}>Volver a intentar</button>
          </div>
        )}
        {rows?.length === 0 && <p className="agenda-export-range">No hay instructores registrados.</p>}
        {rows?.length > 0 && (
          <table className="agenda-monthly-table">
            <thead><tr><th scope="col">{psicotecnicos ? 'Agenda' : 'Instructor'}</th><th scope="col">Realizados</th><th scope="col">Agendados</th></tr></thead>
            <tbody>
              {rows.map(({ id, nombre, bloques_agendados, bloques_realizados }) => (
                <tr key={id}>
                  <th scope="row">{nombre}</th>
                  <td>{formatBlocks.format(bloques_realizados)}</td>
                  <td>{formatBlocks.format(bloques_agendados)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr><th scope="row">Total</th><td>{formatBlocks.format(totals.realized)}</td><td>{formatBlocks.format(totals.scheduled)}</td></tr>
            </tfoot>
          </table>
        )}
      </div>
    </dialog>
  );
};

export default MonthlyReportDialog;
