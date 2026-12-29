require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const bcrypt = require('bcryptjs');

const { sequelize, Alumno, CategoriaEgreso, CitaPsicotecnico, ClasePractica, ClasePracticaRealizacion, Combustible, Egreso, Usuario } = require('./models');
const { isCombustibleCategory, normalizePatente } = require('./controllers/egresos.controller');

// Import routes
const authRoutes = require('./routes/auth.routes');
const alumnosRoutes = require('./routes/alumnos.routes');
const instructoresRoutes = require('./routes/instructores.routes');
const examenesRoutes = require('./routes/examenes.routes');
const pagosRoutes = require('./routes/pagos.routes');
const ingresosRoutes = require('./routes/ingresos.routes');
const egresosRoutes = require('./routes/egresos.routes');
const categoriasRoutes = require('./routes/categorias.routes');
const documentosRoutes = require('./routes/documentos.routes');
const estadisticasRoutes = require('./routes/estadisticas.routes');
const usuariosRoutes = require('./routes/usuarios.routes');
const combustibleRoutes = require('./routes/combustible.routes');
const agendaRoutes = require('./routes/agenda.routes');
const psicotecnicosRoutes = require('./routes/psicotecnicos.routes');
const examenesMunicipalesRoutes = require('./routes/examenes-municipales.routes');

const authMiddleware = require('./middleware/auth.middleware');

const app = express();
const PORT = process.env.PORT || 5000;

const parseCorsOrigins = () => {
  const rawOrigins = process.env.CORS_ORIGIN || '';
  const origins = rawOrigins
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (!origins.length) {
    return null;
  }

  return origins;
};

const allowedOrigins = parseCorsOrigins();

// Middleware
app.use(cors((req, callback) => callback(null, {
  credentials: req.path === '/api/google-drive/authorize',
  exposedHeaders: req.path.startsWith('/api/google-drive/files/') ? ['Content-Disposition'] : undefined,
  origin(origin, callback) {
    if (!allowedOrigins || !origin || allowedOrigins.includes(origin)) {
      return callback(null, true);
    }

    return callback(new Error('Origen no permitido por CORS'));
  },
})));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve uploaded files
app.use('/escuela_de_conductores', express.static(path.join(__dirname, '../escuela_de_conductores')));
app.use('/uploads', express.static(path.join(__dirname, '../uploads'), { dotfiles: 'ignore' }));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/google-drive', require('./routes/googleDrive.routes'));
app.use('/api/alumnos', authMiddleware, alumnosRoutes);
app.use('/api/instructores', authMiddleware, instructoresRoutes);
app.use('/api/examenes', authMiddleware, examenesRoutes);
app.use('/api/pagos', authMiddleware, pagosRoutes);
app.use('/api/ingresos', authMiddleware, ingresosRoutes);
app.use('/api/egresos', authMiddleware, egresosRoutes);
app.use('/api/categorias', authMiddleware, categoriasRoutes);
app.use('/api/documentos', authMiddleware, documentosRoutes);
app.use('/api/estadisticas', authMiddleware, estadisticasRoutes);
app.use('/api/usuarios', authMiddleware, usuariosRoutes);
app.use('/api/combustible', authMiddleware, combustibleRoutes);
app.use('/api/agenda/psicotecnicos', authMiddleware, psicotecnicosRoutes);
app.use('/api/agenda/examenes-municipales', authMiddleware, examenesMunicipalesRoutes);
app.use('/api/agenda', authMiddleware, agendaRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Error handling
app.use((err, req, res, next) => {
  console.error('Error:', err);
  if (err.name === 'MulterError') {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ error: 'El archivo excede el tamaño máximo permitido' });
    }
    return res.status(400).json({ error: err.message });
  }
  res.status(500).json({ error: 'Error interno del servidor' });
});

// Seed default admin user
const seedAdmin = async () => {
  try {
    const adminExists = await Usuario.findOne({
      where: { email: process.env.ADMIN_EMAIL || 'admin@autoescuela.com' },
    });

    if (!adminExists) {
      const hashedPassword = await bcrypt.hash(process.env.ADMIN_PASSWORD || 'admin123', 10);
      await Usuario.create({
        nombre: process.env.ADMIN_NAME || 'Administrador',
        email: process.env.ADMIN_EMAIL || 'admin@autoescuela.com',
        password: hashedPassword,
      });
      console.log('✅ Usuario administrador creado por defecto');
      console.log(`   Email: ${process.env.ADMIN_EMAIL || 'admin@autoescuela.com'}`);
      if (process.env.NODE_ENV !== 'production') {
        console.log(`   Password: ${process.env.ADMIN_PASSWORD || 'admin123'}`);
      }
    }
  } catch (error) {
    console.error('Error al crear usuario admin:', error);
  }
};

// Start server
const start = async () => {
  try {
    // Wait for database connection with retries
    let retries = 10;
    while (retries > 0) {
      try {
        await sequelize.authenticate();
        console.log('✅ Conexión a la base de datos establecida');
        break;
      } catch (err) {
        retries--;
        console.log(`⏳ Esperando base de datos... (${10 - retries}/10)`);
        await new Promise((resolve) => setTimeout(resolve, 3000));
      }
    }

    if (retries === 0) {
      throw new Error('No se pudo conectar a la base de datos después de 10 intentos');
    }

    // Sync models
    const syncEnabled = process.env.DB_SYNC !== 'false';
    const syncAlter = process.env.DB_SYNC_ALTER === 'true';

    if (syncEnabled) {
      await sequelize.sync({ alter: syncAlter });
      const schema = sequelize.getQueryInterface();
      const table = Alumno.getTableName();
      const columns = await schema.describeTable(table);
      if (!columns.ficha_clases_url) {
        await schema.addColumn(table, 'ficha_clases_url', Alumno.rawAttributes.ficha_clases_url).catch((error) => {
          if (error.original?.code !== 'ER_DUP_FIELDNAME') throw error;
        });
      }
      const appointmentTable = CitaPsicotecnico.getTableName();
      const appointmentColumns = await schema.describeTable(appointmentTable);
      const { alumno_id, nombre_particular } = CitaPsicotecnico.rawAttributes;
      if (!appointmentColumns.nombre_particular) {
        await schema.addColumn(appointmentTable, 'nombre_particular', nombre_particular).catch((error) => {
          if (error.original?.code !== 'ER_DUP_FIELDNAME') throw error;
        });
      }
      if (!appointmentColumns.alumno_id.allowNull) {
        // Change nullability without rebuilding the existing foreign key.
        await schema.changeColumn(appointmentTable, 'alumno_id', { type: alumno_id.type, allowNull: true });
      }
      const practiceTable = ClasePractica.getTableName();
      const practiceColumns = await schema.describeTable(practiceTable);
      for (const field of ['observaciones', 'nombre_particular', 'tipo_clase']) {
        if (practiceColumns[field]) continue;
        await schema.addColumn(practiceTable, field, ClasePractica.rawAttributes[field]).catch((error) => {
          if (error.original?.code !== 'ER_DUP_FIELDNAME') throw error;
        });
      }
      if (!practiceColumns.alumno_id.allowNull) {
        await schema.changeColumn(practiceTable, 'alumno_id', {
          type: ClasePractica.rawAttributes.alumno_id.type, allowNull: true,
        });
      }
      const realizationTable = ClasePracticaRealizacion.getTableName();
      const realizationColumns = await schema.describeTable(realizationTable);
      if (!realizationColumns.no_asistio) {
        await schema.addColumn(realizationTable, 'no_asistio', ClasePracticaRealizacion.rawAttributes.no_asistio).catch((error) => {
          if (error.original?.code !== 'ER_DUP_FIELDNAME') throw error;
        });
      }
      const egresoTable = Egreso.getTableName();
      const egresoColumns = await schema.describeTable(egresoTable);
      for (const field of ['patente', 'litros']) {
        if (egresoColumns[field]) continue;
        await schema.addColumn(egresoTable, field, Egreso.rawAttributes[field]).catch((error) => {
          if (error.original?.code !== 'ER_DUP_FIELDNAME') throw error;
        });
      }
      const combustibleTable = Combustible.getTableName();
      const combustibleColumns = await schema.describeTable(combustibleTable).catch(() => null);
      if (combustibleColumns && !combustibleColumns.egreso_id) {
        await schema.addColumn(combustibleTable, 'egreso_id', Combustible.rawAttributes.egreso_id).catch((error) => {
          if (error.original?.code !== 'ER_DUP_FIELDNAME') throw error;
        });
      }
      if (combustibleColumns && combustibleColumns.kilometros_recorridos && !combustibleColumns.kilometros_recorridos.allowNull) {
        await schema.changeColumn(combustibleTable, 'kilometros_recorridos', {
          type: Combustible.rawAttributes.kilometros_recorridos.type,
          allowNull: true,
          defaultValue: 0,
        });
      }
      const categorias = await CategoriaEgreso.findAll();
      const combustibleCategoria = categorias.find((cat) => isCombustibleCategory(cat.nombre))
        || await CategoriaEgreso.create({ nombre: 'Combustible' });
      if (combustibleColumns) {
        const legacyFuelRows = await Combustible.findAll({
          where: { egreso_id: null },
          order: [['fecha', 'ASC'], ['id', 'ASC']],
        });
        for (const row of legacyFuelRows) {
          await sequelize.transaction(async (transaction) => {
            const createdEgreso = await Egreso.create({
              fecha: row.fecha,
              monto: row.precio_cargado,
              categoria_id: combustibleCategoria.id,
              patente: normalizePatente(row.patente),
              litros: row.litros,
              descripcion: null,
              archivo_url: null,
            }, { transaction });
            await row.update({ egreso_id: createdEgreso.id }, { transaction });
          });
        }
        if (legacyFuelRows.length > 0) {
          console.log(`✅ ${legacyFuelRows.length} registro(s) de combustible migrados a egresos`);
        }
      }
      console.log(`✅ Modelos sincronizados con la base de datos${syncAlter ? ' (alter)' : ''}`);
    } else {
      console.log('ℹ️ Sincronización de modelos deshabilitada por configuración');
    }

    // Seed admin
    await seedAdmin();

    app.listen(PORT, '0.0.0.0', () => {
      console.log(`🚀 Servidor corriendo en puerto ${PORT}`);
    });
  } catch (error) {
    console.error('❌ Error al iniciar el servidor:', error);
    process.exit(1);
  }
};

start();
