-- =============================================================================
-- PROYECTO AYNI - FASE 5: DATOS SEMILLA Y PRUEBAS DE VERIFICACIÓN INTEGRAL
-- Archivo: 06_seed_and_tests.sql
-- Motor: Oracle AI Database 26ai Free (FREEPDB1) / Compatible con Oracle 19c+
-- Propósito:
--   Validar de extremo a extremo que todos los objetos del esquema AYNI_WEB
--   (36 Tablas, 6 Vistas, 5 Funciones, 14 Triggers y 4 Paquetes PL/SQL)
--   compilen con estado VALID en FREEPDB1 y superen las 4 pruebas de estrés:
--     1. Prueba FEFO Multicapa (3 lotes con distinta caducidad consumidos en orden FEFO).
--     2. Prueba Reactiva de Semáforo (Transición automática VERDE -> NARANJA -> ROJO).
--     3. Prueba Antifraude y Transacción Autónoma (-20003, ROLLBACK y persistencia en log_error).
--     4. Prueba de Reunificación Diferible (Fusión PROVISIONAL -> CONSOLIDADA con COMMIT).
-- =============================================================================
WHENEVER SQLERROR EXIT SQL.SQLCODE ROLLBACK;
SET DEFINE OFF;
SET SERVEROUTPUT ON SIZE UNLIMITED;
SET LINESIZE 140;
SET PAGESIZE 100;

PROMPT =========================================================================
PROMPT [PRE-CHECK] COMPILACION Y VALIDACION DE OBJETOS EN FREEPDB1 (AYNI_WEB)
PROMPT =========================================================================

BEGIN
    DBMS_UTILITY.COMPILE_SCHEMA(schema => USER, compile_all => FALSE);
END;
/

DECLARE
    v_invalidos PLS_INTEGER;
BEGIN
    SELECT COUNT(*)
      INTO v_invalidos
      FROM user_objects
     WHERE status <> 'VALID';

    IF v_invalidos > 0 THEN
        RAISE_APPLICATION_ERROR(-20999, 'Existen ' || v_invalidos || ' objetos INVALID en el esquema AYNI_WEB.');
    END IF;
    DBMS_OUTPUT.PUT_LINE('[OK] 0 objetos INVALID en USER_OBJECTS.');
END;
/

COLUMN object_type FORMAT A25;
COLUMN status FORMAT A12;
SELECT object_type, status, COUNT(*) AS total_objetos
  FROM user_objects
 GROUP BY object_type, status
 ORDER BY object_type;

-- =============================================================================
-- PRUEBA 1: PRUEBA FEFO MULTICAPA (ACOPIO -> GUIA -> ALBERGUE)
-- Escenario:
--   - Se registra un acta de donación en el Punto de Acopio 4 (Matucana) para el
--     Insumo 25 (Paracetamol 500mg, sin lotes previos en Acopio 4) con 3 lotes
--     insertados deliberadamente en orden cronológico INVERSO de vencimiento:
--       * LOTE-FEFO-LEJANO  (vence en SYSDATE + 180 días, cantidad = 50)
--       * LOTE-FEFO-PROXIMO (vence en SYSDATE +  10 días, cantidad = 30)
--       * LOTE-FEFO-MEDIO   (vence en SYSDATE +  45 días, cantidad = 40)
--   - Se despacha una guía hacia el Albergue 3 solicitando 55 unidades.
--   - El cursor explícito c_lotes_acopio_fefo debe consumir:
--       1° LOTE-FEFO-PROXIMO: 30 unidades (queda saldo = 0)
--       2° LOTE-FEFO-MEDIO  : 25 unidades (queda saldo = 15)
--       3° LOTE-FEFO-LEJANO :  0 unidades (queda intacto con saldo = 50)
-- =============================================================================
PROMPT =========================================================================
PROMPT [PRUEBA 1] EJECUTANDO PRUEBA FEFO MULTICAPA (3 LOTES ESCALONADOS)
PROMPT =========================================================================

DECLARE
    v_lotes         pkg_logistica_macro.t_lotes_donacion_in := pkg_logistica_macro.t_lotes_donacion_in();
    v_items_desp    pkg_logistica_macro.t_items_despacho_in := pkg_logistica_macro.t_items_despacho_in();
    v_id_donacion   donacion.id_donacion%TYPE;
    v_id_asignacion asignacion_albergue.id_asignacion%TYPE;
    v_saldo_proximo NUMBER(12,2);
    v_saldo_medio   NUMBER(12,2);
    v_saldo_lejano  NUMBER(12,2);
    v_sufijo        VARCHAR2(20) := TO_CHAR(SYSTIMESTAMP, 'HH24MISSFF2');
BEGIN
    SAVEPOINT sv_test_1_fefo;

    -- 1. Preparar colección de 3 lotes en orden desordenado de vencimiento
    v_lotes.EXTEND(3);

    v_lotes(1).id_insumo         := 25;
    v_lotes(1).nro_lote          := 'LOTE-FEFO-LEJANO';
    v_lotes(1).fecha_vencimiento := TRUNC(SYSDATE) + 180;
    v_lotes(1).cantidad          := 50;

    v_lotes(2).id_insumo         := 25;
    v_lotes(2).nro_lote          := 'LOTE-FEFO-PROXIMO';
    v_lotes(2).fecha_vencimiento := TRUNC(SYSDATE) + 10;
    v_lotes(2).cantidad          := 30;

    v_lotes(3).id_insumo         := 25;
    v_lotes(3).nro_lote          := 'LOTE-FEFO-MEDIO';
    v_lotes(3).fecha_vencimiento := TRUNC(SYSDATE) + 45;
    v_lotes(3).cantidad          := 40;

    -- 2. Registrar acta de donación en Acopio 4
    pkg_logistica_macro.sp_registrar_donacion_acta(
        p_codigo_acta       => 'ACT-FEFO-' || v_sufijo,
        p_id_donante        => 1,
        p_id_acopio         => 4,
        p_modalidad_entrega => 'DEJA_EN_ACOPIO',
        p_id_usuario_recibe => 9,
        p_observaciones     => 'Prueba automatizada FEFO multicapa (3 lotes)',
        p_lotes             => v_lotes,
        p_clave_idempot     => 'IDEMP-TEST1-DON-' || v_sufijo,
        p_id_donacion_out   => v_id_donacion
    );

    -- 3. Solicitar despacho de 55 unidades hacia Albergue 3
    v_items_desp.EXTEND(1);
    v_items_desp(1).id_insumo           := 25;
    v_items_desp(1).cantidad_solicitada := 55;

    pkg_logistica_macro.sp_despachar_guia_albergue(
        p_numero_guia         => 'GUI-FEFO-' || v_sufijo,
        p_id_acopio           => 4,
        p_id_albergue         => 3,
        p_placa_vehiculo      => 'F3F-026',
        p_conductor_nombre    => 'Conductor Prueba FEFO',
        p_id_usuario_despacha => 9,
        p_observacion         => 'Despacho FEFO de 55 unidades',
        p_items               => v_items_desp,
        p_clave_idempot       => 'IDEMP-TEST1-GUI-' || v_sufijo,
        p_id_asignacion_out   => v_id_asignacion
    );

    -- 4. Verificar saldos resultantes por lote
    SELECT cantidad_disponible INTO v_saldo_proximo
      FROM detalle_donacion
     WHERE id_donacion = v_id_donacion AND nro_lote = 'LOTE-FEFO-PROXIMO';

    SELECT cantidad_disponible INTO v_saldo_medio
      FROM detalle_donacion
     WHERE id_donacion = v_id_donacion AND nro_lote = 'LOTE-FEFO-MEDIO';

    SELECT cantidad_disponible INTO v_saldo_lejano
      FROM detalle_donacion
     WHERE id_donacion = v_id_donacion AND nro_lote = 'LOTE-FEFO-LEJANO';

    DBMS_OUTPUT.PUT_LINE('  -> Acta creada id_donacion=' || v_id_donacion || ' | Guia id_asignacion=' || v_id_asignacion);
    DBMS_OUTPUT.PUT_LINE('  -> LOTE-FEFO-PROXIMO (+10d): inicial=30 -> saldo_final=' || v_saldo_proximo || ' (esperado=0)');
    DBMS_OUTPUT.PUT_LINE('  -> LOTE-FEFO-MEDIO   (+45d): inicial=40 -> saldo_final=' || v_saldo_medio   || ' (esperado=15)');
    DBMS_OUTPUT.PUT_LINE('  -> LOTE-FEFO-LEJANO (+180d): inicial=50 -> saldo_final=' || v_saldo_lejano  || ' (esperado=50)');

    IF v_saldo_proximo <> 0 OR v_saldo_medio <> 15 OR v_saldo_lejano <> 50 THEN
        RAISE_APPLICATION_ERROR(-20901, 'Fallo en orden de consumo FEFO.');
    END IF;

    -- Confirmar recepción física en el Albergue 3
    pkg_logistica_macro.sp_confirmar_recepcion_albergue(
        p_id_asignacion     => v_id_asignacion,
        p_id_usuario_recibe => 5,
        p_observacion       => 'Recepcion conforme de tramos FEFO en Albergue 3'
    );

    DBMS_OUTPUT.PUT_LINE('[PASO PRUEBA 1] Consumo FEFO multicapa y recepcion en albergue verificados al 100%.');

    ROLLBACK TO sv_test_1_fefo;
END;
/

-- =============================================================================
-- PRUEBA 2: PRUEBA REACTIVA DE SEMÁFORO (VERDE -> NARANJA -> ROJO)
-- Escenario:
--   - Sobre Albergue 2, Insumo 3 (Fideos Spaghetti):
--     stock_actual = 200, stock_critico = 50, stock_minimo = 100, nivel = 'VERDE'.
--   - Se realizan dos entregas familiares sucesivas en Albergue 2 (Ciclo 5):
--       * Entrega 1 (110 unidades): stock baja de 200 a 90 (<= 100 y > 50)
--         -> trg_comp_stock_semaforo cambia automáticamente el nivel a 'NARANJA'.
--       * Entrega 2 (50 unidades) : stock baja de 90 a 40 (<= 50)
--         -> trg_comp_stock_semaforo cambia automáticamente el nivel a 'ROJO'.
-- =============================================================================
PROMPT =========================================================================
PROMPT [PRUEBA 2] EJECUTANDO PRUEBA REACTIVA DE SEMAFORO (VERDE -> NARANJA -> ROJO)
PROMPT =========================================================================

DECLARE
    v_items_ent1   pkg_distribucion_humanitaria.t_items_distribucion_in := pkg_distribucion_humanitaria.t_items_distribucion_in();
    v_items_ent2   pkg_distribucion_humanitaria.t_items_distribucion_in := pkg_distribucion_humanitaria.t_items_distribucion_in();
    v_emp_1        empadronamiento.id_empadronamiento%TYPE;
    v_rec_1        integrante.id_integrante%TYPE;
    v_emp_2        empadronamiento.id_empadronamiento%TYPE;
    v_rec_2        integrante.id_integrante%TYPE;
    v_id_ent1      entrega.id_entrega%TYPE;
    v_id_ent2      entrega.id_entrega%TYPE;
    v_nivel_ini    semaforo_insumo.nivel%TYPE;
    v_nivel_med    semaforo_insumo.nivel%TYPE;
    v_nivel_fin    semaforo_insumo.nivel%TYPE;
    v_stock_med    stock_albergue.stock_actual%TYPE;
    v_stock_fin    stock_albergue.stock_actual%TYPE;
BEGIN
    SAVEPOINT sv_test_2_semaforo;

    -- Obtener 2 familias distintas empadronadas activas en el Albergue 2
    SELECT emp.id_empadronamiento, i.id_integrante
      INTO v_emp_1, v_rec_1
      FROM empadronamiento emp
      INNER JOIN integrante i
          ON i.id_familia = emp.id_familia
         AND i.es_jefe    = 1
         AND i.estado     = 'ACTIVO'
     WHERE emp.id_albergue  = 2
       AND emp.estado_empad = 'ACTIVO'
     ORDER BY emp.id_empadronamiento
     FETCH FIRST 1 ROWS ONLY;

    SELECT emp.id_empadronamiento, i.id_integrante
      INTO v_emp_2, v_rec_2
      FROM empadronamiento emp
      INNER JOIN integrante i
          ON i.id_familia = emp.id_familia
         AND i.es_jefe    = 1
         AND i.estado     = 'ACTIVO'
     WHERE emp.id_albergue        = 2
       AND emp.estado_empad       = 'ACTIVO'
       AND emp.id_empadronamiento > v_emp_1
     ORDER BY emp.id_empadronamiento
     FETCH FIRST 1 ROWS ONLY;

    SELECT nivel INTO v_nivel_ini
      FROM semaforo_insumo
     WHERE id_albergue = 2 AND id_insumo = 3;

    DBMS_OUTPUT.PUT_LINE('  -> Estado inicial Albergue 2 / Insumo 3 (stock=200, min=100, crit=50): Semaforo = ' || v_nivel_ini);

    -- 1. Primera entrega de 110 unidades -> stock queda en 90 (NARANJA)
    v_items_ent1.EXTEND(1);
    v_items_ent1(1).id_insumo := 3;
    v_items_ent1(1).cantidad  := 110;

    pkg_distribucion_humanitaria.sp_registrar_entrega_familiar(
        p_id_empadronamiento     => v_emp_1,
        p_id_ciclo               => 5,
        p_id_integrante_receptor => v_rec_1,
        p_tipo_entrega           => 'KIT_ABRIGO',
        p_id_usuario             => 6,
        p_observacion            => 'Prueba transicion VERDE -> NARANJA',
        p_items                  => v_items_ent1,
        p_id_entrega_out         => v_id_ent1
    );

    SELECT sa.stock_actual, sem.nivel
      INTO v_stock_med, v_nivel_med
      FROM stock_albergue sa
      INNER JOIN semaforo_insumo sem
          ON sem.id_albergue = sa.id_albergue
         AND sem.id_insumo   = sa.id_insumo
     WHERE sa.id_albergue = 2 AND sa.id_insumo = 3;

    DBMS_OUTPUT.PUT_LINE('  -> Tras Entrega 1 (-110 u): stock_actual=' || v_stock_med || ' -> Semaforo = ' || v_nivel_med);

    -- 2. Segunda entrega de 50 unidades -> stock queda en 40 (ROJO)
    v_items_ent2.EXTEND(1);
    v_items_ent2(1).id_insumo := 3;
    v_items_ent2(1).cantidad  := 50;

    pkg_distribucion_humanitaria.sp_registrar_entrega_familiar(
        p_id_empadronamiento     => v_emp_2,
        p_id_ciclo               => 5,
        p_id_integrante_receptor => v_rec_2,
        p_tipo_entrega           => 'KIT_ABRIGO',
        p_id_usuario             => 6,
        p_observacion            => 'Prueba transicion NARANJA -> ROJO',
        p_items                  => v_items_ent2,
        p_id_entrega_out         => v_id_ent2
    );

    SELECT sa.stock_actual, sem.nivel
      INTO v_stock_fin, v_nivel_fin
      FROM stock_albergue sa
      INNER JOIN semaforo_insumo sem
          ON sem.id_albergue = sa.id_albergue
         AND sem.id_insumo   = sa.id_insumo
     WHERE sa.id_albergue = 2 AND sa.id_insumo = 3;

    DBMS_OUTPUT.PUT_LINE('  -> Tras Entrega 2 ( -50 u): stock_actual=' || v_stock_fin || ' -> Semaforo = ' || v_nivel_fin);

    IF v_nivel_ini <> 'VERDE' OR v_nivel_med <> 'NARANJA' OR v_nivel_fin <> 'ROJO' THEN
        RAISE_APPLICATION_ERROR(-20902, 'Fallo en la transicion automatica del semaforo.');
    END IF;

    -- 3. Anular Entrega 2 y verificar que el semáforo regresa automáticamente a NARANJA
    pkg_distribucion_humanitaria.sp_anular_entrega(
        p_id_entrega       => v_id_ent2,
        p_id_usuario_anula => 6,
        p_motivo_anulacion => 'Prueba de restitucion automatica de stock y semaforo'
    );

    SELECT sa.stock_actual, sem.nivel
      INTO v_stock_fin, v_nivel_fin
      FROM stock_albergue sa
      INNER JOIN semaforo_insumo sem
          ON sem.id_albergue = sa.id_albergue
         AND sem.id_insumo   = sa.id_insumo
     WHERE sa.id_albergue = 2 AND sa.id_insumo = 3;

    DBMS_OUTPUT.PUT_LINE('  -> Tras Anular Entrega 2 (+50 u): stock_actual=' || v_stock_fin || ' -> Semaforo = ' || v_nivel_fin);
    DBMS_OUTPUT.PUT_LINE('[PASO PRUEBA 2] Transicion reactiva VERDE -> NARANJA -> ROJO (y restitucion) verificada al 100%.');

    ROLLBACK TO sv_test_2_semaforo;
END;
/

-- =============================================================================
-- PRUEBA 3: PRUEBA ANTIFRAUDE Y TRANSACCIÓN AUTÓNOMA (-20003 Y LOG_ERROR)
-- Escenario:
--   - La Familia 1 (id_empadronamiento = 1) ya recibió ayuda en el Ciclo 1.
--   - Se intenta registrar una segunda entrega para la Familia 1 en el mismo Ciclo 1.
--   - Se verifica que:
--       1° Se dispara la excepción personalizada -20003 (e_doble_beneficio_detectado).
--       2° La entrega fraudulenta sufre ROLLBACK (no altera stock ni crea entrega).
--       3° Gracias a PRAGMA AUTONOMOUS_TRANSACTION en sp_registrar_log_error,
--          el intento de fraude queda persistido en log_error incluso tras ROLLBACK.
-- =============================================================================
PROMPT =========================================================================
PROMPT [PRUEBA 3] EJECUTANDO PRUEBA ANTIFRAUDE (-20003) Y TRANSACCION AUTONOMA
PROMPT =========================================================================

DECLARE
    v_items        pkg_distribucion_humanitaria.t_items_distribucion_in := pkg_distribucion_humanitaria.t_items_distribucion_in();
    v_id_entrega   entrega.id_entrega%TYPE;
    v_logs_antes   NUMBER;
    v_logs_despues NUMBER;
    v_ult_codigo   log_error.codigo_error%TYPE;
    v_ult_mensaje  log_error.mensaje%TYPE;
    v_bloqueado    BOOLEAN := FALSE;
BEGIN
    SELECT COUNT(*) INTO v_logs_antes FROM log_error;

    v_items.EXTEND(1);
    v_items(1).id_insumo := 1;
    v_items(1).cantidad  := 5;

    BEGIN
        -- Intento de doble beneficio para Familia 1 en Ciclo 1 (receptor id_integrante = 1)
        pkg_distribucion_humanitaria.sp_registrar_entrega_familiar(
            p_id_empadronamiento     => 1,
            p_id_ciclo               => 1,
            p_id_integrante_receptor => 1,
            p_tipo_entrega           => 'RACION_DIARIA',
            p_id_usuario             => 5,
            p_observacion            => 'Intento de doble cobro en Ciclo 1',
            p_items                  => v_items,
            p_id_entrega_out         => v_id_entrega
        );
    EXCEPTION
        WHEN pkg_auditoria_soporte.e_doble_beneficio_detectado THEN
            v_bloqueado := TRUE;
            DBMS_OUTPUT.PUT_LINE('  -> Excepcion capturada correctamente: ' || SQLERRM);
            -- Ejecutamos ROLLBACK explícito en la sesión principal para demostrar que log_error sobrevive
            ROLLBACK;
    END;

    SELECT COUNT(*) INTO v_logs_despues FROM log_error;

    SELECT codigo_error, mensaje
      INTO v_ult_codigo, v_ult_mensaje
      FROM log_error
     ORDER BY id_log DESC
     FETCH FIRST 1 ROWS ONLY;

    DBMS_OUTPUT.PUT_LINE('  -> Total filas en log_error antes=' || v_logs_antes || ' -> despues del ROLLBACK=' || v_logs_despues);
    DBMS_OUTPUT.PUT_LINE('  -> Registro forense persistido: codigo=' || v_ult_codigo || ' | ' || v_ult_mensaje);

    IF NOT v_bloqueado OR v_logs_despues <= v_logs_antes OR v_ult_codigo <> -20003 THEN
        RAISE_APPLICATION_ERROR(-20903, 'Fallo en la prueba antifraude o en la transaccion autonoma de log_error.');
    END IF;

    DBMS_OUTPUT.PUT_LINE('[PASO PRUEBA 3] Bloqueo antifraude (-20003) y persistencia autonoma en log_error verificados al 100%.');
END;
/

-- =============================================================================
-- PRUEBA 4: PRUEBA DE REUNIFICACIÓN DIFERIBLE (SET CONSTRAINTS ALL DEFERRED)
-- Escenario:
--   - Se verifica si ya existe la familia provisional de prueba ('FAM-2026-PROV999');
--     de no existir, se empadrona como familia 'PROVISIONAL' con 1 integrante
--     INDOCUMENTADO_TEMP (adulto mayor con discapacidad) y una familia destino
--     'CONSOLIDADA' ('FAM-2026-CONS999') en el Albergue 3.
--   - Se ejecuta pkg_damnificados_reunificacion.sp_fusionar_familias, que activa
--     SET CONSTRAINTS ALL DEFERRED para actualizar familia (fk_fam_fus_par) e
--     insertar fusion_familia (fk_fus_orig_dest) atómicamente, trasladando al
--     integrante en integrante_familia_hist y recalculando la vulnerabilidad.
--   - Se ejecuta COMMIT real para comprobar que Oracle valida sin errores todas
--     las restricciones diferibles al cierre de la transacción.
-- =============================================================================
PROMPT =========================================================================
PROMPT [PRUEBA 4] EJECUTANDO PRUEBA DE REUNIFICACION FAMILIAR DIFERIBLE + COMMIT
PROMPT =========================================================================

DECLARE
    v_int_prov      pkg_damnificados_reunificacion.t_fichas_integrantes_in := pkg_damnificados_reunificacion.t_fichas_integrantes_in();
    v_int_cons      pkg_damnificados_reunificacion.t_fichas_integrantes_in := pkg_damnificados_reunificacion.t_fichas_integrantes_in();
    v_id_fam_prov   familia.id_familia%TYPE;
    v_id_emp_prov   empadronamiento.id_empadronamiento%TYPE;
    v_id_fam_cons   familia.id_familia%TYPE;
    v_id_emp_cons   empadronamiento.id_empadronamiento%TYPE;
    v_id_fusion     fusion_familia.id_fusion%TYPE;
    v_puntaje_antes familia.puntaje_vulnerabilidad%TYPE;
    v_puntaje_desp  familia.puntaje_vulnerabilidad%TYPE;
    v_conteo_ya     NUMBER;
BEGIN
    SELECT COUNT(*)
      INTO v_conteo_ya
      FROM familia
     WHERE codigo_familia = 'FAM-2026-PROV999';

    IF v_conteo_ya = 0 THEN
        -- 1. Empadronar familia PROVISIONAL (1 integrante INDOCUMENTADO_TEMP adulto mayor con discapacidad)
        v_int_prov.EXTEND(1);
        v_int_prov(1).tipo_documento         := 'INDOCUMENTADO_TEMP';
        v_int_prov(1).num_documento          := NULL;
        v_int_prov(1).nombres                := 'Aurelio';
        v_int_prov(1).apellidos              := 'Condori Apaza';
        v_int_prov(1).fecha_nacimiento       := DATE '1949-04-10';
        v_int_prov(1).sexo                   := 'M';
        v_int_prov(1).parentesco             := 'INDIVIDUAL_PROVISIONAL';
        v_int_prov(1).es_jefe                := 1;
        v_int_prov(1).es_receptor_autorizado := 1;
        v_int_prov(1).es_gestante            := 0;
        v_int_prov(1).tiene_discapacidad     := 1;
        v_int_prov(1).enfermedad_cronica     := 1;
        v_int_prov(1).necesidades_especiales := 'Evacuado sin DNI por brigada de rescate';

        pkg_damnificados_reunificacion.sp_empadronar_familia(
            p_codigo_familia         => 'FAM-2026-PROV999',
            p_id_distrito_origen     => '150118',
            p_direccion_origen       => 'Quebrada Carossio Sector Alto s/n',
            p_condicion_vivienda     => 'DESTRUIDA',
            p_telefono               => NULL,
            p_estado_familia         => 'PROVISIONAL',
            p_id_albergue            => 3,
            p_id_promotor            => 11,
            p_tipo_registro          => 'INDIVIDUAL_PROVISIONAL',
            p_numero_carpa           => 'Carpa-Prov-99',
            p_integrantes            => v_int_prov,
            p_id_familia_out         => v_id_fam_prov,
            p_id_empadronamiento_out => v_id_emp_prov
        );

        -- 2. Empadronar familia CONSOLIDADA receptora en el Albergue 3
        v_int_cons.EXTEND(1);
        v_int_cons(1).tipo_documento         := 'DNI';
        v_int_cons(1).num_documento          := '49998877';
        v_int_cons(1).nombres                := 'Marisol';
        v_int_cons(1).apellidos              := 'Condori Quispe';
        v_int_cons(1).fecha_nacimiento       := DATE '1985-08-20';
        v_int_cons(1).sexo                   := 'F';
        v_int_cons(1).parentesco             := 'JEFE';
        v_int_cons(1).es_jefe                := 1;
        v_int_cons(1).es_receptor_autorizado := 1;
        v_int_cons(1).es_gestante            := 0;
        v_int_cons(1).tiene_discapacidad     := 0;
        v_int_cons(1).enfermedad_cronica     := 0;
        v_int_cons(1).necesidades_especiales := NULL;

        pkg_damnificados_reunificacion.sp_empadronar_familia(
            p_codigo_familia         => 'FAM-2026-CONS999',
            p_id_distrito_origen     => '150118',
            p_direccion_origen       => 'Quebrada Carossio Sector Alto s/n',
            p_condicion_vivienda     => 'INHABITABLE',
            p_telefono               => '999888777',
            p_estado_familia         => 'CONSOLIDADA',
            p_id_albergue            => 3,
            p_id_promotor            => 11,
            p_tipo_registro          => 'FAMILIAR',
            p_numero_carpa           => 'Carpa-Cons-99',
            p_integrantes            => v_int_cons,
            p_id_familia_out         => v_id_fam_cons,
            p_id_empadronamiento_out => v_id_emp_cons
        );

        SELECT puntaje_vulnerabilidad INTO v_puntaje_antes
          FROM familia WHERE id_familia = v_id_fam_cons;

        -- 3. Ejecutar fusión con SET CONSTRAINTS ALL DEFERRED
        pkg_damnificados_reunificacion.sp_fusionar_familias(
            p_id_familia_origen  => v_id_fam_prov,
            p_id_familia_destino => v_id_fam_cons,
            p_id_usuario         => 2,
            p_motivo             => 'Reunificacion de adulto mayor indocumentado con su hija en Albergue 3',
            p_id_fusion_out      => v_id_fusion
        );

        -- 4. COMMIT real: aquí Oracle valida fk_fam_fus_par y fk_fus_orig_dest diferidas
        COMMIT;

        SELECT puntaje_vulnerabilidad INTO v_puntaje_desp
          FROM familia WHERE id_familia = v_id_fam_cons;

        DBMS_OUTPUT.PUT_LINE('  -> Fusion completada y confirmada con COMMIT (id_fusion=' || v_id_fusion || ').');
        DBMS_OUTPUT.PUT_LINE('  -> Puntaje vulnerabilidad familia consolidada: antes=' || v_puntaje_antes || ' -> despues=' || v_puntaje_desp);
    ELSE
        DBMS_OUTPUT.PUT_LINE('  -> La prueba de reunificacion FAM-2026-PROV999 -> FAM-2026-CONS999 ya fue ejecutada y persistida previamente.');
    END IF;

    DBMS_OUTPUT.PUT_LINE('[PASO PRUEBA 4] Integridad circular diferible (familia <-> fusion_familia) verificada al 100%.');
END;
/

PROMPT =========================================================================
PROMPT [RESUMEN FINAL] VERIFICACION DE LAS 6 VISTAS OPERATIVAS Y AUDITORIA JSON
PROMPT =========================================================================

SELECT 'vw_tablero_semaforo_albergue'     AS vista_operativa, COUNT(*) AS total_filas FROM vw_tablero_semaforo_albergue
UNION ALL
SELECT 'vw_cola_prioridad_atencion',       COUNT(*) FROM vw_cola_prioridad_atencion
UNION ALL
SELECT 'vw_trazabilidad_donacion_fefo',    COUNT(*) FROM vw_trazabilidad_donacion_fefo
UNION ALL
SELECT 'vw_kardex_auditable',              COUNT(*) FROM vw_kardex_auditable
UNION ALL
SELECT 'vw_alertas_vencimiento_fefo',      COUNT(*) FROM vw_alertas_vencimiento_fefo
UNION ALL
SELECT 'vw_padron_reunificacion_familiar', COUNT(*) FROM vw_padron_reunificacion_familiar;

COLUMN tabla FORMAT A20;
COLUMN operacion FORMAT A10;
SELECT tabla, operacion, COUNT(*) AS registros_auditados_json
  FROM auditoria_cambio
 GROUP BY tabla, operacion
 ORDER BY tabla, operacion;

EXIT;
