const { Egreso, CategoriaEgreso } = require('../models');
const { Op } = require('sequelize');
const { isCombustibleCategory, normalizePatente } = require('./egresos.controller');

const ensureCombustibleCategory = async () => {
  const categorias = await CategoriaEgreso.findAll();
  const existing = categorias.find((categoria) => isCombustibleCategory(categoria.nombre));
  if (existing) return existing;
  return CategoriaEgreso.create({ nombre: 'Combustible' });
};

const buildWhere = (categoriaId, { patente, fecha_desde, fecha_hasta }) => {
  const where = { categoria_id: categoriaId };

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

  return where;
};

const mapRegistro = (registro) => {
  const data = registro.toJSON ? registro.toJSON() : registro;
  const litros = parseFloat(data.litros || 0);
  const monto = parseFloat(data.monto || 0);

  return {
    ...data,
    litros,
    monto,
    precio_cargado: monto,
  };
};

const getAll = async (req, res) => {
  try {
    const categoria = await ensureCombustibleCategory();
    const registros = await Egreso.findAll({
      where: buildWhere(categoria.id, req.query),
      order: [['fecha', 'DESC'], ['id', 'DESC']],
    });

    res.json(registros.map(mapRegistro));
  } catch (error) {
    console.error('Error al obtener registros de combustible:', error);
    res.status(500).json({ error: 'Error al obtener registros de combustible' });
  }
};

const create = async (req, res) => {
  try {
    const { fecha, patente, litros, precio_cargado, monto, descripcion } = req.body;
    const rawMonto = monto !== undefined ? monto : precio_cargado;
    const parsedMonto = parseFloat(rawMonto);
    const parsedLitros = parseFloat(litros);

    if (!fecha || !normalizePatente(patente) || !Number.isFinite(parsedLitros) || parsedLitros <= 0 || !Number.isFinite(parsedMonto) || parsedMonto < 0) {
      return res.status(400).json({
        error: 'Fecha, patente, litros y precio cargado son obligatorios',
      });
    }

    const categoria = await ensureCombustibleCategory();
    const registro = await Egreso.create({
      fecha,
      patente: normalizePatente(patente),
      litros: parsedLitros,
      monto: parsedMonto,
      categoria_id: categoria.id,
      descripcion: descripcion || null,
    });

    res.status(201).json(mapRegistro(registro));
  } catch (error) {
    console.error('Error al crear registro de combustible:', error);
    res.status(500).json({ error: 'Error al crear registro de combustible' });
  }
};

const update = async (req, res) => {
  try {
    const categoria = await ensureCombustibleCategory();
    const registro = await Egreso.findOne({
      where: { id: req.params.id, categoria_id: categoria.id },
    });
    if (!registro) {
      return res.status(404).json({ error: 'Registro de combustible no encontrado' });
    }

    const { fecha, patente, litros, precio_cargado, monto, descripcion } = req.body;
    const rawMonto = monto !== undefined ? monto : precio_cargado;
    const parsedMonto = parseFloat(rawMonto);
    const parsedLitros = parseFloat(litros);

    if (!fecha || !normalizePatente(patente) || !Number.isFinite(parsedLitros) || parsedLitros <= 0 || !Number.isFinite(parsedMonto) || parsedMonto < 0) {
      return res.status(400).json({
        error: 'Fecha, patente, litros y precio cargado son obligatorios',
      });
    }

    await registro.update({
      fecha,
      patente: normalizePatente(patente),
      litros: parsedLitros,
      monto: parsedMonto,
      descripcion: descripcion !== undefined ? (descripcion || null) : registro.descripcion,
    });

    res.json(mapRegistro(registro));
  } catch (error) {
    console.error('Error al actualizar registro de combustible:', error);
    res.status(500).json({ error: 'Error al actualizar registro de combustible' });
  }
};

const remove = async (req, res) => {
  try {
    const categoria = await ensureCombustibleCategory();
    const registro = await Egreso.findOne({
      where: { id: req.params.id, categoria_id: categoria.id },
    });
    if (!registro) {
      return res.status(404).json({ error: 'Registro de combustible no encontrado' });
    }

    await registro.destroy();
    res.json({ message: 'Registro de combustible eliminado correctamente' });
  } catch (error) {
    console.error('Error al eliminar registro de combustible:', error);
    res.status(500).json({ error: 'Error al eliminar registro de combustible' });
  }
};

module.exports = { getAll, create, update, remove, ensureCombustibleCategory };
