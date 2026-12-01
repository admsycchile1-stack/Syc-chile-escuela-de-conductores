import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { HiOutlineCalendar, HiOutlineChevronLeft, HiOutlineChevronRight, HiOutlinePlus } from 'react-icons/hi';
import api from '../../api/axios';
import BookingDialog from './BookingDialog';
import { addDays, blockLabel, endTime, mondayOf, slotTimes, todayInChile, toMinutes, weekday, weekDays, weekLabel } from './calendar';
import './agenda.css';

const overlaps = (classes, start, end) => classes.some((session) =>
  session.inicio.slice(0, 5) < end && session.termino.slice(0, 5) > start);

const DayColumn = ({ date, period, classes, today, active, canBook, onOpen }) => {
  const morning = period === 'morning';
  const saturday = weekday(date) === 'sábado';
  const times = morning || !saturday ? slotTimes[period] : [];
  const entries = classes.filter(({ inicio }) => (toMinutes(inicio.slice(0, 5)) < 14 * 60) === morning)
    .map((session) => ({ start: session.inicio.slice(0, 5), session }));

  for (const start of times) {
    const firstBlockEnd = endTime(start, 1);
    const secondBlockEnd = endTime(start, 2);
    if (overlaps(classes, start, firstBlockEnd)) continue;
    const bloques = overlaps(classes, start, secondBlockEnd) ? 1 : 2;
    entries.push({ start, available: { fecha: date, inicio: start, bloques } });
  }
  entries.sort((a, b) => a.start.localeCompare(b.start));

  return (
    <div className={'agenda-lane' + (date === today ? ' is-today' : '') + (active ? ' is-active' : '')}
      aria-label={weekday(date) + ' ' + Number(date.slice(-2))}>
      {entries.map(({ start, session, available }) => session ? (
        <button type="button" className="agenda-session" key={session.id} onClick={() => onOpen(session)}
          aria-label={'Editar clase de ' + session.alumno.nombre + ', ' + weekday(date) + ' a las ' + start}>
          <span>{start}–{session.termino.slice(0, 5)}</span>
          <strong>{session.alumno.nombre}</strong>
          <small>{blockLabel(session.bloques)}</small>
        </button>
      ) : (
        <button type="button" className="agenda-slot" key={start} disabled={!canBook} onClick={() => onOpen(available)}
          aria-label={'Agendar el ' + weekday(date) + ' a las ' + start}>
          <span>{start}–{endTime(start, available.bloques)}</span>
          <HiOutlinePlus aria-hidden="true" />
        </button>
      ))}
      {!entries.length && (saturday && !morning ? <p className="agenda-quiet">Sin bloques sugeridos</p> : <p className="agenda-quiet">Sin cupos sugeridos</p>)}
    </div>
  );
};

const Agenda = () => {
  const [params, setParams] = useSearchParams();
  const today = todayInChile();
  const thisWeek = mondayOf(today);
  const [week, setWeek] = useState(thisWeek);
  const [activeDay, setActiveDay] = useState(() => weekDays(thisWeek).includes(today) ? today : thisWeek);
  const [options, setOptions] = useState(null);
  const [selectedInstructor, setSelectedInstructor] = useState('');
  const [result, setResult] = useState(null);
  const [reload, setReload] = useState(0);
  const [optionsError, setOptionsError] = useState(false);
  const [optionsVersion, setOptionsVersion] = useState(0);
  const [booking, setBooking] = useState(null);
  const [notice, setNotice] = useState('');
  const days = weekDays(week);
  const requestKey = week + ':' + selectedInstructor + ':' + reload;
  const weekResult = result?.key === requestKey ? result : null;

  useEffect(() => {
    const controller = new AbortController();
    api.get('/agenda/opciones', { signal: controller.signal })
      .then(({ data }) => {
        setOptions(data);
        setSelectedInstructor(String(data.instructores[0]?.id || ''));
      })
      .catch(() => { if (!controller.signal.aborted) setOptionsError(true); });
    return () => controller.abort();
  }, [optionsVersion]);

  useEffect(() => {
    if (!selectedInstructor) return undefined;
    const controller = new AbortController();
    api.get('/agenda', {
      params: { semana: week, instructor_id: selectedInstructor },
      signal: controller.signal,
    })
      .then(({ data }) => { if (!controller.signal.aborted) setResult({ key: requestKey, classes: data }); })
      .catch(() => { if (!controller.signal.aborted) setResult({ key: requestKey, error: true }); });
    return () => controller.abort();
  }, [week, selectedInstructor, requestKey]);

  useEffect(() => {
    const studentId = params.get('alumno');
    if (!studentId || !options?.instructores.length) return;
    const student = options.alumnos.find(({ id }) => String(id) === studentId);
    if (student) {
      setBooking({ alumno_id: student.id, instructor_id: student.instructor_id, fecha: activeDay, inicio: '08:15', bloques: 2 });
    }
    const next = new URLSearchParams(params);
    next.delete('alumno');
    setParams(next, { replace: true });
  }, [params, setParams, options, activeDay]);

  const moveTo = (date) => {
    setWeek(mondayOf(date));
    setActiveDay(weekday(date) === 'domingo' ? mondayOf(date) : date);
    setNotice('');
  };

  const save = async (data) => {
    if (booking.id) await api.put('/agenda/' + booking.id, data);
    else await api.post('/agenda', data);
    moveTo(data.sesiones[0].fecha);
    setSelectedInstructor(String(data.instructor_id));
    setNotice(booking.id ? 'Clase actualizada.' : data.sesiones.length === 1 ? 'Clase agendada.' : data.sesiones.length + ' clases agendadas.');
    setReload((current) => current + 1);
    setBooking(null);
  };

  const remove = async () => {
    await api.delete('/agenda/' + booking.id);
    setNotice('Clase cancelada.');
    setReload((current) => current + 1);
    setBooking(null);
  };

  const canBook = Boolean(selectedInstructor && options?.alumnos.length);
  const sessions = weekResult?.classes;
  const weekBlocks = sessions?.reduce((sum, { bloques }) => sum + bloques, 0);

  return (
    <div className="agenda-page">
      <header className="agenda-heading">
        <div>
          <h1 className="page-title">Agenda de prácticas</h1>
          <p>Organiza las clases por instructor y reserva bloques de 45 minutos por alumno.</p>
        </div>
        <button type="button" className="btn-primary agenda-new" disabled={!canBook}
          onClick={() => setBooking({ fecha: activeDay, inicio: '08:15', bloques: 2 })}>
          <HiOutlinePlus aria-hidden="true" /> Agendar clases
        </button>
      </header>

      <p className="agenda-notice" role="status">{notice}</p>

      <section className="agenda-board" aria-label="Agenda de la semana">
        <header className="agenda-toolbar">
          <div className="agenda-week">
            <div className="agenda-week-buttons">
              <button type="button" className="agenda-icon-button" aria-label="Semana anterior"
                onClick={() => moveTo(addDays(week, -7))}><HiOutlineChevronLeft /></button>
              <button type="button" className="agenda-icon-button" aria-label="Semana siguiente"
                onClick={() => moveTo(addDays(week, 7))}><HiOutlineChevronRight /></button>
            </div>
            <div>
              <h2>{weekLabel(days)}</h2>
              {sessions && <p>{sessions.length} {sessions.length === 1 ? 'clase' : 'clases'} · {blockLabel(weekBlocks)}</p>}
            </div>
            <button type="button" className="agenda-today" onClick={() => moveTo(today)}>Hoy</button>
          </div>
          <label className="agenda-instructor">
            <span>Instructor</span>
            <select className="select-field" value={selectedInstructor} disabled={!options?.instructores.length}
              onChange={(event) => { setSelectedInstructor(event.target.value); setNotice(''); }}>
              {!options?.instructores.length && <option value="">Sin instructor</option>}
              {options?.instructores.map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
            </select>
          </label>
        </header>

        {optionsError && (
          <div className="agenda-placeholder">
            <p>No se pudieron cargar los alumnos y los instructores.</p>
            <button type="button" className="btn-secondary" onClick={() => {
              setOptionsError(false);
              setOptionsVersion((current) => current + 1);
            }}>Volver a intentar</button>
          </div>
        )}
        {!options && !optionsError && <p className="agenda-placeholder" role="status">Cargando agenda…</p>}
        {options && !selectedInstructor && <p className="agenda-placeholder">Para empezar, registra un <Link to="/instructores">instructor</Link>.</p>}
        {options && selectedInstructor && !canBook && <p className="agenda-placeholder">Registra un <Link to="/alumnos">alumno</Link> para agendar clases.</p>}
        {selectedInstructor && !weekResult && <p className="agenda-placeholder" role="status">Cargando semana…</p>}
        {weekResult?.error && (
          <div className="agenda-placeholder">
            <p>No se pudo cargar esta semana.</p>
            <button type="button" className="btn-secondary" onClick={() => setReload((current) => current + 1)}>Volver a intentar</button>
          </div>
        )}

        {sessions && (
          <>
            <div className="agenda-days">
              {days.map((date) => (
                <div key={date} className={'agenda-day' + (date === today ? ' is-today' : '') + (date === activeDay ? ' is-active' : '')}>
                  <span>{weekday(date)} <strong>{Number(date.slice(-2))}</strong></span>
                  <button type="button" aria-label={weekday(date) + ' ' + Number(date.slice(-2))}
                    aria-pressed={date === activeDay} onClick={() => setActiveDay(date)}>
                    {weekday(date).slice(0, 3)} <strong>{Number(date.slice(-2))}</strong>
                  </button>
                </div>
              ))}
            </div>
            <div className="agenda-lanes">
              {days.map((date) => <DayColumn key={date} date={date} today={today} active={date === activeDay} canBook={canBook}
                period="morning" classes={sessions.filter((session) => session.fecha === date)}
                onOpen={setBooking} />)}
            </div>
            <div className="agenda-break"><HiOutlineCalendar aria-hidden="true" /><span>Colación</span> <strong>13:30–14:00</strong></div>
            <div className="agenda-lanes">
              {days.map((date) => <DayColumn key={date} date={date} today={today} active={date === activeDay} canBook={canBook}
                period="afternoon" classes={sessions.filter((session) => session.fecha === date)}
                onOpen={setBooking} />)}
            </div>
          </>
        )}
      </section>
      {booking && <BookingDialog booking={booking} selectedInstructor={selectedInstructor} days={days}
        options={options} onClose={() => setBooking(null)} onSave={save} onDelete={remove} />}
    </div>
  );
};

export default Agenda;
