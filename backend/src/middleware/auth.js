const jwt = require('jsonwebtoken');
const crypto = require('node:crypto');
const { query } = require('../config/db');
const { loadScope, normalizeRole } = require('./scope');

function credentialVersion(hash) {
  return crypto.createHash('sha256').update(hash).digest('hex');
}

function issueToken(user) {
  return jwt.sign(
    {
      id_usuario: Number(user.id_usuario),
      id_organizacion: Number(user.id_organizacion),
      rol: normalizeRole(user.rol),
      cv: credentialVersion(user.password_hash)
    },
    process.env.JWT_SECRET || 'ayni_web_oracle26ai_super_secret_2026',
    { expiresIn: process.env.JWT_EXPIRES_IN || '12h' }
  );
}

async function authenticateJWT(req, res, next) {
  const authorization = req.headers.authorization;
  if (!authorization?.startsWith('Bearer ')) {
    return res.status(401).json({
      ok: false,
      error: { title: 'Sesión requerida', message: 'Inicie sesión para continuar.' }
    });
  }

  let decoded;
  try {
    decoded = jwt.verify(
      authorization.slice(7),
      process.env.JWT_SECRET || 'ayni_web_oracle26ai_super_secret_2026'
    );
  } catch (_) {
    return res.status(401).json({
      ok: false,
      error: { title: 'Sesión vencida', message: 'Inicie sesión nuevamente.' }
    });
  }

  try {
    const result = await query(
      `SELECT u.*, o.nombre AS nombre_organizacion, o.tipo AS tipo_organizacion, o.ruc AS ruc_organizacion
         FROM usuario u
         JOIN organizacion o ON o.id_organizacion = u.id_organizacion
        WHERE u.id_usuario = :id
          AND u.activo = 1
          AND u.eliminado = 0
          AND o.activo = 1
          AND o.eliminado = 0`,
      { id: decoded.id_usuario }
    );
    const user = result.rows[0];
    if (!user || decoded.cv !== credentialVersion(user.password_hash)) {
      return res.status(401).json({
        ok: false,
        error: { title: 'Sesión vencida', message: 'Inicie sesión nuevamente.' }
      });
    }

    req.user = {
      ...user,
      rol: normalizeRole(user.rol),
      nombre_completo: `${user.nombres} ${user.apellidos}`
    };
    delete req.user.password_hash;
    req.scope = await loadScope(req.user);
    req.user.asignaciones = req.scope.asignaciones;

    if (
      user.requiere_cambio_clave &&
      !['/api/auth/cambiar-clave', '/api/auth/me'].includes(req.originalUrl.split('?')[0])
    ) {
      return res.status(403).json({
        ok: false,
        error: {
          domainCode: 'E_CAMBIO_CLAVE',
          title: 'Actualice su contraseña',
          message: 'Debe cambiar su contraseña inicial para continuar.'
        }
      });
    }
    next();
  } catch (error) {
    next(error);
  }
}

module.exports = {
  authenticateJWT,
  requireAuthStrict: authenticateJWT,
  issueToken,
  credentialVersion
};
