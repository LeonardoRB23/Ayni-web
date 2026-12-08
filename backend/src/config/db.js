const oracledb = require('oracledb');
require('dotenv').config();

// Retornar filas como objetos JS con claves en minúsculas para consumo limpio del Frontend React
oracledb.outFormat = oracledb.OUT_FORMAT_OBJECT;
// Retornar CLOBs (como valor_antes/valor_despues en auditoria_cambio y traza en log_error) como Strings directos
oracledb.fetchAsString = [oracledb.CLOB];

let pool = null;

async function initPool() {
  if (pool) return pool;
  pool = await oracledb.createPool({
    user: process.env.ORACLE_USER || 'AYNI_WEB',
    password: process.env.ORACLE_PASSWORD || 'AyniWeb2026',
    connectString: process.env.ORACLE_CONNECT_STRING || 'localhost:1521/FREEPDB1',
    poolMin: Number(process.env.ORACLE_POOL_MIN || 2),
    poolMax: Number(process.env.ORACLE_POOL_MAX || 10),
    poolIncrement: 1
  });
  return pool;
}

function normalizeRowKeys(row) {
  if (!row || typeof row !== 'object') return row;
  const out = {};
  for (const [k, v] of Object.entries(row)) {
    out[k.toLowerCase()] = v;
  }
  return out;
}

async function query(sql, binds = {}, options = {}) {
  const activePool = await initPool();
  const conn = await activePool.getConnection();
  try {
    const result = await conn.execute(sql, binds, {
      outFormat: oracledb.OUT_FORMAT_OBJECT,
      ...options
    });
    return {
      rows: (result.rows || []).map(normalizeRowKeys),
      outBinds: result.outBinds || null,
      rowsAffected: result.rowsAffected || 0
    };
  } finally {
    await conn.close();
  }
}

async function withTransaction(callback) {
  const activePool = await initPool();
  const conn = await activePool.getConnection();
  try {
    const res = await callback(conn, oracledb);
    await conn.commit();
    return res;
  } catch (err) {
    try {
      await conn.rollback();
    } catch (_) {
      // ignore rollback error
    }
    throw err;
  } finally {
    await conn.close();
  }
}

async function closePool() {
  if (pool) {
    await pool.close(5);
    pool = null;
  }
}

module.exports = {
  oracledb,
  initPool,
  query,
  withTransaction,
  closePool,
  normalizeRowKeys
};
