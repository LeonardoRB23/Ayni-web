const express = require('express');
const bcrypt = require('bcryptjs');
const { query, withTransaction } = require('../config/db');
const { requireAuthStrict } = require('../middleware/auth');
const { allowRoles, orgFilter, deny } = require('../middleware/scope');
const { searchAddress } = require('../services/geocoding');

const router = express.Router();
router.use(requireAuthStrict, allowRoles('SUPER_ADMIN', 'ADMIN_ORG', 'JEFE_ALBERGUE'));

const allRoles = [
  'SUPER_ADMIN',
  'ADMIN_ORG',
  'EMPADRONADOR',
  'GESTOR_ACOPIO',
  'JEFE_ALBERGUE'
];
const orgAdminRoles = [
  'ADMIN_ORG',
  'EMPADRONADOR',
  'GESTOR_ACOPIO',
  'JEFE_ALBERGUE'
];
const shelterChiefRoles = ['EMPADRONADOR'];
const orgTypes = [
  'PLATAFORMA',
  'ESTADO_CENTRAL',
  'GOBIERNO_CENTRAL',
  'MUNICIPALIDAD',
  'ONG',
  'IGLESIA',
  'PRIVADA',
  'EMPRESA_PRIVADA',
  'COMUNIDAD',
  'DEFENSA_CIVIL'
];
const depotTypes = ['CENTRAL', 'LOCAL'];

function invalid(message) {
  const error = new Error(message);
  error.status = 400;
  throw error;
}
function required(value, name, max = 255) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > max) {
    invalid('Revise el campo ' + name);
  }
  return value.trim();
}
function number(value, name, min = 0) {
  const n = Number(value);
  if (value === '' || value == null || !Number.isFinite(n) || n < min) {
    invalid('Revise el campo ' + name);
  }
  return n;
}
function choice(value, options, name) {
  if (!options.includes(value)) invalid('Opción inválida para ' + name);
  return value;
}
function date(value, name) {
  if (!value || Number.isNaN(Date.parse(value))) invalid('Revise la fecha ' + name);
  return new Date(value);
}
function coordinates(body) {
  const lat = number(body.latitud, 'latitud', -90);
  const lng = number(body.longitud, 'longitud', -180);
  if (lat > 90 || lng > 180) invalid('Seleccione una ubicación válida en el mapa.');
  return { latitud: lat, longitud: lng };
}

async function insert(table, values, idColumn) {
  return withTransaction(async (conn, oracle) => {
    const keys = Object.keys(values);
    const result = await conn.execute(
      `INSERT INTO ${table} (${keys.join(',')}) VALUES (${keys.map((k) => ':' + k).join(',')}) RETURNING ${idColumn} INTO :generated`,
      { ...values, generated: { dir: oracle.BIND_OUT, type: oracle.NUMBER } }
    );
    return result.outBinds.generated[0];
  });
}

// =============================================================================
// GEOCODIFICACIÓN
// =============================================================================
router.get('/direccion-coordenadas', async (req, res, next) => {
  try {
    const lat = number(req.query.lat, 'latitud', -90);
    const lon = number(req.query.lon, 'longitud', -180);
    if (lat > 90 || lon > 180) invalid('Coordenadas inválidas.');
    res.json({ ok: true, resultados: await searchAddress('reverse', { lat, lon }) });
  } catch (e) {
    if (e.status === 400) return next(e);
    res.status(503).json({
      ok: false,
      error: {
        title: 'Dirección no disponible',
        message: 'No se pudo obtener la dirección. Puedes escribirla manualmente.'
      }
    });
  }
});

router.get('/buscar-direccion', async (req, res, next) => {
  try {
    res.json({
      ok: true,
      resultados: await searchAddress(required(req.query.q, 'dirección', 200))
    });
  } catch (error) {
    if (error.status === 400) return next(error);
    res.status(503).json({
      ok: false,
      error: {
        title: 'Buscador no disponible',
        message: 'No se pudo consultar la dirección. Intenta nuevamente o marca la ubicación en el mapa.'
      }
    });
  }
});

// =============================================================================
// BANDEJA DE SOLICITUDES PENDIENTES (EXCLUSIVO SUPER_ADMIN)
// =============================================================================
router.get('/solicitudes-pendientes/count', allowRoles('SUPER_ADMIN'), async (_req, res, next) => {
  try {
    const result = await query(
      'SELECT COUNT(*) AS total FROM organizacion WHERE activo = 0 AND eliminado = 0'
    );
    res.json({ ok: true, count: Number(result.rows[0]?.total || 0) });
  } catch (err) {
    next(err);
  }
});

router.get('/solicitudes-pendientes', allowRoles('SUPER_ADMIN'), async (_req, res, next) => {
  try {
    const result = await query(
      `SELECT o.id_organizacion,
              o.ruc,
              o.nombre AS nombre_organizacion,
              o.tipo AS tipo_organizacion,
              o.telefono AS telefono_organizacion,
              o.email AS email_organizacion,
              o.fecha_registro,
              u.id_usuario,
              u.tipo_documento,
              u.num_documento,
              u.nombres,
              u.apellidos,
              u.email AS email_admin,
              u.rol
         FROM organizacion o
         LEFT JOIN usuario u
           ON u.id_organizacion = o.id_organizacion
          AND u.rol = 'ADMIN_ORG'
          AND u.eliminado = 0
        WHERE o.activo = 0
          AND o.eliminado = 0
        ORDER BY o.fecha_registro ASC`
    );

    const data = result.rows.map((row) => ({
      ...row,
      es_sin_ruc: String(row.ruc || '').trim().startsWith('SR')
    }));

    res.json({ ok: true, total: data.length, data });
  } catch (err) {
    next(err);
  }
});

router.post('/solicitudes/:id/aprobar', allowRoles('SUPER_ADMIN'), async (req, res, next) => {
  try {
    const idOrg = number(req.params.id, 'organización', 1);
    const info = await withTransaction(async (conn) => {
      const check = await conn.execute(
        'SELECT id_organizacion, nombre, ruc FROM organizacion WHERE id_organizacion = :id AND activo = 0 AND eliminado = 0 FOR UPDATE WAIT 5',
        { id: idOrg }
      );
      if (!check.rows.length) {
        const err = new Error('La solicitud ya fue atendida o no existe.');
        err.status = 404;
        throw err;
      }

      await conn.execute(
        'UPDATE organizacion SET activo = 1, updated_at = SYSTIMESTAMP WHERE id_organizacion = :id',
        { id: idOrg }
      );
      await conn.execute(
        `UPDATE usuario
            SET activo = 1, updated_at = SYSTIMESTAMP
          WHERE id_organizacion = :id
            AND activo = 0
            AND eliminado = 0`,
        { id: idOrg }
      );
      return check.rows[0];
    });

    res.json({
      ok: true,
      id_organizacion: idOrg,
      nombre: info.NOMBRE,
      ruc: info.RUC,
      message: `Organización "${info.NOMBRE}" aprobada. Su administrador ya puede iniciar sesión.`
    });
  } catch (err) {
    next(err);
  }
});

router.post('/solicitudes/:id/rechazar', allowRoles('SUPER_ADMIN'), async (req, res, next) => {
  try {
    const idOrg = number(req.params.id, 'organización', 1);
    const info = await withTransaction(async (conn) => {
      const check = await conn.execute(
        'SELECT id_organizacion, nombre, ruc FROM organizacion WHERE id_organizacion = :id AND activo = 0 AND eliminado = 0 FOR UPDATE WAIT 5',
        { id: idOrg }
      );
      if (!check.rows.length) {
        const err = new Error('La solicitud ya fue atendida o no existe.');
        err.status = 404;
        throw err;
      }

      await conn.execute(
        `UPDATE usuario
            SET activo = 0, eliminado = 1, updated_at = SYSTIMESTAMP
          WHERE id_organizacion = :id
            AND activo = 0
            AND eliminado = 0`,
        { id: idOrg }
      );
      await conn.execute(
        'UPDATE organizacion SET activo = 0, eliminado = 1, updated_at = SYSTIMESTAMP WHERE id_organizacion = :id',
        { id: idOrg }
      );
      return check.rows[0];
    });

    res.json({
      ok: true,
      id_organizacion: idOrg,
      nombre: info.NOMBRE,
      message: `Solicitud de "${info.NOMBRE}" rechazada correctamente.`
    });
  } catch (err) {
    next(err);
  }
});

// =============================================================================
// CATÁLOGOS DE ADMINISTRACIÓN (AISLADOS POR ORGANIZACIÓN PARA ADMIN_ORG)
// =============================================================================
router.get('/catalogos', async (req, res, next) => {
  try {
    const isShelterChief = req.user.rol === 'JEFE_ALBERGUE';
    const orgClause = orgFilter(req, 'id_organizacion');
    const chiefShelterIds = (req.scope.albergues || []).map(Number).filter(Number.isSafeInteger);
    const shelterClause = isShelterChief
      ? chiefShelterIds.length
        ? `id_albergue IN (${chiefShelterIds.join(',')})`
        : '1 = 0'
      : orgClause;

    const results = await Promise.all([
      query(
        `SELECT id_organizacion, ruc, nombre, tipo, plan_servicio
           FROM organizacion
          WHERE activo = 1 AND eliminado = 0 AND ${orgClause}
          ORDER BY nombre`
      ),
      query('SELECT cod_departamento, nombre, macro_region FROM departamento ORDER BY nombre'),
      query(
        "SELECT id_emergencia, nombre FROM emergencia WHERE eliminado = 0 AND estado <> 'CERRADA' ORDER BY nombre"
      ),
      query(
        `SELECT id_albergue, id_organizacion, nombre
           FROM albergue
          WHERE eliminado = 0 AND estado <> 'CERRADO' AND ${shelterClause}
          ORDER BY nombre`
      ),
      isShelterChief
        ? Promise.resolve({ rows: [] })
        : query(
            `SELECT id_acopio, id_organizacion, nombre, tipo_punto
               FROM punto_acopio
              WHERE eliminado = 0 AND estado <> 'CERRADO' AND ${orgClause}
              ORDER BY nombre`
          ),
      query(
        `SELECT u.id_usuario, u.id_organizacion, o.nombre AS organizacion,
                u.tipo_documento, u.num_documento, u.nombres, u.apellidos, u.email, u.rol, u.activo
           FROM usuario u
           JOIN organizacion o ON o.id_organizacion = u.id_organizacion
          WHERE u.eliminado = 0 AND u.activo = 1 AND ${orgFilter(req, 'u.id_organizacion')}
            ${isShelterChief ? "AND u.rol = 'EMPADRONADOR'" : ''}
          ORDER BY u.id_usuario DESC`
      ),
      req.scope.global
        ? query('SELECT COUNT(*) AS total FROM organizacion WHERE activo = 0 AND eliminado = 0')
        : Promise.resolve({ rows: [{ total: 0 }] })
    ]);

    res.json({
      ok: true,
      es_super_admin: Boolean(req.scope.global),
      es_jefe_albergue: isShelterChief,
      mi_organizacion: {
        id_organizacion: Number(req.user.id_organizacion),
        nombre: req.user.nombre_organizacion || ''
      },
      roles: req.scope.global ? allRoles : isShelterChief ? shelterChiefRoles : orgAdminRoles,
      organizaciones: results[0].rows,
      departamentos: results[1].rows,
      emergencias: results[2].rows,
      albergues: results[3].rows,
      acopios: results[4].rows,
      usuarios: results[5].rows,
      solicitudes_pendientes: Number(results[6].rows[0]?.total || 0)
    });
  } catch (error) {
    next(error);
  }
});

// =============================================================================
// GESTIÓN MULTI-TENANT (ESCRITURA CON AISLAMIENTO POR id_organizacion)
// =============================================================================
router.post('/organizaciones', allowRoles('SUPER_ADMIN'), async (req, res, next) => {
  try {
    const b = req.body;
    const ruc = required(b.ruc, 'RUC', 11);
    if (!/^((10|20)[0-9]{9}|00000000000|SR[0-9]{9})$/.test(ruc)) {
      invalid('El RUC debe tener 11 dígitos y comenzar con 10 o 20.');
    }
    const email = b.email?.trim() || null;
    if (email && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 100)) {
      invalid('Ingrese un correo válido.');
    }
    const id = await insert(
      'organizacion',
      {
        ruc,
        nombre: required(b.nombre, 'nombre', 150),
        tipo: choice(b.tipo, orgTypes, 'tipo'),
        telefono: b.telefono?.trim() ? required(b.telefono, 'teléfono', 20) : null,
        email,
        plan_servicio: b.plan_servicio?.trim() || 'INSTITUCIONAL',
        created_by: req.user.id_usuario
      },
      'id_organizacion'
    );
    res.status(201).json({ ok: true, id, message: 'Organización creada.' });
  } catch (error) {
    next(error);
  }
});

router.post('/usuarios', async (req, res, next) => {
  try {
    const b = req.body;
    const isShelterChief = req.user.rol === 'JEFE_ALBERGUE';
    if (isShelterChief && !(req.scope.albergues || []).length) {
      return deny(res, 'Debes tener un albergue asignado para crear empadronadores.');
    }

    const document = required(b.num_documento, 'documento', 25);
    const type = choice(b.tipo_documento, ['DNI', 'CE', 'PASAPORTE'], 'tipo de documento');
    if (type === 'DNI' && !/^\d{8}$/.test(document)) invalid('El DNI debe tener 8 dígitos.');
    const email = required(b.email, 'correo', 100);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) invalid('Ingrese un correo válido.');

    const allowedRoleList = req.scope.global
      ? allRoles
      : isShelterChief
      ? shelterChiefRoles
      : orgAdminRoles;
    const rol = choice(isShelterChief ? 'EMPADRONADOR' : b.rol, allowedRoleList, 'rol');

    // Aislamiento estricto: nunca confiar en id_organizacion del cliente salvo SUPER_ADMIN
    const targetOrgId = req.scope.global
      ? number(b.id_organizacion, 'organización', 1)
      : Number(req.user.id_organizacion);

    const passwordHash = await bcrypt.hash('Ayni' + document, 12);
    const chiefShelters = isShelterChief
      ? [...new Set((req.scope.albergues || []).map(Number).filter(Number.isSafeInteger))]
      : [];

    const id = await withTransaction(async (conn, oracle) => {
      const ins = await conn.execute(
        `INSERT INTO usuario (
           id_organizacion, tipo_documento, num_documento, nombres, apellidos,
           email, rol, password_hash, requiere_cambio_clave, created_by
         ) VALUES (
           :id_organizacion, :tipo_documento, :num_documento, :nombres, :apellidos,
           :email, :rol, :password_hash, 1, :created_by
         ) RETURNING id_usuario INTO :generated`,
        {
          id_organizacion: targetOrgId,
          tipo_documento: type,
          num_documento: document,
          nombres: required(b.nombres, 'nombres', 100),
          apellidos: required(b.apellidos, 'apellidos', 100),
          email: email.toLowerCase(),
          rol,
          password_hash: passwordHash,
          created_by: req.user.id_usuario,
          generated: { dir: oracle.BIND_OUT, type: oracle.NUMBER }
        }
      );
      const newUserId = ins.outBinds.generated[0];

      // Si lo crea un Jefe de Albergue, lo asigna automáticamente a su(s) albergue(s) con turno activo inmediato
      for (const shelterId of chiefShelters) {
        await conn.execute(
          `INSERT INTO asignacion_operador (id_usuario, id_albergue, id_acopio, fecha_desde, fecha_hasta, created_by)
           VALUES (:usuario, :albergue, NULL, SYSDATE, NULL, :creador)`,
          { usuario: newUserId, albergue: shelterId, creador: req.user.id_usuario }
        );
      }

      return newUserId;
    });

    res.status(201).json({
      ok: true,
      id,
      auto_asignado: chiefShelters.length > 0,
      message: chiefShelters.length
        ? 'Empadronador creado y asignado automáticamente a tu albergue. La contraseña inicial es Ayni seguida de su documento.'
        : 'Usuario creado. La contraseña inicial es Ayni seguida de su documento. Debe cambiarla al ingresar.'
    });
  } catch (error) {
    next(error);
  }
});

router.post('/emergencias', allowRoles('SUPER_ADMIN', 'ADMIN_ORG'), async (req, res, next) => {
  try {
    const b = req.body;
    const id = await insert(
      'emergencia',
      {
        codigo_sinpad: b.codigo_sinpad?.trim() || null,
        nombre: required(b.nombre, 'nombre', 150),
        tipo_fenomeno: choice(
          b.tipo_fenomeno,
          ['SISMO', 'HUAYCO', 'INUNDACION', 'DESLIZAMIENTO', 'HELADA_FRIAJE', 'INCENDIO', 'TSUNAMI', 'OTRO'],
          'fenómeno'
        ),
        id_distrito: required(b.id_distrito, 'distrito', 6),
        fecha_inicio: date(b.fecha_inicio, 'inicio'),
        nivel_afectacion: choice(
          b.nivel_afectacion,
          ['LEVE', 'MODERADO', 'SEVERO', 'CRITICO', 'MEGA_DESASTRE'],
          'afectación'
        ),
        ...coordinates(b),
        id_usuario_crea: req.user.id_usuario,
        created_by: req.user.id_usuario
      },
      'id_emergencia'
    );
    res.status(201).json({ ok: true, id, message: 'Emergencia registrada.' });
  } catch (error) {
    next(error);
  }
});

router.post('/albergues', allowRoles('SUPER_ADMIN', 'ADMIN_ORG'), async (req, res, next) => {
  try {
    const b = req.body;
    if (!Number.isSafeInteger(Number(b.capacidad_maxima))) {
      invalid('El aforo debe ser un número entero de personas.');
    }
    const targetOrgId = req.scope.global
      ? number(b.id_organizacion, 'organización', 1)
      : Number(req.user.id_organizacion);

    const id = await insert(
      'albergue',
      {
        id_emergencia: number(b.id_emergencia, 'emergencia', 1),
        id_organizacion: targetOrgId,
        id_distrito: required(b.id_distrito, 'distrito', 6),
        nombre: required(b.nombre, 'nombre', 150),
        direccion: required(b.direccion, 'dirección'),
        ...coordinates(b),
        capacidad_maxima: number(b.capacidad_maxima, 'aforo', 1),
        capacidad_almacen_m3: number(b.capacidad_almacen_m3, 'volumen', 0.01),
        capacidad_almacen_kg: number(b.capacidad_almacen_kg, 'peso', 0.01),
        tiene_olla_comun: b.tiene_olla_comun ? 1 : 0,
        created_by: req.user.id_usuario
      },
      'id_albergue'
    );
    res.status(201).json({ ok: true, id, message: 'Albergue abierto.' });
  } catch (error) {
    next(error);
  }
});

router.post('/acopios', allowRoles('SUPER_ADMIN', 'ADMIN_ORG'), async (req, res, next) => {
  try {
    const b = req.body;
    const targetOrgId = req.scope.global
      ? number(b.id_organizacion, 'organización', 1)
      : Number(req.user.id_organizacion);

    const id = await insert(
      'punto_acopio',
      {
        id_organizacion: targetOrgId,
        id_distrito: required(b.id_distrito, 'distrito', 6),
        nombre: required(b.nombre, 'nombre', 150),
        direccion: required(b.direccion, 'dirección'),
        ...coordinates(b),
        tipo_punto: choice(b.tipo_punto, depotTypes, 'tipo de centro'),
        capacidad_m3: number(b.capacidad_m3, 'volumen', 0.01),
        capacidad_max_kg: number(b.capacidad_max_kg, 'peso', 0.01),
        created_by: req.user.id_usuario
      },
      'id_acopio'
    );
    res.status(201).json({ ok: true, id, message: 'Centro de acopio abierto.' });
  } catch (error) {
    next(error);
  }
});

router.get('/buscar-operativos', async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim();
    if (q.length < 3) return res.json({ ok: true, usuarios: [] });
    const isShelterChief = req.user.rol === 'JEFE_ALBERGUE';
    const result = await query(
      `SELECT u.id_usuario, u.id_organizacion, u.num_documento, u.nombres, u.apellidos, u.rol, o.nombre AS organizacion
         FROM usuario u
         JOIN organizacion o ON o.id_organizacion = u.id_organizacion
        WHERE u.activo = 1
          AND u.eliminado = 0
          AND o.activo = 1
          AND o.eliminado = 0
          AND ${isShelterChief ? "u.rol = 'EMPADRONADOR'" : "u.rol IN ('EMPADRONADOR','GESTOR_ACOPIO','JEFE_ALBERGUE')"}
          AND ${orgFilter(req, 'u.id_organizacion')}
          AND (INSTR(UPPER(u.num_documento), UPPER(:q)) > 0 OR INSTR(UPPER(u.nombres || ' ' || u.apellidos), UPPER(:q)) > 0)
        ORDER BY u.nombres, u.apellidos
        FETCH FIRST 5 ROWS ONLY`,
      { q }
    );
    res.json({ ok: true, usuarios: result.rows });
  } catch (error) {
    next(error);
  }
});

router.post('/asignaciones', async (req, res, next) => {
  try {
    const b = req.body;
    const shelter = b.id_albergue ? number(b.id_albergue, 'albergue', 1) : null;
    const depot = b.id_acopio ? number(b.id_acopio, 'acopio', 1) : null;
    if (Boolean(shelter) === Boolean(depot)) invalid('Seleccione una única sede.');
    const from = date(b.fecha_desde, 'inicio');
    const until = b.fecha_hasta ? date(b.fecha_hasta, 'fin') : null;
    if (until && until < from) invalid('La fecha final debe ser posterior al inicio.');

    const outcome = await withTransaction(async (conn, oracle) => {
      const targetUserId = number(b.id_usuario, 'operador', 1);
      const userRes = await conn.execute(
        'SELECT rol, id_organizacion FROM usuario WHERE id_usuario = :id AND activo = 1 AND eliminado = 0 FOR UPDATE',
        { id: targetUserId }
      );
      const role = userRes.rows[0]?.ROL;
      const userOrg = Number(userRes.rows[0]?.ID_ORGANIZACION);
      if (
        !role ||
        ['SUPER_ADMIN', 'ADMIN_ORG'].includes(role) ||
        (role === 'GESTOR_ACOPIO' && !depot) ||
        (['JEFE_ALBERGUE', 'EMPADRONADOR'].includes(role) && !shelter)
      ) {
        invalid('El rol del operador no corresponde a la sede.');
      }

      // Verificar aislamiento multi-tenant entre operador y sede
      if (!req.scope.global && userOrg !== Number(req.user.id_organizacion)) {
        const err = new Error('No puedes asignar operadores de otra organización.');
        err.status = 403;
        throw err;
      }

      if (req.user.rol === 'JEFE_ALBERGUE') {
        if (role !== 'EMPADRONADOR' || !shelter || !(req.scope.albergues || []).includes(shelter)) {
          const err = new Error('Como jefe de albergue solo puedes asignar empadronadores a tu albergue.');
          err.status = 403;
          throw err;
        }
      }

      if (shelter) {
        const alb = await conn.execute(
          'SELECT id_organizacion FROM albergue WHERE id_albergue = :id AND eliminado = 0',
          { id: shelter }
        );
        if (!alb.rows.length) invalid('El albergue seleccionado no existe.');
        if (!req.scope.global && Number(alb.rows[0].ID_ORGANIZACION) !== Number(req.user.id_organizacion)) {
          const err = new Error('No puedes asignar operadores a un albergue de otra organización.');
          err.status = 403;
          throw err;
        }
      }

      if (depot) {
        const aco = await conn.execute(
          'SELECT id_organizacion FROM punto_acopio WHERE id_acopio = :id AND eliminado = 0',
          { id: depot }
        );
        if (!aco.rows.length) invalid('El centro de acopio seleccionado no existe.');
        if (!req.scope.global && Number(aco.rows[0].ID_ORGANIZACION) !== Number(req.user.id_organizacion)) {
          const err = new Error('No puedes asignar operadores a un centro de acopio de otra organización.');
          err.status = 403;
          throw err;
        }
      }

      // Verificar si ya existe una asignación activa para el mismo operador y la misma sede (evita UQ_ASIGOP_ACTIVA)
      const sameSite = await conn.execute(
        `SELECT id_asig_operador
           FROM asignacion_operador
          WHERE id_usuario = :id
            AND activo = 1
            AND ((:albergue IS NOT NULL AND id_albergue = :albergue)
              OR (:acopio IS NOT NULL AND id_acopio = :acopio))
          FETCH FIRST 1 ROWS ONLY`,
        { id: targetUserId, albergue: shelter, acopio: depot }
      );
      const existingId = sameSite.rows[0]?.ID_ASIG_OPERADOR || null;

      const overlap = await conn.execute(
        `SELECT COUNT(*) AS total
           FROM asignacion_operador
          WHERE id_usuario = :id
            AND activo = 1
            AND (:excludeId IS NULL OR id_asig_operador <> :excludeId)
            AND fecha_desde <= NVL(:hasta, DATE '9999-12-31')
            AND NVL(fecha_hasta, DATE '9999-12-31') >= :desde`,
        { id: targetUserId, excludeId: existingId, hasta: until, desde: from }
      );
      if (overlap.rows[0].TOTAL) {
        invalid('El operador ya tiene un turno activo en otra sede que coincide con estas fechas.');
      }

      if (existingId) {
        await conn.execute(
          `UPDATE asignacion_operador
              SET fecha_desde = :desde,
                  fecha_hasta = :hasta,
                  updated_at  = SYSTIMESTAMP
            WHERE id_asig_operador = :id`,
          { desde: from, hasta: until, id: existingId }
        );
        return { id: existingId, updated: true };
      }

      const result = await conn.execute(
        `INSERT INTO asignacion_operador (id_usuario, id_albergue, id_acopio, fecha_desde, fecha_hasta, created_by)
         VALUES (:usuario, :albergue, :acopio, :desde, :hasta, :creador)
         RETURNING id_asig_operador INTO :id`,
        {
          usuario: targetUserId,
          albergue: shelter,
          acopio: depot,
          desde: from,
          hasta: until,
          creador: req.user.id_usuario,
          id: { dir: oracle.BIND_OUT, type: oracle.NUMBER }
        }
      );
      return { id: result.outBinds.id[0], updated: false };
    });
    res.status(outcome.updated ? 200 : 201).json({
      ok: true,
      id: outcome.id,
      updated: outcome.updated,
      message: outcome.updated
        ? 'Turno actualizado correctamente para esta sede.'
        : 'Turno asignado.'
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
