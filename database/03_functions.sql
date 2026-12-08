-- =============================================================================
-- PROYECTO AYNI - FASE 2: MOTOR DE CÁLCULO Y REGLAS DE NEGOCIO (03_functions.sql)
-- Motor: Oracle AI Database 26ai Free (FREEPDB1) / Compatible con Oracle 19c+
-- Componentes cubiertos:
--   1. Funciones PL/SQL modulares (incluyendo función DETERMINISTIC).
--   2. Estructuras de Control: IF / ELSIF / ELSE, expresiones y sentencias CASE,
--      y bucles iterativos FOR sobre cursores implícitos.
--   3. Manejo de Excepciones de consulta (NO_DATA_FOUND, VALUE_ERROR, OTHERS).
-- =============================================================================
SET DEFINE OFF;
SET ECHO ON;
SET SERVEROUTPUT ON;

-- -----------------------------------------------------------------------------
-- FUNCIÓN 1: fn_calcular_puntaje_vulnerabilidad
-- Propósito: Evalúa los integrantes con estado = 'ACTIVO' de una familia
--            (menores de 5 años, mayores de 65 años, gestantes, personas con
--            discapacidad, enfermedades crónicas, indocumentados temporales)
--            junto con la condición de su vivienda para retornar un puntaje
--            normalizado entre 0 y 100.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_calcular_puntaje_vulnerabilidad (
    p_id_familia IN familia.id_familia%TYPE
) RETURN NUMBER
IS
    v_condicion_vivienda familia.condicion_vivienda%TYPE;
    v_puntaje_total      NUMBER(8,2) := 0;
    v_edad_anios         NUMBER(5,2);
    v_total_activos      PLS_INTEGER := 0;
BEGIN
    -- 1. Obtener condición de vivienda de la familia
    SELECT f.condicion_vivienda
      INTO v_condicion_vivienda
      FROM familia f
     WHERE f.id_familia = p_id_familia;

    -- 2. Ponderación base por severidad de daño en la vivienda (CASE)
    CASE v_condicion_vivienda
        WHEN 'DESTRUIDA'   THEN v_puntaje_total := 40;
        WHEN 'COLAPSADA'   THEN v_puntaje_total := 40;
        WHEN 'INHABITABLE' THEN v_puntaje_total := 30;
        WHEN 'AFECTADA'    THEN v_puntaje_total := 15;
        WHEN 'SIN_DANO'    THEN v_puntaje_total := 5;
        ELSE                    v_puntaje_total := 10;
    END CASE;

    -- 3. Recorrido con bucle FOR sobre los integrantes activos de la familia
    FOR r_int IN (
        SELECT i.fecha_nacimiento,
               i.es_gestante,
               i.tiene_discapacidad,
               i.enfermedad_cronica,
               i.tipo_documento
          FROM integrante i
         WHERE i.id_familia = p_id_familia
           AND i.estado     = 'ACTIVO'
    ) LOOP
        v_total_activos := v_total_activos + 1;
        v_edad_anios    := TRUNC(MONTHS_BETWEEN(SYSDATE, r_int.fecha_nacimiento) / 12);

        -- Bono demográfico por grupo etario vulnerable (IF / ELSIF / ELSE)
        IF v_edad_anios < 5 THEN
            v_puntaje_total := v_puntaje_total + 12;
        ELSIF v_edad_anios >= 65 THEN
            v_puntaje_total := v_puntaje_total + 12;
        ELSIF v_edad_anios < 18 THEN
            v_puntaje_total := v_puntaje_total + 5;
        ELSE
            v_puntaje_total := v_puntaje_total + 2;
        END IF;

        -- Condiciones médicas y sociales de alta prioridad
        IF r_int.es_gestante = 1 THEN
            v_puntaje_total := v_puntaje_total + 15;
        END IF;

        IF r_int.tiene_discapacidad = 1 THEN
            v_puntaje_total := v_puntaje_total + 15;
        END IF;

        IF r_int.enfermedad_cronica = 1 THEN
            v_puntaje_total := v_puntaje_total + 10;
        END IF;

        IF r_int.tipo_documento = 'INDOCUMENTADO_TEMP' THEN
            v_puntaje_total := v_puntaje_total + 5;
        END IF;
    END LOOP;

    -- Si la familia no tiene integrantes activos, su vulnerabilidad operativa es 0
    IF v_total_activos = 0 THEN
        RETURN 0;
    END IF;

    -- 4. Normalización estricta en el rango [0..100]
    IF v_puntaje_total > 100 THEN
        v_puntaje_total := 100;
    ELSIF v_puntaje_total < 0 THEN
        v_puntaje_total := 0;
    END IF;

    RETURN ROUND(v_puntaje_total, 2);
EXCEPTION
    WHEN NO_DATA_FOUND THEN
        RETURN 0;
    WHEN OTHERS THEN
        RETURN 0;
END fn_calcular_puntaje_vulnerabilidad;
/

-- -----------------------------------------------------------------------------
-- FUNCIÓN 2: fn_calcular_umbral_albergue
-- Propósito: Escala dinámicamente el stock_critico o stock_minimo de un insumo
--            según el aforo_actual del albergue:
--            CEIL(GREATEST(aforo_actual, 1) / 100) * umbral_100p
--            (Garantiza al menos 1 bloque base de 100 personas para evitar 0).
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_calcular_umbral_albergue (
    p_id_albergue IN albergue.id_albergue%TYPE,
    p_id_insumo   IN insumo.id_insumo%TYPE,
    p_tipo_umbral IN VARCHAR2
) RETURN NUMBER
IS
    v_aforo_actual     albergue.aforo_actual%TYPE;
    v_umbral_crit_100p insumo.umbral_crit_100p%TYPE;
    v_umbral_min_100p  insumo.umbral_min_100p%TYPE;
    v_factor_escala    NUMBER(10,2);
    v_resultado        NUMBER(12,2);
BEGIN
    SELECT al.aforo_actual
      INTO v_aforo_actual
      FROM albergue al
     WHERE al.id_albergue = p_id_albergue;

    SELECT i.umbral_crit_100p,
           i.umbral_min_100p
      INTO v_umbral_crit_100p,
           v_umbral_min_100p
      FROM insumo i
     WHERE i.id_insumo = p_id_insumo;

    -- Escala por bloques de 100 personas (mínimo factor 1 cuando aforo = 0)
    v_factor_escala := CEIL(GREATEST(NVL(v_aforo_actual, 0), 1) / 100);

    IF UPPER(TRIM(p_tipo_umbral)) IN ('CRITICO', 'STOCK_CRITICO') THEN
        v_resultado := v_factor_escala * v_umbral_crit_100p;
    ELSIF UPPER(TRIM(p_tipo_umbral)) IN ('MINIMO', 'STOCK_MINIMO') THEN
        v_resultado := v_factor_escala * v_umbral_min_100p;
    ELSE
        v_resultado := v_factor_escala * v_umbral_min_100p;
    END IF;

    RETURN ROUND(v_resultado, 2);
EXCEPTION
    WHEN NO_DATA_FOUND THEN
        RETURN 0;
    WHEN OTHERS THEN
        RETURN 0;
END fn_calcular_umbral_albergue;
/

-- -----------------------------------------------------------------------------
-- FUNCIÓN 3: fn_evaluar_nivel_semaforo
-- Propósito: Función pura DETERMINISTIC que evalúa el nivel del semáforo de
--            abastecimiento ('ROJO', 'NARANJA', 'VERDE') comparando el stock
--            actual frente a los umbrales crítico y mínimo.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_evaluar_nivel_semaforo (
    p_stock_actual  IN NUMBER,
    p_stock_critico IN NUMBER,
    p_stock_minimo  IN NUMBER
) RETURN VARCHAR2 DETERMINISTIC
IS
    v_nivel VARCHAR2(10 BYTE);
BEGIN
    IF NVL(p_stock_actual, 0) <= NVL(p_stock_critico, 0) THEN
        v_nivel := 'ROJO';
    ELSIF NVL(p_stock_actual, 0) <= NVL(p_stock_minimo, 0) THEN
        v_nivel := 'NARANJA';
    ELSE
        v_nivel := 'VERDE';
    END IF;

    RETURN v_nivel;
END fn_evaluar_nivel_semaforo;
/

-- -----------------------------------------------------------------------------
-- FUNCIÓN 4: fn_verificar_elegibilidad_ciclo
-- Propósito: Verifica que ningún integrante ACTIVO de la familia posea ya un
--            beneficio con estado = 'VIGENTE' en beneficio_persona para el
--            ciclo de ayuda consultado (prevención antifraude).
--            Retorna 1 si la familia es elegible, o 0 si no es elegible.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_verificar_elegibilidad_ciclo (
    p_id_familia IN familia.id_familia%TYPE,
    p_id_ciclo   IN ciclo_ayuda.id_ciclo%TYPE
) RETURN NUMBER
IS
    v_estado_familia familia.estado_familia%TYPE;
    v_estado_ciclo   ciclo_ayuda.estado%TYPE;
    v_conteo_activos PLS_INTEGER := 0;
    v_conteo_benef   PLS_INTEGER := 0;
BEGIN
    -- 1. Validar que la familia exista y no haya sido absorbida (FUSIONADA)
    SELECT f.estado_familia
      INTO v_estado_familia
      FROM familia f
     WHERE f.id_familia = p_id_familia;

    IF v_estado_familia = 'FUSIONADA' THEN
        RETURN 0;
    END IF;

    -- 2. Validar que el ciclo exista
    SELECT c.estado
      INTO v_estado_ciclo
      FROM ciclo_ayuda c
     WHERE c.id_ciclo = p_id_ciclo;

    -- 3. Recorrer integrantes activos y verificar si alguno ya tiene beneficio VIGENTE
    FOR r_miembro IN (
        SELECT i.id_integrante
          FROM integrante i
         WHERE i.id_familia = p_id_familia
           AND i.estado     = 'ACTIVO'
    ) LOOP
        v_conteo_activos := v_conteo_activos + 1;

        SELECT COUNT(*)
          INTO v_conteo_benef
          FROM beneficio_persona bp
         WHERE bp.id_integrante = r_miembro.id_integrante
           AND bp.id_ciclo      = p_id_ciclo
           AND bp.estado        = 'VIGENTE';

        IF v_conteo_benef > 0 THEN
            RETURN 0; -- Al menos un integrante activo ya recibió el beneficio en este ciclo
        END IF;
    END LOOP;

    IF v_conteo_activos = 0 THEN
        RETURN 0;
    END IF;

    RETURN 1;
EXCEPTION
    WHEN NO_DATA_FOUND THEN
        RETURN 0;
    WHEN OTHERS THEN
        RETURN 0;
END fn_verificar_elegibilidad_ciclo;
/

-- -----------------------------------------------------------------------------
-- FUNCIÓN 5: fn_disponibilidad_fisica_almacen
-- Propósito: Verifica si un PUNTO_ACOPIO o ALBERGUE se encuentra ABIERTO/SATURADO
--            (no CERRADO ni eliminado) y dispone de capacidad libre suficiente
--            en peso (kg) y volumen (m3) para recibir un lote.
--            Retorna 1 si hay espacio disponible, o 0 si excede la capacidad.
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION fn_disponibilidad_fisica_almacen (
    p_tipo_ubicacion IN VARCHAR2,
    p_id_ubicacion   IN NUMBER,
    p_peso_kg        IN NUMBER,
    p_vol_m3         IN NUMBER
) RETURN NUMBER
IS
    v_cap_kg     NUMBER(12,2);
    v_act_kg     NUMBER(12,2);
    v_cap_m3     NUMBER(10,2);
    v_act_m3     NUMBER(10,2);
    v_estado     VARCHAR2(25 BYTE);
    v_eliminado  NUMBER(1);
BEGIN
    IF NVL(p_peso_kg, 0) < 0 OR NVL(p_vol_m3, 0) < 0 THEN
        RETURN 0;
    END IF;

    CASE UPPER(TRIM(p_tipo_ubicacion))
        WHEN 'PUNTO_ACOPIO' THEN
            SELECT pa.capacidad_max_kg,
                   pa.peso_actual_kg,
                   pa.capacidad_m3,
                   pa.volumen_actual_m3,
                   pa.estado,
                   pa.eliminado
              INTO v_cap_kg,
                   v_act_kg,
                   v_cap_m3,
                   v_act_m3,
                   v_estado,
                   v_eliminado
              FROM punto_acopio pa
             WHERE pa.id_acopio = p_id_ubicacion;

        WHEN 'ACOPIO' THEN
            SELECT pa.capacidad_max_kg,
                   pa.peso_actual_kg,
                   pa.capacidad_m3,
                   pa.volumen_actual_m3,
                   pa.estado,
                   pa.eliminado
              INTO v_cap_kg,
                   v_act_kg,
                   v_cap_m3,
                   v_act_m3,
                   v_estado,
                   v_eliminado
              FROM punto_acopio pa
             WHERE pa.id_acopio = p_id_ubicacion;

        WHEN 'ALBERGUE' THEN
            SELECT al.capacidad_almacen_kg,
                   al.peso_actual_kg,
                   al.capacidad_almacen_m3,
                   al.volumen_actual_m3,
                   al.estado,
                   al.eliminado
              INTO v_cap_kg,
                   v_act_kg,
                   v_cap_m3,
                   v_act_m3,
                   v_estado,
                   v_eliminado
              FROM albergue al
             WHERE al.id_albergue = p_id_ubicacion;

        ELSE
            RETURN 0;
    END CASE;

    IF v_eliminado = 1 OR v_estado = 'CERRADO' THEN
        RETURN 0;
    END IF;

    IF (v_act_kg + NVL(p_peso_kg, 0)) <= v_cap_kg
       AND (v_act_m3 + NVL(p_vol_m3, 0)) <= v_cap_m3 THEN
        RETURN 1;
    ELSE
        RETURN 0;
    END IF;
EXCEPTION
    WHEN NO_DATA_FOUND THEN
        RETURN 0;
    WHEN OTHERS THEN
        RETURN 0;
END fn_disponibilidad_fisica_almacen;
/

EXIT;
