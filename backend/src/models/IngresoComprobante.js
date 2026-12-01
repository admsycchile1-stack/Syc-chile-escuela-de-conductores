const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const IngresoComprobante = sequelize.define('IngresoComprobante', {
  ingreso_id: { type: DataTypes.INTEGER, primaryKey: true, allowNull: false },
  archivo: { type: DataTypes.STRING(255), allowNull: false },
  nombre: { type: DataTypes.STRING(255), allowNull: false },
}, {
  tableName: 'ingresos_comprobantes',
});

module.exports = IngresoComprobante;
