const sequelize = require('../config/database');
const Usuario = require('./Usuario');
const Instructor = require('./Instructor');
const Alumno = require('./Alumno');
const AlumnoNombre = require('./AlumnoNombre');
const MatriculaMoodle = require('./MatriculaMoodle');
const Examen = require('./Examen');
const ExamenMunicipal = require('./ExamenMunicipal');
const Pago = require('./Pago');
const Ingreso = require('./Ingreso');
const IngresoComprobante = require('./IngresoComprobante');
const CategoriaEgreso = require('./CategoriaEgreso');
const Egreso = require('./Egreso');
const Documento = require('./Documento');
const Combustible = require('./Combustible');
const ClasePractica = require('./ClasePractica');
const ClasePracticaRealizacion = require('./ClasePracticaRealizacion');
const BloqueoAgenda = require('./BloqueoAgenda');
const ColacionAgenda = require('./ColacionAgenda');
const ColacionInstructor = require('./ColacionInstructor');
const googleDriveModels = require('./GoogleDrive');
const { CitaPsicotecnico, BloqueoPsicotecnico, SemanaPsicotecnico } = require('./AgendaPsicotecnicos');

// Relaciones
Instructor.hasMany(Alumno, { foreignKey: 'instructor_id', as: 'alumnos' });
Alumno.belongsTo(Instructor, { foreignKey: 'instructor_id', as: 'instructor' });
Alumno.hasOne(AlumnoNombre, { foreignKey: 'alumno_id', as: 'nombre_detalle', onDelete: 'CASCADE' });
Alumno.hasOne(MatriculaMoodle, { foreignKey: 'alumno_id', as: 'matricula_moodle', onDelete: 'CASCADE' });

Alumno.hasOne(Examen, { foreignKey: 'alumno_id', as: 'examenes' });
Examen.belongsTo(Alumno, { foreignKey: 'alumno_id', as: 'alumno' });
Alumno.hasOne(ExamenMunicipal, { foreignKey: 'alumno_id', as: 'examen_municipal', onDelete: 'CASCADE' });

Alumno.hasMany(Pago, { foreignKey: 'alumno_id', as: 'pagos' });
Pago.belongsTo(Alumno, { foreignKey: 'alumno_id', as: 'alumno' });

Pago.hasOne(Ingreso, { foreignKey: 'pago_id', as: 'ingreso' });
Ingreso.belongsTo(Pago, { foreignKey: 'pago_id', as: 'pago' });
Ingreso.hasOne(IngresoComprobante, { foreignKey: 'ingreso_id', as: 'comprobante', onDelete: 'CASCADE' });

CategoriaEgreso.hasMany(Egreso, { foreignKey: 'categoria_id', as: 'egresos' });
Egreso.belongsTo(CategoriaEgreso, { foreignKey: 'categoria_id', as: 'categoria' });

ClasePractica.belongsTo(Instructor, { foreignKey: 'instructor_id', as: 'instructor', onDelete: 'CASCADE' });
ClasePractica.belongsTo(Alumno, { foreignKey: 'alumno_id', as: 'alumno', onDelete: 'CASCADE' });
ClasePractica.hasOne(ClasePracticaRealizacion, { foreignKey: 'clase_id', as: 'realizacion', onDelete: 'CASCADE' });
CitaPsicotecnico.belongsTo(Alumno, { foreignKey: 'alumno_id', as: 'alumno', onDelete: 'CASCADE' });
BloqueoAgenda.belongsTo(Instructor, { foreignKey: 'instructor_id', as: 'instructor', onDelete: 'CASCADE' });
ColacionAgenda.belongsTo(Instructor, { foreignKey: 'instructor_id', as: 'instructor', onDelete: 'CASCADE' });
ColacionInstructor.belongsTo(Instructor, { foreignKey: 'instructor_id', as: 'instructor', onDelete: 'CASCADE' });

module.exports = {
  ...googleDriveModels,
  sequelize,
  Usuario,
  Instructor,
  Alumno,
  AlumnoNombre,
  MatriculaMoodle,
  Examen,
  ExamenMunicipal,
  Pago,
  Ingreso,
  IngresoComprobante,
  CategoriaEgreso,
  Egreso,
  Documento,
  Combustible,
  ClasePractica,
  ClasePracticaRealizacion,
  CitaPsicotecnico,
  BloqueoPsicotecnico,
  SemanaPsicotecnico,
  BloqueoAgenda,
  ColacionAgenda,
  ColacionInstructor,
};
