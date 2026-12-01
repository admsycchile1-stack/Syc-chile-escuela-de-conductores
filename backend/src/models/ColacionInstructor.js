const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const ColacionInstructor = sequelize.define('ColacionInstructor', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  instructor_id: { type: DataTypes.INTEGER, allowNull: false },
  desde_semana: { type: DataTypes.DATEONLY, allowNull: false },
  inicio: { type: DataTypes.TIME, allowNull: false },
  termino: { type: DataTypes.TIME, allowNull: false },
}, {
  tableName: 'colaciones_instructores',
  indexes: [
    { name: 'colacion_instructor_desde', unique: true, fields: ['instructor_id', 'desde_semana'] },
  ],
});

module.exports = ColacionInstructor;
