const { query } = require('../config/db');
const { deny, familyFilter } = require('./scope');

async function authorizeOperation(req, res, next) {
  try {
    const { global, orgAdmin, orgId, albergues, acopios } = req.scope;
    const role = req.user.rol;
    const path = req.path;
    let allowed = global;

    if (
      path.startsWith('/logistica/donaciones') ||
      path.startsWith('/logistica/solicitudes-donacion') ||
      path.startsWith('/logistica/despachos') ||
      ['/donantes', '/insumos'].includes(path)
    ) {
      const isDirectShelterDonation =
        path === '/logistica/donaciones' &&
        req.method === 'POST' &&
        req.body?.modalidad_entrega === 'DIRECTA_ALBERGUE' &&
        req.body?.id_albergue_destino;

      if (path.startsWith('/logistica/solicitudes-donacion')) {
        allowed ||= (orgAdmin && acopios.length > 0) || (orgAdmin && req.method === 'GET') || (role === 'GESTOR_ACOPIO' && acopios.length > 0);
        if (!global && req.method !== 'GET') {
          const match = path.match(/^\/logistica\/solicitudes-donacion\/(\d+)\/(aceptar|rechazar)$/);
          if (!match) return deny(res);
          const donRes = await query(
            'SELECT id_acopio FROM donacion WHERE id_donacion = :id',
            { id: Number(match[1]) }
          );
          const targetAcopio = donRes.rows[0]?.id_acopio;
          allowed = allowed && Boolean(targetAcopio) && acopios.includes(Number(targetAcopio));
        }
      } else if (isDirectShelterDonation && (orgAdmin || (role === 'JEFE_ALBERGUE' && albergues.length > 0))) {
        const targetShelter = Number(req.body.id_albergue_destino);
        const albRes = await query(
          'SELECT id_albergue, id_organizacion FROM albergue WHERE id_albergue = :id AND eliminado = 0',
          { id: targetShelter }
        );
        const alb = albRes.rows[0];
        allowed =
          Boolean(alb) &&
          Number(alb.id_organizacion) === orgId &&
          (orgAdmin || albergues.includes(targetShelter));
      } else {
        allowed ||=
          (orgAdmin && acopios.length > 0) ||
          (orgAdmin && req.method === 'GET') ||
          (orgAdmin && path === '/donantes') ||
          (role === 'GESTOR_ACOPIO' && acopios.length > 0);

        if (!global && req.method !== 'GET' && path !== '/donantes') {
          if (acopios.length === 1 && !req.body.id_acopio) req.body.id_acopio = acopios[0];
          allowed = allowed && acopios.includes(Number(req.body.id_acopio));
        }
      }
    } else if (path === '/damnificados/empadronar') {
      if (!global && albergues.length === 1 && !req.body.id_albergue) req.body.id_albergue = albergues[0];
      allowed ||= (orgAdmin || role === 'EMPADRONADOR') && albergues.includes(Number(req.body.id_albergue));
    } else if (path === '/damnificados/fusionar-familias') {
      allowed ||= orgAdmin || (role === 'JEFE_ALBERGUE' && albergues.length > 0);
      const families = await query(
        `SELECT id_familia, estado_familia FROM familia WHERE id_familia IN (:origin,:destination) AND ${familyFilter(req)}`,
        {
          origin: Number(req.body.id_familia_origen),
          destination: Number(req.body.id_familia_destino)
        }
      );
      allowed =
        allowed &&
        families.rows.some(
          (f) => f.id_familia === Number(req.body.id_familia_origen) && f.estado_familia === 'PROVISIONAL'
        ) &&
        families.rows.some(
          (f) => f.id_familia === Number(req.body.id_familia_destino) && f.estado_familia === 'CONSOLIDADA'
        );
    } else if (path.startsWith('/distribucion') || path === '/logistica/confirmar-recepcion') {
      allowed ||= (orgAdmin && albergues.length > 0) || (role === 'JEFE_ALBERGUE' && albergues.length > 0);
      if (!global && albergues.length === 1 && !req.body.id_albergue) req.body.id_albergue = albergues[0];
      let location = Number(req.body.id_albergue);

      if (path === '/distribucion/entregas-familiares') {
        if (!Number.isSafeInteger(Number(req.body.id_empadronamiento)) || Number(req.body.id_empadronamiento) < 1) {
          return deny(res);
        }
        const result = await query(
          "SELECT id_albergue FROM empadronamiento WHERE id_empadronamiento = :id AND estado_empad = 'ACTIVO'",
          { id: Number(req.body.id_empadronamiento) }
        );
        location = result.rows[0]?.id_albergue;
      }

      if (path === '/logistica/confirmar-recepcion') {
        // Regla estricta inter-organización: SOLO un operador de la organización dueña del albergue destino puede confirmar
        if (!Number.isSafeInteger(Number(req.body.id_asignacion)) || Number(req.body.id_asignacion) < 1) {
          return deny(res);
        }
        const result = await query(
          `SELECT a.id_albergue, al.id_organizacion
             FROM asignacion_albergue a
             JOIN albergue al ON al.id_albergue = a.id_albergue
            WHERE a.id_asignacion = :id`,
          { id: Number(req.body.id_asignacion) }
        );
        const guideRow = result.rows[0];
        if (!guideRow) return deny(res, 'La guía de despacho no existe.');
        location = guideRow.id_albergue;
        if (!global && Number(guideRow.id_organizacion) !== orgId) {
          return deny(
            res,
            'Solo un operador perteneciente a la organización dueña del albergue destino puede confirmar la recepción de esta guía.'
          );
        }
      }

      if (path === '/distribucion/anular-entrega') {
        if (!Number.isSafeInteger(Number(req.body.id_entrega)) || Number(req.body.id_entrega) < 1) {
          return deny(res);
        }
        const result = await query(
          'SELECT id_albergue FROM entrega WHERE id_entrega = :id AND fecha_dia = TRUNC(SYSDATE)',
          { id: Number(req.body.id_entrega) }
        );
        location = result.rows[0]?.id_albergue;
      }

      if (!global) allowed = allowed && albergues.includes(location);
    }

    if (!allowed) return deny(res);
    next();
  } catch (error) {
    next(error);
  }
}

async function nextCode(conn, table, column, prefix, lock = true) {
  if (lock) await conn.execute(`LOCK TABLE ${table} IN EXCLUSIVE MODE WAIT 5`);
  const result = await conn.execute(
    `SELECT NVL(MAX(TO_NUMBER(REGEXP_SUBSTR(${column}, '[0-9]+$'))), 0) + 1 AS NEXT_NUMBER FROM ${table}`
  );
  const number = result.rows[0].NEXT_NUMBER;
  return `${prefix}-${new Date().getFullYear()}-${String(number).padStart(6, '0')}`;
}

module.exports = { authorizeOperation, nextCode };
