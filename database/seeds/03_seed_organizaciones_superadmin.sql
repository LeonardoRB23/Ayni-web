-- =============================================================================
-- AYNI WEB - 03_seed_organizaciones_superadmin.sql (Oracle Database 26ai)
-- Precarga idempotente (MERGE INTO) de Organizaciones Base y usuario SUPER_ADMIN
-- Actualiza las restricciones CHECK para soportar Gobernanza, Juntas Vecinales
-- sin RUC (SR000000001), rol SUPER_ADMIN / ADMIN_ORG y acopios RECEPCION_DIRECTA.
-- =============================================================================
SET DEFINE OFF;
WHENEVER SQLERROR EXIT SQL.SQLCODE ROLLBACK;

-- 1. Asegurar restricciones CHECK compatibles sin alterar columnas ni tipos de datos
DECLARE
  PROCEDURE replace_ck(p_table VARCHAR2, p_name VARCHAR2, p_expr VARCHAR2) IS
    v_cnt NUMBER;
  BEGIN
    SELECT COUNT(*) INTO v_cnt
      FROM user_constraints
     WHERE table_name = UPPER(p_table)
       AND constraint_name = UPPER(p_name);
    IF v_cnt > 0 THEN
      EXECUTE IMMEDIATE 'ALTER TABLE ' || p_table || ' DROP CONSTRAINT ' || p_name;
    END IF;
    EXECUTE IMMEDIATE 'ALTER TABLE ' || p_table || ' ADD CONSTRAINT ' || p_name || ' CHECK (' || p_expr || ')';
  END;
BEGIN
  replace_ck('organizacion', 'ck_org_ruc',  'REGEXP_LIKE(ruc, ''^((10|20)[0-9]{9}|00000000000|SR[0-9]{9})$'')');
  replace_ck('organizacion', 'ck_org_tipo', 'tipo IN (''PLATAFORMA'',''ESTADO_CENTRAL'',''GOBIERNO_CENTRAL'',''MUNICIPALIDAD'',''ONG'',''IGLESIA'',''PRIVADA'',''EMPRESA_PRIVADA'',''COMUNIDAD'',''DEFENSA_CIVIL'')');
  replace_ck('usuario',      'ck_usu_rol',  'rol IN (''SUPER_ADMIN'',''ADMIN_ORG'',''ADMIN'',''COORDINADOR'',''EMPADRONADOR'',''JEFE_ALBERGUE'',''GESTOR_ACOPIO'')');
  replace_ck('punto_acopio', 'ck_aco_tipo', 'tipo_punto IN (''CENTRAL'',''LOCAL'',''HUB_MUNICIPAL'',''RECEPCION_DIRECTA'')');
END;
/

-- 2. ORGANIZACION (4 registros base oficiales)
MERGE INTO organizacion tgt
USING (
  SELECT '00000000000' AS ruc,
         'Ayni Web — Gobernanza de Plataforma' AS nombre,
         'PLATAFORMA' AS tipo,
         'SISTEMA' AS plan_servicio,
         '01-0000000' AS telefono,
         'gobernanza@ayni.pe' AS email
    FROM dual
) src
ON (tgt.ruc = src.ruc AND tgt.eliminado = 0)
WHEN MATCHED THEN UPDATE SET
  tgt.nombre        = src.nombre,
  tgt.tipo          = src.tipo,
  tgt.plan_servicio = src.plan_servicio,
  tgt.telefono      = src.telefono,
  tgt.email         = src.email,
  tgt.activo        = 1,
  tgt.updated_at    = SYSTIMESTAMP
WHEN NOT MATCHED THEN INSERT (
  ruc, nombre, tipo, telefono, email, plan_servicio, activo, eliminado, created_at, updated_at
) VALUES (
  src.ruc, src.nombre, src.tipo, src.telefono, src.email, src.plan_servicio, 1, 0, SYSTIMESTAMP, SYSTIMESTAMP
);

MERGE INTO organizacion tgt
USING (
  SELECT '20135890031' AS ruc,
         'INDECI - Instituto Nacional de Defensa Civil' AS nombre,
         'ESTADO_CENTRAL' AS tipo,
         'INSTITUCIONAL' AS plan_servicio,
         '01-2259898' AS telefono,
         'contacto@indeci.gob.pe' AS email
    FROM dual
) src
ON (tgt.ruc = src.ruc AND tgt.eliminado = 0)
WHEN MATCHED THEN UPDATE SET
  tgt.nombre        = src.nombre,
  tgt.tipo          = src.tipo,
  tgt.plan_servicio = src.plan_servicio,
  tgt.telefono      = src.telefono,
  tgt.email         = src.email,
  tgt.activo        = 1,
  tgt.updated_at    = SYSTIMESTAMP
WHEN NOT MATCHED THEN INSERT (
  ruc, nombre, tipo, telefono, email, plan_servicio, activo, eliminado, created_at, updated_at
) VALUES (
  src.ruc, src.nombre, src.tipo, src.telefono, src.email, src.plan_servicio, 1, 0, SYSTIMESTAMP, SYSTIMESTAMP
);

MERGE INTO organizacion tgt
USING (
  SELECT '20101267467' AS ruc,
         'Cruz Roja Peruana' AS nombre,
         'ONG' AS tipo,
         'INSTITUCIONAL' AS plan_servicio,
         '01-2688105' AS telefono,
         'emergencias@cruzroja.org.pe' AS email
    FROM dual
) src
ON (tgt.ruc = src.ruc AND tgt.eliminado = 0)
WHEN MATCHED THEN UPDATE SET
  tgt.nombre        = src.nombre,
  tgt.tipo          = src.tipo,
  tgt.plan_servicio = src.plan_servicio,
  tgt.telefono      = src.telefono,
  tgt.email         = src.email,
  tgt.activo        = 1,
  tgt.updated_at    = SYSTIMESTAMP
WHEN NOT MATCHED THEN INSERT (
  ruc, nombre, tipo, telefono, email, plan_servicio, activo, eliminado, created_at, updated_at
) VALUES (
  src.ruc, src.nombre, src.tipo, src.telefono, src.email, src.plan_servicio, 1, 0, SYSTIMESTAMP, SYSTIMESTAMP
);

MERGE INTO organizacion tgt
USING (
  SELECT '20137025354' AS ruc,
         'Cáritas del Perú' AS nombre,
         'ONG' AS tipo,
         'INSTITUCIONAL' AS plan_servicio,
         '01-6135200' AS telefono,
         'ayuda@caritas.org.pe' AS email
    FROM dual
) src
ON (tgt.ruc = src.ruc AND tgt.eliminado = 0)
WHEN MATCHED THEN UPDATE SET
  tgt.nombre        = src.nombre,
  tgt.tipo          = src.tipo,
  tgt.plan_servicio = src.plan_servicio,
  tgt.telefono      = src.telefono,
  tgt.email         = src.email,
  tgt.activo        = 1,
  tgt.updated_at    = SYSTIMESTAMP
WHEN NOT MATCHED THEN INSERT (
  ruc, nombre, tipo, telefono, email, plan_servicio, activo, eliminado, created_at, updated_at
) VALUES (
  src.ruc, src.nombre, src.tipo, src.telefono, src.email, src.plan_servicio, 1, 0, SYSTIMESTAMP, SYSTIMESTAMP
);

COMMIT;

-- 3. USUARIO SUPER_ADMIN (vinculado a Ayni Web — Gobernanza de Plataforma)
-- Credencial inicial: superadmin@ayni.pe / Ayni2026! (hash bcrypt)
MERGE INTO usuario tgt
USING (
  SELECT o.id_organizacion,
         'DNI' AS tipo_documento,
         '00000001' AS num_documento,
         'Equipo' AS nombres,
         'Gobernanza Ayni' AS apellidos,
         'superadmin@ayni.pe' AS email,
         '$2b$10$NAHW1SCon0cUIURoabf3fe/y.lJoVDSnOOtwOrpxUwxrjE4Ixt546' AS password_hash,
         'SUPER_ADMIN' AS rol
    FROM organizacion o
   WHERE o.ruc = '00000000000'
     AND o.eliminado = 0
) src
ON (LOWER(TRIM(tgt.email)) = LOWER(TRIM(src.email)) AND tgt.eliminado = 0)
WHEN MATCHED THEN UPDATE SET
  tgt.id_organizacion       = src.id_organizacion,
  tgt.nombres               = src.nombres,
  tgt.apellidos             = src.apellidos,
  tgt.rol                   = src.rol,
  tgt.activo                = 1,
  tgt.requiere_cambio_clave = 0,
  tgt.updated_at            = SYSTIMESTAMP
WHEN NOT MATCHED THEN INSERT (
  id_organizacion, tipo_documento, num_documento, nombres, apellidos, email,
  password_hash, requiere_cambio_clave, rol, activo, eliminado, created_at, updated_at
) VALUES (
  src.id_organizacion, src.tipo_documento, src.num_documento, src.nombres, src.apellidos, src.email,
  src.password_hash, 0, src.rol, 1, 0, SYSTIMESTAMP, SYSTIMESTAMP
);

COMMIT;

ALTER TABLE organizacion MODIFY (id_organizacion GENERATED BY DEFAULT ON NULL AS IDENTITY (START WITH LIMIT VALUE));
ALTER TABLE usuario      MODIFY (id_usuario      GENERATED BY DEFAULT ON NULL AS IDENTITY (START WITH LIMIT VALUE));

PROMPT [OK] Organizaciones base (4) y usuario SUPER_ADMIN cargados correctamente.
