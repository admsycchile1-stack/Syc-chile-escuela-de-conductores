const { Op, Transaction, fn, col, literal, where: sqlWhere } = require('sequelize');
const { sequelize, Alumno, Instructor, ClasePractica, ClasePracticaRealizacion, BloqueoAgenda, ColacionAgenda, CitaPsicotecnico } = require('../models');

const {
  defaultBreak, todayInChile, mondayForDate, validTime, sameBreak, overlappingTime, breakTimes, instructorBreak, instructorBreaks,
} = require('../utils/colaciones');

const { AgendaError, readDate, readId, bookingPerson, parseSession, replyError, weekEnd, parseBlock } = require('../utils/agenda');

const includeAlumno = { model: Alumno, as: 'alumno', attributes: ['id', 'nombre', 'email', 'telefono'] };
const includeRealization = { model: ClasePracticaRealizacion, as: 'realizacion', required: false };
const classDuration = { regular: null, extra: 45, extra_extendida: 60 };

const weeklyScope = (week, instructorId) => {
  const start = readDate(week);
  const instructor = readId(instructorId);
  if (!start || start.getUTCDay() !== 1 || !instructor) {
    throw new AgendaError(400, 'Indica el lunes de la semana y un instructor válido.');
  }
  return { instructor, end: weekEnd(start) };
};

const weeklyWhere = ({ semana, instructor_id }) => {
  const { instructor, end } = weeklyScope(semana, instructor_id);
  return { instructor_id: instructor, fecha: { [Op.between]: [semana, end] } };
};

const list = async (req, res) => {
  try {
    const sessions = await ClasePractica.findAll({
      where: weeklyWhere(req.query),
      include: [includeAlumno, { ...includeRealization, attributes: ['clase_id', 'no_asistio'] }],
      order: [['fecha', 'ASC'], ['inicio', 'ASC']],
    });
    return res.json(sessions.map((session) => {
      const { realizacion, ...details } = session.toJSON();
      return { ...details, realizada: Boolean(realizacion && !realizacion.no_asistio), no_asistio: Boolean(realizacion?.no_asistio) };
    }));
  } catch (error) {
    return replyError(res, error);
  }
};

const listBlocks = async (req, res) => {
  try {
    const blocked = await BloqueoAgenda.findAll({
      where: weeklyWhere(req.query),
      order: [['fecha', 'ASC'], ['inicio', 'ASC']],
    });
    return res.json(blocked);
  } catch (error) {
    return replyError(res, error);
  }
};

const getBreak = async (req, res) => {
  try {
    const { semana, instructor_id } = req.query;
    const { instructor } = weeklyScope(semana, instructor_id);
    const [existing, predeterminada] = await Promise.all([
      ColacionAgenda.findOne({ where: { instructor_id: instructor, semana } }),
      instructorBreak(instructor, semana),
    ]);
    return res.json({ ...breakTimes(existing || predeterminada), predeterminada });
  } catch (error) {
    return replyError(res, error);
  }
};

const updateBreak = async (req, res) => {
  try {
    const { semana, instructor_id, inicio, termino } = req.body || {};
    const { instructor } = weeklyScope(semana, instructor_id);
    if (!validTime(inicio) || !validTime(termino) || termino <= inicio) {
      throw new AgendaError(400, 'La hora de término de la colación debe ser posterior a la de inicio.');
    }
    const lunch = { inicio: inicio + ':00', termino: termino + ':00' };
    const predeterminada = await sequelize.transaction({ isolationLevel: Transaction.ISOLATION_LEVELS.READ_COMMITTED }, async (transaction) => {
      const record = await Instructor.findByPk(instructor, { transaction, lock: transaction.LOCK.UPDATE, attributes: ['id'] });
      if (!record) throw new AgendaError(404, 'El instructor ya no existe.');
      const booked = await ClasePractica.findOne({
        where: { ...weeklyWhere({ semana, instructor_id: instructor }), ...overlappingTime(lunch) },
        order: [['fecha', 'ASC'], ['inicio', 'ASC']],
        transaction,
      });
      if (booked) {
        throw new AgendaError(409, 'La colación se cruza con una clase del ' + booked.fecha + ' de '
          + booked.inicio.slice(0, 5) + ' a ' + booked.termino.slice(0, 5) + '. Reprograma esa clase primero.');
      }
      const where = { instructor_id: instructor, semana };
      const base = await instructorBreak(instructor, semana, transaction);
      if (sameBreak(lunch, base)) {
        await ColacionAgenda.destroy({ where, transaction });
      } else {
        await ColacionAgenda.upsert({ ...where, ...lunch }, { transaction });
      }
      return base;
    });
    return res.json({ ...lunch, predeterminada });
  } catch (error) {
    return replyError(res, error);
  }
};

const exportSchedule = async (req, res) => {
  try {
    const { desde, hasta, instructor_id } = req.query;
    const start = readDate(desde);
    const end = readDate(hasta);
    const instructorId = readId(instructor_id);
    if (!start || !end || !instructorId || end < start || end - start >= 12 * 7 * 86400000) {
      throw new AgendaError(400, 'Selecciona un instructor y un período de hasta 12 semanas.');
    }
    const instructor = await Instructor.findByPk(instructorId, { attributes: ['id', 'nombre'] });
    if (!instructor) throw new AgendaError(404, 'El instructor ya no existe.');

    const [sessions, lunches] = await Promise.all([
      ClasePractica.findAll({
        attributes: ['fecha', 'inicio', 'termino', 'bloques', 'tipo_clase', 'nombre_particular'],
        where: { instructor_id: instructorId, fecha: { [Op.between]: [desde, hasta] } },
        include: [{ ...includeAlumno, attributes: ['nombre'] }],
        order: [['fecha', 'ASC'], ['inicio', 'ASC']],
      }),
      ColacionAgenda.findAll({
        attributes: ['semana', 'inicio', 'termino'],
        where: { instructor_id: instructorId, semana: { [Op.between]: [mondayForDate(desde), mondayForDate(hasta)] } },
        raw: true,
      }),
    ]);
    const weeks = [...new Set(sessions.map(({ fecha }) => mondayForDate(fecha)))];
    const resolvedLunches = await instructorBreaks(instructorId, weeks);
    for (const lunch of lunches) resolvedLunches.set(lunch.semana, breakTimes(lunch));
    return res.json({
      instructor: instructor.nombre,
      clases: sessions.map(({ fecha, inicio, termino, bloques, tipo_clase, alumno, nombre_particular }) => ({
        fecha, inicio, termino, bloques, tipo_clase, alumno: alumno?.nombre || nombre_particular || 'Alumno sin registrar',
      })),
      colacion_habitual: defaultBreak,
      colaciones: Object.fromEntries(resolvedLunches),
    });
  } catch (error) {
    return replyError(res, error);
  }
};

const options = async (req, res) => {
  try {
    const [instructores, alumnos] = await Promise.all([
      Instructor.findAll({ attributes: ['id', 'nombre'], order: [['nombre', 'ASC']] }),
      Alumno.findAll({ attributes: ['id', 'nombre', 'rut', 'instructor_id'], order: [['nombre', 'ASC']] }),
    ]);
    return res.json({ instructores, alumnos });
  } catch (error) {
    return replyError(res, error);
  }
};

const monthlyReport = async (req, res) => {
  try {
    const { mes } = req.query;
    if (typeof mes !== 'string' || !/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(mes)) {
      throw new AgendaError(400, 'Selecciona un mes válido.');
    }
    const [year, month] = mes.split('-').map(Number);
    const end = new Date(Date.UTC(year, month, 0)).toISOString().slice(0, 10);
    const [instructors, rows] = await Promise.all([
      Instructor.findAll({ attributes: ['id', 'nombre'], order: [['nombre', 'ASC']] }),
      ClasePractica.findAll({
        attributes: [
          'instructor_id',
          [fn('SUM', col('ClasePractica.bloques')), 'bloques_agendados'],
          [literal('SUM(CASE WHEN `realizacion`.`no_asistio` = 0 THEN `ClasePractica`.`bloques` ELSE 0 END)'), 'bloques_realizados'],
        ],
        where: { fecha: { [Op.between]: [mes + '-01', end] } },
        include: [{ ...includeRealization, attributes: [] }],
        group: [col('ClasePractica.instructor_id')],
        raw: true,
      }),
    ]);
    const counts = new Map(rows.map((row) => [row.instructor_id, row]));
    return res.json(instructors.map(({ id, nombre }) => ({
      id,
      nombre,
      bloques_agendados: Number(counts.get(id)?.bloques_agendados ?? 0),
      bloques_realizados: Number(counts.get(id)?.bloques_realizados ?? 0),
    })));
  } catch (error) {
    return replyError(res, error);
  }
};

const monthlyBlocksBreakdown = async (req, res) => {
  try {
    const { mes, anio, instructor_id } = req.query;
    if (mes !== undefined && (typeof mes !== 'string' || !/^(0?[1-9]|1[0-2])$/.test(mes))) {
      throw new AgendaError(400, 'Selecciona un mes válido.');
    }
    if (anio !== undefined && (typeof anio !== 'string' || !/^[1-9]\d{3}$/.test(anio))) {
      throw new AgendaError(400, 'Selecciona un año válido.');
    }
    if (instructor_id === 'sin_asignar') {
      return res.json([]);
    }
    const instructorId = instructor_id === undefined ? null : readId(instructor_id);
    if (instructor_id !== undefined && !instructorId) {
      throw new AgendaError(400, 'Selecciona un instructor válido.');
    }

    const where = {};
    if (instructorId) where.instructor_id = instructorId;
    if (mes && anio) {
      const yearNum = Number(anio);
      const monthNum = Number(mes);
      const paddedMonth = String(monthNum).padStart(2, '0');
      const end = new Date(Date.UTC(yearNum, monthNum, 0)).toISOString().slice(0, 10);
      where.fecha = { [Op.between]: [`${yearNum}-${paddedMonth}-01`, end] };
    } else {
      const dates = [];
      if (mes) dates.push(sqlWhere(fn('MONTH', col('ClasePractica.fecha')), Number(mes)));
      if (anio) dates.push(sqlWhere(fn('YEAR', col('ClasePractica.fecha')), Number(anio)));
      if (dates.length) where[Op.and] = dates;
    }

    const yearExpr = fn('YEAR', col('ClasePractica.fecha'));
    const monthExpr = fn('MONTH', col('ClasePractica.fecha'));
    const [instructors, rows] = await Promise.all([
      Instructor.findAll({
        attributes: ['id', 'nombre'],
        where: instructorId ? { id: instructorId } : undefined,
        order: [['nombre', 'ASC']],
      }),
      ClasePractica.findAll({
        attributes: [
          'instructor_id',
          [yearExpr, 'anio'],
          [monthExpr, 'mes'],
          [fn('SUM', col('ClasePractica.bloques')), 'bloques_agendados'],
          [literal('SUM(CASE WHEN `realizacion`.`no_asistio` = 0 THEN `ClasePractica`.`bloques` ELSE 0 END)'), 'bloques_realizados'],
          [literal('SUM(CASE WHEN `realizacion`.`no_asistio` = 1 THEN `ClasePractica`.`bloques` ELSE 0 END)'), 'bloques_no_asistio'],
          [literal('SUM(CASE WHEN `realizacion`.`clase_id` IS NOT NULL THEN `ClasePractica`.`bloques` ELSE 0 END)'), 'bloques_a_pagar'],
        ],
        where,
        include: [{ ...includeRealization, attributes: [] }],
        group: [yearExpr, monthExpr, col('ClasePractica.instructor_id')],
        order: [[yearExpr, 'ASC'], [monthExpr, 'ASC']],
        raw: true,
      }),
    ]);

    if (mes && anio) {
      const counts = new Map(rows.map((row) => [row.instructor_id, row]));
      return res.json(instructors.map(({ id, nombre }) => {
        const row = counts.get(id);
        const realizados = Number(row?.bloques_realizados ?? 0);
        const noAsistio = Number(row?.bloques_no_asistio ?? 0);
        return {
          anio: Number(anio),
          mes: Number(mes),
          instructor_id: id,
          instructor_nombre: nombre,
          bloques_agendados: Number(row?.bloques_agendados ?? 0),
          bloques_realizados: realizados,
          bloques_no_asistio: noAsistio,
          bloques_a_pagar: Number(row?.bloques_a_pagar ?? (realizados + noAsistio)),
        };
      }));
    }

    const instructorNames = new Map(instructors.map(({ id, nombre }) => [id, nombre]));
    const collator = new Intl.Collator('es-CL', { numeric: true, sensitivity: 'base' });
    const result = rows
      .filter((row) => instructorNames.has(row.instructor_id))
      .map((row) => {
        const realizados = Number(row.bloques_realizados ?? 0);
        const noAsistio = Number(row.bloques_no_asistio ?? 0);
        return {
          anio: Number(row.anio),
          mes: Number(row.mes),
          instructor_id: row.instructor_id,
          instructor_nombre: instructorNames.get(row.instructor_id),
          bloques_agendados: Number(row.bloques_agendados ?? 0),
          bloques_realizados: realizados,
          bloques_no_asistio: noAsistio,
          bloques_a_pagar: Number(row.bloques_a_pagar ?? (realizados + noAsistio)),
        };
      })
      .sort((a, b) => (a.anio - b.anio) || (a.mes - b.mes) || collator.compare(a.instructor_nombre, b.instructor_nombre));

    return res.json(result);
  } catch (error) {
    return replyError(res, error);
  }
};

const markRealization = async (req, res) => {
  try {
    const id = readId(req.params.id);
    const { realizada, no_asistio = false } = req.body || {};
    if (!id || typeof realizada !== 'boolean' || typeof no_asistio !== 'boolean' || (realizada && no_asistio)) {
      throw new AgendaError(400, 'Indica un estado válido para la clase.');
    }

    await sequelize.transaction(async (transaction) => {
      const session = await ClasePractica.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!session) throw new AgendaError(404, 'La clase ya no existe.');
      if ((realizada || no_asistio) && session.fecha > todayInChile()) {
        throw new AgendaError(409, 'Puedes registrar la asistencia a partir del día de la clase.');
      }
      if (realizada || no_asistio) await ClasePracticaRealizacion.upsert({ clase_id: id, no_asistio }, { transaction });
      else await ClasePracticaRealizacion.destroy({ where: { clase_id: id }, transaction });
    });
    return res.json({ realizada, no_asistio });
  } catch (error) {
    return replyError(res, error);
  }
};

const save = async (body, id) => {
  const person = bookingPerson(body, 'un alumno sin registrar');
  const { alumno_id } = person;
  const instructor_id = readId(body?.instructor_id);
  const { sesiones, observaciones } = body || {};
  if (!instructor_id || !Array.isArray(sesiones) || !sesiones.length || sesiones.length > (id ? 1 : 6)) {
    throw new AgendaError(400, 'Selecciona un instructor y de uno a seis días para agendar.');
  }
  const bookingFields = { ...person, instructor_id };
  if (Object.hasOwn(body, 'observaciones')) {
    if (observaciones != null && (typeof observaciones !== 'string' || observaciones.trim().length > 500)) {
      throw new AgendaError(400, 'Las observaciones admiten hasta 500 caracteres.');
    }
    bookingFields.observaciones = observaciones?.trim() || null;
  }
  return sequelize.transaction({ isolationLevel: Transaction.ISOLATION_LEVELS.READ_COMMITTED }, async (transaction) => {
    // Lock the instructor and student first so concurrent bookings cannot pass the same overlap check.
    const lock = { transaction, lock: transaction.LOCK.UPDATE, attributes: ['id'] };
    if (!await Instructor.findByPk(instructor_id, lock) || (alumno_id && !await Alumno.findByPk(alumno_id, lock))) {
      throw new AgendaError(404, 'El alumno o el instructor ya no existe.');
    }
    const existing = id ? await ClasePractica.findByPk(id, { transaction, lock: transaction.LOCK.UPDATE }) : null;
    if (id && !existing) throw new AgendaError(404, 'La clase ya no existe.');
    const tipo_clase = body.tipo_clase ?? existing?.tipo_clase ?? 'regular';
    if (typeof tipo_clase !== 'string' || !Object.hasOwn(classDuration, tipo_clase)) {
      throw new AgendaError(400, 'El tipo de clase no es válido.');
    }
    const entries = sesiones.map((session) => parseSession(session, 'La clase', classDuration[tipo_clase]));
    if (new Set(entries.map(({ fecha }) => fecha)).size !== entries.length) {
      throw new AgendaError(400, 'Para cada día indica una sola hora de inicio y el total de bloques consecutivos.');
    }
    if (existing && entries[0].fecha > todayInChile()
      && await ClasePracticaRealizacion.findByPk(id, { transaction })) {
      throw new AgendaError(409, 'Quita el estado de asistencia antes de reprogramar la clase a una fecha futura.');
    }

    const weeks = entries.map(({ fecha }) => mondayForDate(fecha));
    const [breaks, defaults] = await Promise.all([
      ColacionAgenda.findAll({ where: { instructor_id, semana: { [Op.in]: weeks } }, transaction }),
      instructorBreaks(instructor_id, [...new Set(weeks)], transaction),
    ]);
    const breaksByWeek = new Map(breaks.map((lunch) => [lunch.semana, lunch]));
    for (const [index, entry] of entries.entries()) {
      const lunch = breaksByWeek.get(weeks[index]) || defaults.get(weeks[index]);
      if (entry.inicio < lunch.termino && entry.termino > lunch.inicio) {
        throw new AgendaError(400, 'La clase del ' + entry.fecha + ' se cruza con la colación ('
          + lunch.inicio.slice(0, 5) + ' a ' + lunch.termino.slice(0, 5) + ').');
      }
    }

    for (const entry of entries) {
      const where = {
        fecha: entry.fecha,
        [Op.or]: [
          ...(alumno_id ? [{ alumno_id }] : []),
          { instructor_id, ...overlappingTime(entry) },
        ],
      };
      if (id) where.id = { [Op.ne]: id };
      const conflict = await ClasePractica.findOne({ where, transaction });
      if (conflict) {
        if (alumno_id && conflict.alumno_id === alumno_id) {
          throw new AgendaError(409, 'El alumno ya tiene una clase el ' + entry.fecha + '. Edita esa clase para añadirle bloques.');
        }
        throw new AgendaError(409, 'El instructor ya tiene una clase el ' + entry.fecha
          + ' de ' + conflict.inicio.slice(0, 5) + ' a ' + conflict.termino.slice(0, 5) + '.');
      }
      const exam = alumno_id && await CitaPsicotecnico.findOne({
        where: { alumno_id, fecha: entry.fecha, ...overlappingTime(entry) },
        transaction,
      });
      if (exam) {
        throw new AgendaError(409, 'El alumno tiene un psicotécnico que se cruza con la clase del ' + entry.fecha + '.');
      }
      const blocked = await BloqueoAgenda.findOne({
        where: { instructor_id, fecha: entry.fecha, ...overlappingTime(entry) },
        transaction,
      });
      if (blocked) {
        throw new AgendaError(409, 'El instructor tiene un horario bloqueado el ' + entry.fecha
          + ' de ' + blocked.inicio.slice(0, 5) + ' a ' + blocked.termino.slice(0, 5) + '.');
      }
    }

    if (existing) {
      return [await existing.update({ ...entries[0], ...bookingFields, tipo_clase }, { transaction })];
    }
    return ClasePractica.bulkCreate(entries.map((entry) => ({ ...entry, ...bookingFields, tipo_clase })), { transaction });
  });
};

const create = async (req, res) => {
  try {
    return res.status(201).json(await save(req.body));
  } catch (error) {
    return replyError(res, error);
  }
};

const update = async (req, res) => {
  try {
    const id = readId(req.params.id);
    if (!id) throw new AgendaError(400, 'La clase no es válida.');
    const [session] = await save(req.body, id);
    return res.json(session);
  } catch (error) {
    return replyError(res, error);
  }
};

const remove = async (req, res) => {
  try {
    const id = readId(req.params.id);
    if (!id) throw new AgendaError(400, 'La clase no es válida.');
    const deleted = await ClasePractica.destroy({ where: { id } });
    if (!deleted) throw new AgendaError(404, 'La clase ya no existe.');
    return res.status(204).end();
  } catch (error) {
    return replyError(res, error);
  }
};

const createBlocks = async (req, res) => {
  try {
    const { semana, instructor_id, fechas } = req.body || {};
    const { instructor, end } = weeklyScope(semana, instructor_id);
    const slot = parseBlock(req.body, end);

    const blocked = await sequelize.transaction({ isolationLevel: Transaction.ISOLATION_LEVELS.READ_COMMITTED }, async (transaction) => {
      // Share the instructor lock with bookings so neither operation can create an overlap.
      const record = await Instructor.findByPk(instructor, { transaction, lock: transaction.LOCK.UPDATE, attributes: ['id'] });
      if (!record) throw new AgendaError(404, 'El instructor ya no existe.');

      const where = { instructor_id: instructor, fecha: { [Op.in]: fechas }, ...overlappingTime(slot) };
      const booked = await ClasePractica.findOne({ where, transaction });
      if (booked) {
        throw new AgendaError(409, 'Ya hay una clase el ' + booked.fecha + ' de ' + booked.inicio.slice(0, 5)
          + ' a ' + booked.termino.slice(0, 5) + '. Reprograma esa clase antes de bloquear el horario.');
      }
      const existing = await BloqueoAgenda.findOne({ where, transaction });
      if (existing) throw new AgendaError(409, 'Ya existe un bloqueo que se cruza con el horario del ' + existing.fecha + '.');
      return BloqueoAgenda.bulkCreate(fechas.map((fecha) => ({ ...slot, instructor_id: instructor, fecha })), { transaction });
    });
    return res.status(201).json(blocked);
  } catch (error) {
    return replyError(res, error);
  }
};

const removeBlock = async (req, res) => {
  try {
    const id = readId(req.params.id);
    if (!id) throw new AgendaError(400, 'El bloqueo no es válido.');
    if (!await BloqueoAgenda.destroy({ where: { id } })) throw new AgendaError(404, 'El bloqueo ya no existe.');
    return res.status(204).end();
  } catch (error) {
    return replyError(res, error);
  }
};

module.exports = {
  list, options, create, update, remove, listBlocks, createBlocks, removeBlock, exportSchedule, getBreak, updateBreak,
  monthlyReport, monthlyBlocksBreakdown, markRealization,
};
