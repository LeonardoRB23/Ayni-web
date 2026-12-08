const express = require('express');
const bcrypt = require('bcryptjs');
const { query, withTransaction } = require('../config/db');
const { requireAuthStrict, issueToken } = require('../middleware/auth');
const { normalizeRole, loadScope } = require('../middleware/scope');

const router = express.Router();

// POST /api/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({
        ok: false,
        error: {
          domainCode: 'E_CREDENCIALES_INCOMPLETAS',
          title: 'Credenciales incompletas',
          message: 'Debe ingresar correo electrónico y contraseña.'
        }
      });
    }

    const result = await query(
      `SELECT u.id_usuario,
              u.id_organizacion,
              o.nombre AS nombre_organizacion,
              o.tipo AS tipo_organizacion,
              o.ruc AS ruc_organizacion,
              o.activo AS org_activo,
              o.eliminado AS org_eliminado,
              u.tipo_documento,
              u.num_documento,
              u.nombres,
              u.apellidos,
              u.email,
              u.password_hash,
              u.rol,
              u.requiere_cambio_clave,
              u.activo
         FROM usuario u
         INNER JOIN organizacion o
             ON o.id_organizacion = u.id_organizacion
        WHERE LOWER(TRIM(u.email)) = LOWER(TRIM(:email))
          AND u.eliminado = 0`,
      { email }
    );

    if (result.rows.length === 0) {
      return res.status(401).json({
        ok: false,
        error: {
          domainCode: 'E_CREDENCIALES_INVALIDAS',
          title: 'Acceso Denegado',
          message: 'Usuario o contraseña incorrectos.'
        }
      });
    }

    const user = result.rows[0];
    if (user.org_eliminado === 1) {
      return res.status(403).json({
        ok: false,
        error: {
          domainCode: 'E_ORG_RECHAZADA',
          title: 'Organización no habilitada',
          message: 'La solicitud de su organización no fue aprobada o fue deshabilitada.'
        }
      });
    }

    if (user.org_activo !== 1 || user.activo !== 1) {
      return res.status(403).json({
        ok: false,
        error: {
          domainCode: 'E_USUARIO_PENDIENTE',
          title: 'Solicitud en revisión',
          message: 'Tu organización y cuenta aún están pendientes de aprobación por el equipo de gobernanza de Ayni Web.'
        }
      });
    }

    const validPass = await bcrypt.compare(password, user.password_hash);
    if (!validPass) {
      return res.status(401).json({
        ok: false,
        error: {
          domainCode: 'E_CREDENCIALES_INVALIDAS',
          title: 'Acceso Denegado',
          message: 'Usuario o contraseña incorrectos.'
        }
      });
    }

    const scope = await loadScope(user);
    const payload = {
      id_usuario: user.id_usuario,
      id_organizacion: user.id_organizacion,
      nombre_organizacion: user.nombre_organizacion,
      tipo_organizacion: user.tipo_organizacion,
      ruc_organizacion: user.ruc_organizacion,
      nombres: user.nombres,
      apellidos: user.apellidos,
      nombre_completo: `${user.nombres} ${user.apellidos}`,
      email: user.email,
      rol: normalizeRole(user.rol),
      requiere_cambio_clave: user.requiere_cambio_clave,
      asignaciones: scope.asignaciones
    };

    const token = issueToken(user);

    return res.json({
      ok: true,
      token,
      user: payload
    });
  } catch (err) {
    return next(err);
  }
});

router.post('/cambiar-clave', requireAuthStrict, async (req, res, next) => {
  try {
    const { actual, nueva } = req.body;
    const result = await query('SELECT * FROM usuario WHERE id_usuario = :id', {
      id: req.user.id_usuario
    });
    const user = result.rows[0];
    if (
      !actual ||
      !nueva ||
      nueva.length < 8 ||
      nueva.length > 72 ||
      nueva === actual ||
      nueva === 'Ayni' + user.num_documento ||
      !(await bcrypt.compare(actual, user.password_hash))
    ) {
      return res.status(400).json({
        ok: false,
        error: {
          title: 'Revise la contraseña',
          message:
            'Ingrese su contraseña actual y una nueva de 8 a 72 caracteres, distinta a la inicial.'
        }
      });
    }
    const hash = await bcrypt.hash(nueva, 12);
    await withTransaction(async (conn) => {
      await conn.execute(
        'UPDATE usuario SET password_hash = :hash, requiere_cambio_clave = 0, updated_at = SYSTIMESTAMP WHERE id_usuario = :id',
        { hash, id: user.id_usuario }
      );
    });
    user.password_hash = hash;
    res.json({
      ok: true,
      token: issueToken(user),
      user: { ...req.user, requiere_cambio_clave: 0 }
    });
  } catch (error) {
    next(error);
  }
});

// GET /api/auth/me
router.get('/me', requireAuthStrict, async (req, res) => {
  return res.json({
    ok: true,
    user: req.user
  });
});

// GET /api/auth/demo-users (Lista rápida de operadores activos para acceso demo)
router.get('/demo-users', async (req, res, next) => {
  try {
    const result = await query(
      `SELECT u.id_usuario,
              u.nombres || ' ' || u.apellidos AS nombre_completo,
              u.email,
              u.rol,
              u.requiere_cambio_clave,
              o.nombre AS organizacion
         FROM usuario u
         INNER JOIN organizacion o ON o.id_organizacion = u.id_organizacion
        WHERE u.eliminado = 0
          AND u.activo = 1
          AND o.eliminado = 0
          AND o.activo = 1
        ORDER BY CASE u.rol WHEN 'SUPER_ADMIN' THEN 0 WHEN 'ADMIN' THEN 1 WHEN 'ADMIN_ORG' THEN 2 ELSE 3 END, u.id_usuario`
    );
    return res.json({
      ok: true,
      defaultPasswordHint: 'Ayni2026!',
      users: result.rows
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
