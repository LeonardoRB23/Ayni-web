-- =============================================================================
-- PROYECTO AYNI - FASE 1: CAPA DE LECTURA, DASHBOARDS Y REPORTES (02_views_joins.sql)
-- Motor: Oracle AI Database 26ai Free (FREEPDB1) / Compatible con Oracle 19c+
-- Componentes cubiertos:
--   1. Joins: INNER JOIN, LEFT OUTER JOIN y operadores de conjunto (UNION ALL).
--   2. Vistas: 6 vistas operativas desacopladas para el backend web de Ayni-web.
-- =============================================================================
SET DEFINE OFF;
SET ECHO ON;

-- -----------------------------------------------------------------------------
-- VISTA 1: vw_tablero_semaforo_albergue
-- Caso de Uso: Dashboard Logístico COEN/INDECI. Mapa en vivo de albergues en
--              ROJO/NARANJA/VERDE, % de aforo y capacidad física libre (kg/m3).
-- Joins: INNER JOIN (albergue, emergencia, distrito, stock_albergue, insumo,
--        categoria_insumo, unidad_medida, semaforo_insumo) + LEFT OUTER JOIN (usuario)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW vw_tablero_semaforo_albergue AS
SELECT
    al.id_albergue,
    al.nombre                                                       AS nombre_albergue,
    al.estado                                                       AS estado_albergue,
    al.latitud,
    al.longitud,
    em.id_emergencia,
    em.codigo_sinpad,
    em.nombre                                                       AS nombre_emergencia,
    em.tipo_fenomeno,
    em.nivel_afectacion,
    di.id_distrito,
    di.nombre                                                       AS nombre_distrito,
    al.aforo_actual,
    al.capacidad_maxima,
    ROUND((al.aforo_actual / al.capacidad_maxima) * 100, 2)         AS pct_ocupacion_aforo,
    (al.capacidad_almacen_kg - al.peso_actual_kg)                   AS capacidad_libre_kg,
    (al.capacidad_almacen_m3 - al.volumen_actual_m3)                AS capacidad_libre_m3,
    us.id_usuario                                                   AS id_encargado,
    CASE
        WHEN us.id_usuario IS NOT NULL THEN us.nombres || ' ' || us.apellidos
        ELSE 'SIN ENCARGADO ASIGNADO'
    END                                                             AS nombre_encargado,
    ca.id_categoria,
    ca.codigo_cat,
    ca.nombre                                                       AS categoria_insumo,
    ca.prioridad_base,
    ins.id_insumo,
    ins.sku,
    ins.nombre                                                      AS nombre_insumo,
    ins.presentacion,
    um.codigo                                                       AS unidad_medida,
    sa.stock_actual,
    sa.stock_critico,
    sa.stock_minimo,
    sa.stock_maximo,
    sem.id_semaforo,
    sem.nivel                                                       AS nivel_semaforo,
    sem.origen                                                      AS origen_semaforo,
    CASE sem.nivel
        WHEN 'ROJO'    THEN 1
        WHEN 'NARANJA' THEN 2
        WHEN 'VERDE'   THEN 3
    END                                                             AS orden_criticidad,
    sem.fecha_actualiza                                             AS fecha_actualiza_semaforo
FROM albergue al
INNER JOIN emergencia em
    ON em.id_emergencia = al.id_emergencia
INNER JOIN distrito di
    ON di.id_distrito = al.id_distrito
INNER JOIN stock_albergue sa
    ON sa.id_albergue = al.id_albergue
INNER JOIN insumo ins
    ON ins.id_insumo = sa.id_insumo
INNER JOIN categoria_insumo ca
    ON ca.id_categoria = ins.id_categoria
INNER JOIN unidad_medida um
    ON um.id_unidad = ins.id_unidad
INNER JOIN semaforo_insumo sem
    ON sem.id_albergue = sa.id_albergue
   AND sem.id_insumo   = sa.id_insumo
LEFT OUTER JOIN usuario us
    ON us.id_usuario = al.id_encargado
WHERE al.eliminado = 0
  AND em.eliminado = 0;

-- -----------------------------------------------------------------------------
-- VISTA 2: vw_cola_prioridad_atencion
-- Caso de Uso: Módulo del Promotor. Cola priorizada por puntaje_vulnerabilidad DESC
--              y estado_ayuda para atención ordenada en el albergue.
-- Joins: INNER JOIN (empadronamiento, familia, albergue) + LEFT OUTER JOIN
--        (integrante jefe activo y subconsulta de entregas válidas del día)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW vw_cola_prioridad_atencion AS
SELECT
    emp.id_empadronamiento,
    emp.id_albergue,
    al.nombre                                                       AS nombre_albergue,
    emp.id_emergencia,
    fam.id_familia,
    fam.codigo_familia,
    fam.estado_familia,
    fam.condicion_vivienda,
    fam.puntaje_vulnerabilidad,
    emp.tipo_registro,
    emp.numero_carpa,
    emp.estado_empad,
    emp.estado_ayuda,
    CASE emp.estado_ayuda
        WHEN 'PENDIENTE'   THEN 1
        WHEN 'EN_ATENCION' THEN 2
        WHEN 'ATENDIDO'    THEN 3
    END                                                             AS orden_estado_ayuda,
    jef.id_integrante                                               AS id_jefe_familia,
    jef.tipo_documento                                              AS doc_tipo_jefe,
    NVL(jef.num_documento, 'S/D')                                   AS doc_num_jefe,
    NVL(jef.nombres || ' ' || jef.apellidos, 'SIN JEFE REGISTRADO') AS nombre_jefe_familia,
    NVL(ent_hoy.entregas_validas_hoy, 0)                            AS entregas_validas_hoy,
    ent_hoy.ultima_entrega_hoy,
    DENSE_RANK() OVER (
        PARTITION BY emp.id_albergue
        ORDER BY
            CASE emp.estado_ayuda
                WHEN 'PENDIENTE'   THEN 1
                WHEN 'EN_ATENCION' THEN 2
                WHEN 'ATENDIDO'    THEN 3
            END ASC,
            fam.puntaje_vulnerabilidad DESC,
            emp.fecha_registro ASC
    )                                                               AS posicion_cola_albergue,
    emp.fecha_registro                                              AS fecha_empadronamiento
FROM empadronamiento emp
INNER JOIN familia fam
    ON fam.id_familia = emp.id_familia
INNER JOIN albergue al
    ON al.id_albergue   = emp.id_albergue
   AND al.id_emergencia = emp.id_emergencia
LEFT OUTER JOIN integrante jef
    ON jef.id_familia = fam.id_familia
   AND jef.es_jefe    = 1
   AND jef.estado     = 'ACTIVO'
LEFT OUTER JOIN (
    SELECT
        en.id_empadronamiento,
        en.id_familia,
        COUNT(*)               AS entregas_validas_hoy,
        MAX(en.fecha_entrega)  AS ultima_entrega_hoy
    FROM entrega en
    WHERE en.estado = 'VALIDA'
      AND TRUNC(CAST(en.fecha_entrega AS DATE)) = TRUNC(SYSDATE)
    GROUP BY
        en.id_empadronamiento,
        en.id_familia
) ent_hoy
    ON ent_hoy.id_empadronamiento = emp.id_empadronamiento
   AND ent_hoy.id_familia         = emp.id_familia
WHERE emp.estado_empad = 'ACTIVO'
  AND al.eliminado     = 0;

-- -----------------------------------------------------------------------------
-- VISTA 3: vw_trazabilidad_donacion_fefo
-- Caso de Uso: Portal de Transparencia. Trazabilidad extremo a extremo desde el
--              acta del donante hasta la familia o turno de olla común que consumió el lote.
-- Joins: INNER JOIN (donante, donacion, detalle_donacion, punto_acopio, insumo, unidad_medida)
--        + LEFT OUTER JOIN (detalle_asignacion, asignacion_albergue, albergue,
--          distribucion_lote, detalle_entrega, entrega, familia, detalle_consumo, consumo_interno)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW vw_trazabilidad_donacion_fefo AS
SELECT
    dnt.id_donante,
    dnt.tipo_donante,
    dnt.tipo_documento                                              AS doc_tipo_donante,
    dnt.num_documento                                               AS doc_num_donante,
    dnt.nombre                                                      AS nombre_donante,
    dnc.id_donacion,
    dnc.codigo_acta,
    dnc.modalidad_entrega,
    dnc.estado                                                      AS estado_donacion,
    dnc.fecha_recepcion                                             AS fecha_recepcion_acopio,
    aco.id_acopio,
    aco.nombre                                                      AS nombre_punto_acopio,
    ins.id_insumo,
    ins.sku,
    ins.nombre                                                      AS nombre_insumo,
    um.codigo                                                       AS unidad_medida,
    dd.id_det_donacion,
    dd.nro_lote,
    dd.fecha_vencimiento,
    dd.estado_lote,
    dd.cantidad                                                     AS cantidad_donada_lote,
    dd.cantidad_disponible                                          AS saldo_lote_en_acopio,
    asg.id_asignacion,
    asg.numero_guia,
    asg.estado                                                      AS estado_guia_despacho,
    alb.id_albergue,
    alb.nombre                                                      AS nombre_albergue_destino,
    da.id_det_asignacion,
    da.cantidad_enviada                                             AS cantidad_enviada_albergue,
    da.cantidad_recibida                                            AS cantidad_recibida_albergue,
    da.cantidad_disponible                                          AS saldo_lote_en_albergue,
    dl.id_dist_lote,
    dl.cantidad                                                     AS cantidad_consumida_tramo,
    CASE
        WHEN dl.id_det_entrega IS NOT NULL THEN 'ENTREGA_FAMILIAR'
        WHEN dl.id_det_consumo IS NOT NULL THEN 'CONSUMO_INTERNO_' || ci.tipo_consumo
        WHEN da.id_det_asignacion IS NOT NULL THEN 'EN_STOCK_ALBERGUE'
        ELSE 'EN_STOCK_ACOPIO'
    END                                                             AS etapa_actual_tramo,
    ent.id_entrega,
    ent.tipo_entrega,
    ent.fecha_entrega,
    fam.id_familia                                                  AS id_familia_beneficiaria,
    fam.codigo_familia                                              AS codigo_familia_beneficiaria,
    ci.id_consumo,
    ci.tipo_consumo,
    ci.turno_olla,
    ci.raciones_preparadas,
    ci.fecha_consumo
FROM donante dnt
INNER JOIN donacion dnc
    ON dnc.id_donante = dnt.id_donante
INNER JOIN punto_acopio aco
    ON aco.id_acopio = dnc.id_acopio
INNER JOIN detalle_donacion dd
    ON dd.id_donacion = dnc.id_donacion
   AND dd.id_acopio   = dnc.id_acopio
INNER JOIN insumo ins
    ON ins.id_insumo = dd.id_insumo
INNER JOIN unidad_medida um
    ON um.id_unidad = ins.id_unidad
LEFT OUTER JOIN detalle_asignacion da
    ON da.id_det_donacion = dd.id_det_donacion
   AND da.id_acopio       = dd.id_acopio
   AND da.id_insumo       = dd.id_insumo
LEFT OUTER JOIN asignacion_albergue asg
    ON asg.id_asignacion = da.id_asignacion
   AND asg.id_acopio     = da.id_acopio
   AND asg.id_albergue   = da.id_albergue
LEFT OUTER JOIN albergue alb
    ON alb.id_albergue = da.id_albergue
LEFT OUTER JOIN distribucion_lote dl
    ON dl.id_det_asignacion = da.id_det_asignacion
   AND dl.id_albergue       = da.id_albergue
   AND dl.id_insumo         = da.id_insumo
LEFT OUTER JOIN detalle_entrega de
    ON de.id_det_entrega = dl.id_det_entrega
   AND de.id_albergue    = dl.id_albergue
   AND de.id_insumo      = dl.id_insumo
LEFT OUTER JOIN entrega ent
    ON ent.id_entrega  = de.id_entrega
   AND ent.id_albergue = de.id_albergue
LEFT OUTER JOIN familia fam
    ON fam.id_familia = ent.id_familia
LEFT OUTER JOIN detalle_consumo dc
    ON dc.id_det_consumo = dl.id_det_consumo
   AND dc.id_albergue    = dl.id_albergue
   AND dc.id_insumo      = dl.id_insumo
LEFT OUTER JOIN consumo_interno ci
    ON ci.id_consumo  = dc.id_consumo
   AND ci.id_albergue = dc.id_albergue;

-- -----------------------------------------------------------------------------
-- VISTA 4: vw_kardex_auditable
-- Caso de Uso: Módulo del Auditor. Libro mayor inmutable de entradas (+1) y
--              salidas (-1) con documento de respaldo y responsable.
-- Joins: INNER JOIN (movimiento_inventario, insumo, unidad_medida, usuario) +
--        LEFT OUTER JOIN (punto_acopio, albergue, detalles y cabeceras de origen)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW vw_kardex_auditable AS
SELECT
    mi.id_movimiento,
    mi.fecha_mov,
    mi.tipo_mov,
    mi.signo,
    mi.cantidad,
    (mi.cantidad * mi.signo)                                        AS impacto_neto_stock,
    CASE
        WHEN mi.id_acopio IS NOT NULL THEN 'PUNTO_ACOPIO'
        ELSE 'ALBERGUE'
    END                                                             AS tipo_ubicacion,
    COALESCE(mi.id_acopio, mi.id_albergue)                          AS id_ubicacion,
    COALESCE(aco.nombre, alb.nombre)                                AS nombre_ubicacion,
    ins.id_insumo,
    ins.sku,
    ins.nombre                                                      AS nombre_insumo,
    um.codigo                                                       AS unidad_medida,
    COALESCE(dd.nro_lote, dd_asig.nro_lote, 'MULTI-LOTE / AJUSTE')  AS nro_lote_referencia,
    CASE
        WHEN dnc.id_donacion IS NOT NULL  THEN 'ACTA_DONACION: '    || dnc.codigo_acta
        WHEN asg.id_asignacion IS NOT NULL THEN 'GUIA_REMISION: '   || asg.numero_guia
        WHEN ent.id_entrega IS NOT NULL   THEN 'ENTREGA_FAMILIA #'  || TO_CHAR(ent.id_entrega)
        WHEN ci.id_consumo IS NOT NULL    THEN 'CONSUMO_' || ci.tipo_consumo || ' #' || TO_CHAR(ci.id_consumo)
        ELSE 'AJUSTE_MANUAL_AUTORIZADO'
    END                                                             AS documento_respaldo,
    us.id_usuario                                                   AS id_usuario_responsable,
    us.rol                                                          AS rol_responsable,
    us.nombres || ' ' || us.apellidos                               AS nombre_responsable
FROM movimiento_inventario mi
INNER JOIN insumo ins
    ON ins.id_insumo = mi.id_insumo
INNER JOIN unidad_medida um
    ON um.id_unidad = ins.id_unidad
INNER JOIN usuario us
    ON us.id_usuario = mi.id_usuario
LEFT OUTER JOIN punto_acopio aco
    ON aco.id_acopio = mi.id_acopio
LEFT OUTER JOIN albergue alb
    ON alb.id_albergue = mi.id_albergue
LEFT OUTER JOIN detalle_donacion dd
    ON dd.id_det_donacion = mi.id_det_donacion
LEFT OUTER JOIN donacion dnc
    ON dnc.id_donacion = dd.id_donacion
   AND dnc.id_acopio   = dd.id_acopio
LEFT OUTER JOIN detalle_asignacion da
    ON da.id_det_asignacion = mi.id_det_asignacion
LEFT OUTER JOIN asignacion_albergue asg
    ON asg.id_asignacion = da.id_asignacion
   AND asg.id_acopio     = da.id_acopio
   AND asg.id_albergue   = da.id_albergue
LEFT OUTER JOIN detalle_donacion dd_asig
    ON dd_asig.id_det_donacion = da.id_det_donacion
LEFT OUTER JOIN detalle_entrega de
    ON de.id_det_entrega = mi.id_det_entrega
   AND de.id_albergue    = mi.id_albergue
   AND de.id_insumo      = mi.id_insumo
LEFT OUTER JOIN entrega ent
    ON ent.id_entrega  = de.id_entrega
   AND ent.id_albergue = de.id_albergue
LEFT OUTER JOIN detalle_consumo dc
    ON dc.id_det_consumo = mi.id_det_consumo
   AND dc.id_albergue    = mi.id_albergue
   AND dc.id_insumo      = mi.id_insumo
LEFT OUTER JOIN consumo_interno ci
    ON ci.id_consumo  = dc.id_consumo
   AND ci.id_albergue = dc.id_albergue;

-- -----------------------------------------------------------------------------
-- VISTA 5: vw_alertas_vencimiento_fefo
-- Caso de Uso: Bandeja del Almacenero. Alertas tempranas de lotes con saldo > 0
--              próximos a vencer (<= 15 días) o vencidos en Acopios y Albergues.
-- Joins: INNER JOIN de lotes en acopio (detalle_donacion) UNION ALL
--        INNER JOIN de lotes en albergue (detalle_asignacion)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW vw_alertas_vencimiento_fefo AS
SELECT
    'PUNTO_ACOPIO'                                                  AS tipo_ubicacion,
    aco.id_acopio                                                   AS id_ubicacion,
    aco.nombre                                                      AS nombre_ubicacion,
    dd.id_det_donacion                                              AS id_registro_lote,
    dnc.codigo_acta                                                 AS documento_origen,
    ins.id_insumo,
    ins.sku,
    ins.nombre                                                      AS nombre_insumo,
    um.codigo                                                       AS unidad_medida,
    dd.nro_lote,
    dd.estado_lote,
    dd.fecha_vencimiento,
    (TRUNC(dd.fecha_vencimiento) - TRUNC(SYSDATE))                  AS dias_para_vencer,
    CASE
        WHEN TRUNC(dd.fecha_vencimiento) <  TRUNC(SYSDATE)      THEN 'VENCIDO'
        WHEN TRUNC(dd.fecha_vencimiento) <= TRUNC(SYSDATE) + 7  THEN 'CRITICO_7_DIAS'
        ELSE 'ALERTA_15_DIAS'
    END                                                             AS nivel_alerta_fefo,
    dd.cantidad_disponible                                          AS saldo_comprometido
FROM detalle_donacion dd
INNER JOIN donacion dnc
    ON dnc.id_donacion = dd.id_donacion
   AND dnc.id_acopio   = dd.id_acopio
INNER JOIN punto_acopio aco
    ON aco.id_acopio = dd.id_acopio
INNER JOIN insumo ins
    ON ins.id_insumo = dd.id_insumo
INNER JOIN unidad_medida um
    ON um.id_unidad = ins.id_unidad
WHERE dd.cantidad_disponible > 0
  AND dd.fecha_vencimiento IS NOT NULL
  AND TRUNC(dd.fecha_vencimiento) <= TRUNC(SYSDATE) + 15
  AND aco.eliminado = 0
UNION ALL
SELECT
    'ALBERGUE'                                                      AS tipo_ubicacion,
    alb.id_albergue                                                 AS id_ubicacion,
    alb.nombre                                                      AS nombre_ubicacion,
    da.id_det_asignacion                                            AS id_registro_lote,
    asg.numero_guia                                                 AS documento_origen,
    ins.id_insumo,
    ins.sku,
    ins.nombre                                                      AS nombre_insumo,
    um.codigo                                                       AS unidad_medida,
    dd.nro_lote,
    dd.estado_lote,
    dd.fecha_vencimiento,
    (TRUNC(dd.fecha_vencimiento) - TRUNC(SYSDATE))                  AS dias_para_vencer,
    CASE
        WHEN TRUNC(dd.fecha_vencimiento) <  TRUNC(SYSDATE)      THEN 'VENCIDO'
        WHEN TRUNC(dd.fecha_vencimiento) <= TRUNC(SYSDATE) + 7  THEN 'CRITICO_7_DIAS'
        ELSE 'ALERTA_15_DIAS'
    END                                                             AS nivel_alerta_fefo,
    da.cantidad_disponible                                          AS saldo_comprometido
FROM detalle_asignacion da
INNER JOIN asignacion_albergue asg
    ON asg.id_asignacion = da.id_asignacion
   AND asg.id_acopio     = da.id_acopio
   AND asg.id_albergue   = da.id_albergue
INNER JOIN detalle_donacion dd
    ON dd.id_det_donacion = da.id_det_donacion
   AND dd.id_acopio       = da.id_acopio
   AND dd.id_insumo       = da.id_insumo
INNER JOIN albergue alb
    ON alb.id_albergue = da.id_albergue
INNER JOIN insumo ins
    ON ins.id_insumo = da.id_insumo
INNER JOIN unidad_medida um
    ON um.id_unidad = ins.id_unidad
WHERE da.cantidad_disponible > 0
  AND dd.fecha_vencimiento IS NOT NULL
  AND TRUNC(dd.fecha_vencimiento) <= TRUNC(SYSDATE) + 15
  AND alb.eliminado = 0;

-- -----------------------------------------------------------------------------
-- VISTA 6: vw_padron_reunificacion_familiar
-- Caso de Uso: Módulo Social. Auditoría de familias provisionales absorbidas
--              en familias consolidadas y traslado histórico de integrantes.
-- Joins: INNER JOIN (fusion_familia, familia origen/destino, usuario) +
--        LEFT OUTER JOIN (integrante_familia_hist, integrante)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE VIEW vw_padron_reunificacion_familiar AS
SELECT
    ff.id_fusion,
    ff.fecha_fusion,
    ff.motivo                                                       AS motivo_fusion,
    fo.id_familia                                                   AS id_familia_origen,
    fo.codigo_familia                                               AS codigo_familia_origen,
    fo.estado_familia                                               AS estado_familia_origen,
    fd.id_familia                                                   AS id_familia_destino,
    fd.codigo_familia                                               AS codigo_familia_destino,
    fd.estado_familia                                               AS estado_familia_destino,
    fd.puntaje_vulnerabilidad                                       AS puntaje_vulnerabilidad_actual,
    us.id_usuario                                                   AS id_operador_autoriza,
    us.nombres || ' ' || us.apellidos                               AS nombre_operador_autoriza,
    ifh.id_hist                                                     AS id_historial_traslado,
    ifh.id_empad_ant,
    ifh.id_empad_nue,
    ifh.fecha_cambio                                                AS fecha_traslado_integrante,
    intg.id_integrante,
    intg.tipo_documento,
    NVL(intg.num_documento, 'S/D')                                  AS num_documento,
    intg.nombres || ' ' || intg.apellidos                           AS nombre_integrante_trasladado,
    intg.parentesco                                                 AS parentesco_actual,
    intg.estado                                                     AS estado_integrante
FROM fusion_familia ff
INNER JOIN familia fo
    ON fo.id_familia = ff.id_familia_origen
INNER JOIN familia fd
    ON fd.id_familia = ff.id_familia_destino
INNER JOIN usuario us
    ON us.id_usuario = ff.id_usuario
LEFT OUTER JOIN integrante_familia_hist ifh
    ON ifh.id_familia_ant = ff.id_familia_origen
   AND ifh.id_familia_nue = ff.id_familia_destino
LEFT OUTER JOIN integrante intg
    ON intg.id_integrante = ifh.id_integrante;

EXIT;

