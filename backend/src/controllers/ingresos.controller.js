const { rm } = require('fs/promises');
const path = require('path');
const { sequelize, Ingreso, IngresoComprobante } = require('../models');
const { Op } = require('sequelize');
const { ingresoReceiptDirectory } = require('../middleware/upload.middleware');

const discardReceipt = async (filePath) => {
  if (!filePath) return;
  try {
    await rm(filePath, { force: true });
  } catch (error) {
    console.error('Error al eliminar el comprobante del ingreso:', error);
  }
};

const getAll = async (req, res) => {
  try {
    const { tipo, fecha_desde, fecha_hasta } = req.query;
    const where = {};

    if (tipo) where.tipo = tipo;
    if (fecha_desde && fecha_hasta) {
      where.fecha = { [Op.between]: [fecha_desde, fecha_hasta] };
    } else if (fecha_desde) {
      where.fecha = { [Op.gte]: fecha_desde };
    } else if (fecha_hasta) {
      where.fecha = { [Op.lte]: fecha_hasta };
    }

    const ingresos = await Ingreso.findAll({
      where,
      include: [{ model: IngresoComprobante, as: 'comprobante', attributes: ['nombre'] }],
      order: [['fecha', 'DESC']],
    });

    res.json(ingresos);
  } catch (error) {
    console.error('Error al obtener ingresos:', error);
    res.status(500).json({ error: 'Error al obtener ingresos' });
  }
};

const create = async (req, res) => {
  let pendingFile = req.file?.path;
  try {
    const { monto, fecha, descripcion } = req.body;

    const amount = Number(monto);
    if (!Number.isFinite(amount) || amount === 0 || !fecha) {
      return res.status(400).json({ error: 'Monto y fecha son obligatorios' });
    }

    const comprobante = req.file ? { nombre: req.file.originalname.slice(0, 255) } : null;
    const ingreso = await sequelize.transaction(async (transaction) => {
      const record = await Ingreso.create({ monto: amount, fecha, descripcion, tipo: 'manual' }, { transaction });
      if (comprobante) {
        await IngresoComprobante.create({
          ingreso_id: record.id, archivo: req.file.filename, nombre: comprobante.nombre,
        }, { transaction });
      }
      return record;
    });

    pendingFile = null;
    return res.status(201).json({ ...ingreso.toJSON(), comprobante });
  } catch (error) {
    console.error('Error al crear ingreso:', error);
    return res.status(500).json({ error: 'Error al crear ingreso' });
  } finally {
    await discardReceipt(pendingFile);
  }
};

const downloadReceipt = async (req, res) => {
  try {
    const receipt = await IngresoComprobante.findByPk(req.params.id);
    if (!receipt) return res.status(404).json({ error: 'Este ingreso no tiene comprobante.' });

    return res.download(receipt.archivo, receipt.nombre, {
      root: ingresoReceiptDirectory,
      dotfiles: 'allow',
      headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
    }, (error) => {
      if (!error) return;
      if (res.headersSent) return res.destroy(error);
      res.removeHeader('Content-Disposition');
      res.status(error.status === 404 ? 404 : 500).json({ error: 'No se pudo descargar el comprobante.' });
    });
  } catch (error) {
    console.error('Error al obtener comprobante del ingreso:', error);
    return res.status(500).json({ error: 'No se pudo descargar el comprobante.' });
  }
};

const remove = async (req, res) => {
  try {
    const ingreso = await Ingreso.findByPk(req.params.id, {
      include: [{ model: IngresoComprobante, as: 'comprobante' }],
    });
    if (!ingreso) {
      return res.status(404).json({ error: 'Ingreso no encontrado' });
    }

    if (ingreso.tipo === 'automatico') {
      return res.status(400).json({ error: 'No se puede eliminar un ingreso automático. Elimine el pago asociado.' });
    }

    await ingreso.destroy();
    if (ingreso.comprobante) await discardReceipt(path.join(ingresoReceiptDirectory, ingreso.comprobante.archivo));
    res.json({ message: 'Ingreso eliminado correctamente' });
  } catch (error) {
    console.error('Error al eliminar ingreso:', error);
    res.status(500).json({ error: 'Error al eliminar ingreso' });
  }
};

module.exports = { getAll, create, downloadReceipt, remove };
