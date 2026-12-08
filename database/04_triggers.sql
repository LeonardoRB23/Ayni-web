-- =============================================================================
-- PROYECTO AYNI - FASE 3: AUTOMATIZACIÓN REACTIVA Y BLINDAJE FORENSE (04_triggers.sql)
-- Motor: Oracle AI Database 26ai Free (FREEPDB1) / Compatible con Oracle 19c+
-- Componentes cubiertos:
--   1. Triggers BEFORE INSERT OR UPDATE para trazabilidad temporal y concurrencia
--      optimista (incremento automático de version).
--   2. COMPOUND TRIGGER con Colecciones en memoria (INDEX BY PLS_INTEGER y
--      INDEX BY VARCHAR2) para sincronizar semaforo_insumo sin error ORA-04091.
--   3. Trigger reactivo de recálculo en cascada de umbrales al variar aforo_actual.
--   4. Trigger BEFORE UPDATE OR DELETE de inmutabilidad estricta del Kardex.
--   5. Triggers AFTER INSERT OR UPDATE OR DELETE de auditoría forense JSON.
-- =============================================================================
SET DEFINE OFF;
SET ECHO ON;
SET SERVEROUTPUT ON;

-- =============================================================================
-- 1. TRIGGERS DE TRAZABILIDAD Y CONCURRENCIA OPTIMISTA (trg_biu_trazabilidad_*)
-- =============================================================================

-- 1.1. albergue
CREATE OR REPLACE TRIGGER trg_biu_trazabilidad_albergue
BEFORE INSERT OR UPDATE ON albergue
FOR EACH ROW
BEGIN
    IF INSERTING THEN
        :NEW.created_at     := NVL(:NEW.created_at, SYSTIMESTAMP);
        :NEW.fecha_registro := NVL(:NEW.fecha_registro, :NEW.created_at);
        :NEW.updated_at     := SYSTIMESTAMP;
        :NEW.version        := NVL(:NEW.version, 0);
    ELSIF UPDATING THEN
        :NEW.updated_at     := SYSTIMESTAMP;
        :NEW.version        := NVL(:OLD.version, 0) + 1;
    END IF;
END trg_biu_trazabilidad_albergue;
/

-- 1.2. punto_acopio
CREATE OR REPLACE TRIGGER trg_biu_trazabilidad_acopio
BEFORE INSERT OR UPDATE ON punto_acopio
FOR EACH ROW
BEGIN
    IF INSERTING THEN
        :NEW.created_at     := NVL(:NEW.created_at, SYSTIMESTAMP);
        :NEW.fecha_registro := NVL(:NEW.fecha_registro, :NEW.created_at);
        :NEW.updated_at     := SYSTIMESTAMP;
        :NEW.version        := NVL(:NEW.version, 0);
    ELSIF UPDATING THEN
        :NEW.updated_at     := SYSTIMESTAMP;
        :NEW.version        := NVL(:OLD.version, 0) + 1;
    END IF;
END trg_biu_trazabilidad_acopio;
/

-- 1.3. stock_acopio
CREATE OR REPLACE TRIGGER trg_biu_trazabilidad_staco
BEFORE INSERT OR UPDATE ON stock_acopio
FOR EACH ROW
BEGIN
    IF INSERTING THEN
        :NEW.created_at      := NVL(:NEW.created_at, SYSTIMESTAMP);
        :NEW.updated_at      := SYSTIMESTAMP;
        :NEW.fecha_actualiza := SYSTIMESTAMP;
        :NEW.version         := NVL(:NEW.version, 0);
    ELSIF UPDATING THEN
        :NEW.updated_at      := SYSTIMESTAMP;
        :NEW.fecha_actualiza := SYSTIMESTAMP;
        :NEW.version         := NVL(:OLD.version, 0) + 1;
    END IF;
END trg_biu_trazabilidad_staco;
/

-- 1.4. stock_albergue
CREATE OR REPLACE TRIGGER trg_biu_trazabilidad_stalb
BEFORE INSERT OR UPDATE ON stock_albergue
FOR EACH ROW
BEGIN
    IF INSERTING THEN
        :NEW.created_at      := NVL(:NEW.created_at, SYSTIMESTAMP);
        :NEW.updated_at      := SYSTIMESTAMP;
        :NEW.fecha_actualiza := SYSTIMESTAMP;
        :NEW.version         := NVL(:NEW.version, 0);
    ELSIF UPDATING THEN
        :NEW.updated_at      := SYSTIMESTAMP;
        :NEW.fecha_actualiza := SYSTIMESTAMP;
        :NEW.version         := NVL(:OLD.version, 0) + 1;
    END IF;
END trg_biu_trazabilidad_stalb;
/

-- 1.5. detalle_donacion
CREATE OR REPLACE TRIGGER trg_biu_trazabilidad_ddon
BEFORE INSERT OR UPDATE ON detalle_donacion
FOR EACH ROW
BEGIN
    IF INSERTING THEN
        :NEW.created_at := NVL(:NEW.created_at, SYSTIMESTAMP);
        :NEW.updated_at := SYSTIMESTAMP;
        :NEW.version    := NVL(:NEW.version, 0);
    ELSIF UPDATING THEN
        :NEW.updated_at := SYSTIMESTAMP;
        :NEW.version    := NVL(:OLD.version, 0) + 1;
    END IF;
END trg_biu_trazabilidad_ddon;
/

-- 1.6. detalle_asignacion
CREATE OR REPLACE TRIGGER trg_biu_trazabilidad_dasig
BEFORE INSERT OR UPDATE ON detalle_asignacion
FOR EACH ROW
BEGIN
    IF INSERTING THEN
        :NEW.created_at := NVL(:NEW.created_at, SYSTIMESTAMP);
        :NEW.updated_at := SYSTIMESTAMP;
        :NEW.version    := NVL(:NEW.version, 0);
    ELSIF UPDATING THEN
        :NEW.updated_at := SYSTIMESTAMP;
        :NEW.version    := NVL(:OLD.version, 0) + 1;
    END IF;
END trg_biu_trazabilidad_dasig;
/

-- =============================================================================
-- 2. COMPOUND TRIGGER DE SEMÁFORO AUTOMÁTICO (trg_comp_stock_semaforo)
-- Propósito: Evita el error ORA-04091 (tabla mutante) al actualizar o insertar
--            en stock_albergue. Acumula en una colección indexada en memoria
--            los pares (id_albergue, id_insumo) afectados en AFTER EACH ROW y
--            recalcula semaforo_insumo en AFTER STATEMENT usando
--            fn_evaluar_nivel_semaforo (respetando overrides con origen = 'MANUAL').
-- =============================================================================
CREATE OR REPLACE TRIGGER trg_comp_stock_semaforo
FOR INSERT OR UPDATE OF stock_actual, stock_critico, stock_minimo ON stock_albergue
COMPOUND TRIGGER

    TYPE r_par_stock IS RECORD (
        id_albergue stock_albergue.id_albergue%TYPE,
        id_insumo   stock_albergue.id_insumo%TYPE
    );

    -- Colección principal indexada por PLS_INTEGER
    TYPE t_lista_pares IS TABLE OF r_par_stock INDEX BY PLS_INTEGER;
    -- Mapa auxiliar para deduplicar pares dentro de la misma sentencia DML
    TYPE t_mapa_vistos IS TABLE OF BOOLEAN INDEX BY VARCHAR2(40);

    g_pares  t_lista_pares;
    g_vistos t_mapa_vistos;
    g_idx    PLS_INTEGER := 0;

    BEFORE STATEMENT IS
    BEGIN
        g_pares.DELETE;
        g_vistos.DELETE;
        g_idx := 0;
    END BEFORE STATEMENT;

    AFTER EACH ROW IS
        v_clave VARCHAR2(40);
    BEGIN
        v_clave := TO_CHAR(:NEW.id_albergue) || '#' || TO_CHAR(:NEW.id_insumo);
        IF NOT g_vistos.EXISTS(v_clave) THEN
            g_vistos(v_clave) := TRUE;
            g_idx := g_idx + 1;
            g_pares(g_idx).id_albergue := :NEW.id_albergue;
            g_pares(g_idx).id_insumo   := :NEW.id_insumo;
        END IF;
    END AFTER EACH ROW;

    AFTER STATEMENT IS
        v_stock_actual  stock_albergue.stock_actual%TYPE;
        v_stock_critico stock_albergue.stock_critico%TYPE;
        v_stock_minimo  stock_albergue.stock_minimo%TYPE;
        v_nuevo_nivel   semaforo_insumo.nivel%TYPE;
    BEGIN
        IF g_pares.COUNT > 0 THEN
            FOR i IN 1 .. g_pares.COUNT LOOP
                BEGIN
                    -- Lectura segura de stock_albergue en AFTER STATEMENT (sin ORA-04091)
                    SELECT sa.stock_actual,
                           sa.stock_critico,
                           sa.stock_minimo
                      INTO v_stock_actual,
                           v_stock_critico,
                           v_stock_minimo
                      FROM stock_albergue sa
                     WHERE sa.id_albergue = g_pares(i).id_albergue
                       AND sa.id_insumo   = g_pares(i).id_insumo;

                    v_nuevo_nivel := fn_evaluar_nivel_semaforo(
                        p_stock_actual  => v_stock_actual,
                        p_stock_critico => v_stock_critico,
                        p_stock_minimo  => v_stock_minimo
                    );

                    -- Si no existe fila en semaforo_insumo se crea; si existe con origen='AUTO', se actualiza
                    MERGE INTO semaforo_insumo sem
                    USING (
                        SELECT g_pares(i).id_albergue AS id_albergue,
                               g_pares(i).id_insumo   AS id_insumo,
                               v_nuevo_nivel          AS nivel
                          FROM dual
                    ) src
                    ON (sem.id_albergue = src.id_albergue AND sem.id_insumo = src.id_insumo)
                    WHEN MATCHED THEN
                        UPDATE SET
                            sem.nivel           = src.nivel,
                            sem.fecha_actualiza = SYSTIMESTAMP,
                            sem.updated_at      = SYSTIMESTAMP,
                            sem.version         = sem.version + 1
                        WHERE sem.origen = 'AUTO'
                          AND sem.nivel <> src.nivel
                    WHEN NOT MATCHED THEN
                        INSERT (
                            id_albergue,
                            id_insumo,
                            nivel,
                            origen,
                            fecha_actualiza,
                            version,
                            created_at,
                            updated_at
                        ) VALUES (
                            src.id_albergue,
                            src.id_insumo,
                            src.nivel,
                            'AUTO',
                            SYSTIMESTAMP,
                            0,
                            SYSTIMESTAMP,
                            SYSTIMESTAMP
                        );
                EXCEPTION
                    WHEN NO_DATA_FOUND THEN
                        NULL;
                END;
            END LOOP;
        END IF;
    END AFTER STATEMENT;

END trg_comp_stock_semaforo;
/

-- =============================================================================
-- 3. TRIGGER DE RECÁLCULO EN CASCADA POR AFORO (trg_au_albergue_aforo_umbrales)
-- Propósito: Cuando cambia aforo_actual en un albergue, recalcula dinámicamente
--            stock_critico y stock_minimo en stock_albergue usando
--            fn_calcular_umbral_albergue (ajustando stock_maximo de ser necesario
--            para respetar ck_stalb_umbrales), lo cual dispara en cascada
--            trg_comp_stock_semaforo.
-- =============================================================================
CREATE OR REPLACE TRIGGER trg_au_albergue_aforo_umbrales
AFTER UPDATE OF aforo_actual ON albergue
FOR EACH ROW
WHEN (NEW.aforo_actual <> OLD.aforo_actual)
DECLARE
    v_nuevo_critico stock_albergue.stock_critico%TYPE;
    v_nuevo_minimo  stock_albergue.stock_minimo%TYPE;
    v_nuevo_maximo  stock_albergue.stock_maximo%TYPE;
    v_factor_escala NUMBER(10,2);
BEGIN
    v_factor_escala := CEIL(GREATEST(NVL(:NEW.aforo_actual, 0), 1) / 100);

    FOR r_stk IN (
        SELECT sa.id_insumo,
               sa.stock_actual,
               sa.stock_maximo,
               ins.umbral_crit_100p,
               ins.umbral_min_100p,
               ins.stock_max_def
          FROM stock_albergue sa
          INNER JOIN insumo ins
              ON ins.id_insumo = sa.id_insumo
         WHERE sa.id_albergue = :NEW.id_albergue
    ) LOOP
        v_nuevo_critico := ROUND(v_factor_escala * r_stk.umbral_crit_100p, 2);
        v_nuevo_minimo  := ROUND(v_factor_escala * r_stk.umbral_min_100p, 2);

        -- Garantiza el cumplimiento de ck_stalb_umbrales (stock_minimo <= stock_maximo y stock_actual <= stock_maximo)
        v_nuevo_maximo := GREATEST(
            r_stk.stock_maximo,
            ROUND(v_factor_escala * r_stk.stock_max_def, 2),
            v_nuevo_minimo,
            r_stk.stock_actual
        );

        UPDATE stock_albergue sa
           SET sa.stock_critico = v_nuevo_critico,
               sa.stock_minimo  = v_nuevo_minimo,
               sa.stock_maximo  = v_nuevo_maximo
         WHERE sa.id_albergue = :NEW.id_albergue
           AND sa.id_insumo   = r_stk.id_insumo;
    END LOOP;
END trg_au_albergue_aforo_umbrales;
/

-- =============================================================================
-- 4. TRIGGER DE INMUTABILIDAD DEL KARDEX (trg_bud_kardex_inmutable)
-- Propósito: Impide cualquier UPDATE o DELETE sobre movimiento_inventario
--            lanzando el error de dominio -20010. Toda corrección de inventario
--            debe realizarse mediante un nuevo asiento con tipo_mov = 'AJUSTE'.
-- =============================================================================
CREATE OR REPLACE TRIGGER trg_bud_kardex_inmutable
BEFORE UPDATE OR DELETE ON movimiento_inventario
FOR EACH ROW
BEGIN
    IF UPDATING THEN
        RAISE_APPLICATION_ERROR(
            -20010,
            'VIOLACION DE INMUTABILIDAD FORENSE: No se permite modificar movimientos del Kardex (id_movimiento='
            || TO_CHAR(:OLD.id_movimiento) || '). Registre un contra-asiento de tipo AJUSTE.'
        );
    ELSIF DELETING THEN
        RAISE_APPLICATION_ERROR(
            -20010,
            'VIOLACION DE INMUTABILIDAD FORENSE: No se permite eliminar movimientos del Kardex (id_movimiento='
            || TO_CHAR(:OLD.id_movimiento) || '). Registre un contra-asiento de tipo AJUSTE.'
        );
    END IF;
END trg_bud_kardex_inmutable;
/

-- =============================================================================
-- 5. TRIGGERS DE AUDITORÍA FORENSE JSON (trg_aiud_auditoria_*)
-- Propósito: Registran automáticamente en auditoria_cambio los estados
--            valor_antes y valor_despues serializados con JSON_OBJECT(...)
--            para entrega, stock_albergue, semaforo_insumo, familia y donacion.
-- =============================================================================

-- 5.1. Auditoría de ENTREGA
CREATE OR REPLACE TRIGGER trg_aiud_auditoria_entrega
AFTER INSERT OR UPDATE OR DELETE ON entrega
FOR EACH ROW
DECLARE
    v_op          CHAR(1 BYTE);
    v_pk          VARCHAR2(80 BYTE);
    v_antes       CLOB;
    v_despues     CLOB;
    v_usuario_app NUMBER(10);
BEGIN
    IF INSERTING THEN
        v_op          := 'I';
        v_pk          := TO_CHAR(:NEW.id_entrega);
        v_usuario_app := NVL(:NEW.id_usuario, :NEW.created_by);
        v_antes       := NULL;
        v_despues     := JSON_OBJECT(
            'id_entrega'             VALUE :NEW.id_entrega,
            'id_empadronamiento'     VALUE :NEW.id_empadronamiento,
            'id_familia'             VALUE :NEW.id_familia,
            'id_albergue'            VALUE :NEW.id_albergue,
            'id_ciclo'               VALUE :NEW.id_ciclo,
            'id_integrante_receptor' VALUE :NEW.id_integrante_receptor,
            'tipo_entrega'           VALUE :NEW.tipo_entrega,
            'estado'                 VALUE :NEW.estado,
            'id_usuario'             VALUE :NEW.id_usuario
            RETURNING VARCHAR2(4000)
        );
    ELSIF UPDATING THEN
        v_op          := 'U';
        v_pk          := TO_CHAR(:NEW.id_entrega);
        v_usuario_app := NVL(:NEW.id_usuario, :OLD.id_usuario);
        v_antes       := JSON_OBJECT(
            'id_entrega'             VALUE :OLD.id_entrega,
            'id_familia'             VALUE :OLD.id_familia,
            'id_albergue'            VALUE :OLD.id_albergue,
            'id_ciclo'               VALUE :OLD.id_ciclo,
            'tipo_entrega'           VALUE :OLD.tipo_entrega,
            'estado'                 VALUE :OLD.estado,
            'observacion'            VALUE :OLD.observacion
            RETURNING VARCHAR2(4000)
        );
        v_despues     := JSON_OBJECT(
            'id_entrega'             VALUE :NEW.id_entrega,
            'id_familia'             VALUE :NEW.id_familia,
            'id_albergue'            VALUE :NEW.id_albergue,
            'id_ciclo'               VALUE :NEW.id_ciclo,
            'tipo_entrega'           VALUE :NEW.tipo_entrega,
            'estado'                 VALUE :NEW.estado,
            'observacion'            VALUE :NEW.observacion
            RETURNING VARCHAR2(4000)
        );
    ELSIF DELETING THEN
        v_op          := 'D';
        v_pk          := TO_CHAR(:OLD.id_entrega);
        v_usuario_app := :OLD.id_usuario;
        v_antes       := JSON_OBJECT(
            'id_entrega'             VALUE :OLD.id_entrega,
            'id_familia'             VALUE :OLD.id_familia,
            'id_albergue'            VALUE :OLD.id_albergue,
            'id_ciclo'               VALUE :OLD.id_ciclo,
            'tipo_entrega'           VALUE :OLD.tipo_entrega,
            'estado'                 VALUE :OLD.estado
            RETURNING VARCHAR2(4000)
        );
        v_despues     := NULL;
    END IF;

    INSERT INTO auditoria_cambio (
        tabla, operacion, pk_valor, valor_antes, valor_despues, usuario_app
    ) VALUES (
        'ENTREGA', v_op, v_pk, v_antes, v_despues, v_usuario_app
    );
END trg_aiud_auditoria_entrega;
/

-- 5.2. Auditoría de STOCK_ALBERGUE
CREATE OR REPLACE TRIGGER trg_aiud_auditoria_stock_alb
AFTER INSERT OR UPDATE OR DELETE ON stock_albergue
FOR EACH ROW
DECLARE
    v_op          CHAR(1 BYTE);
    v_pk          VARCHAR2(80 BYTE);
    v_antes       CLOB;
    v_despues     CLOB;
    v_usuario_app NUMBER(10);
BEGIN
    IF INSERTING THEN
        v_op          := 'I';
        v_pk          := TO_CHAR(:NEW.id_albergue) || '-' || TO_CHAR(:NEW.id_insumo);
        v_usuario_app := :NEW.created_by;
        v_antes       := NULL;
        v_despues     := JSON_OBJECT(
            'id_albergue'   VALUE :NEW.id_albergue,
            'id_insumo'     VALUE :NEW.id_insumo,
            'stock_actual'  VALUE :NEW.stock_actual,
            'stock_critico' VALUE :NEW.stock_critico,
            'stock_minimo'  VALUE :NEW.stock_minimo,
            'stock_maximo'  VALUE :NEW.stock_maximo,
            'version'       VALUE :NEW.version
            RETURNING VARCHAR2(4000)
        );
    ELSIF UPDATING THEN
        v_op          := 'U';
        v_pk          := TO_CHAR(:NEW.id_albergue) || '-' || TO_CHAR(:NEW.id_insumo);
        v_usuario_app := NVL(:NEW.created_by, :OLD.created_by);
        v_antes       := JSON_OBJECT(
            'id_albergue'   VALUE :OLD.id_albergue,
            'id_insumo'     VALUE :OLD.id_insumo,
            'stock_actual'  VALUE :OLD.stock_actual,
            'stock_critico' VALUE :OLD.stock_critico,
            'stock_minimo'  VALUE :OLD.stock_minimo,
            'stock_maximo'  VALUE :OLD.stock_maximo,
            'version'       VALUE :OLD.version
            RETURNING VARCHAR2(4000)
        );
        v_despues     := JSON_OBJECT(
            'id_albergue'   VALUE :NEW.id_albergue,
            'id_insumo'     VALUE :NEW.id_insumo,
            'stock_actual'  VALUE :NEW.stock_actual,
            'stock_critico' VALUE :NEW.stock_critico,
            'stock_minimo'  VALUE :NEW.stock_minimo,
            'stock_maximo'  VALUE :NEW.stock_maximo,
            'version'       VALUE :NEW.version
            RETURNING VARCHAR2(4000)
        );
    ELSIF DELETING THEN
        v_op          := 'D';
        v_pk          := TO_CHAR(:OLD.id_albergue) || '-' || TO_CHAR(:OLD.id_insumo);
        v_usuario_app := :OLD.created_by;
        v_antes       := JSON_OBJECT(
            'id_albergue'   VALUE :OLD.id_albergue,
            'id_insumo'     VALUE :OLD.id_insumo,
            'stock_actual'  VALUE :OLD.stock_actual,
            'version'       VALUE :OLD.version
            RETURNING VARCHAR2(4000)
        );
        v_despues     := NULL;
    END IF;

    INSERT INTO auditoria_cambio (
        tabla, operacion, pk_valor, valor_antes, valor_despues, usuario_app
    ) VALUES (
        'STOCK_ALBERGUE', v_op, v_pk, v_antes, v_despues, v_usuario_app
    );
END trg_aiud_auditoria_stock_alb;
/

-- 5.3. Auditoría de SEMAFORO_INSUMO
CREATE OR REPLACE TRIGGER trg_aiud_auditoria_semaforo
AFTER INSERT OR UPDATE OR DELETE ON semaforo_insumo
FOR EACH ROW
DECLARE
    v_op          CHAR(1 BYTE);
    v_pk          VARCHAR2(80 BYTE);
    v_antes       CLOB;
    v_despues     CLOB;
    v_usuario_app NUMBER(10);
BEGIN
    IF INSERTING THEN
        v_op          := 'I';
        v_pk          := TO_CHAR(:NEW.id_semaforo);
        v_usuario_app := NVL(:NEW.id_usuario, :NEW.created_by);
        v_antes       := NULL;
        v_despues     := JSON_OBJECT(
            'id_semaforo' VALUE :NEW.id_semaforo,
            'id_albergue' VALUE :NEW.id_albergue,
            'id_insumo'   VALUE :NEW.id_insumo,
            'nivel'       VALUE :NEW.nivel,
            'origen'      VALUE :NEW.origen,
            'version'     VALUE :NEW.version
            RETURNING VARCHAR2(4000)
        );
    ELSIF UPDATING THEN
        v_op          := 'U';
        v_pk          := TO_CHAR(:NEW.id_semaforo);
        v_usuario_app := NVL(:NEW.id_usuario, :OLD.id_usuario);
        v_antes       := JSON_OBJECT(
            'id_semaforo' VALUE :OLD.id_semaforo,
            'id_albergue' VALUE :OLD.id_albergue,
            'id_insumo'   VALUE :OLD.id_insumo,
            'nivel'       VALUE :OLD.nivel,
            'origen'      VALUE :OLD.origen,
            'version'     VALUE :OLD.version
            RETURNING VARCHAR2(4000)
        );
        v_despues     := JSON_OBJECT(
            'id_semaforo' VALUE :NEW.id_semaforo,
            'id_albergue' VALUE :NEW.id_albergue,
            'id_insumo'   VALUE :NEW.id_insumo,
            'nivel'       VALUE :NEW.nivel,
            'origen'      VALUE :NEW.origen,
            'version'     VALUE :NEW.version
            RETURNING VARCHAR2(4000)
        );
    ELSIF DELETING THEN
        v_op          := 'D';
        v_pk          := TO_CHAR(:OLD.id_semaforo);
        v_usuario_app := :OLD.id_usuario;
        v_antes       := JSON_OBJECT(
            'id_semaforo' VALUE :OLD.id_semaforo,
            'id_albergue' VALUE :OLD.id_albergue,
            'id_insumo'   VALUE :OLD.id_insumo,
            'nivel'       VALUE :OLD.nivel
            RETURNING VARCHAR2(4000)
        );
        v_despues     := NULL;
    END IF;

    INSERT INTO auditoria_cambio (
        tabla, operacion, pk_valor, valor_antes, valor_despues, usuario_app
    ) VALUES (
        'SEMAFORO_INSUMO', v_op, v_pk, v_antes, v_despues, v_usuario_app
    );
END trg_aiud_auditoria_semaforo;
/

-- 5.4. Auditoría de FAMILIA
CREATE OR REPLACE TRIGGER trg_aiud_auditoria_familia
AFTER INSERT OR UPDATE OR DELETE ON familia
FOR EACH ROW
DECLARE
    v_op          CHAR(1 BYTE);
    v_pk          VARCHAR2(80 BYTE);
    v_antes       CLOB;
    v_despues     CLOB;
    v_usuario_app NUMBER(10);
BEGIN
    IF INSERTING THEN
        v_op          := 'I';
        v_pk          := TO_CHAR(:NEW.id_familia);
        v_usuario_app := :NEW.created_by;
        v_antes       := NULL;
        v_despues     := JSON_OBJECT(
            'id_familia'             VALUE :NEW.id_familia,
            'codigo_familia'         VALUE :NEW.codigo_familia,
            'condicion_vivienda'     VALUE :NEW.condicion_vivienda,
            'estado_familia'         VALUE :NEW.estado_familia,
            'id_familia_destino'     VALUE :NEW.id_familia_destino,
            'puntaje_vulnerabilidad' VALUE :NEW.puntaje_vulnerabilidad
            RETURNING VARCHAR2(4000)
        );
    ELSIF UPDATING THEN
        v_op          := 'U';
        v_pk          := TO_CHAR(:NEW.id_familia);
        v_usuario_app := NVL(:NEW.created_by, :OLD.created_by);
        v_antes       := JSON_OBJECT(
            'id_familia'             VALUE :OLD.id_familia,
            'codigo_familia'         VALUE :OLD.codigo_familia,
            'condicion_vivienda'     VALUE :OLD.condicion_vivienda,
            'estado_familia'         VALUE :OLD.estado_familia,
            'id_familia_destino'     VALUE :OLD.id_familia_destino,
            'puntaje_vulnerabilidad' VALUE :OLD.puntaje_vulnerabilidad
            RETURNING VARCHAR2(4000)
        );
        v_despues     := JSON_OBJECT(
            'id_familia'             VALUE :NEW.id_familia,
            'codigo_familia'         VALUE :NEW.codigo_familia,
            'condicion_vivienda'     VALUE :NEW.condicion_vivienda,
            'estado_familia'         VALUE :NEW.estado_familia,
            'id_familia_destino'     VALUE :NEW.id_familia_destino,
            'puntaje_vulnerabilidad' VALUE :NEW.puntaje_vulnerabilidad
            RETURNING VARCHAR2(4000)
        );
    ELSIF DELETING THEN
        v_op          := 'D';
        v_pk          := TO_CHAR(:OLD.id_familia);
        v_usuario_app := :OLD.created_by;
        v_antes       := JSON_OBJECT(
            'id_familia'             VALUE :OLD.id_familia,
            'codigo_familia'         VALUE :OLD.codigo_familia,
            'estado_familia'         VALUE :OLD.estado_familia
            RETURNING VARCHAR2(4000)
        );
        v_despues     := NULL;
    END IF;

    INSERT INTO auditoria_cambio (
        tabla, operacion, pk_valor, valor_antes, valor_despues, usuario_app
    ) VALUES (
        'FAMILIA', v_op, v_pk, v_antes, v_despues, v_usuario_app
    );
END trg_aiud_auditoria_familia;
/

-- 5.5. Auditoría de DONACION
CREATE OR REPLACE TRIGGER trg_aiud_auditoria_donacion
AFTER INSERT OR UPDATE OR DELETE ON donacion
FOR EACH ROW
DECLARE
    v_op          CHAR(1 BYTE);
    v_pk          VARCHAR2(80 BYTE);
    v_antes       CLOB;
    v_despues     CLOB;
    v_usuario_app NUMBER(10);
BEGIN
    IF INSERTING THEN
        v_op          := 'I';
        v_pk          := TO_CHAR(:NEW.id_donacion);
        v_usuario_app := NVL(:NEW.id_usuario_recibe, :NEW.created_by);
        v_antes       := NULL;
        v_despues     := JSON_OBJECT(
            'id_donacion'         VALUE :NEW.id_donacion,
            'codigo_acta'         VALUE :NEW.codigo_acta,
            'id_donante'          VALUE :NEW.id_donante,
            'id_acopio'           VALUE :NEW.id_acopio,
            'modalidad_entrega'   VALUE :NEW.modalidad_entrega,
            'estado'              VALUE :NEW.estado,
            'id_albergue_destino' VALUE :NEW.id_albergue_destino
            RETURNING VARCHAR2(4000)
        );
    ELSIF UPDATING THEN
        v_op          := 'U';
        v_pk          := TO_CHAR(:NEW.id_donacion);
        v_usuario_app := NVL(:NEW.id_usuario_recibe, :OLD.id_usuario_recibe);
        v_antes       := JSON_OBJECT(
            'id_donacion'         VALUE :OLD.id_donacion,
            'codigo_acta'         VALUE :OLD.codigo_acta,
            'id_acopio'           VALUE :OLD.id_acopio,
            'modalidad_entrega'   VALUE :OLD.modalidad_entrega,
            'estado'              VALUE :OLD.estado,
            'id_usuario_recibe'   VALUE :OLD.id_usuario_recibe
            RETURNING VARCHAR2(4000)
        );
        v_despues     := JSON_OBJECT(
            'id_donacion'         VALUE :NEW.id_donacion,
            'codigo_acta'         VALUE :NEW.codigo_acta,
            'id_acopio'           VALUE :NEW.id_acopio,
            'modalidad_entrega'   VALUE :NEW.modalidad_entrega,
            'estado'              VALUE :NEW.estado,
            'id_usuario_recibe'   VALUE :NEW.id_usuario_recibe
            RETURNING VARCHAR2(4000)
        );
    ELSIF DELETING THEN
        v_op          := 'D';
        v_pk          := TO_CHAR(:OLD.id_donacion);
        v_usuario_app := :OLD.id_usuario_recibe;
        v_antes       := JSON_OBJECT(
            'id_donacion' VALUE :OLD.id_donacion,
            'codigo_acta' VALUE :OLD.codigo_acta,
            'estado'      VALUE :OLD.estado
            RETURNING VARCHAR2(4000)
        );
        v_despues     := NULL;
    END IF;

    INSERT INTO auditoria_cambio (
        tabla, operacion, pk_valor, valor_antes, valor_despues, usuario_app
    ) VALUES (
        'DONACION', v_op, v_pk, v_antes, v_despues, v_usuario_app
    );
END trg_aiud_auditoria_donacion;
/

-- =============================================================================
-- 6. SINCRONIZACIÓN AUTOMÁTICA DE SECUENCIAS IDENTITY
-- Propósito: Alinea los generadores IDENTITY de todas las tablas con el máximo
--            ID existente (por ejemplo, tras cargas manuales de 02_seed_data.sql)
--            para evitar colisiones ORA-00001 en inserciones disparadas por
--            triggers o paquetes PL/SQL.
-- =============================================================================
BEGIN
    FOR r_id IN (
        SELECT table_name,
               column_name
          FROM user_tab_identity_cols
         ORDER BY table_name
    ) LOOP
        EXECUTE IMMEDIATE
            'ALTER TABLE ' || r_id.table_name
            || ' MODIFY ' || r_id.column_name
            || ' GENERATED BY DEFAULT ON NULL AS IDENTITY (START WITH LIMIT VALUE)';
    END LOOP;

    DBMS_UTILITY.COMPILE_SCHEMA(schema => USER, compile_all => FALSE);
END;
/

EXIT;
CREATE OR REPLACE TRIGGER trg_ddon_vencimiento
BEFORE INSERT OR UPDATE OF id_insumo, fecha_vencimiento ON detalle_donacion
FOR EACH ROW
DECLARE
  v_perecible insumo.es_perecible%TYPE;
BEGIN
  SELECT es_perecible INTO v_perecible FROM insumo WHERE id_insumo=:NEW.id_insumo;
  IF v_perecible=0 THEN
    :NEW.fecha_vencimiento := NULL;
  ELSIF :NEW.fecha_vencimiento IS NULL OR TRUNC(:NEW.fecha_vencimiento)<TRUNC(SYSDATE) THEN
    RAISE_APPLICATION_ERROR(-20006,'El insumo perecible requiere una fecha de vencimiento vigente.');
  END IF;
END;
/
