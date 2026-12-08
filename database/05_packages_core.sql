-- =============================================================================
-- PROYECTO AYNI - FASE 4: PAQUETES TRANSACCIONALES, CURSORES FEFO Y COLECCIONES
-- Archivo: 05_packages_core.sql
-- Motor: Oracle AI Database 26ai Free (FREEPDB1) / Compatible con Oracle 19c+
-- Componentes cubiertos:
--   1. Procedimientos Almacenados agrupados en 4 Paquetes PL/SQL (Spec + Body).
--   2. Excepciones Personalizadas (-20001 a -20010) con PRAGMA EXCEPTION_INIT.
--   3. Cursores Explícitos Parametrizados con FOR UPDATE WAIT 3 para consumo FEFO.
--   4. Records y Colecciones (Nested Tables / Associative Arrays) con BULK COLLECT y FORALL.
--   5. Estructuras de Control: WHILE v_pendiente > 0 LOOP, FOR, IF/ELSIF/ELSE, CASE.
--   6. Transacciones: PRAGMA AUTONOMOUS_TRANSACTION, SAVEPOINT y SET CONSTRAINTS ALL DEFERRED.
-- =============================================================================
SET DEFINE OFF;
SET ECHO ON;
SET SERVEROUTPUT ON;

-- =============================================================================
-- PAQUETE 1: pkg_auditoria_soporte (ESPECIFICACIÓN)
-- Propósito: Catálogo centralizado de excepciones de dominio, bitácora forense
--            autónoma de errores (log_error) y motor de idempotencia HTTP
--            (solicitud_operacion).
-- =============================================================================
CREATE OR REPLACE PACKAGE pkg_auditoria_soporte AS

    -- Códigos de error de aplicación estandarizados para el backend de Ayni-web
    c_err_stock_fefo_insuficiente CONSTANT PLS_INTEGER := -20001;
    c_err_capacidad_excedida      CONSTANT PLS_INTEGER := -20002;
    c_err_doble_beneficio         CONSTANT PLS_INTEGER := -20003;
    c_err_concurrencia_optimista  CONSTANT PLS_INTEGER := -20004;
    c_err_operacion_duplicada     CONSTANT PLS_INTEGER := -20005;
    c_err_lote_bloqueado_vencido  CONSTANT PLS_INTEGER := -20006;
    c_err_kardex_inmutable        CONSTANT PLS_INTEGER := -20010;

    -- Excepciones personalizadas de dominio vinculadas con PRAGMA EXCEPTION_INIT
    e_stock_fefo_insuficiente  EXCEPTION;
    PRAGMA EXCEPTION_INIT(e_stock_fefo_insuficiente, -20001);

    e_capacidad_fisica_excedida EXCEPTION;
    PRAGMA EXCEPTION_INIT(e_capacidad_fisica_excedida, -20002);

    e_doble_beneficio_detectado EXCEPTION;
    PRAGMA EXCEPTION_INIT(e_doble_beneficio_detectado, -20003);

    e_conflicto_concurrencia_opt EXCEPTION;
    PRAGMA EXCEPTION_INIT(e_conflicto_concurrencia_opt, -20004);

    e_operacion_duplicada_idempot EXCEPTION;
    PRAGMA EXCEPTION_INIT(e_operacion_duplicada_idempot, -20005);

    e_lote_bloqueado_o_vencido EXCEPTION;
    PRAGMA EXCEPTION_INIT(e_lote_bloqueado_o_vencido, -20006);

    e_kardex_inmutable EXCEPTION;
    PRAGMA EXCEPTION_INIT(e_kardex_inmutable, -20010);

    -- Persiste errores y trazas en log_error mediante transacción autónoma
    PROCEDURE sp_registrar_log_error (
        p_modulo       IN log_error.modulo%TYPE,
        p_codigo_error IN log_error.codigo_error%TYPE,
        p_mensaje      IN log_error.mensaje%TYPE,
        p_traza        IN CLOB DEFAULT NULL,
        p_id_usuario   IN log_error.id_usuario%TYPE DEFAULT NULL
    );

    -- Inicia o verifica una llave de idempotencia en solicitud_operacion
    PROCEDURE sp_iniciar_idempotencia (
        p_id_usuario     IN  solicitud_operacion.id_usuario%TYPE,
        p_tipo_operacion IN  solicitud_operacion.tipo_operacion%TYPE,
        p_clave_idempot  IN  solicitud_operacion.clave_idempot%TYPE,
        p_hash_payload   IN  solicitud_operacion.hash_payload%TYPE,
        p_id_solicitud   OUT solicitud_operacion.id_solicitud%TYPE
    );

    -- Actualiza el estado final ('COMPLETADA' o 'FALLIDA') de la operación idempotente
    PROCEDURE sp_finalizar_idempotencia (
        p_id_solicitud     IN solicitud_operacion.id_solicitud%TYPE,
        p_id_resultado_ref IN solicitud_operacion.id_resultado_ref%TYPE,
        p_estado           IN solicitud_operacion.estado%TYPE DEFAULT 'COMPLETADA'
    );

END pkg_auditoria_soporte;
/

-- =============================================================================
-- PAQUETE 1: pkg_auditoria_soporte (CUERPO)
-- =============================================================================
CREATE OR REPLACE PACKAGE BODY pkg_auditoria_soporte AS

    PROCEDURE sp_registrar_log_error (
        p_modulo       IN log_error.modulo%TYPE,
        p_codigo_error IN log_error.codigo_error%TYPE,
        p_mensaje      IN log_error.mensaje%TYPE,
        p_traza        IN CLOB DEFAULT NULL,
        p_id_usuario   IN log_error.id_usuario%TYPE DEFAULT NULL
    ) IS
        PRAGMA AUTONOMOUS_TRANSACTION;
        v_traza_final CLOB;
    BEGIN
        v_traza_final := NVL(
            p_traza,
            TO_CLOB(DBMS_UTILITY.FORMAT_ERROR_STACK || CHR(10) || DBMS_UTILITY.FORMAT_ERROR_BACKTRACE)
        );

        INSERT INTO log_error (
            modulo,
            codigo_error,
            mensaje,
            traza,
            id_usuario,
            fecha_log
        ) VALUES (
            SUBSTR(NVL(p_modulo, 'AYNI_CORE'), 1, 60),
            NVL(p_codigo_error, -20000),
            SUBSTR(NVL(p_mensaje, 'Error no especificado'), 1, 500),
            v_traza_final,
            p_id_usuario,
            SYSTIMESTAMP
        );

        COMMIT;
    EXCEPTION
        WHEN OTHERS THEN
            ROLLBACK;
    END sp_registrar_log_error;

    PROCEDURE sp_iniciar_idempotencia (
        p_id_usuario     IN  solicitud_operacion.id_usuario%TYPE,
        p_tipo_operacion IN  solicitud_operacion.tipo_operacion%TYPE,
        p_clave_idempot  IN  solicitud_operacion.clave_idempot%TYPE,
        p_hash_payload   IN  solicitud_operacion.hash_payload%TYPE,
        p_id_solicitud   OUT solicitud_operacion.id_solicitud%TYPE
    ) IS
        PRAGMA AUTONOMOUS_TRANSACTION;
        v_id_existente     solicitud_operacion.id_solicitud%TYPE;
        v_estado_existente solicitud_operacion.estado%TYPE;
        v_ref_existente    solicitud_operacion.id_resultado_ref%TYPE;
    BEGIN
        IF p_clave_idempot IS NULL THEN
            p_id_solicitud := NULL;
            ROLLBACK;
            RETURN;
        END IF;

        BEGIN
            SELECT so.id_solicitud,
                   so.estado,
                   so.id_resultado_ref
              INTO v_id_existente,
                   v_estado_existente,
                   v_ref_existente
              FROM solicitud_operacion so
             WHERE so.id_usuario     = p_id_usuario
               AND so.tipo_operacion = p_tipo_operacion
               AND so.clave_idempot  = p_clave_idempot
               FOR UPDATE WAIT 3;

            IF v_estado_existente IN ('COMPLETADA', 'EN_PROCESO') THEN
                ROLLBACK;
                RAISE_APPLICATION_ERROR(
                    c_err_operacion_duplicada,
                    'Operacion duplicada interceptada por clave de idempotencia ('
                    || p_clave_idempot || ', estado=' || v_estado_existente
                    || ', ref=' || NVL(TO_CHAR(v_ref_existente), 'N/A') || ').'
                );
            ELSE
                -- Si estaba FALLIDA, permite reintentar actualizando a EN_PROCESO
                UPDATE solicitud_operacion
                   SET estado         = 'EN_PROCESO',
                       hash_payload   = NVL(p_hash_payload, 'SHA256_RETRY'),
                       updated_at     = SYSTIMESTAMP
                 WHERE id_solicitud   = v_id_existente;

                p_id_solicitud := v_id_existente;
                COMMIT;
            END IF;
        EXCEPTION
            WHEN NO_DATA_FOUND THEN
                INSERT INTO solicitud_operacion (
                    id_usuario,
                    tipo_operacion,
                    clave_idempot,
                    hash_payload,
                    estado,
                    created_by
                ) VALUES (
                    p_id_usuario,
                    p_tipo_operacion,
                    p_clave_idempot,
                    NVL(p_hash_payload, 'SHA256_AUTO'),
                    'EN_PROCESO',
                    p_id_usuario
                ) RETURNING id_solicitud INTO p_id_solicitud;

                COMMIT;
        END;
    END sp_iniciar_idempotencia;

    PROCEDURE sp_finalizar_idempotencia (
        p_id_solicitud     IN solicitud_operacion.id_solicitud%TYPE,
        p_id_resultado_ref IN solicitud_operacion.id_resultado_ref%TYPE,
        p_estado           IN solicitud_operacion.estado%TYPE DEFAULT 'COMPLETADA'
    ) IS
        PRAGMA AUTONOMOUS_TRANSACTION;
    BEGIN
        IF p_id_solicitud IS NOT NULL THEN
            UPDATE solicitud_operacion
               SET id_resultado_ref = p_id_resultado_ref,
                   estado           = p_estado,
                   updated_at       = SYSTIMESTAMP
             WHERE id_solicitud     = p_id_solicitud;
            COMMIT;
        ELSE
            ROLLBACK;
        END IF;
    EXCEPTION
        WHEN OTHERS THEN
            ROLLBACK;
    END sp_finalizar_idempotencia;

END pkg_auditoria_soporte;
/

-- =============================================================================
-- PAQUETE 2: pkg_logistica_macro (ESPECIFICACIÓN)
-- Propósito: Gestión del ingreso de actas de donación, despacho FEFO con cursor
--            FOR UPDATE hacia albergues y confirmación de recepción física con
--            control de mermas en ruta.
-- =============================================================================
CREATE OR REPLACE PACKAGE pkg_logistica_macro AS

    -- Record y colección para ingreso de lotes de una donación
    TYPE r_lote_donacion_in IS RECORD (
        id_insumo         detalle_donacion.id_insumo%TYPE,
        nro_lote          detalle_donacion.nro_lote%TYPE,
        fecha_vencimiento detalle_donacion.fecha_vencimiento%TYPE,
        cantidad          detalle_donacion.cantidad%TYPE
    );
    TYPE t_lotes_donacion_in IS TABLE OF r_lote_donacion_in;

    -- Record y colección para solicitud de despacho por insumo hacia un albergue
    TYPE r_item_despacho_in IS RECORD (
        id_insumo           detalle_asignacion.id_insumo%TYPE,
        cantidad_solicitada detalle_asignacion.cantidad_enviada%TYPE
    );
    TYPE t_items_despacho_in IS TABLE OF r_item_despacho_in;

    -- Record y colección para confirmar cantidades recibidas por detalle de asignación
    TYPE r_recepcion_lote_in IS RECORD (
        id_det_asignacion detalle_asignacion.id_det_asignacion%TYPE,
        cantidad_recibida detalle_asignacion.cantidad_recibida%TYPE
    );
    TYPE t_recepcion_lotes_in IS TABLE OF r_recepcion_lote_in;

    -- 1. Registra un acta de donación recibida en acopio, sus lotes, stock y Kardex (+1)
    PROCEDURE sp_registrar_donacion_acta (
        p_codigo_acta           IN  donacion.codigo_acta%TYPE,
        p_id_donante            IN  donacion.id_donante%TYPE,
        p_id_acopio             IN  donacion.id_acopio%TYPE,
        p_modalidad_entrega     IN  donacion.modalidad_entrega%TYPE DEFAULT 'DEJA_EN_ACOPIO',
        p_id_emergencia_destino IN  donacion.id_emergencia_destino%TYPE DEFAULT NULL,
        p_id_albergue_destino   IN  donacion.id_albergue_destino%TYPE DEFAULT NULL,
        p_id_usuario_recibe     IN  donacion.id_usuario_recibe%TYPE,
        p_observaciones         IN  donacion.observaciones%TYPE DEFAULT NULL,
        p_lotes                 IN  t_lotes_donacion_in,
        p_clave_idempot         IN  solicitud_operacion.clave_idempot%TYPE DEFAULT NULL,
        p_id_donacion_out       OUT donacion.id_donacion%TYPE
    );

    -- 2. Despacha una guía hacia un albergue consumiendo lotes del acopio en orden FEFO
    PROCEDURE sp_despachar_guia_albergue (
        p_numero_guia         IN  asignacion_albergue.numero_guia%TYPE,
        p_id_acopio           IN  asignacion_albergue.id_acopio%TYPE,
        p_id_albergue         IN  asignacion_albergue.id_albergue%TYPE,
        p_placa_vehiculo      IN  asignacion_albergue.placa_vehiculo%TYPE,
        p_conductor_nombre    IN  asignacion_albergue.conductor_nombre%TYPE,
        p_id_usuario_despacha IN  asignacion_albergue.id_usuario_despacha%TYPE,
        p_observacion         IN  asignacion_albergue.observacion%TYPE DEFAULT NULL,
        p_items               IN  t_items_despacho_in,
        p_clave_idempot       IN  solicitud_operacion.clave_idempot%TYPE DEFAULT NULL,
        p_id_asignacion_out   OUT asignacion_albergue.id_asignacion%TYPE
    );

    -- 3. Confirma la recepción de la guía en el albergue, registra mermas si las hay e incrementa stock_albergue
    PROCEDURE sp_confirmar_recepcion_albergue (
        p_id_asignacion     IN asignacion_albergue.id_asignacion%TYPE,
        p_id_usuario_recibe IN asignacion_albergue.id_usuario_recibe%TYPE,
        p_observacion       IN asignacion_albergue.observacion%TYPE DEFAULT NULL,
        p_recepciones       IN t_recepcion_lotes_in DEFAULT NULL
    );

END pkg_logistica_macro;
/

-- =============================================================================
-- PAQUETE 2: pkg_logistica_macro (CUERPO)
-- =============================================================================
CREATE OR REPLACE PACKAGE BODY pkg_logistica_macro AS

    -- Cursor Explícito FEFO sobre lotes de detalle_donacion en el punto de acopio
    CURSOR c_lotes_acopio_fefo (
        cp_id_acopio NUMBER,
        cp_id_insumo NUMBER
    ) IS
        SELECT dd.id_det_donacion,
               dd.nro_lote,
               dd.fecha_vencimiento,
               dd.cantidad_disponible,
               dd.estado_lote
          FROM detalle_donacion dd
         WHERE dd.id_acopio           = cp_id_acopio
           AND dd.id_insumo           = cp_id_insumo
           AND dd.estado_lote         = 'APTO'
           AND dd.cantidad_disponible > 0
           AND (dd.fecha_vencimiento IS NULL OR TRUNC(dd.fecha_vencimiento) >= TRUNC(SYSDATE))
         ORDER BY dd.fecha_vencimiento ASC NULLS LAST,
                  dd.id_det_donacion ASC
           FOR UPDATE OF dd.cantidad_disponible WAIT 3;

    PROCEDURE sp_registrar_donacion_acta (
        p_codigo_acta           IN  donacion.codigo_acta%TYPE,
        p_id_donante            IN  donacion.id_donante%TYPE,
        p_id_acopio             IN  donacion.id_acopio%TYPE,
        p_modalidad_entrega     IN  donacion.modalidad_entrega%TYPE DEFAULT 'DEJA_EN_ACOPIO',
        p_id_emergencia_destino IN  donacion.id_emergencia_destino%TYPE DEFAULT NULL,
        p_id_albergue_destino   IN  donacion.id_albergue_destino%TYPE DEFAULT NULL,
        p_id_usuario_recibe     IN  donacion.id_usuario_recibe%TYPE,
        p_observaciones         IN  donacion.observaciones%TYPE DEFAULT NULL,
        p_lotes                 IN  t_lotes_donacion_in,
        p_clave_idempot         IN  solicitud_operacion.clave_idempot%TYPE DEFAULT NULL,
        p_id_donacion_out       OUT donacion.id_donacion%TYPE
    ) IS
        v_id_solicitud   solicitud_operacion.id_solicitud%TYPE;
        v_peso_total_kg  NUMBER(12,2) := 0;
        v_vol_total_m3   NUMBER(10,2) := 0;
        v_factor_kg      unidad_medida.factor_peso_kg%TYPE;
        v_vol_unit_m3    insumo.volumen_m3%TYPE;
        v_stock_max_def  insumo.stock_max_def%TYPE;
        v_id_det_don     detalle_donacion.id_det_donacion%TYPE;
    BEGIN
        pkg_auditoria_soporte.sp_iniciar_idempotencia(
            p_id_usuario     => p_id_usuario_recibe,
            p_tipo_operacion => 'INGRESO_DONACION',
            p_clave_idempot  => p_clave_idempot,
            p_hash_payload   => p_codigo_acta,
            p_id_solicitud   => v_id_solicitud
        );

        SAVEPOINT sv_inicio_donacion;

        IF p_lotes IS NULL OR p_lotes.COUNT = 0 THEN
            RAISE_APPLICATION_ERROR(-20006, 'El acta de donacion debe contener al menos un lote.');
        END IF;

        -- 1. Calcular peso y volumen total y validar que ningún lote esté vencido
        FOR i IN 1 .. p_lotes.COUNT LOOP
            IF p_lotes(i).fecha_vencimiento IS NOT NULL
               AND TRUNC(p_lotes(i).fecha_vencimiento) < TRUNC(SYSDATE) THEN
                RAISE_APPLICATION_ERROR(
                    pkg_auditoria_soporte.c_err_lote_bloqueado_vencido,
                    'El lote ' || p_lotes(i).nro_lote || ' del insumo '
                    || TO_CHAR(p_lotes(i).id_insumo) || ' se encuentra vencido ('
                    || TO_CHAR(p_lotes(i).fecha_vencimiento, 'YYYY-MM-DD') || ').'
                );
            END IF;

            SELECT um.factor_peso_kg,
                   ins.volumen_m3
              INTO v_factor_kg,
                   v_vol_unit_m3
              FROM insumo ins
              INNER JOIN unidad_medida um
                  ON um.id_unidad = ins.id_unidad
             WHERE ins.id_insumo = p_lotes(i).id_insumo;

            v_peso_total_kg := v_peso_total_kg + ROUND(p_lotes(i).cantidad * v_factor_kg, 2);
            v_vol_total_m3  := v_vol_total_m3  + ROUND(p_lotes(i).cantidad * v_vol_unit_m3, 2);
        END LOOP;

        -- 2. Validar capacidad física disponible en el punto de acopio
        IF fn_disponibilidad_fisica_almacen('PUNTO_ACOPIO', p_id_acopio, v_peso_total_kg, v_vol_total_m3) = 0 THEN
            RAISE_APPLICATION_ERROR(
                pkg_auditoria_soporte.c_err_capacidad_excedida,
                'Capacidad fisica insuficiente en punto_acopio=' || TO_CHAR(p_id_acopio)
                || ' para ingresar ' || TO_CHAR(v_peso_total_kg) || ' kg y '
                || TO_CHAR(v_vol_total_m3) || ' m3.'
            );
        END IF;

        -- 3. Insertar cabecera de donación en estado RECIBIDA
        INSERT INTO donacion (
            codigo_acta,
            id_donante,
            id_acopio,
            id_emergencia_destino,
            id_albergue_destino,
            modalidad_entrega,
            estado,
            fecha_registro,
            fecha_recepcion,
            id_usuario_recibe,
            observaciones,
            created_by
        ) VALUES (
            p_codigo_acta,
            p_id_donante,
            p_id_acopio,
            p_id_emergencia_destino,
            p_id_albergue_destino,
            NVL(p_modalidad_entrega, 'DEJA_EN_ACOPIO'),
            'RECIBIDA',
            SYSTIMESTAMP,
            SYSTIMESTAMP,
            p_id_usuario_recibe,
            p_observaciones,
            p_id_usuario_recibe
        ) RETURNING id_donacion INTO p_id_donacion_out;

        -- 4. Insertar cada lote en detalle_donacion, actualizar stock_acopio y escribir en Kardex (+1)
        FOR i IN 1 .. p_lotes.COUNT LOOP
            INSERT INTO detalle_donacion (
                id_donacion,
                id_acopio,
                id_insumo,
                nro_lote,
                fecha_vencimiento,
                cantidad,
                cantidad_disponible,
                estado_lote,
                created_by
            ) VALUES (
                p_id_donacion_out,
                p_id_acopio,
                p_lotes(i).id_insumo,
                NVL(p_lotes(i).nro_lote, 'S/L'),
                p_lotes(i).fecha_vencimiento,
                p_lotes(i).cantidad,
                p_lotes(i).cantidad,
                'APTO',
                p_id_usuario_recibe
            ) RETURNING id_det_donacion INTO v_id_det_don;

            SELECT ins.stock_max_def
              INTO v_stock_max_def
              FROM insumo ins
             WHERE ins.id_insumo = p_lotes(i).id_insumo;

            MERGE INTO stock_acopio sa
            USING (
                SELECT p_id_acopio          AS id_acopio,
                       p_lotes(i).id_insumo AS id_insumo,
                       p_lotes(i).cantidad  AS cantidad
                  FROM dual
            ) src
            ON (sa.id_acopio = src.id_acopio AND sa.id_insumo = src.id_insumo)
            WHEN MATCHED THEN
                UPDATE SET
                    sa.stock_maximo = GREATEST(sa.stock_maximo, sa.stock_actual + src.cantidad),
                    sa.stock_actual = sa.stock_actual + src.cantidad
            WHEN NOT MATCHED THEN
                INSERT (
                    id_acopio,
                    id_insumo,
                    stock_actual,
                    stock_maximo,
                    created_by
                ) VALUES (
                    src.id_acopio,
                    src.id_insumo,
                    src.cantidad,
                    GREATEST(v_stock_max_def * 5, src.cantidad * 3),
                    p_id_usuario_recibe
                );

            -- Asiento inmutable en el Kardex (+1 INGRESO_ACOPIO)
            INSERT INTO movimiento_inventario (
                tipo_mov,
                id_insumo,
                id_acopio,
                id_albergue,
                cantidad,
                signo,
                id_det_donacion,
                id_usuario,
                created_by
            ) VALUES (
                'INGRESO_ACOPIO',
                p_lotes(i).id_insumo,
                p_id_acopio,
                NULL,
                p_lotes(i).cantidad,
                1,
                v_id_det_don,
                p_id_usuario_recibe,
                p_id_usuario_recibe
            );
        END LOOP;

        -- 5. Actualizar peso y volumen ocupados en el punto de acopio
        UPDATE punto_acopio pa
           SET pa.peso_actual_kg    = pa.peso_actual_kg + v_peso_total_kg,
               pa.volumen_actual_m3 = pa.volumen_actual_m3 + v_vol_total_m3
         WHERE pa.id_acopio = p_id_acopio;

        pkg_auditoria_soporte.sp_finalizar_idempotencia(
            p_id_solicitud     => v_id_solicitud,
            p_id_resultado_ref => p_id_donacion_out,
            p_estado           => 'COMPLETADA'
        );
    EXCEPTION
        WHEN OTHERS THEN
            ROLLBACK TO sv_inicio_donacion;
            pkg_auditoria_soporte.sp_finalizar_idempotencia(
                p_id_solicitud     => v_id_solicitud,
                p_id_resultado_ref => NULL,
                p_estado           => 'FALLIDA'
            );
            pkg_auditoria_soporte.sp_registrar_log_error(
                p_modulo       => 'PKG_LOGISTICA_MACRO.SP_REGISTRAR_DONACION_ACTA',
                p_codigo_error => SQLCODE,
                p_mensaje      => SQLERRM,
                p_id_usuario   => p_id_usuario_recibe
            );
            RAISE;
    END sp_registrar_donacion_acta;

    PROCEDURE sp_despachar_guia_albergue (
        p_numero_guia         IN  asignacion_albergue.numero_guia%TYPE,
        p_id_acopio           IN  asignacion_albergue.id_acopio%TYPE,
        p_id_albergue         IN  asignacion_albergue.id_albergue%TYPE,
        p_placa_vehiculo      IN  asignacion_albergue.placa_vehiculo%TYPE,
        p_conductor_nombre    IN  asignacion_albergue.conductor_nombre%TYPE,
        p_id_usuario_despacha IN  asignacion_albergue.id_usuario_despacha%TYPE,
        p_observacion         IN  asignacion_albergue.observacion%TYPE DEFAULT NULL,
        p_items               IN  t_items_despacho_in,
        p_clave_idempot       IN  solicitud_operacion.clave_idempot%TYPE DEFAULT NULL,
        p_id_asignacion_out   OUT asignacion_albergue.id_asignacion%TYPE
    ) IS
        -- Record y colección en memoria para tramos FEFO asignados
        TYPE r_tramo_fefo IS RECORD (
            id_det_donacion  detalle_asignacion.id_det_donacion%TYPE,
            id_insumo        detalle_asignacion.id_insumo%TYPE,
            cantidad_enviada detalle_asignacion.cantidad_enviada%TYPE
        );
        TYPE t_tramos_fefo IS TABLE OF r_tramo_fefo INDEX BY PLS_INTEGER;

        TYPE r_det_insertado IS RECORD (
            id_det_asignacion detalle_asignacion.id_det_asignacion%TYPE,
            id_insumo         detalle_asignacion.id_insumo%TYPE,
            cantidad_enviada  detalle_asignacion.cantidad_enviada%TYPE
        );
        TYPE t_det_insertados IS TABLE OF r_det_insertado;

        v_tramos          t_tramos_fefo;
        v_det_insertados  t_det_insertados;
        v_idx_tramo       PLS_INTEGER := 0;
        v_id_solicitud    solicitud_operacion.id_solicitud%TYPE;
        v_pendiente       NUMBER(12,2);
        v_tomar           NUMBER(12,2);
        v_lote_rec        c_lotes_acopio_fefo%ROWTYPE;
        v_peso_desp_kg    NUMBER(12,2) := 0;
        v_vol_desp_m3     NUMBER(10,2) := 0;
        v_factor_kg       unidad_medida.factor_peso_kg%TYPE;
        v_vol_unit_m3     insumo.volumen_m3%TYPE;
    BEGIN
        pkg_auditoria_soporte.sp_iniciar_idempotencia(
            p_id_usuario     => p_id_usuario_despacha,
            p_tipo_operacion => 'DESPACHO_GUIA_ALBERGUE',
            p_clave_idempot  => p_clave_idempot,
            p_hash_payload   => p_numero_guia,
            p_id_solicitud   => v_id_solicitud
        );

        SAVEPOINT sv_inicio_despacho;

        IF p_items IS NULL OR p_items.COUNT = 0 THEN
            RAISE_APPLICATION_ERROR(-20001, 'La guia de despacho debe incluir al menos un insumo.');
        END IF;

        -- 1. Validar capacidad física disponible en el albergue destino antes de despachar
        FOR i IN 1 .. p_items.COUNT LOOP
            SELECT um.factor_peso_kg,
                   ins.volumen_m3
              INTO v_factor_kg,
                   v_vol_unit_m3
              FROM insumo ins
              INNER JOIN unidad_medida um
                  ON um.id_unidad = ins.id_unidad
             WHERE ins.id_insumo = p_items(i).id_insumo;

            v_peso_desp_kg := v_peso_desp_kg + ROUND(p_items(i).cantidad_solicitada * v_factor_kg, 2);
            v_vol_desp_m3  := v_vol_desp_m3  + ROUND(p_items(i).cantidad_solicitada * v_vol_unit_m3, 2);
        END LOOP;

        IF fn_disponibilidad_fisica_almacen('ALBERGUE', p_id_albergue, v_peso_desp_kg, v_vol_desp_m3) = 0 THEN
            RAISE_APPLICATION_ERROR(
                pkg_auditoria_soporte.c_err_capacidad_excedida,
                'El albergue destino (id_albergue=' || TO_CHAR(p_id_albergue)
                || ') no dispone de capacidad fisica para recibir '
                || TO_CHAR(v_peso_desp_kg) || ' kg / ' || TO_CHAR(v_vol_desp_m3) || ' m3.'
            );
        END IF;

        -- 2. Crear cabecera de guía en asignacion_albergue
        INSERT INTO asignacion_albergue (
            numero_guia,
            id_acopio,
            id_albergue,
            placa_vehiculo,
            conductor_nombre,
            fecha_asignacion,
            estado,
            id_usuario_despacha,
            observacion,
            created_by
        ) VALUES (
            p_numero_guia,
            p_id_acopio,
            p_id_albergue,
            p_placa_vehiculo,
            p_conductor_nombre,
            SYSTIMESTAMP,
            'EN_TRANSITO',
            p_id_usuario_despacha,
            p_observacion,
            p_id_usuario_despacha
        ) RETURNING id_asignacion INTO p_id_asignacion_out;

        -- 3. Algoritmo FEFO con Cursor Explícito FOR UPDATE y bucle WHILE v_pendiente > 0
        FOR i IN 1 .. p_items.COUNT LOOP
            v_pendiente := p_items(i).cantidad_solicitada;

            OPEN c_lotes_acopio_fefo(p_id_acopio, p_items(i).id_insumo);
            WHILE v_pendiente > 0 LOOP
                FETCH c_lotes_acopio_fefo INTO v_lote_rec;
                EXIT WHEN c_lotes_acopio_fefo%NOTFOUND;

                v_tomar := LEAST(v_pendiente, v_lote_rec.cantidad_disponible);

                -- Descontar saldo disponible del lote en el acopio
                UPDATE detalle_donacion dd
                   SET dd.cantidad_disponible = dd.cantidad_disponible - v_tomar
                 WHERE dd.id_det_donacion = v_lote_rec.id_det_donacion;

                -- Acumular tramo en la colección de Records
                v_idx_tramo := v_idx_tramo + 1;
                v_tramos(v_idx_tramo).id_det_donacion  := v_lote_rec.id_det_donacion;
                v_tramos(v_idx_tramo).id_insumo        := p_items(i).id_insumo;
                v_tramos(v_idx_tramo).cantidad_enviada := v_tomar;

                v_pendiente := v_pendiente - v_tomar;
            END LOOP;
            CLOSE c_lotes_acopio_fefo;

            -- Si tras recorrer todos los lotes aptos sigue faltando stock, abortar con -20001
            IF v_pendiente > 0 THEN
                RAISE_APPLICATION_ERROR(
                    pkg_auditoria_soporte.c_err_stock_fefo_insuficiente,
                    'Stock FEFO insuficiente en punto_acopio=' || TO_CHAR(p_id_acopio)
                    || ' para el insumo=' || TO_CHAR(p_items(i).id_insumo)
                    || ' (faltante=' || TO_CHAR(v_pendiente) || ').'
                );
            END IF;

            -- Descontar del stock consolidado del punto de acopio
            UPDATE stock_acopio sa
               SET sa.stock_actual = sa.stock_actual - p_items(i).cantidad_solicitada
             WHERE sa.id_acopio = p_id_acopio
               AND sa.id_insumo = p_items(i).id_insumo;
        END LOOP;

        -- 4. Inserción masiva con FORALL de todos los tramos FEFO en detalle_asignacion
        FORALL k IN 1 .. v_tramos.COUNT
            INSERT INTO detalle_asignacion (
                id_asignacion,
                id_det_donacion,
                id_acopio,
                id_albergue,
                id_insumo,
                cantidad_enviada,
                cantidad_recibida,
                cantidad_disponible,
                created_by
            ) VALUES (
                p_id_asignacion_out,
                v_tramos(k).id_det_donacion,
                p_id_acopio,
                p_id_albergue,
                v_tramos(k).id_insumo,
                v_tramos(k).cantidad_enviada,
                0,
                0,
                p_id_usuario_despacha
            );

        -- 5. Recuperar con BULK COLLECT los detalles recién creados y registrar SALIDA_ACOPIO (-1) con FORALL
        SELECT da.id_det_asignacion,
               da.id_insumo,
               da.cantidad_enviada
          BULK COLLECT INTO v_det_insertados
          FROM detalle_asignacion da
         WHERE da.id_asignacion = p_id_asignacion_out
         ORDER BY da.id_det_asignacion;

        FORALL k IN 1 .. v_det_insertados.COUNT
            INSERT INTO movimiento_inventario (
                tipo_mov,
                id_insumo,
                id_acopio,
                id_albergue,
                cantidad,
                signo,
                id_det_asignacion,
                id_usuario,
                created_by
            ) VALUES (
                'SALIDA_ACOPIO',
                v_det_insertados(k).id_insumo,
                p_id_acopio,
                NULL,
                v_det_insertados(k).cantidad_enviada,
                -1,
                v_det_insertados(k).id_det_asignacion,
                p_id_usuario_despacha,
                p_id_usuario_despacha
            );

        -- 6. Liberar peso y volumen en el punto de acopio
        UPDATE punto_acopio pa
           SET pa.peso_actual_kg    = GREATEST(0, pa.peso_actual_kg - v_peso_desp_kg),
               pa.volumen_actual_m3 = GREATEST(0, pa.volumen_actual_m3 - v_vol_desp_m3)
         WHERE pa.id_acopio = p_id_acopio;

        pkg_auditoria_soporte.sp_finalizar_idempotencia(
            p_id_solicitud     => v_id_solicitud,
            p_id_resultado_ref => p_id_asignacion_out,
            p_estado           => 'COMPLETADA'
        );
    EXCEPTION
        WHEN OTHERS THEN
            IF c_lotes_acopio_fefo%ISOPEN THEN
                CLOSE c_lotes_acopio_fefo;
            END IF;
            ROLLBACK TO sv_inicio_despacho;
            pkg_auditoria_soporte.sp_finalizar_idempotencia(
                p_id_solicitud     => v_id_solicitud,
                p_id_resultado_ref => NULL,
                p_estado           => 'FALLIDA'
            );
            pkg_auditoria_soporte.sp_registrar_log_error(
                p_modulo       => 'PKG_LOGISTICA_MACRO.SP_DESPACHAR_GUIA_ALBERGUE',
                p_codigo_error => SQLCODE,
                p_mensaje      => SQLERRM,
                p_id_usuario   => p_id_usuario_despacha
            );
            RAISE;
    END sp_despachar_guia_albergue;

    PROCEDURE sp_confirmar_recepcion_albergue (
        p_id_asignacion     IN asignacion_albergue.id_asignacion%TYPE,
        p_id_usuario_recibe IN asignacion_albergue.id_usuario_recibe%TYPE,
        p_observacion       IN asignacion_albergue.observacion%TYPE DEFAULT NULL,
        p_recepciones       IN t_recepcion_lotes_in DEFAULT NULL
    ) IS
        TYPE t_mapa_rec IS TABLE OF NUMBER(12,2) INDEX BY PLS_INTEGER;
        v_mapa_rec       t_mapa_rec;
        v_id_albergue    asignacion_albergue.id_albergue%TYPE;
        v_estado_guia    asignacion_albergue.estado%TYPE;
        v_cant_recibida  NUMBER(12,2);
        v_merma_tramo    NUMBER(12,2);
        v_hubo_merma     BOOLEAN := FALSE;
        v_peso_rec_kg    NUMBER(12,2) := 0;
        v_vol_rec_m3     NUMBER(10,2) := 0;
        v_factor_kg      unidad_medida.factor_peso_kg%TYPE;
        v_vol_unit_m3    insumo.volumen_m3%TYPE;
        v_crit_calc      NUMBER(12,2);
        v_min_calc       NUMBER(12,2);
        v_max_def        insumo.stock_max_def%TYPE;
    BEGIN
        SAVEPOINT sv_inicio_recepcion;

        SELECT asg.id_albergue,
               asg.estado
          INTO v_id_albergue,
               v_estado_guia
          FROM asignacion_albergue asg
         WHERE asg.id_asignacion = p_id_asignacion
           FOR UPDATE WAIT 3;

        IF v_estado_guia NOT IN ('DESPACHADA', 'EN_TRANSITO') THEN
            RAISE_APPLICATION_ERROR(
                -20004,
                'La guia id_asignacion=' || TO_CHAR(p_id_asignacion)
                || ' ya fue procesada (estado actual=' || v_estado_guia || ').'
            );
        END IF;

        IF p_recepciones IS NOT NULL AND p_recepciones.COUNT > 0 THEN
            FOR i IN 1 .. p_recepciones.COUNT LOOP
                v_mapa_rec(p_recepciones(i).id_det_asignacion) := p_recepciones(i).cantidad_recibida;
            END LOOP;
        END IF;

        FOR r_det IN (
            SELECT da.id_det_asignacion,
                   da.id_insumo,
                   da.cantidad_enviada
              FROM detalle_asignacion da
             WHERE da.id_asignacion = p_id_asignacion
             ORDER BY da.id_det_asignacion
               FOR UPDATE
        ) LOOP
            IF v_mapa_rec.EXISTS(r_det.id_det_asignacion) THEN
                v_cant_recibida := v_mapa_rec(r_det.id_det_asignacion);
            ELSE
                v_cant_recibida := r_det.cantidad_enviada;
            END IF;

            IF v_cant_recibida < 0 OR v_cant_recibida > r_det.cantidad_enviada THEN
                RAISE_APPLICATION_ERROR(
                    -20006,
                    'Cantidad recibida invalida (' || TO_CHAR(v_cant_recibida)
                    || ') para id_det_asignacion=' || TO_CHAR(r_det.id_det_asignacion)
                );
            END IF;

            v_merma_tramo := r_det.cantidad_enviada - v_cant_recibida;
            IF v_merma_tramo > 0 THEN
                v_hubo_merma := TRUE;
            END IF;

            -- 1. Actualizar lote disponible en el albergue
            UPDATE detalle_asignacion da
               SET da.cantidad_recibida   = v_cant_recibida,
                   da.cantidad_disponible = v_cant_recibida
             WHERE da.id_det_asignacion   = r_det.id_det_asignacion;

            -- 2. Obtener propiedades logísticas del insumo
            SELECT um.factor_peso_kg,
                   ins.volumen_m3,
                   ins.stock_max_def
              INTO v_factor_kg,
                   v_vol_unit_m3,
                   v_max_def
              FROM insumo ins
              INNER JOIN unidad_medida um
                  ON um.id_unidad = ins.id_unidad
             WHERE ins.id_insumo = r_det.id_insumo;

            v_peso_rec_kg := v_peso_rec_kg + ROUND(v_cant_recibida * v_factor_kg, 2);
            v_vol_rec_m3  := v_vol_rec_m3  + ROUND(v_cant_recibida * v_vol_unit_m3, 2);

            -- 3. Incrementar stock_albergue (dispara automáticamente trg_comp_stock_semaforo)
            IF v_cant_recibida > 0 THEN
                v_crit_calc := fn_calcular_umbral_albergue(v_id_albergue, r_det.id_insumo, 'CRITICO');
                v_min_calc  := fn_calcular_umbral_albergue(v_id_albergue, r_det.id_insumo, 'MINIMO');

                MERGE INTO stock_albergue sa
                USING (
                    SELECT v_id_albergue   AS id_albergue,
                           r_det.id_insumo AS id_insumo,
                           v_cant_recibida AS cantidad
                      FROM dual
                ) src
                ON (sa.id_albergue = src.id_albergue AND sa.id_insumo = src.id_insumo)
                WHEN MATCHED THEN
                    UPDATE SET
                        sa.stock_maximo = GREATEST(sa.stock_maximo, sa.stock_actual + src.cantidad, sa.stock_minimo),
                        sa.stock_actual = sa.stock_actual + src.cantidad
                WHEN NOT MATCHED THEN
                    INSERT (
                        id_albergue,
                        id_insumo,
                        stock_actual,
                        stock_critico,
                        stock_minimo,
                        stock_maximo,
                        created_by
                    ) VALUES (
                        src.id_albergue,
                        src.id_insumo,
                        src.cantidad,
                        v_crit_calc,
                        v_min_calc,
                        GREATEST(v_max_def * 2, v_min_calc * 2, src.cantidad * 2),
                        p_id_usuario_recibe
                    );

                -- 4. Asentar ENTRADA_ALBERGUE (+1) en el Kardex
                INSERT INTO movimiento_inventario (
                    tipo_mov,
                    id_insumo,
                    id_acopio,
                    id_albergue,
                    cantidad,
                    signo,
                    id_det_asignacion,
                    id_usuario,
                    created_by
                ) VALUES (
                    'ENTRADA_ALBERGUE',
                    r_det.id_insumo,
                    NULL,
                    v_id_albergue,
                    v_cant_recibida,
                    1,
                    r_det.id_det_asignacion,
                    p_id_usuario_recibe,
                    p_id_usuario_recibe
                );
            END IF;

            -- 5. Si hubo merma de transporte, registrar asiento MERMA (-1) vinculado a id_det_asignacion
            IF v_merma_tramo > 0 THEN
                INSERT INTO movimiento_inventario (
                    tipo_mov,
                    id_insumo,
                    id_acopio,
                    id_albergue,
                    cantidad,
                    signo,
                    id_det_asignacion,
                    id_usuario,
                    created_by
                ) VALUES (
                    'MERMA',
                    r_det.id_insumo,
                    NULL,
                    v_id_albergue,
                    v_merma_tramo,
                    -1,
                    r_det.id_det_asignacion,
                    p_id_usuario_recibe,
                    p_id_usuario_recibe
                );
            END IF;
        END LOOP;

        -- 6. Validar capacidad del albergue e incrementar peso/volumen ocupados
        IF fn_disponibilidad_fisica_almacen('ALBERGUE', v_id_albergue, v_peso_rec_kg, v_vol_rec_m3) = 0 THEN
            RAISE_APPLICATION_ERROR(
                pkg_auditoria_soporte.c_err_capacidad_excedida,
                'Capacidad de almacen excedida al confirmar recepcion en id_albergue=' || TO_CHAR(v_id_albergue)
            );
        END IF;

        UPDATE albergue al
           SET al.peso_actual_kg    = al.peso_actual_kg + v_peso_rec_kg,
               al.volumen_actual_m3 = al.volumen_actual_m3 + v_vol_rec_m3
         WHERE al.id_albergue = v_id_albergue;

        -- 7. Actualizar estado de la guía
        UPDATE asignacion_albergue asg
           SET asg.estado            = CASE WHEN v_hubo_merma THEN 'RECIBIDA_CON_MERMA' ELSE 'RECIBIDA' END,
               asg.fecha_recepcion   = SYSTIMESTAMP,
               asg.id_usuario_recibe = p_id_usuario_recibe,
               asg.observacion       = NVL(p_observacion, asg.observacion),
               asg.updated_at        = SYSTIMESTAMP
         WHERE asg.id_asignacion     = p_id_asignacion;

    EXCEPTION
        WHEN OTHERS THEN
            ROLLBACK TO sv_inicio_recepcion;
            pkg_auditoria_soporte.sp_registrar_log_error(
                p_modulo       => 'PKG_LOGISTICA_MACRO.SP_CONFIRMAR_RECEPCION_ALBERGUE',
                p_codigo_error => SQLCODE,
                p_mensaje      => SQLERRM,
                p_id_usuario   => p_id_usuario_recibe
            );
            RAISE;
    END sp_confirmar_recepcion_albergue;

END pkg_logistica_macro;
/

-- =============================================================================
-- PAQUETE 3: pkg_distribucion_humanitaria (ESPECIFICACIÓN)
-- Propósito: Entregas familiares con consumo FEFO en albergue y bloqueo
--            antifraude masivo (BULK COLLECT + FORALL en beneficio_persona),
--            consumo de olla común y anulación con contra-asiento en Kardex.
-- =============================================================================
CREATE OR REPLACE PACKAGE pkg_distribucion_humanitaria AS

    -- Record y colección para ítems de entrega familiar o consumo de olla común
    TYPE r_item_distribucion_in IS RECORD (
        id_insumo detalle_entrega.id_insumo%TYPE,
        cantidad  detalle_entrega.cantidad%TYPE
    );
    TYPE t_items_distribucion_in IS TABLE OF r_item_distribucion_in;

    -- Colección de IDs de integrantes beneficiados en un turno de olla común
    TYPE t_ids_integrantes_in IS TABLE OF integrante.id_integrante%TYPE;

    -- 1. Registra una entrega familiar consumiendo lotes por FEFO y candado antifraude con FORALL
    PROCEDURE sp_registrar_entrega_familiar (
        p_id_empadronamiento     IN  entrega.id_empadronamiento%TYPE,
        p_id_ciclo               IN  entrega.id_ciclo%TYPE,
        p_id_integrante_receptor IN  entrega.id_integrante_receptor%TYPE,
        p_tipo_entrega           IN  entrega.tipo_entrega%TYPE,
        p_id_usuario             IN  entrega.id_usuario%TYPE,
        p_observacion            IN  entrega.observacion%TYPE DEFAULT NULL,
        p_items                  IN  t_items_distribucion_in,
        p_clave_idempot          IN  solicitud_operacion.clave_idempot%TYPE DEFAULT NULL,
        p_id_entrega_out         OUT entrega.id_entrega%TYPE
    );

    -- 2. Registra el consumo de olla común por turno con FEFO y candado en beneficio_persona
    PROCEDURE sp_registrar_consumo_olla_comun (
        p_id_albergue         IN  consumo_interno.id_albergue%TYPE,
        p_id_ciclo            IN  consumo_interno.id_ciclo%TYPE,
        p_turno_olla          IN  consumo_interno.turno_olla%TYPE,
        p_raciones_preparadas IN  consumo_interno.raciones_preparadas%TYPE,
        p_id_usuario          IN  consumo_interno.id_usuario%TYPE,
        p_observacion         IN  consumo_interno.observacion%TYPE DEFAULT NULL,
        p_items               IN  t_items_distribucion_in,
        p_beneficiarios       IN  t_ids_integrantes_in DEFAULT NULL,
        p_clave_idempot       IN  solicitud_operacion.clave_idempot%TYPE DEFAULT NULL,
        p_id_consumo_out      OUT consumo_interno.id_consumo%TYPE
    );

    -- 3. Anula una entrega válida restituyendo lotes, stock, beneficios y contra-asiento AJUSTE (+1)
    PROCEDURE sp_anular_entrega (
        p_id_entrega        IN entrega.id_entrega%TYPE,
        p_id_usuario_anula  IN usuario.id_usuario%TYPE,
        p_motivo_anulacion  IN VARCHAR2
    );

END pkg_distribucion_humanitaria;
/

-- =============================================================================
-- PAQUETE 3: pkg_distribucion_humanitaria (CUERPO)
-- =============================================================================
CREATE OR REPLACE PACKAGE BODY pkg_distribucion_humanitaria AS

    -- Cursor Explícito FEFO sobre lotes de detalle_asignacion disponibles en el albergue
    CURSOR c_lotes_albergue_fefo (
        cp_id_albergue NUMBER,
        cp_id_insumo   NUMBER
    ) IS
        SELECT da.id_det_asignacion,
               da.id_det_donacion,
               da.cantidad_disponible,
               dd.nro_lote,
               dd.fecha_vencimiento
          FROM detalle_asignacion da
          INNER JOIN detalle_donacion dd
              ON dd.id_det_donacion = da.id_det_donacion
             AND dd.id_acopio       = da.id_acopio
             AND dd.id_insumo       = da.id_insumo
         WHERE da.id_albergue         = cp_id_albergue
           AND da.id_insumo           = cp_id_insumo
           AND da.cantidad_disponible > 0
           AND dd.estado_lote         = 'APTO'
           AND (dd.fecha_vencimiento IS NULL OR TRUNC(dd.fecha_vencimiento) >= TRUNC(SYSDATE))
         ORDER BY dd.fecha_vencimiento ASC NULLS LAST,
                  da.id_det_asignacion ASC
           FOR UPDATE OF da.cantidad_disponible WAIT 3;

    PROCEDURE sp_registrar_entrega_familiar (
        p_id_empadronamiento     IN  entrega.id_empadronamiento%TYPE,
        p_id_ciclo               IN  entrega.id_ciclo%TYPE,
        p_id_integrante_receptor IN  entrega.id_integrante_receptor%TYPE,
        p_tipo_entrega           IN  entrega.tipo_entrega%TYPE,
        p_id_usuario             IN  entrega.id_usuario%TYPE,
        p_observacion            IN  entrega.observacion%TYPE DEFAULT NULL,
        p_items                  IN  t_items_distribucion_in,
        p_clave_idempot          IN  solicitud_operacion.clave_idempot%TYPE DEFAULT NULL,
        p_id_entrega_out         OUT entrega.id_entrega%TYPE
    ) IS
        TYPE r_tramo_dist IS RECORD (
            id_det_entrega    distribucion_lote.id_det_entrega%TYPE,
            id_det_asignacion distribucion_lote.id_det_asignacion%TYPE,
            id_insumo         distribucion_lote.id_insumo%TYPE,
            cantidad          distribucion_lote.cantidad%TYPE
        );
        TYPE t_tramos_dist IS TABLE OF r_tramo_dist INDEX BY PLS_INTEGER;
        TYPE t_ids_miembros IS TABLE OF integrante.id_integrante%TYPE;

        v_tramos         t_tramos_dist;
        v_idx_tramo      PLS_INTEGER := 0;
        v_miembros       t_ids_miembros;
        v_id_solicitud   solicitud_operacion.id_solicitud%TYPE;
        v_id_familia     empadronamiento.id_familia%TYPE;
        v_id_albergue    empadronamiento.id_albergue%TYPE;
        v_id_emergencia  empadronamiento.id_emergencia%TYPE;
        v_estado_empad   empadronamiento.estado_empad%TYPE;
        v_es_autorizado  integrante.es_receptor_autorizado%TYPE;
        v_id_det_entrega detalle_entrega.id_det_entrega%TYPE;
        v_pendiente      NUMBER(12,2);
        v_tomar          NUMBER(12,2);
        v_lote_alb       c_lotes_albergue_fefo%ROWTYPE;
        v_peso_sal_kg    NUMBER(12,2) := 0;
        v_vol_sal_m3     NUMBER(10,2) := 0;
        v_factor_kg      unidad_medida.factor_peso_kg%TYPE;
        v_vol_unit_m3    insumo.volumen_m3%TYPE;
    BEGIN
        pkg_auditoria_soporte.sp_iniciar_idempotencia(
            p_id_usuario     => p_id_usuario,
            p_tipo_operacion => 'REGISTRO_ENTREGA',
            p_clave_idempot  => p_clave_idempot,
            p_hash_payload   => TO_CHAR(p_id_empadronamiento) || '-' || TO_CHAR(p_id_ciclo),
            p_id_solicitud   => v_id_solicitud
        );

        SAVEPOINT sv_inicio_entrega;

        -- 1. Obtener contexto del empadronamiento activo
        SELECT emp.id_familia,
               emp.id_albergue,
               emp.id_emergencia,
               emp.estado_empad
          INTO v_id_familia,
               v_id_albergue,
               v_id_emergencia,
               v_estado_empad
          FROM empadronamiento emp
         WHERE emp.id_empadronamiento = p_id_empadronamiento
           FOR UPDATE WAIT 3;

        IF v_estado_empad <> 'ACTIVO' THEN
            RAISE_APPLICATION_ERROR(-20003, 'El empadronamiento no se encuentra ACTIVO.');
        END IF;

        -- 2. Validar elegibilidad antifraude del ciclo mediante fn_verificar_elegibilidad_ciclo
        IF fn_verificar_elegibilidad_ciclo(v_id_familia, p_id_ciclo) = 0 THEN
            RAISE_APPLICATION_ERROR(
                pkg_auditoria_soporte.c_err_doble_beneficio,
                'ANTIFRAUDE (-20003): La familia id_familia=' || TO_CHAR(v_id_familia)
                || ' o uno de sus integrantes activos ya recibio beneficio VIGENTE en el ciclo id_ciclo='
                || TO_CHAR(p_id_ciclo) || '.'
            );
        END IF;

        -- 3. Validar que el receptor pertenezca a la familia, esté ACTIVO y sea receptor autorizado
        SELECT i.es_receptor_autorizado
          INTO v_es_autorizado
          FROM integrante i
         WHERE i.id_integrante = p_id_integrante_receptor
           AND i.id_familia    = v_id_familia
           AND i.estado        = 'ACTIVO';

        IF v_es_autorizado = 0 THEN
            RAISE_APPLICATION_ERROR(
                pkg_auditoria_soporte.c_err_doble_beneficio,
                'El integrante receptor id_integrante=' || TO_CHAR(p_id_integrante_receptor)
                || ' no esta habilitado como receptor autorizado de la familia.'
            );
        END IF;

        -- 4. Insertar cabecera de entrega
        INSERT INTO entrega (
            id_empadronamiento,
            id_familia,
            id_albergue,
            id_emergencia,
            id_ciclo,
            id_integrante_receptor,
            tipo_entrega,
            fecha_entrega,
            estado,
            id_usuario,
            observacion,
            created_by
        ) VALUES (
            p_id_empadronamiento,
            v_id_familia,
            v_id_albergue,
            v_id_emergencia,
            p_id_ciclo,
            p_id_integrante_receptor,
            p_tipo_entrega,
            SYSTIMESTAMP,
            'VALIDA',
            p_id_usuario,
            p_observacion,
            p_id_usuario
        ) RETURNING id_entrega INTO p_id_entrega_out;

        -- 5. Procesar cada ítem solicitado consumiendo lotes del albergue por FEFO
        FOR i IN 1 .. p_items.COUNT LOOP
            INSERT INTO detalle_entrega (
                id_entrega,
                id_albergue,
                id_insumo,
                cantidad,
                created_by
            ) VALUES (
                p_id_entrega_out,
                v_id_albergue,
                p_items(i).id_insumo,
                p_items(i).cantidad,
                p_id_usuario
            ) RETURNING id_det_entrega INTO v_id_det_entrega;

            v_pendiente := p_items(i).cantidad;

            OPEN c_lotes_albergue_fefo(v_id_albergue, p_items(i).id_insumo);
            WHILE v_pendiente > 0 LOOP
                FETCH c_lotes_albergue_fefo INTO v_lote_alb;
                EXIT WHEN c_lotes_albergue_fefo%NOTFOUND;

                v_tomar := LEAST(v_pendiente, v_lote_alb.cantidad_disponible);

                UPDATE detalle_asignacion da
                   SET da.cantidad_disponible = da.cantidad_disponible - v_tomar
                 WHERE da.id_det_asignacion   = v_lote_alb.id_det_asignacion;

                v_idx_tramo := v_idx_tramo + 1;
                v_tramos(v_idx_tramo).id_det_entrega    := v_id_det_entrega;
                v_tramos(v_idx_tramo).id_det_asignacion := v_lote_alb.id_det_asignacion;
                v_tramos(v_idx_tramo).id_insumo         := p_items(i).id_insumo;
                v_tramos(v_idx_tramo).cantidad          := v_tomar;

                v_pendiente := v_pendiente - v_tomar;
            END LOOP;
            CLOSE c_lotes_albergue_fefo;

            IF v_pendiente > 0 THEN
                RAISE_APPLICATION_ERROR(
                    pkg_auditoria_soporte.c_err_stock_fefo_insuficiente,
                    'Stock FEFO insuficiente en id_albergue=' || TO_CHAR(v_id_albergue)
                    || ' para el insumo=' || TO_CHAR(p_items(i).id_insumo)
                    || ' (faltante=' || TO_CHAR(v_pendiente) || ').'
                );
            END IF;

            -- Descontar stock_albergue (dispara trg_comp_stock_semaforo)
            UPDATE stock_albergue sa
               SET sa.stock_actual = sa.stock_actual - p_items(i).cantidad
             WHERE sa.id_albergue  = v_id_albergue
               AND sa.id_insumo    = p_items(i).id_insumo;

            -- Asiento en el Kardex (-1 SALIDA_ENTREGA)
            INSERT INTO movimiento_inventario (
                tipo_mov,
                id_insumo,
                id_acopio,
                id_albergue,
                cantidad,
                signo,
                id_det_entrega,
                id_usuario,
                created_by
            ) VALUES (
                'SALIDA_ENTREGA',
                p_items(i).id_insumo,
                NULL,
                v_id_albergue,
                p_items(i).cantidad,
                -1,
                v_id_det_entrega,
                p_id_usuario,
                p_id_usuario
            );

            SELECT um.factor_peso_kg,
                   ins.volumen_m3
              INTO v_factor_kg,
                   v_vol_unit_m3
              FROM insumo ins
              INNER JOIN unidad_medida um
                  ON um.id_unidad = ins.id_unidad
             WHERE ins.id_insumo = p_items(i).id_insumo;

            v_peso_sal_kg := v_peso_sal_kg + ROUND(p_items(i).cantidad * v_factor_kg, 2);
            v_vol_sal_m3  := v_vol_sal_m3  + ROUND(p_items(i).cantidad * v_vol_unit_m3, 2);
        END LOOP;

        -- 6. Insertar en bloque con FORALL la trazabilidad FEFO en distribucion_lote
        FORALL k IN 1 .. v_tramos.COUNT
            INSERT INTO distribucion_lote (
                id_det_entrega,
                id_det_consumo,
                id_det_asignacion,
                id_albergue,
                id_insumo,
                cantidad,
                created_by
            ) VALUES (
                v_tramos(k).id_det_entrega,
                NULL,
                v_tramos(k).id_det_asignacion,
                v_id_albergue,
                v_tramos(k).id_insumo,
                v_tramos(k).cantidad,
                p_id_usuario
            );

        -- 7. Obtener con BULK COLLECT a todos los integrantes activos y sellar con FORALL en beneficio_persona
        SELECT i.id_integrante
          BULK COLLECT INTO v_miembros
          FROM integrante i
         WHERE i.id_familia = v_id_familia
           AND i.estado     = 'ACTIVO'
         ORDER BY i.id_integrante;

        FORALL m IN 1 .. v_miembros.COUNT
            INSERT INTO beneficio_persona (
                id_integrante,
                id_familia,
                id_ciclo,
                id_entrega,
                id_consumo,
                estado,
                fecha_registro,
                created_by
            ) VALUES (
                v_miembros(m),
                v_id_familia,
                p_id_ciclo,
                p_id_entrega_out,
                NULL,
                'VIGENTE',
                SYSTIMESTAMP,
                p_id_usuario
            );

        -- 8. Actualizar estado de atención del empadronamiento y liberar peso/volumen del almacén
        UPDATE empadronamiento emp
           SET emp.estado_ayuda = 'ATENDIDO',
               emp.updated_at   = SYSTIMESTAMP
         WHERE emp.id_empadronamiento = p_id_empadronamiento;

        UPDATE albergue al
           SET al.peso_actual_kg    = GREATEST(0, al.peso_actual_kg - v_peso_sal_kg),
               al.volumen_actual_m3 = GREATEST(0, al.volumen_actual_m3 - v_vol_sal_m3)
         WHERE al.id_albergue = v_id_albergue;

        pkg_auditoria_soporte.sp_finalizar_idempotencia(
            p_id_solicitud     => v_id_solicitud,
            p_id_resultado_ref => p_id_entrega_out,
            p_estado           => 'COMPLETADA'
        );
    EXCEPTION
        WHEN DUP_VAL_ON_INDEX THEN
            IF c_lotes_albergue_fefo%ISOPEN THEN
                CLOSE c_lotes_albergue_fefo;
            END IF;
            ROLLBACK TO sv_inicio_entrega;
            pkg_auditoria_soporte.sp_finalizar_idempotencia(
                p_id_solicitud     => v_id_solicitud,
                p_id_resultado_ref => NULL,
                p_estado           => 'FALLIDA'
            );
            pkg_auditoria_soporte.sp_registrar_log_error(
                p_modulo       => 'PKG_DISTRIBUCION_HUMANITARIA.SP_REGISTRAR_ENTREGA_FAMILIAR',
                p_codigo_error => pkg_auditoria_soporte.c_err_doble_beneficio,
                p_mensaje      => 'Intento de doble beneficio bloqueado por indice unico: ' || SQLERRM,
                p_id_usuario   => p_id_usuario
            );
            RAISE_APPLICATION_ERROR(
                pkg_auditoria_soporte.c_err_doble_beneficio,
                'ANTIFRAUDE (-20003): Intento de doble beneficio o doble entrega diaria detectado.'
            );
        WHEN OTHERS THEN
            IF c_lotes_albergue_fefo%ISOPEN THEN
                CLOSE c_lotes_albergue_fefo;
            END IF;
            ROLLBACK TO sv_inicio_entrega;
            pkg_auditoria_soporte.sp_finalizar_idempotencia(
                p_id_solicitud     => v_id_solicitud,
                p_id_resultado_ref => NULL,
                p_estado           => 'FALLIDA'
            );
            pkg_auditoria_soporte.sp_registrar_log_error(
                p_modulo       => 'PKG_DISTRIBUCION_HUMANITARIA.SP_REGISTRAR_ENTREGA_FAMILIAR',
                p_codigo_error => SQLCODE,
                p_mensaje      => SQLERRM,
                p_id_usuario   => p_id_usuario
            );
            RAISE;
    END sp_registrar_entrega_familiar;

    PROCEDURE sp_registrar_consumo_olla_comun (
        p_id_albergue         IN  consumo_interno.id_albergue%TYPE,
        p_id_ciclo            IN  consumo_interno.id_ciclo%TYPE,
        p_turno_olla          IN  consumo_interno.turno_olla%TYPE,
        p_raciones_preparadas IN  consumo_interno.raciones_preparadas%TYPE,
        p_id_usuario          IN  consumo_interno.id_usuario%TYPE,
        p_observacion         IN  consumo_interno.observacion%TYPE DEFAULT NULL,
        p_items               IN  t_items_distribucion_in,
        p_beneficiarios       IN  t_ids_integrantes_in DEFAULT NULL,
        p_clave_idempot       IN  solicitud_operacion.clave_idempot%TYPE DEFAULT NULL,
        p_id_consumo_out      OUT consumo_interno.id_consumo%TYPE
    ) IS
        TYPE r_tramo_olla IS RECORD (
            id_det_consumo    distribucion_lote.id_det_consumo%TYPE,
            id_det_asignacion distribucion_lote.id_det_asignacion%TYPE,
            id_insumo         distribucion_lote.id_insumo%TYPE,
            cantidad          distribucion_lote.cantidad%TYPE
        );
        TYPE t_tramos_olla IS TABLE OF r_tramo_olla INDEX BY PLS_INTEGER;

        TYPE r_ben_olla IS RECORD (
            id_integrante integrante.id_integrante%TYPE,
            id_familia    integrante.id_familia%TYPE
        );
        TYPE t_bens_olla IS TABLE OF r_ben_olla INDEX BY PLS_INTEGER;

        v_tramos         t_tramos_olla;
        v_idx_tramo      PLS_INTEGER := 0;
        v_bens           t_bens_olla;
        v_id_solicitud   solicitud_operacion.id_solicitud%TYPE;
        v_id_emergencia  albergue.id_emergencia%TYPE;
        v_tiene_olla     albergue.tiene_olla_comun%TYPE;
        v_apto_olla      insumo.apto_olla_comun%TYPE;
        v_id_det_consumo detalle_consumo.id_det_consumo%TYPE;
        v_pendiente      NUMBER(12,2);
        v_tomar          NUMBER(12,2);
        v_lote_alb       c_lotes_albergue_fefo%ROWTYPE;
        v_peso_sal_kg    NUMBER(12,2) := 0;
        v_vol_sal_m3     NUMBER(10,2) := 0;
        v_factor_kg      unidad_medida.factor_peso_kg%TYPE;
        v_vol_unit_m3    insumo.volumen_m3%TYPE;
        v_id_fam_ben     integrante.id_familia%TYPE;
    BEGIN
        pkg_auditoria_soporte.sp_iniciar_idempotencia(
            p_id_usuario     => p_id_usuario,
            p_tipo_operacion => 'CONSUMO_OLLA',
            p_clave_idempot  => p_clave_idempot,
            p_hash_payload   => TO_CHAR(p_id_albergue) || '-' || TO_CHAR(p_id_ciclo) || '-' || p_turno_olla,
            p_id_solicitud   => v_id_solicitud
        );

        SAVEPOINT sv_inicio_olla;

        SELECT al.id_emergencia,
               al.tiene_olla_comun
          INTO v_id_emergencia,
               v_tiene_olla
          FROM albergue al
         WHERE al.id_albergue = p_id_albergue;

        IF v_tiene_olla = 0 THEN
            RAISE_APPLICATION_ERROR(-20006, 'El albergue indicado no tiene habilitada olla comun.');
        END IF;

        -- 1. Validar que todos los insumos sean apto_olla_comun = 1
        FOR i IN 1 .. p_items.COUNT LOOP
            SELECT ins.apto_olla_comun,
                   um.factor_peso_kg,
                   ins.volumen_m3
              INTO v_apto_olla,
                   v_factor_kg,
                   v_vol_unit_m3
              FROM insumo ins
              INNER JOIN unidad_medida um
                  ON um.id_unidad = ins.id_unidad
             WHERE ins.id_insumo = p_items(i).id_insumo;

            IF v_apto_olla = 0 THEN
                RAISE_APPLICATION_ERROR(
                    pkg_auditoria_soporte.c_err_lote_bloqueado_vencido,
                    'El insumo id_insumo=' || TO_CHAR(p_items(i).id_insumo)
                    || ' tiene apto_olla_comun = 0 y no puede consumirse en olla comun.'
                );
            END IF;

            v_peso_sal_kg := v_peso_sal_kg + ROUND(p_items(i).cantidad * v_factor_kg, 2);
            v_vol_sal_m3  := v_vol_sal_m3  + ROUND(p_items(i).cantidad * v_vol_unit_m3, 2);
        END LOOP;

        -- 2. Insertar cabecera en consumo_interno
        INSERT INTO consumo_interno (
            id_albergue,
            id_emergencia,
            id_ciclo,
            tipo_consumo,
            turno_olla,
            raciones_preparadas,
            fecha_consumo,
            estado,
            id_usuario,
            observacion,
            created_by
        ) VALUES (
            p_id_albergue,
            v_id_emergencia,
            p_id_ciclo,
            'OLLA_COMUN',
            p_turno_olla,
            p_raciones_preparadas,
            SYSTIMESTAMP,
            'VALIDO',
            p_id_usuario,
            p_observacion,
            p_id_usuario
        ) RETURNING id_consumo INTO p_id_consumo_out;

        -- 3. Consumir lotes del albergue por FEFO para cada ingrediente
        FOR i IN 1 .. p_items.COUNT LOOP
            INSERT INTO detalle_consumo (
                id_consumo,
                id_albergue,
                id_insumo,
                cantidad,
                created_by
            ) VALUES (
                p_id_consumo_out,
                p_id_albergue,
                p_items(i).id_insumo,
                p_items(i).cantidad,
                p_id_usuario
            ) RETURNING id_det_consumo INTO v_id_det_consumo;

            v_pendiente := p_items(i).cantidad;

            OPEN c_lotes_albergue_fefo(p_id_albergue, p_items(i).id_insumo);
            WHILE v_pendiente > 0 LOOP
                FETCH c_lotes_albergue_fefo INTO v_lote_alb;
                EXIT WHEN c_lotes_albergue_fefo%NOTFOUND;

                v_tomar := LEAST(v_pendiente, v_lote_alb.cantidad_disponible);

                UPDATE detalle_asignacion da
                   SET da.cantidad_disponible = da.cantidad_disponible - v_tomar
                 WHERE da.id_det_asignacion   = v_lote_alb.id_det_asignacion;

                v_idx_tramo := v_idx_tramo + 1;
                v_tramos(v_idx_tramo).id_det_consumo    := v_id_det_consumo;
                v_tramos(v_idx_tramo).id_det_asignacion := v_lote_alb.id_det_asignacion;
                v_tramos(v_idx_tramo).id_insumo         := p_items(i).id_insumo;
                v_tramos(v_idx_tramo).cantidad          := v_tomar;

                v_pendiente := v_pendiente - v_tomar;
            END LOOP;
            CLOSE c_lotes_albergue_fefo;

            IF v_pendiente > 0 THEN
                RAISE_APPLICATION_ERROR(
                    pkg_auditoria_soporte.c_err_stock_fefo_insuficiente,
                    'Stock FEFO insuficiente para olla comun en id_albergue='
                    || TO_CHAR(p_id_albergue) || ', id_insumo=' || TO_CHAR(p_items(i).id_insumo)
                );
            END IF;

            UPDATE stock_albergue sa
               SET sa.stock_actual = sa.stock_actual - p_items(i).cantidad
             WHERE sa.id_albergue  = p_id_albergue
               AND sa.id_insumo    = p_items(i).id_insumo;

            -- Asiento en el Kardex (-1 SALIDA_OLLA)
            INSERT INTO movimiento_inventario (
                tipo_mov,
                id_insumo,
                id_acopio,
                id_albergue,
                cantidad,
                signo,
                id_det_consumo,
                id_usuario,
                created_by
            ) VALUES (
                'SALIDA_OLLA',
                p_items(i).id_insumo,
                NULL,
                p_id_albergue,
                p_items(i).cantidad,
                -1,
                v_id_det_consumo,
                p_id_usuario,
                p_id_usuario
            );
        END LOOP;

        -- 4. Insertar con FORALL la trazabilidad de lotes consumidos en la olla común
        FORALL k IN 1 .. v_tramos.COUNT
            INSERT INTO distribucion_lote (
                id_det_entrega,
                id_det_consumo,
                id_det_asignacion,
                id_albergue,
                id_insumo,
                cantidad,
                created_by
            ) VALUES (
                NULL,
                v_tramos(k).id_det_consumo,
                v_tramos(k).id_det_asignacion,
                p_id_albergue,
                v_tramos(k).id_insumo,
                v_tramos(k).cantidad,
                p_id_usuario
            );

        -- 5. Si se enviaron beneficiarios nominales, registrar sus raciones con FORALL en beneficio_persona
        IF p_beneficiarios IS NOT NULL AND p_beneficiarios.COUNT > 0 THEN
            FOR b IN 1 .. p_beneficiarios.COUNT LOOP
                SELECT i.id_familia
                  INTO v_id_fam_ben
                  FROM integrante i
                 WHERE i.id_integrante = p_beneficiarios(b);

                v_bens(b).id_integrante := p_beneficiarios(b);
                v_bens(b).id_familia    := v_id_fam_ben;
            END LOOP;

            FORALL b IN 1 .. v_bens.COUNT
                INSERT INTO beneficio_persona (
                    id_integrante,
                    id_familia,
                    id_ciclo,
                    id_entrega,
                    id_consumo,
                    estado,
                    fecha_registro,
                    created_by
                ) VALUES (
                    v_bens(b).id_integrante,
                    v_bens(b).id_familia,
                    p_id_ciclo,
                    NULL,
                    p_id_consumo_out,
                    'VIGENTE',
                    SYSTIMESTAMP,
                    p_id_usuario
                );
        END IF;

        UPDATE albergue al
           SET al.peso_actual_kg    = GREATEST(0, al.peso_actual_kg - v_peso_sal_kg),
               al.volumen_actual_m3 = GREATEST(0, al.volumen_actual_m3 - v_vol_sal_m3)
         WHERE al.id_albergue = p_id_albergue;

        pkg_auditoria_soporte.sp_finalizar_idempotencia(
            p_id_solicitud     => v_id_solicitud,
            p_id_resultado_ref => p_id_consumo_out,
            p_estado           => 'COMPLETADA'
        );
    EXCEPTION
        WHEN OTHERS THEN
            IF c_lotes_albergue_fefo%ISOPEN THEN
                CLOSE c_lotes_albergue_fefo;
            END IF;
            ROLLBACK TO sv_inicio_olla;
            pkg_auditoria_soporte.sp_finalizar_idempotencia(
                p_id_solicitud     => v_id_solicitud,
                p_id_resultado_ref => NULL,
                p_estado           => 'FALLIDA'
            );
            pkg_auditoria_soporte.sp_registrar_log_error(
                p_modulo       => 'PKG_DISTRIBUCION_HUMANITARIA.SP_REGISTRAR_CONSUMO_OLLA_COMUN',
                p_codigo_error => SQLCODE,
                p_mensaje      => SQLERRM,
                p_id_usuario   => p_id_usuario
            );
            RAISE;
    END sp_registrar_consumo_olla_comun;

    PROCEDURE sp_anular_entrega (
        p_id_entrega        IN entrega.id_entrega%TYPE,
        p_id_usuario_anula  IN usuario.id_usuario%TYPE,
        p_motivo_anulacion  IN VARCHAR2
    ) IS
        v_id_albergue        entrega.id_albergue%TYPE;
        v_id_empadronamiento entrega.id_empadronamiento%TYPE;
        v_estado_actual      entrega.estado%TYPE;
        v_peso_rest_kg       NUMBER(12,2) := 0;
        v_vol_rest_m3        NUMBER(10,2) := 0;
        v_factor_kg          unidad_medida.factor_peso_kg%TYPE;
        v_vol_unit_m3        insumo.volumen_m3%TYPE;
    BEGIN
        SAVEPOINT sv_anular_entrega;

        SELECT ent.id_albergue,
               ent.id_empadronamiento,
               ent.estado
          INTO v_id_albergue,
               v_id_empadronamiento,
               v_estado_actual
          FROM entrega ent
         WHERE ent.id_entrega = p_id_entrega
           FOR UPDATE WAIT 3;

        IF v_estado_actual = 'ANULADA' THEN
            RAISE_APPLICATION_ERROR(-20004, 'La entrega id_entrega=' || TO_CHAR(p_id_entrega) || ' ya se encuentra ANULADA.');
        END IF;

        -- 1. Marcar entrega como ANULADA (libera índice funcional uq_ent_familia_dia)
        UPDATE entrega ent
           SET ent.estado      = 'ANULADA',
               ent.observacion = SUBSTR(NVL(ent.observacion, '') || ' | ANULADA: ' || p_motivo_anulacion, 1, 255),
               ent.updated_at  = SYSTIMESTAMP
         WHERE ent.id_entrega  = p_id_entrega;

        -- 2. Anular candados en beneficio_persona (libera índice funcional uq_ben_int_ciclo)
        UPDATE beneficio_persona bp
           SET bp.estado     = 'ANULADO',
               bp.updated_at = SYSTIMESTAMP
         WHERE bp.id_entrega = p_id_entrega
           AND bp.estado     = 'VIGENTE';

        -- 3. Restituir saldo disponible a cada lote de detalle_asignacion desde distribucion_lote
        FOR r_tramo IN (
            SELECT dl.id_det_asignacion,
                   dl.id_insumo,
                   dl.cantidad
              FROM distribucion_lote dl
              INNER JOIN detalle_entrega de
                  ON de.id_det_entrega = dl.id_det_entrega
                 AND de.id_albergue    = dl.id_albergue
                 AND de.id_insumo      = dl.id_insumo
             WHERE de.id_entrega = p_id_entrega
        ) LOOP
            UPDATE detalle_asignacion da
               SET da.cantidad_disponible = da.cantidad_disponible + r_tramo.cantidad
             WHERE da.id_det_asignacion   = r_tramo.id_det_asignacion;
        END LOOP;

        -- 4. Restituir stock_albergue y generar contra-asiento inmutable 'AJUSTE' (+1) en el Kardex
        FOR r_det IN (
            SELECT de.id_insumo,
                   de.cantidad
              FROM detalle_entrega de
             WHERE de.id_entrega = p_id_entrega
        ) LOOP
            UPDATE stock_albergue sa
               SET sa.stock_actual = sa.stock_actual + r_det.cantidad
             WHERE sa.id_albergue  = v_id_albergue
               AND sa.id_insumo    = r_det.id_insumo;

            -- Nota: ck_mov_coherencia exige que tipo_mov = 'AJUSTE' tenga las 4 FKs de detalle en NULL
            INSERT INTO movimiento_inventario (
                tipo_mov,
                id_insumo,
                id_acopio,
                id_albergue,
                cantidad,
                signo,
                id_det_donacion,
                id_det_asignacion,
                id_det_entrega,
                id_det_consumo,
                id_usuario,
                created_by
            ) VALUES (
                'AJUSTE',
                r_det.id_insumo,
                NULL,
                v_id_albergue,
                r_det.cantidad,
                1,
                NULL,
                NULL,
                NULL,
                NULL,
                p_id_usuario_anula,
                p_id_usuario_anula
            );

            SELECT um.factor_peso_kg,
                   ins.volumen_m3
              INTO v_factor_kg,
                   v_vol_unit_m3
              FROM insumo ins
              INNER JOIN unidad_medida um
                  ON um.id_unidad = ins.id_unidad
             WHERE ins.id_insumo = r_det.id_insumo;

            v_peso_rest_kg := v_peso_rest_kg + ROUND(r_det.cantidad * v_factor_kg, 2);
            v_vol_rest_m3  := v_vol_rest_m3  + ROUND(r_det.cantidad * v_vol_unit_m3, 2);
        END LOOP;

        -- 5. Restituir peso/volumen en el albergue y volver el empadronamiento a PENDIENTE
        UPDATE albergue al
           SET al.peso_actual_kg    = LEAST(al.capacidad_almacen_kg, al.peso_actual_kg + v_peso_rest_kg),
               al.volumen_actual_m3 = LEAST(al.capacidad_almacen_m3, al.volumen_actual_m3 + v_vol_rest_m3)
         WHERE al.id_albergue = v_id_albergue;

        UPDATE empadronamiento emp
           SET emp.estado_ayuda = 'PENDIENTE',
               emp.updated_at   = SYSTIMESTAMP
         WHERE emp.id_empadronamiento = v_id_empadronamiento;

    EXCEPTION
        WHEN OTHERS THEN
            ROLLBACK TO sv_anular_entrega;
            pkg_auditoria_soporte.sp_registrar_log_error(
                p_modulo       => 'PKG_DISTRIBUCION_HUMANITARIA.SP_ANULAR_ENTREGA',
                p_codigo_error => SQLCODE,
                p_mensaje      => SQLERRM,
                p_id_usuario   => p_id_usuario_anula
            );
            RAISE;
    END sp_anular_entrega;

END pkg_distribucion_humanitaria;
/

-- =============================================================================
-- PAQUETE 4: pkg_damnificados_reunificacion (ESPECIFICACIÓN)
-- Propósito: Empadronamiento de familias (incluyendo INDOCUMENTADO_TEMP),
--            cálculo automático de vulnerabilidad, control de aforo y fusión
--            atómica de familias con SET CONSTRAINTS ALL DEFERRED.
-- =============================================================================
CREATE OR REPLACE PACKAGE pkg_damnificados_reunificacion AS

    -- Record y colección para registrar integrantes durante el empadronamiento
    TYPE r_ficha_integrante_in IS RECORD (
        tipo_documento         integrante.tipo_documento%TYPE,
        num_documento          integrante.num_documento%TYPE,
        nombres                integrante.nombres%TYPE,
        apellidos              integrante.apellidos%TYPE,
        fecha_nacimiento       integrante.fecha_nacimiento%TYPE,
        sexo                   integrante.sexo%TYPE,
        nacionalidad           integrante.nacionalidad%TYPE,
        parentesco             integrante.parentesco%TYPE,
        es_jefe                integrante.es_jefe%TYPE,
        es_receptor_autorizado integrante.es_receptor_autorizado%TYPE,
        es_gestante            integrante.es_gestante%TYPE,
        tiene_discapacidad     integrante.tiene_discapacidad%TYPE,
        enfermedad_cronica     integrante.enfermedad_cronica%TYPE,
        necesidades_especiales integrante.necesidades_especiales%TYPE
    );
    TYPE t_fichas_integrantes_in IS TABLE OF r_ficha_integrante_in;

    -- 1. Empadrona una familia y su colección de integrantes, actualiza aforo y calcula vulnerabilidad
    PROCEDURE sp_empadronar_familia (
        p_codigo_familia         IN  familia.codigo_familia%TYPE,
        p_id_distrito_origen     IN  familia.id_distrito_origen%TYPE,
        p_direccion_origen       IN  familia.direccion_origen%TYPE,
        p_condicion_vivienda     IN  familia.condicion_vivienda%TYPE,
        p_telefono               IN  familia.telefono%TYPE DEFAULT NULL,
        p_estado_familia         IN  familia.estado_familia%TYPE DEFAULT 'CONSOLIDADA',
        p_id_albergue            IN  empadronamiento.id_albergue%TYPE,
        p_id_promotor            IN  empadronamiento.id_promotor%TYPE,
        p_tipo_registro          IN  empadronamiento.tipo_registro%TYPE DEFAULT 'FAMILIAR',
        p_numero_carpa           IN  empadronamiento.numero_carpa%TYPE DEFAULT NULL,
        p_integrantes            IN  t_fichas_integrantes_in,
        p_id_familia_out         OUT familia.id_familia%TYPE,
        p_id_empadronamiento_out OUT empadronamiento.id_empadronamiento%TYPE
    );

    -- 2. Fusiona una familia origen (PROVISIONAL) en una destino (CONSOLIDADA) con restricciones diferidas
    PROCEDURE sp_fusionar_familias (
        p_id_familia_origen  IN fusion_familia.id_familia_origen%TYPE,
        p_id_familia_destino IN fusion_familia.id_familia_destino%TYPE,
        p_id_usuario         IN fusion_familia.id_usuario%TYPE,
        p_motivo             IN fusion_familia.motivo%TYPE,
        p_id_fusion_out      OUT fusion_familia.id_fusion%TYPE
    );

END pkg_damnificados_reunificacion;
/

-- =============================================================================
-- PAQUETE 4: pkg_damnificados_reunificacion (CUERPO)
-- =============================================================================
CREATE OR REPLACE PACKAGE BODY pkg_damnificados_reunificacion AS

    PROCEDURE sp_empadronar_familia (
        p_codigo_familia         IN  familia.codigo_familia%TYPE,
        p_id_distrito_origen     IN  familia.id_distrito_origen%TYPE,
        p_direccion_origen       IN  familia.direccion_origen%TYPE,
        p_condicion_vivienda     IN  familia.condicion_vivienda%TYPE,
        p_telefono               IN  familia.telefono%TYPE DEFAULT NULL,
        p_estado_familia         IN  familia.estado_familia%TYPE DEFAULT 'CONSOLIDADA',
        p_id_albergue            IN  empadronamiento.id_albergue%TYPE,
        p_id_promotor            IN  empadronamiento.id_promotor%TYPE,
        p_tipo_registro          IN  empadronamiento.tipo_registro%TYPE DEFAULT 'FAMILIAR',
        p_numero_carpa           IN  empadronamiento.numero_carpa%TYPE DEFAULT NULL,
        p_integrantes            IN  t_fichas_integrantes_in,
        p_id_familia_out         OUT familia.id_familia%TYPE,
        p_id_empadronamiento_out OUT empadronamiento.id_empadronamiento%TYPE
    ) IS
        v_id_emergencia    albergue.id_emergencia%TYPE;
        v_aforo_actual     albergue.aforo_actual%TYPE;
        v_capacidad_maxima albergue.capacidad_maxima%TYPE;
        v_estado_albergue  albergue.estado%TYPE;
        v_puntaje          familia.puntaje_vulnerabilidad%TYPE;
        v_num_integrantes  PLS_INTEGER;
    BEGIN
        SAVEPOINT sv_empadronar_familia;

        IF p_integrantes IS NULL OR p_integrantes.COUNT = 0 THEN
            RAISE_APPLICATION_ERROR(-20002, 'Debe registrar al menos un integrante para empadronar a la familia.');
        END IF;

        v_num_integrantes := p_integrantes.COUNT;

        -- 1. Verificar aforo disponible en el albergue con bloqueo FOR UPDATE
        SELECT al.id_emergencia,
               al.aforo_actual,
               al.capacidad_maxima,
               al.estado
          INTO v_id_emergencia,
               v_aforo_actual,
               v_capacidad_maxima,
               v_estado_albergue
          FROM albergue al
         WHERE al.id_albergue = p_id_albergue
           FOR UPDATE WAIT 3;

        IF v_estado_albergue = 'CERRADO'
           OR (v_aforo_actual + p_integrantes.COUNT) > v_capacidad_maxima THEN
            RAISE_APPLICATION_ERROR(
                pkg_auditoria_soporte.c_err_capacidad_excedida,
                'Aforo maximo excedido en id_albergue=' || TO_CHAR(p_id_albergue)
                || ' (aforo_actual=' || TO_CHAR(v_aforo_actual)
                || ', nuevos=' || TO_CHAR(p_integrantes.COUNT)
                || ', capacidad_maxima=' || TO_CHAR(v_capacidad_maxima) || ').'
            );
        END IF;

        -- 2. Insertar registro maestro en familia
        INSERT INTO familia (
            codigo_familia,
            id_distrito_origen,
            direccion_origen,
            condicion_vivienda,
            telefono,
            estado_familia,
            puntaje_vulnerabilidad,
            created_by
        ) VALUES (
            p_codigo_familia,
            p_id_distrito_origen,
            p_direccion_origen,
            p_condicion_vivienda,
            p_telefono,
            NVL(p_estado_familia, 'CONSOLIDADA'),
            0,
            p_id_promotor
        ) RETURNING id_familia INTO p_id_familia_out;

        -- 3. Insertar integrantes de la familia
        FOR i IN 1 .. p_integrantes.COUNT LOOP
            INSERT INTO integrante (
                id_familia,
                tipo_documento,
                num_documento,
                nombres,
                apellidos,
                fecha_nacimiento,
                sexo,
                nacionalidad,
                parentesco,
                es_jefe,
                es_receptor_autorizado,
                es_gestante,
                tiene_discapacidad,
                enfermedad_cronica,
                necesidades_especiales,
                estado,
                created_by
            ) VALUES (
                p_id_familia_out,
                NVL(p_integrantes(i).tipo_documento, 'INDOCUMENTADO_TEMP'),
                CASE
                    WHEN NVL(p_integrantes(i).tipo_documento, 'INDOCUMENTADO_TEMP') = 'INDOCUMENTADO_TEMP' THEN NULL
                    ELSE p_integrantes(i).num_documento
                END,
                p_integrantes(i).nombres,
                p_integrantes(i).apellidos,
                p_integrantes(i).fecha_nacimiento,
                p_integrantes(i).sexo,
                NVL(p_integrantes(i).nacionalidad, 'PE'),
                NVL(p_integrantes(i).parentesco, 'OTRO'),
                NVL(p_integrantes(i).es_jefe, 0),
                CASE
                    WHEN NVL(p_integrantes(i).es_jefe, 0) = 1 THEN 1
                    ELSE NVL(p_integrantes(i).es_receptor_autorizado, 0)
                END,
                NVL(p_integrantes(i).es_gestante, 0),
                NVL(p_integrantes(i).tiene_discapacidad, 0),
                NVL(p_integrantes(i).enfermedad_cronica, 0),
                p_integrantes(i).necesidades_especiales,
                'ACTIVO',
                p_id_promotor
            );
        END LOOP;

        -- 4. Calcular y actualizar puntaje_vulnerabilidad mediante fn_calcular_puntaje_vulnerabilidad
        v_puntaje := fn_calcular_puntaje_vulnerabilidad(p_id_familia_out);

        UPDATE familia f
           SET f.puntaje_vulnerabilidad = v_puntaje,
               f.updated_at             = SYSTIMESTAMP
         WHERE f.id_familia             = p_id_familia_out;

        -- 5. Crear registro de empadronamiento activo en el albergue
        INSERT INTO empadronamiento (
            id_familia,
            id_albergue,
            id_emergencia,
            id_promotor,
            tipo_registro,
            numero_carpa,
            fecha_registro,
            estado_empad,
            estado_ayuda,
            created_by
        ) VALUES (
            p_id_familia_out,
            p_id_albergue,
            v_id_emergencia,
            p_id_promotor,
            NVL(p_tipo_registro, 'FAMILIAR'),
            p_numero_carpa,
            SYSTIMESTAMP,
            'ACTIVO',
            'PENDIENTE',
            p_id_promotor
        ) RETURNING id_empadronamiento INTO p_id_empadronamiento_out;

        -- 6. Incrementar aforo_actual del albergue (dispara trg_au_albergue_aforo_umbrales)
        UPDATE albergue al
           SET al.aforo_actual = al.aforo_actual + v_num_integrantes,
               al.estado       = CASE
                                     WHEN (al.aforo_actual + v_num_integrantes) >= al.capacidad_maxima THEN 'SATURADO'
                                     ELSE al.estado
                                 END
         WHERE al.id_albergue  = p_id_albergue;

    EXCEPTION
        WHEN OTHERS THEN
            ROLLBACK TO sv_empadronar_familia;
            pkg_auditoria_soporte.sp_registrar_log_error(
                p_modulo       => 'PKG_DAMNIFICADOS_REUNIFICACION.SP_EMPADRONAR_FAMILIA',
                p_codigo_error => SQLCODE,
                p_mensaje      => SQLERRM,
                p_id_usuario   => p_id_promotor
            );
            RAISE;
    END sp_empadronar_familia;

    PROCEDURE sp_fusionar_familias (
        p_id_familia_origen  IN fusion_familia.id_familia_origen%TYPE,
        p_id_familia_destino IN fusion_familia.id_familia_destino%TYPE,
        p_id_usuario         IN fusion_familia.id_usuario%TYPE,
        p_motivo             IN fusion_familia.motivo%TYPE,
        p_id_fusion_out      OUT fusion_familia.id_fusion%TYPE
    ) IS
        v_estado_origen  familia.estado_familia%TYPE;
        v_estado_destino familia.estado_familia%TYPE;
        v_id_empad_ant   empadronamiento.id_empadronamiento%TYPE;
        v_id_empad_nue   empadronamiento.id_empadronamiento%TYPE;
        v_nuevo_puntaje  familia.puntaje_vulnerabilidad%TYPE;
    BEGIN
        SAVEPOINT sv_fusionar_familias;

        -- 1. Diferir la validación de restricciones (fk_fam_fus_par y fk_fus_orig_dest) hasta el COMMIT
        EXECUTE IMMEDIATE 'SET CONSTRAINTS ALL DEFERRED';

        IF p_id_familia_origen = p_id_familia_destino THEN
            RAISE_APPLICATION_ERROR(-20006, 'La familia origen y la familia destino no pueden ser la misma.');
        END IF;

        SELECT f.estado_familia
          INTO v_estado_origen
          FROM familia f
         WHERE f.id_familia = p_id_familia_origen
           FOR UPDATE WAIT 3;

        SELECT f.estado_familia
          INTO v_estado_destino
          FROM familia f
         WHERE f.id_familia = p_id_familia_destino
           FOR UPDATE WAIT 3;

        IF v_estado_origen = 'FUSIONADA' THEN
            RAISE_APPLICATION_ERROR(-20004, 'La familia origen ya se encuentra FUSIONADA.');
        END IF;

        IF v_estado_destino = 'FUSIONADA' THEN
            RAISE_APPLICATION_ERROR(-20004, 'La familia destino se encuentra FUSIONADA y no puede absorber otro nucleo.');
        END IF;

        -- 2. Obtener empadronamientos activos (si existen) para dejar trazabilidad en integrante_familia_hist
        BEGIN
            SELECT emp.id_empadronamiento
              INTO v_id_empad_ant
              FROM empadronamiento emp
             WHERE emp.id_familia   = p_id_familia_origen
               AND emp.estado_empad = 'ACTIVO';
        EXCEPTION
            WHEN NO_DATA_FOUND THEN
                v_id_empad_ant := NULL;
        END;

        BEGIN
            SELECT emp.id_empadronamiento
              INTO v_id_empad_nue
              FROM empadronamiento emp
             WHERE emp.id_familia   = p_id_familia_destino
               AND emp.estado_empad = 'ACTIVO';
        EXCEPTION
            WHEN NO_DATA_FOUND THEN
                v_id_empad_nue := NULL;
        END;

        -- 3. Actualizar familia origen a estado FUSIONADA apuntando a id_familia_destino
        UPDATE familia f
           SET f.estado_familia     = 'FUSIONADA',
               f.id_familia_destino = p_id_familia_destino,
               f.updated_at         = SYSTIMESTAMP
         WHERE f.id_familia         = p_id_familia_origen;

        -- 4. Insertar el acta formal de reunificación en fusion_familia (cierra el ciclo referencial diferido)
        INSERT INTO fusion_familia (
            id_familia_origen,
            id_familia_destino,
            fecha_fusion,
            id_usuario,
            motivo,
            created_by
        ) VALUES (
            p_id_familia_origen,
            p_id_familia_destino,
            SYSTIMESTAMP,
            p_id_usuario,
            p_motivo,
            p_id_usuario
        ) RETURNING id_fusion INTO p_id_fusion_out;

        -- 5. Trasladar integrantes de la familia origen a la familia destino registrando su historial
        FOR r_int IN (
            SELECT i.id_integrante,
                   i.es_jefe
              FROM integrante i
             WHERE i.id_familia = p_id_familia_origen
             ORDER BY i.id_integrante
               FOR UPDATE
        ) LOOP
            INSERT INTO integrante_familia_hist (
                id_integrante,
                id_familia_ant,
                id_familia_nue,
                id_empad_ant,
                id_empad_nue,
                fecha_cambio,
                id_usuario,
                motivo,
                created_by
            ) VALUES (
                r_int.id_integrante,
                p_id_familia_origen,
                p_id_familia_destino,
                v_id_empad_ant,
                v_id_empad_nue,
                SYSTIMESTAMP,
                p_id_usuario,
                p_motivo,
                p_id_usuario
            );

            -- Al absorberse en la familia destino, es_jefe pasa a 0 para respetar uq_int_jefe_activo
            UPDATE integrante i
               SET i.id_familia = p_id_familia_destino,
                   i.es_jefe    = 0,
                   i.parentesco = CASE
                                      WHEN i.parentesco IN ('JEFE', 'INDIVIDUAL_PROVISIONAL') THEN 'FAMILIAR_REUNIFICADO'
                                      ELSE i.parentesco
                                  END,
                   i.updated_at = SYSTIMESTAMP
             WHERE i.id_integrante = r_int.id_integrante;
        END LOOP;

        -- 6. Si la familia origen tenía un empadronamiento activo, cerrarlo con estado FUSIONADO
        IF v_id_empad_ant IS NOT NULL THEN
            UPDATE empadronamiento emp
               SET emp.estado_empad = 'FUSIONADO',
                   emp.fecha_salida = SYSTIMESTAMP,
                   emp.updated_at   = SYSTIMESTAMP
             WHERE emp.id_empadronamiento = v_id_empad_ant;
        END IF;

        -- 7. Consolidar y recalcular puntaje_vulnerabilidad de la familia destino
        v_nuevo_puntaje := fn_calcular_puntaje_vulnerabilidad(p_id_familia_destino);

        UPDATE familia f
           SET f.estado_familia         = 'CONSOLIDADA',
               f.puntaje_vulnerabilidad = v_nuevo_puntaje,
               f.updated_at             = SYSTIMESTAMP
         WHERE f.id_familia             = p_id_familia_destino;

    EXCEPTION
        WHEN OTHERS THEN
            ROLLBACK TO sv_fusionar_familias;
            pkg_auditoria_soporte.sp_registrar_log_error(
                p_modulo       => 'PKG_DAMNIFICADOS_REUNIFICACION.SP_FUSIONAR_FAMILIAS',
                p_codigo_error => SQLCODE,
                p_mensaje      => SQLERRM,
                p_id_usuario   => p_id_usuario
            );
            RAISE;
    END sp_fusionar_familias;

END pkg_damnificados_reunificacion;
/

EXIT;
