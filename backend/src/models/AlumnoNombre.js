const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

module.exports = sequelize.define('AlumnoNombre', {
  alumno_id: { type: DataTypes.INTEGER, primaryKey: true },
  nombres: { type: DataTypes.STRING(150), allowNull: false },
  apellido_paterno: DataTypes.STRING(150),
  apellido_materno: DataTypes.STRING(150),
}, { tableName: 'alumno_nombres', timestamps: false });
