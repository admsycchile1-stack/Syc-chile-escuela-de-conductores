const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const BloqueoAgenda = sequelize.define('BloqueoAgenda', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  instructor_id: { type: DataTypes.INTEGER, allowNull: false },
  fecha: { type: DataTypes.DATEONLY, allowNull: false },
  inicio: { type: DataTypes.TIME, allowNull: false },
  termino: { type: DataTypes.TIME, allowNull: false },
  motivo: { type: DataTypes.STRING(120), allowNull: true },
}, {
  tableName: 'bloqueos_agenda',
  indexes: [
    { name: 'bloqueos_instructor_fecha_inicio', unique: true, fields: ['instructor_id', 'fecha', 'inicio'] },
  ],
});

module.exports = BloqueoAgenda;
