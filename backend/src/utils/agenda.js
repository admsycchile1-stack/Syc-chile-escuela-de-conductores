const { UniqueConstraintError } = require('sequelize');
const { validTime } = require('./colaciones');

class AgendaError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const readDate = (value) => {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value ? null : date;
};

const readId = (value) => {
  const id = Number(value);
  return (typeof value === 'number' || typeof value === 'string') && Number.isInteger(id) && id > 0 && id <= 2147483647 ? id : null;
};

const bookingPerson = (body, guestLabel) => {
  const { particular, alumno_id: studentId, nombre_particular: guestName } = body || {};
  if (particular != null && typeof particular !== 'boolean') {
    throw new AgendaError(400, 'El tipo de reserva no es válido.');
  }
  if (particular) {
    if (studentId != null) throw new AgendaError(400, 'Selecciona un alumno registrado o ' + guestLabel + '.');
    if (guestName != null && (typeof guestName !== 'string' || guestName.trim().length > 150)) {
      throw new AgendaError(400, 'El nombre admite hasta 150 caracteres.');
    }
    return { alumno_id: null, nombre_particular: guestName?.trim() || null };
  }
  const alumno_id = readId(studentId);
  if (!alumno_id) throw new AgendaError(400, 'Selecciona un alumno registrado o ' + guestLabel + '.');
  return { alumno_id, nombre_particular: null };
};

const toTime = (minutes) => [
  Math.floor(minutes / 60), minutes % 60, 0,
].map((value) => String(value).padStart(2, '0')).join(':');

const parseSession = (session, label = 'La clase', fixedMinutes) => {
  const { fecha, inicio, bloques } = session || {};
  const date = readDate(fecha);
  if (!date || date.getUTCDay() === 0) {
    throw new AgendaError(400, 'Elige una fecha válida de lunes a sábado.');
  }
  if (!validTime(inicio) || !Number.isInteger(bloques) || bloques < 1 || bloques > 31) {
    throw new AgendaError(400, 'Indica una hora válida y al menos un bloque de 45 minutos.');
  }
  if (fixedMinutes && bloques !== 1) throw new AgendaError(400, 'La clase extra tiene una duración fija de ' + fixedMinutes + ' minutos.');
  const [hours, minutes] = inicio.split(':').map(Number);
  const start = hours * 60 + minutes;
  const end = start + (fixedMinutes ?? bloques * 45);
  if (end >= 24 * 60) throw new AgendaError(400, label + ' debe terminar el mismo día.');
  return { fecha, inicio: toTime(start), termino: toTime(end), bloques };
};

const replyError = (res, error) => {
  if (error instanceof AgendaError) return res.status(error.status).json({ error: error.message });
  if (error instanceof UniqueConstraintError) {
    return res.status(409).json({ error: 'Ese horario ya está reservado. Actualiza la agenda y elige otro.' });
  }
  console.error('Error al actualizar la agenda:', error);
  return res.status(500).json({ error: 'No se pudo completar la operación de la agenda.' });
};

const weekEnd = (start) => new Date(start.getTime() + 5 * 86400000).toISOString().slice(0, 10);

const parseBlock = ({ semana, fechas, inicio, termino, motivo }, end) => {
  if (!Array.isArray(fechas) || !fechas.length || fechas.length > 6 || new Set(fechas).size !== fechas.length
    || fechas.some((date) => !readDate(date) || date < semana || date > end)) {
    throw new AgendaError(400, 'Selecciona al menos un día de lunes a sábado de la semana indicada.');
  }
  if (!validTime(inicio) || !(validTime(termino) || termino === '24:00') || termino <= inicio) {
    throw new AgendaError(400, 'La hora de término debe ser posterior a la hora de inicio.');
  }
  if (motivo != null && (typeof motivo !== 'string' || motivo.trim().length > 120)) {
    throw new AgendaError(400, 'El motivo puede tener hasta 120 caracteres.');
  }
  return { inicio: inicio + ':00', termino: termino + ':00', motivo: motivo?.trim() || null };
};

module.exports = { AgendaError, readDate, readId, bookingPerson, parseSession, replyError, weekEnd, parseBlock };
