const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const ExamenMunicipal = sequelize.define('ExamenMunicipal', {
  alumno_id: {
    type: DataTypes.INTEGER,
    primaryKey: true,
  },
  estado: {
    type: DataTypes.ENUM('pendiente', 'agendado', 'rendido'),
    allowNull: false,
    defaultValue: 'pendiente',
  },
  fecha: DataTypes.DATEONLY,
  hora: DataTypes.TIME,
}, {
  tableName: 'examenes_municipales',
});

module.exports = ExamenMunicipal;
