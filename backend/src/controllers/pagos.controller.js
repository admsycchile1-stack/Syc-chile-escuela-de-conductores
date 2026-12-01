const { sequelize, Pago, Ingreso, Alumno } = require('../models');
const { saveStudentFile, discardStudentFile } = require('../services/googleDriveStudents');

const receiptLabel = (pago) => 'Comprobante ' + pago.fecha + ' (#' + pago.id + ')';

const getByAlumno = async (req, res) => {
  try {
    const pagos = await Pago.findAll({
      where: { alumno_id: req.params.alumnoId },
      order: [['fecha', 'DESC']],
    });
    res.json(pagos);
  } catch (error) {
    console.error('Error al obtener pagos:', error);
    res.status(500).json({ error: 'Error al obtener pagos' });
  }
};

const create = async (req, res) => {
  let pendingFile;
  try {
    const { alumno_id, monto, fecha, metodo_pago } = req.body;

    if (!alumno_id || !monto || !fecha) {
      return res.status(400).json({ error: 'Alumno, monto y fecha son obligatorios' });
    }

    const pago = await sequelize.transaction(async (transaction) => {
      const alumno = await Alumno.findByPk(alumno_id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!alumno) return null;
      const created = await Pago.create({ alumno_id, monto, fecha, metodo_pago }, { transaction });
      if (req.file) {
        pendingFile = await saveStudentFile(alumno, req.file, receiptLabel(created), transaction);
        await created.update({ comprobante_url: pendingFile }, { transaction });
      }
      await Ingreso.create({
        monto,
        fecha,
        descripcion: `Pago de curso - ${alumno.nombre} (${alumno.rut})`,
        tipo: 'automatico',
        pago_id: created.id,
      }, { transaction });
      return created;
    });

    if (!pago) return res.status(404).json({ error: 'Alumno no encontrado' });
    pendingFile = null;
    return res.status(201).json(pago);
  } catch (error) {
    if (error.httpStatus) return res.status(error.httpStatus).json({ error: error.message });
    console.error('Error al crear pago:', error);
    return res.status(500).json({ error: 'Error al crear pago' });
  } finally {
    await discardStudentFile(pendingFile);
  }
};

const attachReceipt = async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Selecciona un comprobante para subir.' });

  let pendingFile;
  try {
    const existing = await Pago.findByPk(req.params.id, { attributes: ['alumno_id'] });
    if (!existing) return res.status(404).json({ error: 'Pago no encontrado.' });
    const result = await sequelize.transaction(async (transaction) => {
      const alumno = await Alumno.findByPk(existing.alumno_id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!alumno) return { status: 404, error: 'Alumno no encontrado.' };
      const pago = await Pago.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!pago) return { status: 404, error: 'Pago no encontrado.' };
      if (pago.comprobante_url) return { status: 409, error: 'El pago ya tiene un comprobante.' };

      pendingFile = await saveStudentFile(alumno, req.file, receiptLabel(pago), transaction);
      await pago.update({ comprobante_url: pendingFile }, { transaction });
      return { pago };
    });

    if (!result.pago) return res.status(result.status).json({ error: result.error });
    pendingFile = null;
    return res.json(result.pago);
  } catch (error) {
    if (error.httpStatus) return res.status(error.httpStatus).json({ error: error.message });
    console.error('Error al adjuntar comprobante:', error);
    return res.status(500).json({ error: 'No se pudo adjuntar el comprobante.' });
  } finally {
    await discardStudentFile(pendingFile);
  }
};

const remove = async (req, res) => {
  try {
    const pago = await Pago.findByPk(req.params.id);
    if (!pago) {
      return res.status(404).json({ error: 'Pago no encontrado' });
    }

    // Delete associated income record
    await Ingreso.destroy({ where: { pago_id: pago.id } });
    await pago.destroy();

    res.json({ message: 'Pago eliminado correctamente' });
  } catch (error) {
    console.error('Error al eliminar pago:', error);
    res.status(500).json({ error: 'Error al eliminar pago' });
  }
};

module.exports = { getByAlumno, create, attachReceipt, remove };
