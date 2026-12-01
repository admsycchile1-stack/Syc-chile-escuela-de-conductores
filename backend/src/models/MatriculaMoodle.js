const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

module.exports = sequelize.define('MatriculaMoodle', {
  alumno_id: { type: DataTypes.INTEGER, primaryKey: true },
  moodle_user_id: DataTypes.INTEGER,
  username: DataTypes.STRING(20),
  matriculado: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  ultimo_error: DataTypes.STRING(255),
}, { tableName: 'matriculas_moodle' });
