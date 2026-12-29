const { Egreso, CategoriaEgreso } = require('../models');
const { Op } = require('sequelize');
const fs = require('fs');
const path = require('path');

const normalizePatente = (value) => String(value || '').trim().toUpperCase();

const isCombustibleCategory = (nombre) => (
  String(nombre || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase() === 'combustible'
);

const removeUploadedFile = (file) => {
  if (file?.path && fs.existsSync(file.path)) {
    fs.unlinkSync(file.path);
  }
};

const parseFuelFields = ({ isCombustible, patente, litros }) => {
  if (!isCombustible) {
    return { patente: null, litros: null };
  }

  const normalizedPatente = normalizePatente(patente);
  const parsedLitros = parseFloat(litros);

  if (!normalizedPatente || !Number.isFinite(parsedLitros) || parsedLitros <= 0) {
    return {
      error: 'Para egresos de combustible, patente y litros mayores a 0 son obligatorios',
    };
  }

  return {
    patente: normalizedPatente,
    litros: parsedLitros,
  };
};

const getAll = async (req, res) => {
  try {
    const { categoria_id, fecha_desde, fecha_hasta, patente } = req.query;
    const where = {};

    if (categoria_id) where.categoria_id = categoria_id;
    if (patente) {
      where.patente = { [Op.like]: `%${normalizePatente(patente)}%` };
    }
    if (fecha_desde && fecha_hasta) {
      where.fecha = { [Op.between]: [fecha_desde, fecha_hasta] };
    } else if (fecha_desde) {
      where.fecha = { [Op.gte]: fecha_desde };
    } else if (fecha_hasta) {
      where.fecha = { [Op.lte]: fecha_hasta };
    }

    const egresos = await Egreso.findAll({
      where,
      include: [{ model: CategoriaEgreso, as: 'categoria', attributes: ['id', 'nombre'] }],
      order: [['fecha', 'DESC'], ['id', 'DESC']],
    });

    res.json(egresos);
  } catch (error) {
    console.error('Error al obtener egresos:', error);
    res.status(500).json({ error: 'Error al obtener egresos' });
  }
};

const create = async (req, res) => {
  try {
    const { monto, fecha, categoria_id, descripcion, patente, litros } = req.body;
    const parsedMonto = parseFloat(monto);

    if (monto === undefined || monto === null || monto === '' || !Number.isFinite(parsedMonto) || parsedMonto < 0 || !fecha || !categoria_id) {
      removeUploadedFile(req.file);
      return res.status(400).json({ error: 'Monto, fecha y categoría son obligatorios' });
    }

    const categoria = await CategoriaEgreso.findByPk(categoria_id);
    if (!categoria) {
      removeUploadedFile(req.file);
      return res.status(400).json({ error: 'La categoría seleccionada no existe' });
    }

    const fuel = parseFuelFields({
      isCombustible: isCombustibleCategory(categoria.nombre),
      patente,
      litros,
    });
    if (fuel.error) {
      removeUploadedFile(req.file);
      return res.status(400).json({ error: fuel.error });
    }

    const archivo_url = req.file ? `/uploads/egresos/${req.file.filename}` : null;

    const egreso = await Egreso.create({
      monto: parsedMonto,
      fecha,
      categoria_id: categoria.id,
      descripcion: descripcion || null,
      patente: fuel.patente,
      litros: fuel.litros,
      archivo_url,
    });

    const result = await Egreso.findByPk(egreso.id, {
      include: [{ model: CategoriaEgreso, as: 'categoria', attributes: ['id', 'nombre'] }],
    });

    res.status(201).json(result);
  } catch (error) {
    removeUploadedFile(req.file);
    console.error('Error al crear egreso:', error);
    res.status(500).json({ error: 'Error al crear egreso' });
  }
};

const update = async (req, res) => {
  try {
    const egreso = await Egreso.findByPk(req.params.id);
    if (!egreso) {
      removeUploadedFile(req.file);
      return res.status(404).json({ error: 'Egreso no encontrado' });
    }

    const targetCategoriaId = req.body.categoria_id || egreso.categoria_id;
    const categoria = await CategoriaEgreso.findByPk(targetCategoriaId);
    if (!categoria) {
      removeUploadedFile(req.file);
      return res.status(400).json({ error: 'La categoría seleccionada no existe' });
    }

    const rawMonto = req.body.monto !== undefined ? req.body.monto : egreso.monto;
    const parsedMonto = parseFloat(rawMonto);
    const fecha = req.body.fecha || egreso.fecha;

    if (rawMonto === '' || !Number.isFinite(parsedMonto) || parsedMonto < 0 || !fecha) {
      removeUploadedFile(req.file);
      return res.status(400).json({ error: 'Monto, fecha y categoría son obligatorios' });
    }

    const fuel = parseFuelFields({
      isCombustible: isCombustibleCategory(categoria.nombre),
      patente: req.body.patente !== undefined ? req.body.patente : egreso.patente,
      litros: req.body.litros !== undefined ? req.body.litros : egreso.litros,
    });
    if (fuel.error) {
      removeUploadedFile(req.file);
      return res.status(400).json({ error: fuel.error });
    }

    const updates = {
      monto: parsedMonto,
      fecha,
      categoria_id: categoria.id,
      descripcion: req.body.descripcion !== undefined ? (req.body.descripcion || null) : egreso.descripcion,
      patente: fuel.patente,
      litros: fuel.litros,
    };

    if (req.file) {
      if (egreso.archivo_url) {
        const oldPath = path.join(__dirname, '../..', egreso.archivo_url);
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      }
      updates.archivo_url = `/uploads/egresos/${req.file.filename}`;
    }

    await egreso.update(updates);

    const result = await Egreso.findByPk(egreso.id, {
      include: [{ model: CategoriaEgreso, as: 'categoria', attributes: ['id', 'nombre'] }],
    });

    res.json(result);
  } catch (error) {
    removeUploadedFile(req.file);
    console.error('Error al actualizar egreso:', error);
    res.status(500).json({ error: 'Error al actualizar egreso' });
  }
};

const remove = async (req, res) => {
  try {
    const egreso = await Egreso.findByPk(req.params.id);
    if (!egreso) {
      return res.status(404).json({ error: 'Egreso no encontrado' });
    }

    if (egreso.archivo_url) {
      const filePath = path.join(__dirname, '../..', egreso.archivo_url);
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    }

    await egreso.destroy();
    res.json({ message: 'Egreso eliminado correctamente' });
  } catch (error) {
    console.error('Error al eliminar egreso:', error);
    res.status(500).json({ error: 'Error al eliminar egreso' });
  }
};

module.exports = {
  getAll,
  create,
  update,
  remove,
  isCombustibleCategory,
  normalizePatente,
};
