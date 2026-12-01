const { DataTypes } = require('sequelize');
const sequelize = require('../config/database');

const DriveConnection = sequelize.define('DriveConnection', {
  refresh_token: DataTypes.TEXT,
  root_id: DataTypes.STRING(120),
}, { tableName: 'google_drive_connection' });

const DriveDestination = sequelize.define('DriveDestination', {
  folder_id: { type: DataTypes.STRING(120), allowNull: false },
}, { tableName: 'google_drive_destinations' });

const DriveStudentStorage = sequelize.define('DriveStudentStorage', {
  alumno_id: { type: DataTypes.INTEGER, primaryKey: true },
}, { tableName: 'google_drive_student_storage' });

const DriveAuthorization = sequelize.define('DriveAuthorization', {
  state_hash: { type: DataTypes.STRING(64), primaryKey: true },
  verifier_hash: { type: DataTypes.STRING(64), allowNull: false },
  usuario_id: { type: DataTypes.INTEGER, allowNull: false },
  expires_at: { type: DataTypes.DATE, allowNull: false },
}, { tableName: 'google_drive_authorizations' });

const DriveResource = sequelize.define('DriveResource', {
  resource_key: { type: DataTypes.STRING(90), primaryKey: true },
  drive_id: { type: DataTypes.STRING(120), allowNull: false },
  folder_ready: DataTypes.BOOLEAN,
  sync_error: DataTypes.STRING(255),
}, { tableName: 'google_drive_resources' });

module.exports = { DriveConnection, DriveDestination, DriveStudentStorage, DriveAuthorization, DriveResource };
