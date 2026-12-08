const { shelterFilter, depotFilter, familyFilter } = require('../middleware/scope');
const express = require('express');
const { query } = require('../config/db');

const router = express.Router();
const { requireAuthStrict } = require('../middleware/auth');
router.use(requireAuthStrict);
router.use((req, res, next) => {
  if (
    (req.path === '/padron-reunificacion' &&
      !['SUPER_ADMIN', 'ADMIN', 'ADMIN_ORG', 'COORDINADOR'].includes(req.user.rol)) ||
    (req.path === '/kardex-auditable' && !['SUPER_ADMIN', 'ADMIN'].includes(req.user.rol))
  ) {
    return res.status(403).json({
      ok: false,
      error: { title: 'Acceso restringido', message: 'Su perfil no tiene acceso a esta información.' }
    });
  }
  next();
});

/**
 * VISTA 1: GET /api/views/tablero-semaforo
 * Fuente: vw_tablero_semaforo_albergue
 * Filtros opcionales: ?id_albergue=1&id_emergencia=1&nivel_semaforo=ROJO
 */
router.get('/tablero-semaforo', async (req, res, next) => {
  try {
    const { id_albergue, id_emergencia, nivel_semaforo } = req.query;
    const binds = {};
    const conditions = ['1 = 1'];

    conditions.push(shelterFilter(req, 'id_albergue', true));
    if (id_albergue) {
      conditions.push('id_albergue = :id_albergue');
      binds.id_albergue = Number(id_albergue);
    }
    if (id_emergencia) {
      conditions.push('id_emergencia = :id_emergencia');
      binds.id_emergencia = Number(id_emergencia);
    }
    if (nivel_semaforo) {
      conditions.push('nivel_semaforo = UPPER(:nivel_semaforo)');
      binds.nivel_semaforo = String(nivel_semaforo);
    }

    const result = await query(
      `SELECT v.*, al.id_organizacion, o.nombre AS nombre_organizacion
         FROM vw_tablero_semaforo_albergue v
         INNER JOIN albergue al ON al.id_albergue = v.id_albergue
         INNER JOIN organizacion o ON o.id_organizacion = al.id_organizacion
        WHERE ${conditions.map(c => c.replace(/\bid_albergue\b/g, 'v.id_albergue').replace(/\bid_emergencia\b/g, 'v.id_emergencia')).join(' AND ')}
        ORDER BY v.orden_criticidad ASC, v.prioridad_base DESC, v.id_albergue ASC`,
      binds
    );

    return res.json({
      ok: true,
      total: result.rows.length,
      data: result.rows
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * VISTA 2: GET /api/views/cola-prioridad
 * Fuente: vw_cola_prioridad_atencion
 * Filtros opcionales: ?id_albergue=1&estado_ayuda=PENDIENTE
 */
router.get('/cola-prioridad', async (req, res, next) => {
  try {
    const { id_albergue, id_emergencia, estado_ayuda } = req.query;
    const binds = {};
    const conditions = ['1 = 1'];

    conditions.push(shelterFilter(req));
    if (id_albergue) {
      conditions.push('id_albergue = :id_albergue');
      binds.id_albergue = Number(id_albergue);
    }
    if (id_emergencia) {
      conditions.push('id_emergencia = :id_emergencia');
      binds.id_emergencia = Number(id_emergencia);
    }
    if (estado_ayuda) {
      conditions.push('estado_ayuda = UPPER(:estado_ayuda)');
      binds.estado_ayuda = String(estado_ayuda);
    }

    const result = await query(
      `SELECT *
         FROM vw_cola_prioridad_atencion
        WHERE ${conditions.join(' AND ')}
        ORDER BY id_albergue ASC, posicion_cola_albergue ASC`,
      binds
    );

    return res.json({
      ok: true,
      total: result.rows.length,
      data: result.rows
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * VISTA 3: GET /api/views/trazabilidad-donaciones
 * Fuente: vw_trazabilidad_donacion_fefo
 * Filtros opcionales: ?codigo_acta=ACT-2026-0001&id_donante=1&nro_lote=...
 */
router.get('/trazabilidad-donaciones', async (req, res, next) => {
  try {
    const { codigo_acta, id_donante, nro_lote, id_albergue } = req.query;
    const binds = {};
    const conditions = ['1 = 1'];

    conditions.push(
      req.user.rol === 'GESTOR_ACOPIO'
        ? depotFilter(req)
        : req.scope.orgAdmin
        ? `(${depotFilter(req)} OR ${shelterFilter(req)})`
        : shelterFilter(req)
    );
    if (codigo_acta) {
      conditions.push('UPPER(codigo_acta) LIKE UPPER(:codigo_acta)');
      binds.codigo_acta = `%${codigo_acta}%`;
    }
    if (id_donante) {
      conditions.push('id_donante = :id_donante');
      binds.id_donante = Number(id_donante);
    }
    if (nro_lote) {
      conditions.push('UPPER(nro_lote) LIKE UPPER(:nro_lote)');
      binds.nro_lote = `%${nro_lote}%`;
    }
    if (id_albergue) {
      conditions.push('id_albergue = :id_albergue');
      binds.id_albergue = Number(id_albergue);
    }

    const result = await query(
      `SELECT *
         FROM vw_trazabilidad_donacion_fefo
        WHERE ${conditions.join(' AND ')}
        ORDER BY id_donacion DESC, id_det_donacion ASC, id_dist_lote ASC`,
      binds
    );

    return res.json({
      ok: true,
      total: result.rows.length,
      data: result.rows
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * VISTA 4: GET /api/views/kardex-auditable
 * Fuente: vw_kardex_auditable
 * Filtros opcionales: ?tipo_ubicacion=ALBERGUE&id_ubicacion=1&tipo_mov=SALIDA_ENTREGA
 */
router.get('/kardex-auditable', async (req, res, next) => {
  try {
    const { tipo_ubicacion, id_ubicacion, tipo_mov, id_insumo } = req.query;
    const binds = {};
    const conditions = ['1 = 1'];

    if (tipo_ubicacion) {
      conditions.push('tipo_ubicacion = UPPER(:tipo_ubicacion)');
      binds.tipo_ubicacion = String(tipo_ubicacion);
    }
    if (id_ubicacion) {
      conditions.push('id_ubicacion = :id_ubicacion');
      binds.id_ubicacion = Number(id_ubicacion);
    }
    if (tipo_mov) {
      conditions.push('tipo_mov = UPPER(:tipo_mov)');
      binds.tipo_mov = String(tipo_mov);
    }
    if (id_insumo) {
      conditions.push('id_insumo = :id_insumo');
      binds.id_insumo = Number(id_insumo);
    }

    const result = await query(
      `SELECT *
         FROM vw_kardex_auditable
        WHERE ${conditions.join(' AND ')}
        ORDER BY id_movimiento DESC`,
      binds
    );

    return res.json({
      ok: true,
      total: result.rows.length,
      data: result.rows
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * VISTA 5: GET /api/views/alertas-vencimiento
 * Fuente: vw_alertas_vencimiento_fefo
 * Filtros opcionales: ?tipo_ubicacion=PUNTO_ACOPIO&id_ubicacion=1&nivel_alerta_fefo=CRITICO_7_DIAS
 */
router.get('/alertas-vencimiento', async (req, res, next) => {
  try {
    const { tipo_ubicacion, id_ubicacion, nivel_alerta_fefo } = req.query;
    const binds = {};
    const conditions = [`((tipo_ubicacion='ALBERGUE' AND ${shelterFilter(req,'id_ubicacion')}) OR (tipo_ubicacion='PUNTO_ACOPIO' AND ${depotFilter(req,'id_ubicacion')}))`];

    if (tipo_ubicacion) {
      conditions.push('tipo_ubicacion = UPPER(:tipo_ubicacion)');
      binds.tipo_ubicacion = String(tipo_ubicacion);
    }
    if (id_ubicacion) {
      conditions.push('id_ubicacion = :id_ubicacion');
      binds.id_ubicacion = Number(id_ubicacion);
    }
    if (nivel_alerta_fefo) {
      conditions.push('nivel_alerta_fefo = UPPER(:nivel_alerta_fefo)');
      binds.nivel_alerta_fefo = String(nivel_alerta_fefo);
    }

    const result = await query(
      `SELECT *
         FROM vw_alertas_vencimiento_fefo
        WHERE ${conditions.join(' AND ')}
        ORDER BY dias_para_vencer ASC, saldo_comprometido DESC`,
      binds
    );

    return res.json({
      ok: true,
      total: result.rows.length,
      data: result.rows
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * VISTA 6: GET /api/views/padron-reunificacion
 * Fuente: vw_padron_reunificacion_familiar
 */
router.get('/padron-reunificacion', async (req, res, next) => {
  try {
    const result = await query(
      `SELECT *
         FROM vw_padron_reunificacion_familiar
        WHERE ${familyFilter(req, 'id_familia_destino')}
        ORDER BY id_fusion DESC, id_historial_traslado ASC`
    );

    return res.json({
      ok: true,
      total: result.rows.length,
      data: result.rows
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
