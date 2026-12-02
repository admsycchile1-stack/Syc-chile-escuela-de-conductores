import React, { useEffect, useState } from 'react';
import { Link, NavLink, useSearchParams } from 'react-router-dom';
import {
  HiOutlineCalendar, HiOutlineChartBar, HiOutlineChevronLeft, HiOutlineChevronRight, HiOutlineDotsVertical, HiOutlineDownload, HiOutlineLockClosed,
  HiOutlinePencil, HiOutlinePlus,
} from 'react-icons/hi';
import api from '../../api/axios';
import BlockDialog, { blockedHours } from './BlockDialog';
import BookingDialog from './BookingDialog';
import ExportScheduleDialog from './ExportScheduleDialog';
import LunchDialog from './LunchDialog';
import MonthlyReportDialog from './MonthlyReportDialog';
import SessionDetails from './SessionDetails';
import { instructorPalette } from './instructorPalette';
import {
  addDays, appointmentStarts, blockLabel, endTime, hoursForDate, mondayOf, sessionName, slotTimes, todayInChile, weekday, weekDays, weekLabel,
} from './calendar';
import './agenda.css';

const overlaps = (classes, start, end) => classes.some((session) =>
  session.inicio.slice(0, 5) < end && session.termino.slice(0, 5) > start);

const DayColumn = ({ date, period, classes, blocks, lunch, today, active, canBook, onOpen, onOpenBlock, psicotecnicos, hours }) => {
  const morning = period === 'morning';
  const saturday = weekday(date) === 'sábado';
  const lunchEnd = lunch.termino.slice(0, 5);
  const beforeLunch = (start) => start.slice(0, 5) < lunchEnd;
  const times = psicotecnicos ? appointmentStarts(hours, lunch, morning)
    : saturday ? slotTimes.morning : [...slotTimes.morning, ...slotTimes.afternoon];
  const entries = classes.filter(({ inicio }) => beforeLunch(inicio) === morning)
    .map((session) => ({ start: session.inicio.slice(0, 5), session, name: sessionName(session) }));
  for (const block of blocks) {
    const start = block.inicio.slice(0, 5);
    if (morning ? beforeLunch(start) : block.termino.slice(0, 5) > lunchEnd) entries.push({ start, block });
  }

  const occupied = [...classes, ...blocks, lunch];
  for (const start of times) {
    if (beforeLunch(start) !== morning) continue;
    const firstBlockEnd = endTime(start, 1);
    const secondBlockEnd = endTime(start, 2);
    if (overlaps(occupied, start, firstBlockEnd)) continue;
    const bloques = psicotecnicos || overlaps(occupied, start, secondBlockEnd) ? 1 : 2;
    entries.push({ start, available: { fecha: date, inicio: start, bloques } });
  }
  entries.sort((a, b) => a.start.localeCompare(b.start));

  return (
    <div className={'agenda-lane' + (date === today ? ' is-today' : '') + (active ? ' is-active' : '')}
      aria-label={weekday(date) + ' ' + Number(date.slice(-2))}>
      {entries.map(({ start, session, name, block, available }) => block ? (
        <button type="button" className="agenda-block" key={'block-' + block.id} onClick={() => onOpenBlock(block)}
          aria-label={'Ver bloqueo del ' + weekday(date) + ', ' + blockedHours(block)}>
          <strong><HiOutlineLockClosed aria-hidden="true" /> Bloqueado</strong>
          <span>{blockedHours(block)}</span>
          {block.motivo && <small title={block.motivo}>{block.motivo}</small>}
        </button>
      ) : session ? (
        <div className="agenda-session-card" key={session.id}>
          <button type="button" className="agenda-session" onClick={() => onOpen(session)}
            aria-label={(psicotecnicos ? 'Ver cita de ' : 'Ver clase de ') + name + ', ' + weekday(date) + ' a las ' + start}>
            <span className="agenda-session-time">{start}–{session.termino.slice(0, 5)}</span>
            <strong>{name}</strong>
            <span className="agenda-session-blocks">{blockLabel(session.bloques)}
              {session.nombre_particular && ' · Particular'}{session.realizada && ' · Realizada'}</span>
          </button>
          <button type="button" className="agenda-session-options" onClick={() => onOpen(session)}
            aria-label={'Opciones del horario de ' + name + ', ' + weekday(date) + ' a las ' + start}
            title="Editar, mover o eliminar horario"><HiOutlineDotsVertical aria-hidden="true" /></button>
        </div>
      ) : (
        <button type="button" className="agenda-slot" key={start} disabled={!canBook} onClick={() => onOpen(available)}
          aria-label={'Agendar el ' + weekday(date) + ' a las ' + start}>
          <span>{start}–{endTime(start, available.bloques)}</span>
          <HiOutlinePlus aria-hidden="true" />
        </button>
      ))}
      {!entries.length && <p className="agenda-quiet">{psicotecnicos && saturday ? 'Sin atención' :
        saturday && !morning ? 'Sin bloques sugeridos' : 'Sin cupos sugeridos'}</p>}
    </div>
  );
};

const Agenda = ({ psicotecnicos = false }) => {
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
  const [selectedSession, setSelectedSession] = useState(null);
  const [blockDialog, setBlockDialog] = useState(null);
  const [showExport, setShowExport] = useState(false);
  const [showMonthlyReport, setShowMonthlyReport] = useState(false);
  const [editingLunch, setEditingLunch] = useState(false);
  const [notice, setNotice] = useState('');
  const endpoint = psicotecnicos ? '/agenda/psicotecnicos' : '/agenda';
  const scheduleId = psicotecnicos ? 'psicotecnicos' : selectedInstructor;
  const requestKey = week + ':' + scheduleId + ':' + reload;
  const weekResult = result?.key === requestKey ? result : null;
  const allDays = weekDays(week);
  const hasSaturdayEntries = [...(weekResult?.classes || []), ...(weekResult?.blocks || [])]
    .some(({ fecha }) => fecha === allDays[5]);
  const days = psicotecnicos && !hasSaturdayEntries ? allDays.slice(0, 5) : allDays;
  const displayedDay = days.includes(activeDay) ? activeDay : week;
  const hours = options?.horario;
  const bookingDay = psicotecnicos && !hoursForDate(hours, displayedDay) ? week : displayedDay;
  const initialStart = psicotecnicos ? hoursForDate(hours, bookingDay)?.inicio : '08:15';

  useEffect(() => {
    const controller = new AbortController();
    api.get(endpoint + '/opciones', { signal: controller.signal })
      .then(({ data }) => {
        setOptions(data);
        setSelectedInstructor(String(data.instructores?.[0]?.id || ''));
      })
      .catch(() => { if (!controller.signal.aborted) setOptionsError(true); });
    return () => controller.abort();
  }, [endpoint, optionsVersion]);

  useEffect(() => {
    if (!scheduleId) return undefined;
    const controller = new AbortController();
    const config = {
      params: { semana: week, ...(psicotecnicos ? {} : { instructor_id: selectedInstructor }) },
      signal: controller.signal,
    };
    Promise.all([api.get(endpoint, config), api.get(endpoint + '/bloqueos', config), api.get(endpoint + '/colacion', config)])
      .then(([classes, blocks, lunch]) => {
        if (!controller.signal.aborted) setResult({ key: requestKey, classes: classes.data, blocks: blocks.data, lunch: lunch.data });
      })
      .catch(() => { if (!controller.signal.aborted) setResult({ key: requestKey, error: true }); });
    return () => controller.abort();
  }, [endpoint, psicotecnicos, scheduleId, week, selectedInstructor, requestKey]);

  useEffect(() => {
    const studentId = params.get('alumno');
    if (!studentId || !options || (!psicotecnicos && !options.instructores.length)) return;
    const student = options.alumnos.find(({ id }) => String(id) === studentId);
    if (student) {
      setBooking({ alumno_id: student.id, instructor_id: student.instructor_id, fecha: bookingDay, inicio: initialStart, bloques: psicotecnicos ? 1 : 2 });
    }
    const next = new URLSearchParams(params);
    next.delete('alumno');
    setParams(next, { replace: true });
  }, [params, setParams, options, bookingDay, initialStart, psicotecnicos]);

  const moveTo = (date) => {
    setWeek(mondayOf(date));
    setActiveDay(weekday(date) === 'domingo' ? mondayOf(date) : date);
    setNotice('');
  };

  const save = async (data) => {
    if (booking.id) await api.put(endpoint + '/' + booking.id, data);
    else await api.post(endpoint, data);
    moveTo(data.sesiones[0].fecha);
    if (!psicotecnicos) setSelectedInstructor(String(data.instructor_id));
    const label = psicotecnicos ? 'Cita' : 'Clase';
    setNotice(booking.moveOnly ? 'Horario movido.' : booking.id ? label + ' actualizada.' :
      data.sesiones.length === 1 ? label + ' agendada.' : data.sesiones.length + ' ' + label.toLowerCase() + 's agendadas.');
    setReload((current) => current + 1);
    setBooking(null);
  };

  const remove = async (id = booking.id, fromDetails = false) => {
    await api.delete(endpoint + '/' + id);
    setNotice(fromDetails ? 'Horario eliminado.' : psicotecnicos ? 'Cita cancelada.' : 'Clase cancelada.');
    setReload((current) => current + 1);
    setBooking(null);
  };

  const saveBlock = async (data) => {
    await api.post(endpoint + '/bloqueos', { ...data, semana: week, ...(psicotecnicos ? {} : { instructor_id: Number(selectedInstructor) }) });
    setActiveDay(data.fechas[0]);
    setNotice(data.fechas.length === 1 ? 'Horario bloqueado.' : 'Horarios bloqueados.');
    setReload((current) => current + 1);
  };

  const removeBlock = async (id) => {
    await api.delete(endpoint + '/bloqueos/' + id);
    setNotice('Horario desbloqueado.');
    setReload((current) => current + 1);
  };

  const saveLunch = async (lunch) => {
    const { data } = await api.put(endpoint + '/colacion', {
      ...lunch, semana: week, ...(psicotecnicos ? {} : { instructor_id: Number(selectedInstructor) }),
    });
    setResult((current) => current?.key === requestKey ? { ...current, lunch: data } : current);
    setNotice('Horario de colación actualizado.');
  };

  const markRealization = async (realizada) => {
    const id = selectedSession.id;
    const { data } = await api.put(endpoint + '/' + id + '/realizacion', { realizada });
    setSelectedSession((current) => current?.id === id ? { ...current, realizada: data.realizada } : current);
    setResult((current) => current?.key === requestKey && current.classes
      ? { ...current, classes: current.classes.map((session) => session.id === id ? { ...session, realizada: data.realizada } : session) }
      : current);
  };

  const scheduleName = psicotecnicos ? 'Psicotécnicos' : options?.instructores.find(({ id }) => String(id) === selectedInstructor)?.nombre;
  const paletteId = psicotecnicos ? 3 : selectedInstructor;
  const palette = instructorPalette(paletteId);
  const canBook = Boolean(scheduleId && options && (psicotecnicos ? initialStart : options.alumnos.length));
  const openSlot = (slot) => {
    if (slot.id) setSelectedSession(slot);
    else setBooking(slot);
  };
  const sessions = weekResult?.classes;
  const weekBlocks = sessions?.reduce((sum, { bloques }) => sum + bloques, 0);

  return (
    <div className="agenda-page">
      <nav className="agenda-sections" aria-label="Agendas">
        <NavLink to="/agenda" end className={({ isActive }) => isActive ? 'btn-primary' : 'btn-secondary'}>Prácticas</NavLink>
        <NavLink to="/agenda/psicotecnicos" className={({ isActive }) => isActive ? 'btn-primary' : 'btn-secondary'}>Psicotécnicos</NavLink>
      </nav>
      <header className="agenda-heading">
        <div>
          <h1 className="page-title">{psicotecnicos ? 'Agenda de psicotécnicos' : 'Agenda de prácticas'}</h1>
          <p>{psicotecnicos ? 'Lunes a jueves de 09:00 a 18:00. Viernes de 09:00 a 17:30.' :
            'Organiza las clases por instructor y reserva bloques de 45 minutos por alumno.'}</p>
        </div>
        <div className="agenda-actions">
          <button type="button" className="btn-secondary agenda-new" disabled={!scheduleId} onClick={() => setShowExport(true)}>
            <HiOutlineDownload aria-hidden="true" /> Exportar horario
          </button>
          <button type="button" className="btn-secondary agenda-new" disabled={!scheduleId}
            onClick={() => setBlockDialog({})}>
            <HiOutlineLockClosed aria-hidden="true" /> Bloquear horario
          </button>
          <button type="button" className="btn-primary agenda-new" disabled={!canBook}
            onClick={() => setBooking({ fecha: bookingDay, inicio: initialStart, bloques: psicotecnicos ? 1 : 2 })}>
            <HiOutlinePlus aria-hidden="true" /> {psicotecnicos ? 'Agendar psicotécnico' : 'Agendar clases'}
          </button>
        </div>
      </header>

      <p className="agenda-notice" role="status">{notice}</p>

      <section className="agenda-board" aria-label="Agenda de la semana" style={{
        '--instructor-strong': palette.strong, '--instructor-stripe': palette.stripe,
        '--instructor-soft': palette.soft, '--instructor-today': palette.today,
        '--agenda-day-count': days.length,
      }}>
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
              {sessions && <p>{sessions.length} {psicotecnicos ? 'cita' : 'clase'}{sessions.length !== 1 && 's'} · {blockLabel(weekBlocks)}</p>}
            </div>
            <button type="button" className="agenda-today" onClick={() => moveTo(today)}>Hoy</button>
          </div>
          <div className="agenda-actions">
            {!psicotecnicos && (
              <label className="agenda-instructor">
                <span>Instructor</span>
                <select className="select-field" aria-label="Instructor" value={selectedInstructor} disabled={!options?.instructores.length}
                  onChange={(event) => { setSelectedInstructor(event.target.value); setNotice(''); }}>
                  {!options?.instructores.length && <option value="">Sin instructor</option>}
                  {options?.instructores.map(({ id, nombre }) => <option key={id} value={id}>{nombre}</option>)}
                </select>
              </label>
            )}
            <button type="button" className="btn-secondary agenda-report-button" onClick={() => setShowMonthlyReport(true)}>
              <HiOutlineChartBar aria-hidden="true" /> Reporte mensual
            </button>
          </div>
        </header>

        {optionsError && (
          <div className="agenda-placeholder">
            <p>{psicotecnicos ? 'No se pudieron cargar los alumnos.' : 'No se pudieron cargar los alumnos y los instructores.'}</p>
            <button type="button" className="btn-secondary" onClick={() => {
              setOptionsError(false);
              setOptionsVersion((current) => current + 1);
            }}>Volver a intentar</button>
          </div>
        )}
        {!options && !optionsError && <p className="agenda-placeholder" role="status">Cargando agenda…</p>}
        {options && !scheduleId && <p className="agenda-placeholder">Para empezar, registra un <Link to="/instructores">instructor</Link>.</p>}
        {!psicotecnicos && options && scheduleId && !canBook && <p className="agenda-placeholder">Registra un <Link to="/alumnos">alumno</Link> para agendar clases.</p>}
        {scheduleId && !weekResult && <p className="agenda-placeholder" role="status">Cargando semana…</p>}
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
                <div key={date} className={'agenda-day' + (date === today ? ' is-today' : '') + (date === displayedDay ? ' is-active' : '')}>
                  <span>{weekday(date)} <strong>{Number(date.slice(-2))}</strong></span>
                  <button type="button" aria-label={weekday(date) + ' ' + Number(date.slice(-2))}
                    aria-pressed={date === displayedDay} onClick={() => setActiveDay(date)}>
                    {weekday(date).slice(0, 3)} <strong>{Number(date.slice(-2))}</strong>
                  </button>
                </div>
              ))}
            </div>
            <div className="agenda-lanes">
              {days.map((date) => <DayColumn key={date} date={date} today={today} active={date === displayedDay} canBook={canBook}
                period="morning" psicotecnicos={psicotecnicos} classes={sessions.filter((session) => session.fecha === date)}
                blocks={weekResult.blocks.filter((block) => block.fecha === date)} lunch={weekResult.lunch} hours={hoursForDate(hours, date)}
                onOpen={openSlot} onOpenBlock={(block) => setBlockDialog({ block })} />)}
            </div>
            <div className="agenda-break">
              <HiOutlineCalendar aria-hidden="true" /><span>Colación</span>
              <strong>{weekResult.lunch.inicio.slice(0, 5)}–{weekResult.lunch.termino.slice(0, 5)}</strong>
              <button type="button" className="agenda-break-edit" onClick={() => setEditingLunch(true)}>
                <HiOutlinePencil aria-hidden="true" /> Modificar colación
              </button>
            </div>
            <div className="agenda-lanes">
              {days.map((date) => <DayColumn key={date} date={date} today={today} active={date === displayedDay} canBook={canBook}
                period="afternoon" psicotecnicos={psicotecnicos} classes={sessions.filter((session) => session.fecha === date)}
                blocks={weekResult.blocks.filter((block) => block.fecha === date)} lunch={weekResult.lunch} hours={hoursForDate(hours, date)}
                onOpen={openSlot} onOpenBlock={(block) => setBlockDialog({ block })} />)}
            </div>
          </>
        )}
      </section>
      {showExport && <ExportScheduleDialog instructor={scheduleName} instructorId={selectedInstructor}
        endpoint={endpoint} paletteId={paletteId} psicotecnicos={psicotecnicos}
        week={week} activeDay={activeDay} onClose={() => setShowExport(false)} />}
      {showMonthlyReport && <MonthlyReportDialog initialMonth={activeDay.slice(0, 7)} endpoint={endpoint}
        psicotecnicos={psicotecnicos} onClose={() => setShowMonthlyReport(false)} />}
      {editingLunch && <LunchDialog instructor={scheduleName} days={days} lunch={weekResult.lunch}
        onSave={saveLunch} onClose={() => setEditingLunch(false)} />}
      {blockDialog && <BlockDialog block={blockDialog.block} instructor={scheduleName}
        days={days} activeDay={displayedDay} onSave={saveBlock} onRemove={removeBlock} onClose={() => setBlockDialog(null)} />}
      {selectedSession && <SessionDetails session={selectedSession} psicotecnicos={psicotecnicos}
        instructor={options?.instructores?.find(({ id }) => id === selectedSession.instructor_id)?.nombre}
        onRealization={markRealization}
        onDelete={() => remove(selectedSession.id, true)}
        onClose={() => setSelectedSession(null)} onEdit={(moveOnly) => {
          setBooking({ ...selectedSession, moveOnly });
          setSelectedSession(null);
        }} />}
      {booking && <BookingDialog booking={booking} selectedInstructor={selectedInstructor}
        days={psicotecnicos ? days.filter((date) => hoursForDate(hours, date)) : days} psicotecnicos={psicotecnicos}
        options={options} onClose={() => setBooking(null)} onSave={save} onDelete={remove} />}
    </div>
  );
};

export default Agenda;
