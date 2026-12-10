const { Alumno, ExamenMunicipal } = require('../models');
const { AgendaError, readDate, readId, replyError } = require('../utils/agenda');
const { validTime } = require('../utils/colaciones');

const handle = (action) => async (req, res) => {
  try {
    return await action(req, res);
  } catch (error) {
    return replyError(res, error);
  }
};

const list = handle(async (_req, res) => {
  const alumnos = await Alumno.findAll({
    attributes: ['id', 'nombre', 'rut'],
    include: [{ model: ExamenMunicipal, as: 'examen_municipal', attributes: ['estado', 'fecha', 'hora'] }],
    order: [['nombre', 'ASC'], ['id', 'ASC']],
  });
  return res.json(alumnos);
});

const create = handle(async (req, res) => {
  const alumno_id = readId(req.body?.alumno_id);
  if (!alumno_id) throw new AgendaError(400, 'Selecciona un alumno registrado.');
  if (!(await Alumno.findByPk(alumno_id, { attributes: ['id'] }))) {
    throw new AgendaError(404, 'No se encontró al alumno.');
  }

  const where = { alumno_id };
  const [, created] = await ExamenMunicipal.findOrCreate({ where });
  if (!created) {
    const [updated] = await ExamenMunicipal.update(
      { estado: 'pendiente', fecha: null, hora: null },
      { where: { ...where, estado: 'rendido' } },
    );
    if (!updated) throw new AgendaError(409, 'El alumno ya tiene un examen municipal pendiente o agendado.');
  }
  return res.status(201).json({ estado: 'pendiente', fecha: null, hora: null });
});

const update = handle(async (req, res) => {
  const alumno_id = readId(req.params.alumnoId);
  if (!alumno_id) throw new AgendaError(400, 'El alumno indicado no es válido.');

  const { estado, estado_actual, fecha, hora } = req.body || {};
  const changes = { estado };
  if (estado === 'agendado' && ['pendiente', 'agendado'].includes(estado_actual)) {
    if (readDate(fecha)?.getUTCDay() !== 6) {
      throw new AgendaError(400, 'Selecciona un sábado para el examen práctico municipal.');
    }
    if (!validTime(hora)) throw new AgendaError(400, 'Indica una hora válida para el examen.');
    Object.assign(changes, { fecha, hora: hora + ':00' });
  } else if (estado === 'pendiente' && estado_actual === 'agendado') {
    Object.assign(changes, { fecha: null, hora: null });
  } else if (estado !== 'rendido' || estado_actual !== 'agendado') {
    throw new AgendaError(400, 'El cambio de estado indicado no es válido.');
  }

  const [updated] = await ExamenMunicipal.update(changes, { where: { alumno_id, estado: estado_actual } });
  if (!updated) throw new AgendaError(409, 'El examen cambió. Cierra esta ventana y vuelve a intentarlo.');
  return res.json(changes);
});

const remove = handle(async (req, res) => {
  const alumno_id = readId(req.params.alumnoId);
  if (!alumno_id) throw new AgendaError(400, 'El alumno indicado no es válido.');
  const deleted = await ExamenMunicipal.destroy({ where: { alumno_id, estado: 'pendiente' } });
  if (!deleted) throw new AgendaError(409, 'El examen cambió. Cierra esta ventana y vuelve a intentarlo.');
  return res.status(204).end();
});

module.exports = { list, create, update, remove };
