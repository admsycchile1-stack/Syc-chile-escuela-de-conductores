const { sequelize, Alumno, AlumnoNombre, Instructor, Examen, Pago, Ingreso } = require('../models');
const { Op, col, fn, where: sqlWhere } = require('sequelize');
const { syncAfterSave, saveStudentFile, discardStudentFile } = require('../services/googleDriveStudents');
const { moodleConfig, enrollStudent } = require('../services/moodleEnrollment');

const nameFields = ['nombres', 'apellido_paterno', 'apellido_materno'];
const profileIncludes = [
  { model: Instructor, as: 'instructor', attributes: ['id', 'nombre'] },
  { model: AlumnoNombre, as: 'nombre_detalle', attributes: nameFields },
];
const profileFields = [
  'nombre', 'rut', 'email', 'edad', 'direccion', 'telefono', 'fecha_inicio', 'fecha_termino',
  'instructor_id', 'medio_pago', 'valor_curso', 'estado',
];
const badStudentData = (message) => Object.assign(new Error(message), { status: 400 });

function studentProfile(body, currentName) {
  const data = Object.fromEntries(profileFields.filter((field) => Object.hasOwn(body, field))
    .map((field) => [field, body[field] === '' ? null : body[field]]));
  if (!nameFields.some((field) => Object.hasOwn(body, field))) return { data };

  const name = Object.fromEntries(nameFields.map((field) => {
    const value = Object.hasOwn(body, field) ? body[field] : currentName?.[field];
    if (value != null && typeof value !== 'string') throw badStudentData('Ingresa nombres y apellidos válidos.');
    return [field, value?.trim().replace(/\s+/g, ' ') || null];
  }));
  if (!name.nombres) throw badStudentData('Ingresa los nombres del alumno.');
  data.nombre = nameFields.map((field) => name[field]).filter(Boolean).join(' ');
  if (data.nombre.length > 150) throw badStudentData('El nombre completo admite hasta 150 caracteres.');
  return { data, name };
}

function profileError(error, res, fallback) {
  if (error.status === 400) return res.status(400).json({ error: error.message });
  if (error.name === 'SequelizeUniqueConstraintError' && error.errors?.some(({ path }) => path === 'rut')) {
    return res.status(400).json({ error: 'Ya existe un alumno con ese RUT' });
  }
  console.error(fallback, error);
  return res.status(500).json({ error: fallback });
}

const getAll = async (req, res) => {
  try {
    const { estado, instructor_id, search, mes, anio } = req.query;
    const where = {};

    if (mes !== undefined && (typeof mes !== 'string' || !/^(0?[1-9]|1[0-2])$/.test(mes))) {
      return res.status(400).json({ error: 'Selecciona un mes válido.' });
    }
    if (anio !== undefined && (typeof anio !== 'string' || !/^[1-9]\d{3}$/.test(anio))) {
      return res.status(400).json({ error: 'Selecciona un año válido.' });
    }
    if (estado) where.estado = estado;
    if (instructor_id) where.instructor_id = instructor_id === 'sin_asignar' ? null : instructor_id;
    const dates = [];
    if (mes) dates.push(sqlWhere(fn('MONTH', col('Alumno.fecha_inicio')), Number(mes)));
    if (anio) dates.push(sqlWhere(fn('YEAR', col('Alumno.fecha_inicio')), Number(anio)));
    if (dates.length) where[Op.and] = dates;
    if (search) {
      where[Op.or] = [
        { nombre: { [Op.like]: `%${search}%` } },
        { rut: { [Op.like]: `%${search}%` } },
        { email: { [Op.like]: `%${search}%` } },
      ];
    }

    const alumnos = await Alumno.findAll({
      where,
      include: [
        ...profileIncludes,
        { model: Pago, as: 'pagos', attributes: ['id', 'comprobante_url'], required: false },
      ],
      order: [['created_at', 'DESC']],
    });

    res.json(alumnos.map((alumno) => {
      const alumnoJson = alumno.toJSON();
      const pagos = alumnoJson.pagos || [];
      const pagosPendientesComprobante = pagos.filter((pago) => !pago.comprobante_url).length;

      return {
        ...alumnoJson,
        total_pagos: pagos.length,
        pagos_pendientes_comprobante: pagosPendientesComprobante,
        tiene_comprobante_pendiente: pagosPendientesComprobante > 0,
      };
    }));
  } catch (error) {
    console.error('Error al obtener alumnos:', error);
    res.status(500).json({ error: 'Error al obtener alumnos' });
  }
};

const getStartYears = async (req, res) => {
  try {
    const startYear = fn('YEAR', col('fecha_inicio'));
    const rows = await Alumno.findAll({
      attributes: [[startYear, 'anio']],
      where: { fecha_inicio: { [Op.ne]: null } },
      group: [startYear],
      order: [[startYear, 'DESC']],
      raw: true,
    });
    return res.json(rows.map(({ anio }) => Number(anio)));
  } catch (error) {
    console.error('Error al obtener años de inicio:', error);
    return res.status(500).json({ error: 'No se pudieron cargar los años de inicio.' });
  }
};

const getById = async (req, res) => {
  try {
    const alumno = await Alumno.findByPk(req.params.id, {
      include: [
        ...profileIncludes,
        { model: Examen, as: 'examenes' },
        {
          model: Pago,
          as: 'pagos',
          order: [['fecha', 'DESC']],
        },
      ],
    });

    if (!alumno) {
      return res.status(404).json({ error: 'Alumno no encontrado' });
    }

    // Calculate total paid
    const totalPagado = alumno.pagos.reduce((sum, p) => sum + parseFloat(p.monto || 0), 0);

    res.json({
      ...alumno.toJSON(),
      total_pagado: totalPagado,
      saldo_pendiente: alumno.valor_curso ? parseFloat(alumno.valor_curso) - totalPagado : null,
    });
  } catch (error) {
    console.error('Error al obtener alumno:', error);
    res.status(500).json({ error: 'Error al obtener alumno' });
  }
};

const create = async (req, res) => {
  try {
    const { data, name } = studentProfile(req.body);
    const { nombre, rut } = data;

    if (!nombre || !rut) {
      return res.status(400).json({ error: 'Nombre y RUT son obligatorios' });
    }

    const existing = await Alumno.findOne({ where: { rut } });
    if (existing) {
      return res.status(400).json({ error: 'Ya existe un alumno con ese RUT' });
    }

    const id = await sequelize.transaction(async (transaction) => {
      const alumno = await Alumno.create(data, { transaction });
      if (name) await AlumnoNombre.create({ alumno_id: alumno.id, ...name }, { transaction });
      await Examen.create({ alumno_id: alumno.id }, { transaction });
      return alumno.id;
    });

    const result = await Alumno.findByPk(id, { include: profileIncludes });
    const moodle = moodleConfig() ? await enrollStudent(id).catch(() => ({
      configured: true, enrolled: false, error: 'No se pudo completar la matrícula. Vuelve a intentar desde la ficha.',
    })) : undefined;
    res.status(201).json({ ...result.toJSON(), moodle });
  } catch (error) {
    return profileError(error, res, 'Error al crear alumno');
  }
};

const update = async (req, res) => {
  try {
    const id = await sequelize.transaction(async (transaction) => {
      const alumno = await Alumno.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!alumno) return null;
      const currentName = await AlumnoNombre.findByPk(alumno.id, { transaction });
      const { data, name } = studentProfile(req.body, currentName);
      if (data.rut && data.rut !== alumno.rut) {
        const existing = await Alumno.findOne({ where: { rut: data.rut, id: { [Op.ne]: alumno.id } }, transaction });
        if (existing) throw badStudentData('Ya existe un alumno con ese RUT');
      }
      const legacyRename = !name && currentName && Object.hasOwn(data, 'nombre') && data.nombre !== alumno.nombre;
      await alumno.update(data, { transaction });
      if (name) {
        await AlumnoNombre.upsert({ alumno_id: alumno.id, ...name }, { transaction });
      } else if (legacyRename) {
        await currentName.destroy({ transaction });
      }
      return alumno.id;
    });
    if (!id) return res.status(404).json({ error: 'Alumno no encontrado' });

    const result = await Alumno.findByPk(id, { include: profileIncludes });
    res.json(result);
    syncAfterSave(id);
  } catch (error) {
    return profileError(error, res, 'Error al actualizar alumno');
  }
};

const remove = async (req, res) => {
  try {
    const alumno = await Alumno.findByPk(req.params.id);
    if (!alumno) {
      return res.status(404).json({ error: 'Alumno no encontrado' });
    }

    // Delete related records
    await Examen.destroy({ where: { alumno_id: alumno.id } });
    
    const pagos = await Pago.findAll({ where: { alumno_id: alumno.id } });
    for (const pago of pagos) {
      await Ingreso.destroy({ where: { pago_id: pago.id } });
    }
    await Pago.destroy({ where: { alumno_id: alumno.id } });

    await alumno.destroy();
    res.json({ message: 'Alumno eliminado correctamente' });
  } catch (error) {
    console.error('Error al eliminar alumno:', error);
    res.status(500).json({ error: 'Error al eliminar alumno' });
  }
};

const uploadDocumentoAlumno = async (req, res) => {
  let pendingFile;
  try {
    if (!req.file) return res.status(400).json({ error: 'No se subió ningún archivo' });
    const { tipoDocumento } = req.body;
    if (!['cedula', 'contrato'].includes(tipoDocumento)) {
      return res.status(400).json({ error: 'Tipo de documento no válido' });
    }
    const field = tipoDocumento + '_url';
    const result = await sequelize.transaction(async (transaction) => {
      const alumno = await Alumno.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!alumno) return null;
      const previous = alumno[field];
      const label = tipoDocumento === 'cedula' ? 'Cédula' : 'Contrato adjunto';
      pendingFile = await saveStudentFile(alumno, req.file, label, transaction);
      await alumno.update({ [field]: pendingFile }, { transaction });
      return { previous, url: pendingFile };
    });
    if (!result) return res.status(404).json({ error: 'Alumno no encontrado' });
    pendingFile = null;
    await discardStudentFile(result.previous);
    return res.json({ message: 'Documento subido correctamente', url: result.url });
  } catch (error) {
    await discardStudentFile(pendingFile);
    if (error.httpStatus) return res.status(error.httpStatus).json({ error: error.message });
    console.error('Error al subir documento:', error);
    return res.status(500).json({ error: 'Error al subir documento' });
  }
};

const deleteDocumentoAlumno = async (req, res) => {
  try {
    const { tipoDocumento } = req.params;
    if (!['cedula', 'contrato'].includes(tipoDocumento)) {
      return res.status(400).json({ error: 'Tipo de documento no válido' });
    }

    const field = tipoDocumento === 'cedula' ? 'cedula_url' : 'contrato_url';
    const previous = await sequelize.transaction(async (transaction) => {
      const alumno = await Alumno.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
      const reference = alumno?.[field];
      if (!reference) return null;
      await alumno.update({ [field]: null }, { transaction });
      return reference;
    });
    if (!previous) return res.status(404).json({ error: 'El documento no existe' });
    await discardStudentFile(previous);

    res.json({ message: 'Documento eliminado correctamente' });
  } catch (error) {
    console.error('Error al eliminar documento:', error);
    res.status(500).json({ error: 'Error al eliminar documento' });
  }
};

module.exports = { getAll, getStartYears, getById, create, update, remove, uploadDocumentoAlumno, deleteDocumentoAlumno };
