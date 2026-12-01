const { Op, Transaction } = require('sequelize');
const { sequelize, Instructor, Alumno, ClasePractica, ColacionAgenda, ColacionInstructor } = require('../models');
const { defaultBreak, todayInChile, mondayForDate, validTime, sameBreak, overlappingTime, breakTimes, instructorBreak } = require('../utils/colaciones');

const currentWeek = () => mondayForDate(todayInChile());
const serialize = (instructor, lunch) => ({ ...instructor.toJSON(), colacion_predeterminada: breakTimes(lunch) });
const httpError = (status, message) => Object.assign(new Error(message), { status });

const parseBreak = (body) => {
  if (!Object.hasOwn(body, 'colacion_predeterminada')) return null;
  const { inicio, termino } = body.colacion_predeterminada || {};
  if (!validTime(inicio) || !validTime(termino) || termino <= inicio) {
    throw httpError(400, 'El término de la colación debe ser posterior a su inicio.');
  }
  return { inicio: inicio + ':00', termino: termino + ':00' };
};

const saveDefaultBreak = async (instructor, lunch, week, transaction) => {
  const current = await instructorBreak(instructor.id, week, transaction);
  if (!lunch || sameBreak(lunch, current)) return current;

  const overlaps = await ClasePractica.findAll({
    attributes: ['fecha', 'inicio', 'termino'],
    where: { instructor_id: instructor.id, fecha: { [Op.gte]: week }, ...overlappingTime(lunch) },
    order: [['fecha', 'ASC'], ['inicio', 'ASC']],
    transaction,
  });
  if (overlaps.length) {
    const weeks = [...new Set(overlaps.map(({ fecha }) => mondayForDate(fecha)))];
    const exceptions = await ColacionAgenda.findAll({
      attributes: ['semana'], where: { instructor_id: instructor.id, semana: { [Op.in]: weeks } }, transaction,
    });
    const overriddenWeeks = new Set(exceptions.map(({ semana }) => semana));
    const conflict = overlaps.find(({ fecha }) => !overriddenWeeks.has(mondayForDate(fecha)));
    if (conflict) {
      throw httpError(409, 'La colación se cruza con una clase del ' + conflict.fecha + ' de '
        + conflict.inicio.slice(0, 5) + ' a ' + conflict.termino.slice(0, 5)
        + '. Reprograma la clase o ajusta la colación de esa semana primero.');
    }
  }
  await ColacionInstructor.upsert({ instructor_id: instructor.id, desde_semana: week, ...lunch }, { transaction });
  return lunch;
};

const getAll = async (req, res) => {
  try {
    const [instructors, lunches] = await Promise.all([
      Instructor.findAll({ order: [['nombre', 'ASC']] }),
      ColacionInstructor.findAll({ where: { desde_semana: { [Op.lte]: currentWeek() } }, order: [['desde_semana', 'DESC']] }),
    ]);
    const latest = new Map();
    for (const lunch of lunches) {
      if (!latest.has(lunch.instructor_id)) latest.set(lunch.instructor_id, lunch);
    }
    return res.json(instructors.map((instructor) => serialize(instructor, latest.get(instructor.id) || defaultBreak)));
  } catch (error) {
    console.error('Error al obtener instructores:', error);
    res.status(500).json({ error: 'Error al obtener instructores' });
  }
};

const create = async (req, res) => {
  try {
    const { nombre, rut } = req.body;
    const lunch = parseBreak(req.body);
    if (!nombre || !rut) {
      return res.status(400).json({ error: 'Nombre y RUT son obligatorios' });
    }

    const existing = await Instructor.findOne({ where: { rut } });
    if (existing) {
      return res.status(400).json({ error: 'Ya existe un instructor con ese RUT' });
    }

    const result = await sequelize.transaction(async (transaction) => {
      const instructor = await Instructor.create({ nombre, rut }, { transaction });
      const savedLunch = await saveDefaultBreak(instructor, lunch, currentWeek(), transaction);
      return serialize(instructor, savedLunch);
    });
    return res.status(201).json(result);
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error('Error al crear instructor:', error);
    res.status(500).json({ error: 'Error al crear instructor' });
  }
};

const update = async (req, res) => {
  try {
    const lunch = parseBreak(req.body);
    const { colacion_predeterminada, ...fields } = req.body;
    const result = await sequelize.transaction({ isolationLevel: Transaction.ISOLATION_LEVELS.READ_COMMITTED }, async (transaction) => {
      const instructor = await Instructor.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!instructor) throw httpError(404, 'Instructor no encontrado');

      if (fields.rut && fields.rut !== instructor.rut) {
        const existing = await Instructor.findOne({ where: { rut: fields.rut }, transaction });
        if (existing) throw httpError(400, 'Ya existe un instructor con ese RUT');
      }
      await instructor.update(fields, { transaction });
      const savedLunch = await saveDefaultBreak(instructor, lunch, currentWeek(), transaction);
      return serialize(instructor, savedLunch);
    });
    return res.json(result);
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: error.message });
    console.error('Error al actualizar instructor:', error);
    res.status(500).json({ error: 'Error al actualizar instructor' });
  }
};

const remove = async (req, res) => {
  try {
    const instructor = await Instructor.findByPk(req.params.id);
    if (!instructor) {
      return res.status(404).json({ error: 'Instructor no encontrado' });
    }

    // Check if has assigned students
    const alumnosCount = await Alumno.count({ where: { instructor_id: instructor.id } });
    if (alumnosCount > 0) {
      return res.status(400).json({
        error: `No se puede eliminar. El instructor tiene ${alumnosCount} alumno(s) asignado(s).`,
      });
    }

    await instructor.destroy();
    res.json({ message: 'Instructor eliminado correctamente' });
  } catch (error) {
    console.error('Error al eliminar instructor:', error);
    res.status(500).json({ error: 'Error al eliminar instructor' });
  }
};

module.exports = { getAll, create, update, remove };
