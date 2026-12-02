const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const CitaPsicotecnico = sequelize.define('CitaPsicotecnico', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  alumno_id: { type: DataTypes.INTEGER, allowNull: true },
  nombre_particular: { type: DataTypes.STRING(150), allowNull: true },
  fecha: { type: DataTypes.DATEONLY, allowNull: false },
  inicio: { type: DataTypes.TIME, allowNull: false },
  termino: { type: DataTypes.TIME, allowNull: false },
  bloques: { type: DataTypes.INTEGER, allowNull: false },
  realizada: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
}, {
  tableName: 'citas_psicotecnicos',
  indexes: [{ name: 'psicotecnico_fecha_inicio', unique: true, fields: ['fecha', 'inicio'] }],
});

const BloqueoPsicotecnico = sequelize.define('BloqueoPsicotecnico', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  fecha: { type: DataTypes.DATEONLY, allowNull: false },
  inicio: { type: DataTypes.TIME, allowNull: false },
  termino: { type: DataTypes.TIME, allowNull: false },
  motivo: { type: DataTypes.STRING(120), allowNull: true },
}, {
  tableName: 'bloqueos_psicotecnicos',
  indexes: [{ name: 'bloqueo_psicotecnico_fecha_inicio', unique: true, fields: ['fecha', 'inicio'] }],
});

const SemanaPsicotecnico = sequelize.define('SemanaPsicotecnico', {
  semana: { type: DataTypes.DATEONLY, primaryKey: true },
  inicio: { type: DataTypes.TIME, allowNull: true },
  termino: { type: DataTypes.TIME, allowNull: true },
}, { tableName: 'semanas_psicotecnicos' });

module.exports = { CitaPsicotecnico, BloqueoPsicotecnico, SemanaPsicotecnico };
