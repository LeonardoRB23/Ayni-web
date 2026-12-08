require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { initPool, query, closePool } = require('./config/db');
const { errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/auth.routes');
const viewsRoutes = require('./routes/views.routes');
const catalogsRoutes = require('./routes/catalogs.routes');
const transactionsRoutes = require('./routes/transactions.routes');

const app = express();
const PORT = Number(process.env.PORT || 4000);

app.use(cors());
app.use(express.json({ limit: '5mb' }));

// Health check conectado a Oracle AI Database 26ai Free (FREEPDB1)
app.get('/api/health', async (req, res, next) => {
  try {
    const dbCheck = await query(`
      SELECT
        SYS_CONTEXT('USERENV', 'CON_NAME') AS pdb_name,
        SYS_CONTEXT('USERENV', 'CURRENT_SCHEMA') AS schema_name,
        (SELECT COUNT(*) FROM user_objects WHERE status = 'VALID') AS valid_objects,
        (SELECT COUNT(*) FROM user_objects WHERE status <> 'VALID') AS invalid_objects
      FROM dual
    `);
    return res.json({
      ok: true,
      service: 'ayni-web-backend',
      database: dbCheck.rows[0]
    });
  } catch (err) {
    return next(err);
  }
});

// Rutas de los Pasos 1, 2 y 3 (incluye /api/public/mapa, /api/public/solicitar-acceso, /api/public/donaciones, /api/public/trazabilidad)
app.use('/api/public', require('./routes/public.routes'));
app.use('/api/operaciones', require('./routes/field.routes'));
app.use('/api/auth', authRoutes);
app.use('/api/admin', require('./routes/admin.routes'));
app.use('/api/usuarios', require('./routes/admin.routes'));
app.use('/api/views', viewsRoutes);
app.use('/api/catalogs', catalogsRoutes);
app.use('/api/transactions', transactionsRoutes);

// Traductor centralizado de errores PL/SQL (ORA-20001..20010)
app.use(errorHandler);

async function startServer() {
  await initPool();
  const server = app.listen(PORT, () => {
    console.log(`[AYNI-WEB BACKEND] Escuchando en http://localhost:${PORT} -> Oracle 26ai (FREEPDB1)`);
  });

  process.on('SIGINT', async () => {
    server.close();
    await closePool();
    process.exit(0);
  });

  return server;
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('Error iniciando servidor Ayni-web:', err);
    process.exit(1);
  });
}

module.exports = { app, startServer };
