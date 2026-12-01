const fs = require('fs');
const path = require('path');
const { sequelize, Pago, Ingreso, Alumno } = require('../models');
const { syncAfterSave } = require('../services/googleDriveStudents');

const storeReceipt = async (alumno, file) => {
  const folder = `${alumno.nombre} - ${alumno.rut}`.replace(/[\\/:*?"<>|]/g, '');
  const directory = path.join(__dirname, '../../escuela_de_conductores/participantes', folder);
  const destination = path.join(directory, file.filename);
  await fs.promises.mkdir(directory, { recursive: true });
  await fs.promises.rename(file.path, destination);
  return {
    destination,
    url: `/escuela_de_conductores/participantes/${encodeURIComponent(folder)}/${file.filename}`,
  };
};

const discardUpload = async (filePath) => {
  if (!filePath) return;
  try {
    await fs.promises.rm(filePath, { force: true });
  } catch (error) {
    console.error('Error al limpiar comprobante:', error);
  }
};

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
  let pendingFile = req.file?.path;
  try {
    const { alumno_id, monto, fecha, metodo_pago } = req.body;

    if (!alumno_id || !monto || !fecha) {
      return res.status(400).json({ error: 'Alumno, monto y fecha son obligatorios' });
    }

    const alumno = await Alumno.findByPk(alumno_id);
    if (!alumno) {
      return res.status(404).json({ error: 'Alumno no encontrado' });
    }

    let comprobante_url = null;
    if (req.file) {
      const receipt = await storeReceipt(alumno, req.file);
      pendingFile = receipt.destination;
      comprobante_url = receipt.url;
    }

    const pago = await sequelize.transaction(async (transaction) => {
      const created = await Pago.create({ alumno_id, monto, fecha, metodo_pago, comprobante_url }, { transaction });
      await Ingreso.create({
        monto,
        fecha,
        descripcion: `Pago de curso - ${alumno.nombre} (${alumno.rut})`,
        tipo: 'automatico',
        pago_id: created.id,
      }, { transaction });
      return created;
    });

    pendingFile = null;
    if (pago.comprobante_url) syncAfterSave(alumno.id);
    return res.status(201).json(pago);
  } catch (error) {
    console.error('Error al crear pago:', error);
    return res.status(500).json({ error: 'Error al crear pago' });
  } finally {
    await discardUpload(pendingFile);
  }
};

const attachReceipt = async (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'Selecciona un comprobante para subir.' });

  let pendingFile = req.file.path;
  try {
    const result = await sequelize.transaction(async (transaction) => {
      const pago = await Pago.findByPk(req.params.id, { transaction, lock: transaction.LOCK.UPDATE });
      if (!pago) return { status: 404, error: 'Pago no encontrado.' };
      if (pago.comprobante_url) return { status: 409, error: 'El pago ya tiene un comprobante.' };

      const alumno = await Alumno.findByPk(pago.alumno_id, { transaction });
      if (!alumno) return { status: 404, error: 'Alumno no encontrado.' };

      const receipt = await storeReceipt(alumno, req.file);
      pendingFile = receipt.destination;
      await pago.update({ comprobante_url: receipt.url }, { transaction });
      return { pago };
    });

    if (!result.pago) return res.status(result.status).json({ error: result.error });
    pendingFile = null;
    syncAfterSave(result.pago.alumno_id);
    return res.json(result.pago);
  } catch (error) {
    console.error('Error al adjuntar comprobante:', error);
    return res.status(500).json({ error: 'No se pudo adjuntar el comprobante.' });
  } finally {
    await discardUpload(pendingFile);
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
