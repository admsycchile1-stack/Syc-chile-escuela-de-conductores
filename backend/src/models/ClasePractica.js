const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const ClasePractica = sequelize.define('ClasePractica', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  alumno_id: { type: DataTypes.INTEGER, allowNull: true },
  nombre_particular: { type: DataTypes.STRING(150), allowNull: true },
  tipo_clase: { type: DataTypes.ENUM('regular', 'extra', 'extra_extendida'), allowNull: false, defaultValue: 'regular' },
  instructor_id: { type: DataTypes.INTEGER, allowNull: false },
  fecha: { type: DataTypes.DATEONLY, allowNull: false },
  inicio: { type: DataTypes.TIME, allowNull: false },
  termino: { type: DataTypes.TIME, allowNull: false },
  bloques: { type: DataTypes.INTEGER, allowNull: false },
  observaciones: { type: DataTypes.STRING(500), allowNull: true },
}, {
  tableName: 'clases_practicas',
  indexes: [
    { name: 'clases_instructor_fecha_inicio', unique: true, fields: ['instructor_id', 'fecha', 'inicio'] },
    { name: 'clases_alumno_fecha', unique: true, fields: ['alumno_id', 'fecha'] },
  ],
});

module.exports = ClasePractica;
