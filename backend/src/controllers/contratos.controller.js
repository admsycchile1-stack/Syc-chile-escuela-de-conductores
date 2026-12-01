const { Op } = require('sequelize');
const { Alumno, Pago } = require('../models');
const { createContract } = require('../utils/contrato');
const { syncAfterSave } = require('../services/googleDriveStudents');

const paymentMethods = { efectivo: 'Efectivo', transferencia: 'Transferencia', tarjeta: 'Tarjeta', via_online: 'Vía Online' };
const fields = [
  ['nombre', 'Nombre completo', 150], ['rut', 'RUT', 20], ['telefono', 'Teléfono', 50],
  ['email', 'Correo electrónico', 150], ['direccion', 'Dirección', 255], ['medio_pago', 'Método de pago', 50],
];

const download = async (req, res) => {
  try {
    const alumno = await Alumno.findByPk(req.params.id, {
      attributes: ['id', 'nombre', 'rut', 'telefono', 'email', 'direccion', 'medio_pago', 'valor_curso'],
    });
    if (!alumno) return res.status(404).json({ error: 'Alumno no encontrado.' });

    const body = req.body || {};
    const values = {};
    const missing = [];
    for (const [field, label, limit] of fields) {
      const input = Object.prototype.hasOwnProperty.call(body, field) ? body[field] : alumno[field];
      const value = typeof input === 'string' ? input.trim() : '';
      if (!value || value.length > limit || /[\u0000-\u001f\u007f\ufffe\uffff]/.test(value)) missing.push(label);
      values[field] = value;
    }
    if (values.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email)) missing.push('Correo electrónico válido');
    if (values.medio_pago.toLowerCase() === 'otro') missing.push('Método de pago específico');
    if (Object.hasOwn(paymentMethods, values.medio_pago)) values.medio_pago = paymentMethods[values.medio_pago];
    const price = Object.hasOwn(body, 'valor_curso') ? body.valor_curso : alumno.valor_curso;
    values.valor_curso = typeof price === 'string' || typeof price === 'number' ? Number(price) : NaN;
    if (!Number.isInteger(values.valor_curso) || values.valor_curso < 1 || values.valor_curso > 99999999) {
      missing.push('Valor del curso en pesos');
    }
    const { fecha } = body;
    const date = typeof fecha === 'string' && /^[1-9]\d{3}-\d{2}-\d{2}$/.test(fecha) ? new Date(fecha + 'T00:00:00Z') : null;
    if (!date || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== fecha) missing.push('Fecha de firma válida');
    if (missing.length) return res.status(422).json({ error: 'Completa los campos del contrato.', fields: missing });

    if (body.pago_confirmado !== true) {
      const paid = await Pago.sum('monto', { where: { alumno_id: alumno.id, fecha: { [Op.lte]: fecha } } });
      if (Number(paid || 0) < values.valor_curso) {
        return res.status(422).json({ error: 'Confirma que el curso está pagado en su totalidad a la fecha de firma.',
          requiresPaymentConfirmation: true });
      }
    }

    const document = await createContract({ ...values, fecha });
    syncAfterSave(alumno.id, document);
    res.set('Cache-Control', 'no-store');
    return res.attachment('contrato-diurno-' + alumno.id + '-' + fecha + '.docx').send(document);
  } catch (error) {
    console.error('Error al generar contrato:', error);
    return res.status(500).json({ error: 'No se pudo generar el contrato.' });
  }
};

module.exports = { download };
