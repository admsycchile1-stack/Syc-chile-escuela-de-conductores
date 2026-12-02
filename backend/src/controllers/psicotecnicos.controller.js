const { Op, Transaction } = require('sequelize');
const { sequelize, Alumno, ClasePractica, CitaPsicotecnico, BloqueoPsicotecnico, SemanaPsicotecnico } = require('../models');
const { AgendaError, readDate, readId, parseSession, replyError, weekEnd, parseBlock } = require('../utils/agenda');
const { defaultBreak, todayInChile, mondayForDate, validTime, sameBreak, overlappingTime, breakTimes } = require('../utils/colaciones');

const order = [['fecha', 'ASC'], ['inicio', 'ASC']];
const dateRange = (from, to) => ({ [Op.between]: [from, to] });
const includeAlumno = { model: Alumno, as: 'alumno', attributes: ['id', 'nombre', 'email', 'telefono'] };
const regularDay = { inicio: '09:00', termino: '18:00' };
const hoursByDay = {
  1: regularDay,
  2: regularDay,
  3: regularDay,
  4: regularDay,
  5: { inicio: '09:00', termino: '17:30' },
};

const handle = (action) => async (req, res) => {
  try {
    return await action(req, res);
  } catch (error) {
    return replyError(res, error);
  }
};

const endOfWeek = (week) => {
  const monday = readDate(week);
  if (!monday || monday.getUTCDay() !== 1) throw new AgendaError(400, 'Indica el lunes de la semana.');
  return weekEnd(monday);
};

const weekWhere = (week) => ({ fecha: dateRange(week, endOfWeek(week)) });
const lunchFor = (record) => record?.inicio ? breakTimes(record) : defaultBreak;
const timeLabel = ({ inicio, termino }) => inicio.slice(0, 5) + ' a ' + termino.slice(0, 5);

async function withLockedWeeks(weeks, work) {
  const ordered = [...new Set(weeks)].sort();
  for (const semana of ordered) await SemanaPsicotecnico.findOrCreate({ where: { semana } });
  return sequelize.transaction({ isolationLevel: Transaction.ISOLATION_LEVELS.READ_COMMITTED }, async (transaction) => {
    // Bookings, blocks and lunch edits use the same week locks for overlap checks.
    const records = new Map();
    for (const week of ordered) {
      records.set(week, await SemanaPsicotecnico.findByPk(week, { transaction, lock: transaction.LOCK.UPDATE }));
    }
    return work(transaction, records);
  });
}

const options = handle(async (_req, res) => {
  const alumnos = await Alumno.findAll({ attributes: ['id', 'nombre', 'rut'], order: [['nombre', 'ASC']] });
  return res.json({ alumnos, horario: hoursByDay });
});

const list = handle(async (req, res) => {
  return res.json(await CitaPsicotecnico.findAll({
    where: weekWhere(req.query.semana), include: [includeAlumno], order,
  }));
});

const listBlocks = handle(async (req, res) => {
  return res.json(await BloqueoPsicotecnico.findAll({ where: weekWhere(req.query.semana), order }));
});

const getBreak = handle(async (req, res) => {
  const { semana } = req.query;
  endOfWeek(semana);
  const record = await SemanaPsicotecnico.findByPk(semana);
  return res.json({ ...lunchFor(record), predeterminada: defaultBreak });
});

const updateBreak = handle(async (req, res) => {
  const { semana, inicio, termino } = req.body || {};
  const where = weekWhere(semana);
  if (!validTime(inicio) || !validTime(termino) || termino <= inicio) {
    throw new AgendaError(400, 'La hora de término de la colación debe ser posterior a la de inicio.');
  }
  const lunch = { inicio: inicio + ':00', termino: termino + ':00' };
  await withLockedWeeks([semana], async (transaction, records) => {
    const booked = await CitaPsicotecnico.findOne({ where: { ...where, ...overlappingTime(lunch) }, order, transaction });
    if (booked) {
      throw new AgendaError(409, 'La colación se cruza con una cita del ' + booked.fecha
        + ' de ' + timeLabel(booked) + '. Reprograma la cita primero.');
    }
    const override = sameBreak(lunch, defaultBreak) ? { inicio: null, termino: null } : lunch;
    await records.get(semana).update(override, { transaction });
  });
  return res.json({ ...lunch, predeterminada: defaultBreak });
});

async function save(body, id) {
  const { particular, sesiones } = body || {};
  if (particular != null && typeof particular !== 'boolean') {
    throw new AgendaError(400, 'El tipo de cita no es válido.');
  }
  const alumno_id = particular ? null : readId(body?.alumno_id);
  const guestName = body?.nombre_particular;
  if (particular && body.alumno_id != null) {
    throw new AgendaError(400, 'Selecciona un alumno registrado o una atención particular.');
  }
  if (particular && guestName != null && (typeof guestName !== 'string' || guestName.trim().length > 150)) {
    throw new AgendaError(400, 'El nombre de la atención particular admite hasta 150 caracteres.');
  }
  if (!particular && !alumno_id) throw new AgendaError(400, 'Selecciona un alumno o una atención particular.');
  if (!Array.isArray(sesiones) || !sesiones.length || sesiones.length > (id ? 1 : 6)) {
    throw new AgendaError(400, 'Selecciona de uno a seis días para agendar.');
  }
  const person = { alumno_id, nombre_particular: particular ? guestName?.trim() || null : null };
  const entries = sesiones.map((session) => parseSession(session, 'La cita'));
  for (const { fecha, inicio, termino } of entries) {
    const hours = hoursByDay[readDate(fecha).getUTCDay()];
    if (!hours) throw new AgendaError(400, 'Las citas de psicotécnico se agendan de lunes a viernes.');
    if (inicio.slice(0, 5) < hours.inicio || termino.slice(0, 5) > hours.termino) {
      throw new AgendaError(400, 'La cita del ' + fecha + ' debe quedar entre las ' + hours.inicio + ' y las ' + hours.termino + '.');
    }
  }
  if (new Set(entries.map(({ fecha }) => fecha)).size !== entries.length) {
    throw new AgendaError(400, 'Indica una sola hora de inicio por día y suma allí los bloques consecutivos.');
  }

  return withLockedWeeks(entries.map(({ fecha }) => mondayForDate(fecha)), async (transaction, records) => {
    const lock = { transaction, lock: transaction.LOCK.UPDATE };
    if (alumno_id && !await Alumno.findByPk(alumno_id, { ...lock, attributes: ['id'] })) {
      throw new AgendaError(404, 'El alumno ya no existe.');
    }
    const existing = id ? await CitaPsicotecnico.findByPk(id, lock) : null;
    if (id && !existing) throw new AgendaError(404, 'La cita ya no existe.');
    if (existing?.realizada && (entries[0].fecha > todayInChile() || alumno_id !== existing.alumno_id)) {
      throw new AgendaError(409, 'Quita la confirmación antes de cambiar el alumno o mover la cita a una fecha futura.');
    }

    for (const entry of entries) {
      const lunch = lunchFor(records.get(mondayForDate(entry.fecha)));
      if (entry.inicio < lunch.termino && entry.termino > lunch.inicio) {
        throw new AgendaError(409, 'La cita del ' + entry.fecha + ' se cruza con la colación (' + timeLabel(lunch) + ').');
      }
      const where = { fecha: entry.fecha, ...overlappingTime(entry) };
      const booked = await CitaPsicotecnico.findOne({
        where: id ? { ...where, id: { [Op.ne]: id } } : where, transaction,
      });
      if (booked) {
        throw new AgendaError(409, 'Ya hay un psicotécnico agendado el ' + entry.fecha + ' de ' + timeLabel(booked) + '.');
      }
      const blocked = await BloqueoPsicotecnico.findOne({ where, transaction });
      if (blocked) {
        throw new AgendaError(409, 'El horario está bloqueado el ' + entry.fecha + ' de ' + timeLabel(blocked) + '.');
      }
      const practice = alumno_id && await ClasePractica.findOne({ where: { ...where, alumno_id }, transaction });
      if (practice) {
        throw new AgendaError(409, 'El alumno tiene una clase que se cruza con la cita del ' + entry.fecha + '.');
      }
    }
    if (existing) return [await existing.update({ ...entries[0], ...person }, { transaction })];
    return CitaPsicotecnico.bulkCreate(entries.map((entry) => ({ ...entry, ...person })), { transaction });
  });
}

function appointmentId(value) {
  const id = readId(value);
  if (!id) throw new AgendaError(400, 'La cita no es válida.');
  return id;
}

const create = handle(async (req, res) => res.status(201).json(await save(req.body)));
const update = handle(async (req, res) => {
  const [session] = await save(req.body, appointmentId(req.params.id));
  return res.json(session);
});

const remove = handle(async (req, res) => {
  const id = appointmentId(req.params.id);
  if (!await CitaPsicotecnico.destroy({ where: { id } })) throw new AgendaError(404, 'La cita ya no existe.');
  return res.status(204).end();
});

const markRealization = handle(async (req, res) => {
  const id = appointmentId(req.params.id);
  const { realizada } = req.body || {};
  if (typeof realizada !== 'boolean') throw new AgendaError(400, 'Indica un estado válido para la cita.');
  await sequelize.transaction(async (transaction) => {
    const session = await CitaPsicotecnico.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
    if (!session) throw new AgendaError(404, 'La cita ya no existe.');
    if (realizada && session.fecha > todayInChile()) {
      throw new AgendaError(409, 'Puedes confirmar la realización a partir del día de la cita.');
    }
    await session.update({ realizada }, { transaction });
  });
  return res.json({ realizada });
});

const createBlocks = handle(async (req, res) => {
  const { semana, fechas } = req.body || {};
  const slot = parseBlock(req.body, endOfWeek(semana));
  const blocks = await withLockedWeeks([semana], async (transaction) => {
    const where = { fecha: { [Op.in]: fechas }, ...overlappingTime(slot) };
    const booked = await CitaPsicotecnico.findOne({ where, transaction });
    if (booked) {
      throw new AgendaError(409, 'Ya hay una cita el ' + booked.fecha + ' de ' + timeLabel(booked)
        + '. Reprograma la cita antes de bloquear el horario.');
    }
    const existing = await BloqueoPsicotecnico.findOne({ where, transaction });
    if (existing) throw new AgendaError(409, 'Ya existe un bloqueo que se cruza con el horario del ' + existing.fecha + '.');
    return BloqueoPsicotecnico.bulkCreate(fechas.map((day) => ({ ...slot, fecha: day })), { transaction });
  });
  return res.status(201).json(blocks);
});

const removeBlock = handle(async (req, res) => {
  const id = readId(req.params.id);
  if (!id) throw new AgendaError(400, 'El bloqueo no es válido.');
  if (!await BloqueoPsicotecnico.destroy({ where: { id } })) throw new AgendaError(404, 'El bloqueo ya no existe.');
  return res.status(204).end();
});

const exportSchedule = handle(async (req, res) => {
  const { desde, hasta } = req.query;
  const start = readDate(desde);
  const end = readDate(hasta);
  if (!start || !end || end < start || end - start >= 12 * 7 * 86400000) {
    throw new AgendaError(400, 'Selecciona un período de hasta 12 semanas.');
  }
  const [sessions, lunches] = await Promise.all([
    CitaPsicotecnico.findAll({
      attributes: ['fecha', 'inicio', 'termino', 'bloques', 'nombre_particular'],
      where: { fecha: dateRange(desde, hasta) },
      include: [{ ...includeAlumno, attributes: ['nombre'] }],
      order,
    }),
    SemanaPsicotecnico.findAll({
      where: { semana: dateRange(mondayForDate(desde), mondayForDate(hasta)), inicio: { [Op.ne]: null } },
    }),
  ]);
  return res.json({
    instructor: 'Psicotécnicos',
    clases: sessions.map(({ fecha, inicio, termino, bloques, alumno, nombre_particular }) => ({
      fecha, inicio, termino, bloques, alumno: alumno?.nombre || nombre_particular || 'Atención particular',
    })),
    colacion_habitual: defaultBreak,
    colaciones: Object.fromEntries(lunches.map((lunch) => [lunch.semana, lunchFor(lunch)])),
  });
});

const monthlyReport = handle(async (req, res) => {
  const { mes } = req.query;
  if (typeof mes !== 'string' || !/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(mes)) {
    throw new AgendaError(400, 'Selecciona un mes válido.');
  }
  const [year, month] = mes.split('-').map(Number);
  const end = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
  const rows = await CitaPsicotecnico.findAll({
    attributes: ['bloques', 'realizada'], where: { fecha: dateRange(mes + '-01', end) },
  });
  const total = { id: 'psicotecnicos', nombre: 'Psicotécnicos', bloques_agendados: 0, bloques_realizados: 0 };
  for (const { bloques, realizada } of rows) {
    total.bloques_agendados += bloques;
    if (realizada) total.bloques_realizados += bloques;
  }
  return res.json([total]);
});

module.exports = {
  list, options, create, update, remove, listBlocks, createBlocks, removeBlock, getBreak, updateBreak,
  exportSchedule, monthlyReport, markRealization,
};
