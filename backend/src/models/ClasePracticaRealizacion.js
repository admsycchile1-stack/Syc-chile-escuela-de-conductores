const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const ClasePracticaRealizacion = sequelize.define('ClasePracticaRealizacion', {
  clase_id: { type: DataTypes.INTEGER, primaryKey: true, allowNull: false },
  no_asistio: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
}, {
  tableName: 'clases_practicas_realizadas',
});

module.exports = ClasePracticaRealizacion;
