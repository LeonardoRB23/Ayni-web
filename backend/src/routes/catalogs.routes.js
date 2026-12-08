const { shelterFilter, depotFilter, familyFilter, deny } = require('../middleware/scope');
const express = require('express');
const { query, withTransaction } = require('../config/db');

const router = express.Router();
const { requireAuthStrict } = require('../middleware/auth');
const { nextCode } = require('../middleware/operations');
router.use(requireAuthStrict);
router.use((req, res, next) => {
  if (req.path === '/auditoria-forense' && !['SUPER_ADMIN', 'ADMIN'].includes(req.user.rol)) {
    return res.status(403).json({ ok: false, error: { title: 'Acceso restringido', message: 'Su perfil no tiene acceso a auditoría.' } });
  }
  next();
});
router.get('/codigos', async (_req, res, next) => {
  try {
    const codes = await withTransaction(async conn => ({
      codigo_acta: await nextCode(conn, 'donacion', 'codigo_acta', 'ACT', false),
      numero_guia: await nextCode(conn, 'asignacion_albergue', 'numero_guia', 'GUI', false),
      codigo_familia: await nextCode(conn, 'familia', 'codigo_familia', 'FAM', false)
    }));
    res.json({ ok: true, ...codes });
  } catch (error) { next(error); }
});


// GET /api/catalogs/resumen-kpi (KPIs globales para la cabecera del Dashboard COEN/INDECI)
router.get('/resumen-kpi', async (req, res, next) => {
  try {
    const [kpiRes, semRes] = await Promise.all([
      query(`SELECT
        (SELECT COUNT(DISTINCT id_emergencia) FROM albergue WHERE eliminado=0 AND ${shelterFilter(req)}) AS emergencias_activas,
        (SELECT COUNT(*) FROM albergue WHERE estado IN ('ABIERTO','SATURADO') AND eliminado=0 AND ${shelterFilter(req)}) AS albergues_operativos,
        (SELECT NVL(SUM(aforo_actual),0) FROM albergue WHERE eliminado=0 AND ${shelterFilter(req)}) AS total_personas_albergadas,
        (SELECT COUNT(*) FROM familia WHERE estado_familia <> 'FUSIONADA' AND ${familyFilter(req)}) AS familias_activas,
        (SELECT COUNT(*) FROM donacion WHERE ${depotFilter(req)}) AS donaciones_recibidas,
        (SELECT COUNT(*) FROM entrega WHERE estado='VALIDA' AND ${shelterFilter(req)}) AS entregas_familiares_validas,
        (SELECT COUNT(*) FROM movimiento_inventario WHERE ${req.scope.global ? '1=1' : '1=0'}) AS movimientos_kardex,
        (SELECT COUNT(*) FROM vw_alertas_vencimiento_fefo WHERE
           (tipo_ubicacion='ALBERGUE' AND ${shelterFilter(req,'id_ubicacion')}) OR
           (tipo_ubicacion='PUNTO_ACOPIO' AND ${depotFilter(req,'id_ubicacion')})) AS alertas_fefo_activas
        FROM dual`),
      query(`SELECT nivel,COUNT(*) AS cantidad FROM semaforo_insumo WHERE ${shelterFilter(req)} GROUP BY nivel`)
    ]);
    const semaforoResumen = { ROJO: 0, NARANJA: 0, VERDE: 0 };
    for (const r of semRes.rows) {
      semaforoResumen[r.nivel] = r.cantidad;
    }

    return res.json({
      ok: true,
      kpis: kpiRes.rows[0],
      semaforos: semaforoResumen
    });
  } catch (err) {
    return next(err);
  }
});

function normalizeSearch(raw) {
  return String(raw || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toUpperCase()
    .trim();
}

const ACCENT_FROM = 'ÁÉÍÓÚÜÀÈÌÒÙÂÊÎÔÛÑ';
const ACCENT_TO   = 'AEIOUUAEIOUAEIOUN';
const normCol = (col) => `TRANSLATE(UPPER(${col}), '${ACCENT_FROM}', '${ACCENT_TO}')`;

// =============================================================================
// ENDPOINTS DE AUTOCOMPLETE EN CASCADA (UBIGEO INEI Y LOGÍSTICA)
// =============================================================================

// GET /api/catalogs/ubigeo/departamentos
router.get('/ubigeo/departamentos', async (req, res, next) => {
  try {
    const qNorm = normalizeSearch(req.query.q);
    const binds = {};
    let where = '1 = 1';
    let order = 'nombre ASC';
    if (qNorm) {
      where = `${normCol('nombre')} LIKE :qLike`;
      binds.qLike = `%${qNorm}%`;
      binds.qPrefix = `${qNorm}%`;
      order = `CASE WHEN ${normCol('nombre')} LIKE :qPrefix THEN 0 ELSE 1 END, nombre ASC`;
    }
    const result = await query(
      `SELECT cod_departamento, nombre, macro_region
         FROM departamento
        WHERE ${where}
        ORDER BY ${order}`,
      binds
    );
    return res.json({ ok: true, data: result.rows });
  } catch (err) {
    return next(err);
  }
});

// GET /api/catalogs/ubigeo/provincias?cod_departamento=15&q=...
router.get('/ubigeo/provincias', async (req, res, next) => {
  try {
    const codDep = String(req.query.cod_departamento || '').trim();
    if (!/^\d{2}$/.test(codDep)) {
      return res.status(400).json({
        ok: false,
        error: { title: 'Departamento requerido', message: 'Debe indicar un cod_departamento válido de 2 dígitos.' }
      });
    }
    const qNorm = normalizeSearch(req.query.q);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const binds = { cod_departamento: codDep, limit };
    const conds = ['cod_departamento = :cod_departamento'];
    let order = 'nombre ASC';
    if (qNorm) {
      conds.push(`${normCol('nombre')} LIKE :qLike`);
      binds.qLike = `%${qNorm}%`;
      binds.qPrefix = `${qNorm}%`;
      order = `CASE WHEN ${normCol('nombre')} LIKE :qPrefix THEN 0 ELSE 1 END, nombre ASC`;
    }
    const result = await query(
      `SELECT cod_provincia, cod_departamento, nombre
         FROM provincia
        WHERE ${conds.join(' AND ')}
        ORDER BY ${order}
        FETCH FIRST :limit ROWS ONLY`,
      binds
    );
    return res.json({ ok: true, data: result.rows });
  } catch (err) {
    return next(err);
  }
});

// GET /api/catalogs/ubigeo/distritos?cod_provincia=1501&q=...
router.get('/ubigeo/distritos', async (req, res, next) => {
  try {
    const codProv = String(req.query.cod_provincia || '').trim();
    const qNorm = normalizeSearch(req.query.q);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));

    if (codProv && !/^\d{4}$/.test(codProv)) {
      return res.status(400).json({
        ok: false,
        error: { title: 'Provincia inválida', message: 'cod_provincia debe tener 4 dígitos.' }
      });
    }
    if (!codProv && qNorm.length < 2) {
      return res.status(400).json({
        ok: false,
        error: { title: 'Filtro insuficiente', message: 'Seleccione una provincia o escriba al menos 2 caracteres.' }
      });
    }

    const binds = { limit };
    const conds = ['1 = 1'];
    let order = 'd.nombre ASC';

    if (codProv) {
      conds.push('d.cod_provincia = :cod_provincia');
      binds.cod_provincia = codProv;
    }
    if (qNorm) {
      conds.push(`(${normCol('d.nombre')} LIKE :qLike OR d.id_distrito LIKE :qCode)`);
      binds.qLike = `%${qNorm}%`;
      binds.qCode = `${qNorm}%`;
      binds.qPrefix = `${qNorm}%`;
      order = `CASE WHEN ${normCol('d.nombre')} LIKE :qPrefix THEN 0 ELSE 1 END, d.nombre ASC`;
    }

    const result = await query(
      `SELECT d.id_distrito, d.cod_provincia, p.cod_departamento,
              d.nombre, p.nombre AS provincia, dep.nombre AS departamento,
              d.altitud_msnm, d.nivel_riesgo_historico
         FROM distrito d
         INNER JOIN provincia p ON p.cod_provincia = d.cod_provincia
         INNER JOIN departamento dep ON dep.cod_departamento = p.cod_departamento
        WHERE ${conds.join(' AND ')}
        ORDER BY ${order}
        FETCH FIRST :limit ROWS ONLY`,
      binds
    );
    return res.json({ ok: true, data: result.rows });
  } catch (err) {
    return next(err);
  }
});

// GET /api/catalogs/logistica/categorias
router.get('/logistica/categorias', async (_req, res, next) => {
  try {
    const result = await query(
      `SELECT id_categoria, codigo_cat, nombre, descripcion, prioridad_base
         FROM categoria_insumo
        WHERE activo = 1
        ORDER BY prioridad_base DESC, nombre ASC`
    );
    return res.json({ ok: true, data: result.rows });
  } catch (err) {
    return next(err);
  }
});

// GET /api/catalogs/logistica/unidades
router.get('/logistica/unidades', async (_req, res, next) => {
  try {
    const result = await query(
      `SELECT id_unidad, codigo, nombre, tipo_logistico, factor_peso_kg, permite_fraccion
         FROM unidad_medida
        WHERE activo = 1
        ORDER BY nombre ASC`
    );
    return res.json({ ok: true, data: result.rows });
  } catch (err) {
    return next(err);
  }
});

// GET /api/catalogs/logistica/insumos?id_categoria=...&q=...
router.get('/logistica/insumos', async (req, res, next) => {
  try {
    const idCat = req.query.id_categoria ? Number(req.query.id_categoria) : null;
    const qNorm = normalizeSearch(req.query.q);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));

    const binds = { limit };
    const conds = ['ins.activo = 1'];
    let order = 'cat.prioridad_base DESC, ins.nombre ASC';

    if (idCat && Number.isFinite(idCat)) {
      conds.push('ins.id_categoria = :id_categoria');
      binds.id_categoria = idCat;
    }
    if (qNorm) {
      conds.push(`(${normCol('ins.nombre')} LIKE :qLike OR UPPER(ins.sku) LIKE :qLike OR ${normCol('ins.presentacion')} LIKE :qLike)`);
      binds.qLike = `%${qNorm}%`;
      binds.qPrefix = `${qNorm}%`;
      order = `CASE WHEN UPPER(ins.sku) LIKE :qPrefix THEN 0 WHEN ${normCol('ins.nombre')} LIKE :qPrefix THEN 1 ELSE 2 END, ins.nombre ASC`;
    }

    const result = await query(
      `SELECT ins.id_insumo, ins.sku, ins.id_categoria, cat.codigo_cat, cat.nombre AS categoria,
              ins.id_unidad, um.codigo AS unidad_codigo, um.nombre AS unidad_nombre,
              um.codigo AS unidad_medida, um.tipo_logistico, um.factor_peso_kg, um.permite_fraccion,
              ins.nombre, ins.presentacion, ins.es_perecible, ins.apto_olla_comun,
              ins.volumen_m3, ins.umbral_crit_100p, ins.umbral_min_100p, ins.stock_max_def
         FROM insumo ins
         INNER JOIN categoria_insumo cat ON cat.id_categoria = ins.id_categoria
         INNER JOIN unidad_medida um ON um.id_unidad = ins.id_unidad
        WHERE ${conds.join(' AND ')}
        ORDER BY ${order}
        FETCH FIRST :limit ROWS ONLY`,
      binds
    );
    return res.json({ ok: true, data: result.rows });
  } catch (err) {
    return next(err);
  }
});

// GET /api/catalogs/maestros (Ubigeo base, Emergencias, Albergues, Acopios, Insumos, Donantes, Ciclos)
router.get('/maestros', async (req, res, next) => {
  try {
    const [
      departamentos,
      emergencias,
      albergues,
      acopios,
      insumos,
      donantes,
      categorias, unidades, ciclos
    ] = await Promise.all([
      query(`SELECT cod_departamento, nombre, macro_region FROM departamento ORDER BY nombre`),
      query(`SELECT id_emergencia, codigo_sinpad, nombre, tipo_fenomeno, id_distrito, nivel_afectacion, estado, fecha_inicio FROM emergencia WHERE eliminado = 0 ORDER BY id_emergencia`),
      query(`
        SELECT al.id_albergue, al.id_emergencia, em.nombre AS nombre_emergencia,
               al.id_organizacion, o.nombre AS nombre_organizacion,
               al.id_distrito, di.nombre AS nombre_distrito,
               al.nombre, al.direccion, al.latitud, al.longitud, al.capacidad_maxima, al.aforo_actual,
               al.capacidad_almacen_m3, al.volumen_actual_m3, al.capacidad_almacen_kg, al.peso_actual_kg,
               al.tiene_olla_comun, al.estado, al.version
          FROM albergue al
          INNER JOIN emergencia em ON em.id_emergencia = al.id_emergencia
          INNER JOIN organizacion o ON o.id_organizacion = al.id_organizacion
          INNER JOIN distrito di ON di.id_distrito = al.id_distrito
         WHERE al.eliminado = 0
         ORDER BY al.id_albergue
      `),
      query(`
        SELECT pa.id_acopio, pa.id_organizacion, o.nombre AS nombre_organizacion,
               pa.id_distrito, di.nombre AS nombre_distrito,
               pa.nombre, pa.direccion, pa.latitud, pa.longitud, pa.tipo_punto,
               pa.capacidad_m3, pa.volumen_actual_m3, pa.capacidad_max_kg, pa.peso_actual_kg,
               pa.estado, pa.version
          FROM punto_acopio pa
          INNER JOIN organizacion o ON o.id_organizacion = pa.id_organizacion
          INNER JOIN distrito di ON di.id_distrito = pa.id_distrito
         WHERE pa.eliminado = 0
         ORDER BY pa.id_acopio
      `),
      query(`
        SELECT ins.id_insumo, ins.id_unidad, ins.id_categoria, ins.sku, ins.nombre, ins.presentacion, ins.es_perecible, ins.apto_olla_comun,
               ins.volumen_m3, ins.umbral_crit_100p, ins.umbral_min_100p, ins.stock_max_def,
               cat.codigo_cat, cat.nombre AS categoria, um.codigo AS unidad_medida, um.factor_peso_kg
          FROM insumo ins
          INNER JOIN categoria_insumo cat ON cat.id_categoria = ins.id_categoria
          INNER JOIN unidad_medida um ON um.id_unidad = ins.id_unidad
         WHERE ins.activo = 1
         ORDER BY ins.id_insumo
      `),
      query(`SELECT id_donante, tipo_donante, tipo_documento, num_documento, nombre, email FROM donante WHERE eliminado = 0 AND activo = 1 ORDER BY id_donante`),
      query('SELECT id_categoria, codigo_cat, nombre, descripcion, prioridad_base FROM categoria_insumo WHERE activo=1 ORDER BY prioridad_base DESC, nombre'),
      query('SELECT id_unidad, codigo, nombre, tipo_logistico, permite_fraccion, factor_peso_kg FROM unidad_medida WHERE activo=1 ORDER BY nombre'),
      query(`
        SELECT c.id_ciclo, c.id_emergencia, em.nombre AS nombre_emergencia, c.codigo_ciclo,
               c.tipo_ayuda, c.dia_operativo, c.estado
          FROM ciclo_ayuda c
          INNER JOIN emergencia em ON em.id_emergencia = c.id_emergencia
         ORDER BY c.id_ciclo DESC
      `)
    ]);

    return res.json({
      ok: true,
      nacionalidades: (await query("SELECT codigo,nombre FROM nacionalidad ORDER BY NLSSORT(nombre,'NLS_SORT=SPANISH')")).rows,
      departamentos: departamentos.rows,
      distritos: [],
      emergencias: emergencias.rows.filter(e => req.scope.global || req.scope.orgAdmin || req.user.rol === 'GESTOR_ACOPIO' || albergues.rows.some(a => req.scope.albergues.includes(a.id_albergue) && a.id_emergencia === e.id_emergencia)),
      albergues: albergues.rows.filter(a => req.scope.global || req.scope.orgAdmin || req.user.rol === 'GESTOR_ACOPIO' || req.scope.albergues.includes(a.id_albergue)),
      acopios: acopios.rows.filter(a => req.scope.global || (req.scope.orgAdmin && a.id_organizacion === req.scope.orgId) || req.scope.acopios.includes(a.id_acopio)),
      insumos: insumos.rows,
      categorias: categorias.rows, unidades: unidades.rows,
      donantes: req.scope.global || req.scope.orgAdmin || ['GESTOR_ACOPIO', 'JEFE_ALBERGUE'].includes(req.user.rol) ? donantes.rows : [],
      familias: (await query(`SELECT id_familia, codigo_familia, estado_familia FROM familia WHERE estado_familia <> 'FUSIONADA' AND ${familyFilter(req)} ORDER BY id_familia DESC`)).rows,
      ciclos: ciclos.rows.filter(c => req.scope.global || albergues.rows.some(a => req.scope.albergues.includes(a.id_albergue) && a.id_emergencia === c.id_emergencia))
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/catalogs/familias/:id_familia/integrantes
router.get('/familias/:id_familia/integrantes', async (req, res, next) => {
  try {
    const id_familia = Number(req.params.id_familia);
    const permitted = await query(`SELECT id_familia FROM familia WHERE id_familia=:id AND ${familyFilter(req)}`,{id:id_familia});
    if (!permitted.rows.length) return deny(res);
    const [famRes, intRes] = await Promise.all([
      query(`SELECT * FROM familia WHERE id_familia = :id_familia`, { id_familia }),
      query(
        `SELECT id_integrante, id_familia, tipo_documento, NVL(num_documento, 'S/D') AS num_documento,
                nombres, apellidos, fecha_nacimiento,
                TRUNC(MONTHS_BETWEEN(SYSDATE, fecha_nacimiento) / 12) AS edad_anios,
                sexo, parentesco, es_jefe, es_receptor_autorizado, es_gestante,
                tiene_discapacidad, enfermedad_cronica, necesidades_especiales, estado
           FROM integrante
          WHERE id_familia = :id_familia AND estado='ACTIVO'
          ORDER BY es_jefe DESC, id_integrante ASC`,
        { id_familia }
      )
    ]);

    return res.json({
      ok: true,
      familia: famRes.rows[0] || null,
      integrantes: intRes.rows
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/catalogs/guias-despacho (Para confirmar recepción en albergues)
router.get('/guias-despacho', async (req, res, next) => {
  try {
    const { id_albergue, estado } = req.query;
    const binds = {};
    const conds = ['1 = 1'];
    if (id_albergue) {
      conds.push('asg.id_albergue = :id_albergue');
      binds.id_albergue = Number(id_albergue);
    }
    if (estado) {
      conds.push('asg.estado = UPPER(:estado)');
      binds.estado = String(estado);
    }

    if (!req.scope.global) {
      if (req.scope.orgAdmin) {
        conds.push('(pa.id_organizacion = :org_id OR al.id_organizacion = :org_id)');
        binds.org_id = req.scope.orgId;
      } else {
        conds.push('EXISTS (SELECT 1 FROM asignacion_operador ao WHERE ao.id_usuario = :operador AND ao.activo = 1 AND ao.fecha_desde <= SYSDATE AND (ao.fecha_hasta IS NULL OR ao.fecha_hasta >= SYSDATE) AND (ao.id_acopio = asg.id_acopio OR ao.id_albergue = asg.id_albergue))');
        binds.operador = req.user.id_usuario;
      }
    }
    if (req.user.rol === 'JEFE_ALBERGUE') conds.push("asg.estado = 'EN_TRANSITO'");
    const guiasRes = await query(
      `SELECT asg.id_asignacion, asg.numero_guia, asg.id_acopio, pa.nombre AS nombre_acopio,
              pa.id_organizacion AS id_org_acopio, o_aco.nombre AS nombre_org_acopio,
              asg.id_albergue, al.nombre AS nombre_albergue,
              al.id_organizacion AS id_org_albergue, o_alb.nombre AS nombre_org_albergue,
              asg.placa_vehiculo, asg.conductor_nombre, asg.fecha_asignacion, asg.fecha_recepcion,
              asg.estado, asg.observacion
         FROM asignacion_albergue asg
         INNER JOIN punto_acopio pa ON pa.id_acopio = asg.id_acopio
         INNER JOIN organizacion o_aco ON o_aco.id_organizacion = pa.id_organizacion
         INNER JOIN albergue al ON al.id_albergue = asg.id_albergue
         INNER JOIN organizacion o_alb ON o_alb.id_organizacion = al.id_organizacion
        WHERE ${conds.join(' AND ')}
        ORDER BY asg.id_asignacion DESC`,
      binds
    );

    const detallesRes = await query(
      `SELECT da.id_det_asignacion, da.id_asignacion, da.id_det_donacion,
              dd.nro_lote, dd.fecha_vencimiento, da.id_insumo, ins.sku,
              ins.nombre AS nombre_insumo, um.codigo AS unidad_medida,
              da.cantidad_enviada, da.cantidad_recibida, da.cantidad_disponible
         FROM detalle_asignacion da
         INNER JOIN detalle_donacion dd ON dd.id_det_donacion = da.id_det_donacion
         INNER JOIN insumo ins ON ins.id_insumo = da.id_insumo
         INNER JOIN unidad_medida um ON um.id_unidad = ins.id_unidad
        ORDER BY da.id_asignacion DESC, da.id_det_asignacion ASC`
    );

    const detallesPorGuia = {};
    for (const d of detallesRes.rows) {
      if (!detallesPorGuia[d.id_asignacion]) detallesPorGuia[d.id_asignacion] = [];
      detallesPorGuia[d.id_asignacion].push(d);
    }

    const data = guiasRes.rows.map((g) => ({
      ...g,
      detalles: detallesPorGuia[g.id_asignacion] || []
    }));

    return res.json({
      ok: true,
      total: data.length,
      data
    });
  } catch (err) {
    return next(err);
  }
});

// GET /api/catalogs/auditoria-forense (auditoria_cambio JSON + log_error autónomo + solicitud_operacion)
router.get('/auditoria-forense', async (req, res, next) => {
  try {
    const [audRes, logRes, idempRes] = await Promise.all([
      query(`
        SELECT id_aud, tabla, operacion, pk_valor, valor_antes, valor_despues,
               usuario_app, usuario_bd, ip_terminal, fecha_cambio
          FROM auditoria_cambio
         ORDER BY id_aud DESC
         FETCH FIRST 50 ROWS ONLY
      `),
      query(`
        SELECT id_log, modulo, codigo_error, mensaje, traza, id_usuario, fecha_log
          FROM log_error
         ORDER BY id_log DESC
         FETCH FIRST 50 ROWS ONLY
      `),
      query(`
        SELECT id_solicitud, id_usuario, tipo_operacion, clave_idempot,
               hash_payload, id_resultado_ref, estado, fecha_registro
          FROM solicitud_operacion
         ORDER BY id_solicitud DESC
         FETCH FIRST 50 ROWS ONLY
      `)
    ]);

    return res.json({
      ok: true,
      auditoria_json: audRes.rows,
      logs_error: logRes.rows,
      idempotencia: idempRes.rows
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
