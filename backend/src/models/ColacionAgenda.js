const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const ColacionAgenda = sequelize.define('ColacionAgenda', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  instructor_id: { type: DataTypes.INTEGER, allowNull: false },
  semana: { type: DataTypes.DATEONLY, allowNull: false },
  inicio: { type: DataTypes.TIME, allowNull: false },
  termino: { type: DataTypes.TIME, allowNull: false },
}, {
  tableName: 'colaciones_agenda',
  indexes: [
    { name: 'colacion_instructor_semana', unique: true, fields: ['instructor_id', 'semana'] },
  ],
});

module.exports = ColacionAgenda;
