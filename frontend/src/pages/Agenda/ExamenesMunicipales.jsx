import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { HiOutlineCalendar, HiOutlinePlus } from 'react-icons/hi';
import api from '../../api/axios';
import AgendaNavigation from './AgendaNavigation';
import ExamenMunicipalDialog from './ExamenMunicipalDialog';
import { dateRangeLabel } from './calendar';
import './agenda.css';

const endpoint = '/agenda/examenes-municipales';

const actions = {
  add: { title: 'Agregar alumno pendiente', submit: 'Agregar alumno', notice: 'Alumno agregado a pendientes.' },
  schedule: { title: 'Agendar examen', description: 'Ingresa la fecha y la hora confirmadas por la municipalidad.',
    notice: 'Hora de examen guardada.' },
  cancel: { title: 'Cancelar hora', description: 'El alumno volverá a la lista de pendientes.',
    notice: 'Hora cancelada. El alumno volvió a pendientes.' },
  finish: { title: 'Marcar como rendido', description: 'El alumno saldrá de la lista de exámenes agendados.',
    notice: 'Examen marcado como rendido.' },
  remove: { title: 'Quitar de pendientes', description: 'Podrás volver a agregar al alumno si necesita rendir el examen.',
    notice: 'Alumno retirado de pendientes.' },
};

const ExamList = ({ students, scheduled, onAction }) => {
  const heading = scheduled ? 'Horas agendadas' : 'Pendientes de hora';
  const headingId = scheduled ? 'municipal-agendados' : 'municipal-pendientes';

  return (
    <section className="agenda-board municipal-list" aria-labelledby={headingId}>
      <header>
        <h2 id={headingId}>{heading} <span>{students.length}</span></h2>
      </header>
      {students.length ? (
        <ul>
          {students.map((student) => {
            const { id, nombre, rut, examen_municipal: exam } = student;
            return (
              <li className="municipal-row" key={id}>
                <div className="municipal-student">
                  <Link to={'/alumnos/' + id}>{nombre}</Link>
                  <span>{rut}</span>
                </div>
                {scheduled && (
                  <time className="municipal-time" dateTime={exam.fecha + 'T' + exam.hora}>
                    <HiOutlineCalendar aria-hidden="true" />
                    <span>Sábado {dateRangeLabel(exam.fecha, exam.fecha)} · {exam.hora.slice(0, 5)}</span>
                  </time>
                )}
                <div className="municipal-actions">
                  {scheduled ? (
                    <>
                      <button type="button" className="btn-secondary" onClick={() => onAction('schedule', student)}>Reagendar</button>
                      <button type="button" className="btn-secondary" onClick={() => onAction('finish', student)}>Marcar como rendido</button>
                      <button type="button" className="municipal-quiet-action" onClick={() => onAction('cancel', student)}>Cancelar hora</button>
                    </>
                  ) : (
                    <>
                      <button type="button" className="btn-secondary" onClick={() => onAction('schedule', student)}>Agendar</button>
                      <button type="button" className="municipal-quiet-action" onClick={() => onAction('remove', student)}>Quitar</button>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="municipal-empty">{scheduled ? 'Aún no hay horas agendadas.' : 'Aún no hay alumnos esperando una hora.'}</p>
      )}
    </section>
  );
};

const ExamenesMunicipales = () => {
  const [students, setStudents] = useState(null);
  const [revision, setRevision] = useState(0);
  const [loadError, setLoadError] = useState(false);
  const [action, setAction] = useState(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    api.get(endpoint, { signal: controller.signal }).then(({ data }) => {
      setStudents(data);
      setLoadError(false);
    }).catch(() => {
      if (!controller.signal.aborted) setLoadError(true);
    });
    return () => controller.abort();
  }, [revision]);

  const openAction = (type, student) => {
    const title = type === 'schedule' && student.examen_municipal.estado === 'agendado' ? 'Reagendar examen' : actions[type].title;
    setAction({ ...actions[type], type, title, student });
  };

  const save = async ({ studentId, fecha, hora }) => {
    const { type, student } = action;
    const id = student?.id || Number(studentId);
    try {
      let exam = null;
      if (type === 'add') {
        ({ data: exam } = await api.post(endpoint, { alumno_id: id }));
      } else if (type === 'remove') {
        await api.delete(endpoint + '/' + id);
      } else {
        const estado = { schedule: 'agendado', finish: 'rendido', cancel: 'pendiente' }[type];
        const booking = type === 'schedule' ? { fecha, hora } : {};
        ({ data: exam } = await api.put(endpoint + '/' + id, {
          estado, estado_actual: student.examen_municipal.estado, ...booking,
        }));
      }
      setStudents((current) => current.map((item) => item.id === id ? { ...item, examen_municipal: exam } : item));
      setAction(null);
      setNotice(action.notice);
    } catch (error) {
      if (error.response?.status === 409) setRevision((previous) => previous + 1);
      throw error;
    }
  };

  const pending = students?.filter(({ examen_municipal }) => examen_municipal?.estado === 'pendiente');
  const scheduled = students?.filter(({ examen_municipal }) => examen_municipal?.estado === 'agendado')
    .sort(({ examen_municipal: a }, { examen_municipal: b }) => a.fecha.localeCompare(b.fecha) || a.hora.localeCompare(b.hora));
  const available = students?.filter(({ examen_municipal }) => !examen_municipal || examen_municipal.estado === 'rendido');

  return (
    <div className="agenda-page">
      <AgendaNavigation />
      <header className="agenda-heading">
        <div>
          <h1 className="page-title">Examen práctico municipal</h1>
          <p>Agrega a los alumnos que esperan rendir. Las horas se agendan los sábados.</p>
        </div>
        <button type="button" className="btn-primary agenda-new" disabled={loadError || !available?.length}
          onClick={() => openAction('add')}>
          <HiOutlinePlus aria-hidden="true" /> Agregar alumno
        </button>
      </header>

      <p className="agenda-notice" role="status">{notice}</p>
      {loadError ? (
        <div className="agenda-board agenda-placeholder">
          <p role="alert">No se pudo cargar el listado de exámenes municipales.</p>
          <button type="button" className="btn-secondary" onClick={() => setRevision((previous) => previous + 1)}>Reintentar</button>
        </div>
      ) : students ? (
        <>
          {!students.length && <p className="agenda-placeholder">Para empezar, registra un alumno en <Link to="/alumnos">Alumnos</Link>.</p>}
          <ExamList students={pending} onAction={openAction} />
          <ExamList students={scheduled} scheduled onAction={openAction} />
        </>
      ) : (
        <p className="municipal-empty" role="status">Cargando exámenes municipales…</p>
      )}
      {action && <ExamenMunicipalDialog action={action} students={available} onClose={() => setAction(null)} onSave={save} />}
    </div>
  );
};

export default ExamenesMunicipales;
