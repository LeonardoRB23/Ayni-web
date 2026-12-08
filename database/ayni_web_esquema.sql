-- =============================================================================
-- AYNI WEB - ESQUEMA COMPLETO DE BASE DE DATOS (DDL + PL/SQL)
-- Motor: Oracle AI Database 26ai Free (FREEPDB1) / Compatible Oracle 19c+
-- Incluye 37 tablas, 249 nacionalidades, 6 vistas, 5 funciones, 15 triggers y 4 paquetes.
--
-- INSTRUCCIONES DE EJECUCION:
--   1. (Solo la primera vez, conectado como SYS/SYSTEM en FREEPDB1):
--      Ejecutar database/00_create_user.sql para crear el usuario AYNI_WEB.
--   2. Conectado como AYNI_WEB/AyniWeb2026@localhost:1521/FREEPDB1:
--      - En SQL*Plus / SQLcl:  @ayni_web_completo.sql
--      - En SQL Developer:     Abrir el archivo y presionar F5 (Ejecutar Script)
-- =============================================================================
SET DEFINE OFF;
SET SERVEROUTPUT ON;

-- #############################################################################
-- PARTE 1: TABLAS, RESTRICCIONES, INDICES Y NACIONALIDADES (01_schema_ddl.sql)
-- #############################################################################

-- =============================================================================
-- PROYECTO AYNI - ARQUITECTURA CONVERGENTE DE BASE DE DATOS (ORACLE 26ai Free / 19c+)
-- 36 Tablas en 3FN con Desnormalización Controlada + Índices Estratégicos y Funcionales
-- Reglas Globales de Diseño:
--   1. Integridad Referencial: Todas las llaves foráneas usan política ON DELETE NO ACTION
--      (implícito en Oracle) para impedir el borrado físico accidental de historial.
--      Las FKs compuestas que propagan atributos de contexto usan DEFERRABLE INITIALLY
--      IMMEDIATE para validar por sentencia en operación normal y permitir correcciones
--      administrativas atómicas (SET CONSTRAINTS ... DEFERRED) en paquetes PL/SQL.
--   2. Desnormalización Controlada: Los contadores físicos (aforo_actual, volumen_actual_m3,
--      peso_actual_kg, stock_actual, cantidad_disponible) se mantienen mediante
--      Package/Compound Trigger; las tablas de lotes y Kardex (movimiento_inventario)
--      son la fuente de verdad auditable.
--   3. Política de Ciclo de Vida / Borrado Lógico:
--      - Actores maestros (organizacion, usuario, donante): activo + eliminado, con
--        índices únicos condicionales (CASE WHEN eliminado = 0 ...) para permitir re-registro.
--      - Infraestructura/Eventos (emergencia, albergue, punto_acopio): estado + eliminado.
--      - Catálogos y asignaciones (insumo, unidad_medida, categoria_insumo, asignacion_operador): activo.
--      - Tablas transaccionales: máquina de estados en columna estado*.
--   4. Auditoría y Compatibilidad: Las 34 tablas maestras/transaccionales incluyen
--      created_at, created_by (referencia suave al operador) y updated_at. Se conservan
--      fecha_registro y fecha_actualiza por compatibilidad con consultas y modelo ER
--      (sincronizadas por trigger BEFORE INSERT OR UPDATE), mientras auditoria_cambio
--      almacena el historial forense detallado en JSON (antes/después).
--   5. Precisión de Identificadores: NUMBER(10) para entidades maestras/operativas y
--      NUMBER(12) para tablas históricas/transaccionales append-only de alto volumen.
-- =============================================================================


-- -----------------------------------------------------------------------------
-- DOMINIO 1: GEOGRAFÍA / UBIGEO OFICIAL INEI (Observación #1)
-- Nota: cod_departamento (2), cod_provincia (4) e id_distrito (6) usan CHAR(n)
-- conforme al estándar oficial de códigos Ubigeo del INEI.
-- -----------------------------------------------------------------------------
CREATE TABLE departamento (
    cod_departamento CHAR(2 BYTE)      CONSTRAINT pk_departamento PRIMARY KEY,
    nombre           VARCHAR2(80 BYTE) NOT NULL CONSTRAINT uq_dep_nombre UNIQUE,
    macro_region     VARCHAR2(30 BYTE) NOT NULL,
    created_at       TIMESTAMP         DEFAULT SYSTIMESTAMP NOT NULL,
    created_by       NUMBER(10),
    updated_at       TIMESTAMP         DEFAULT SYSTIMESTAMP NOT NULL,
    CONSTRAINT ck_dep_cod   CHECK (REGEXP_LIKE(cod_departamento, '^[0-9]{2}$')),
    CONSTRAINT ck_dep_macro CHECK (macro_region IN ('NORTE','CENTRO','SUR','ORIENTE','LIMA_CALLAO','LIMA_METROPOLITANA'))
);

CREATE TABLE provincia (
    cod_provincia    CHAR(4 BYTE)       CONSTRAINT pk_provincia PRIMARY KEY,
    cod_departamento CHAR(2 BYTE)       NOT NULL CONSTRAINT fk_prov_dep REFERENCES departamento(cod_departamento),
    nombre           VARCHAR2(100 BYTE) NOT NULL,
    created_at       TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    created_by       NUMBER(10),
    updated_at       TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    CONSTRAINT uq_prov_nombre UNIQUE (cod_departamento, nombre),
    CONSTRAINT ck_prov_cod    CHECK (SUBSTR(cod_provincia, 1, 2) = cod_departamento AND REGEXP_LIKE(cod_provincia, '^[0-9]{4}$'))
);

CREATE TABLE distrito (
    id_distrito            CHAR(6 BYTE)       CONSTRAINT pk_distrito PRIMARY KEY,
    cod_provincia          CHAR(4 BYTE)       NOT NULL CONSTRAINT fk_dist_prov REFERENCES provincia(cod_provincia),
    nombre                 VARCHAR2(100 BYTE) NOT NULL,
    altitud_msnm           NUMBER(5,0),
    nivel_riesgo_historico VARCHAR2(20 BYTE)  DEFAULT 'MEDIO' NOT NULL,
    created_at             TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    created_by             NUMBER(10),
    updated_at             TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    CONSTRAINT uq_dist_nombre UNIQUE (cod_provincia, nombre),
    CONSTRAINT ck_dist_cod    CHECK (SUBSTR(id_distrito, 1, 4) = cod_provincia AND REGEXP_LIKE(id_distrito, '^[0-9]{6}$')),
    CONSTRAINT ck_dist_riesgo CHECK (nivel_riesgo_historico IN ('BAJO','MEDIO','ALTO','MUY_ALTO'))
);

-- -----------------------------------------------------------------------------
-- DOMINIO 2: ACTORES, ORGANIZACIONES Y SEGURIDAD OPERATIVA
-- -----------------------------------------------------------------------------
CREATE TABLE organizacion (
    id_organizacion NUMBER(10) GENERATED BY DEFAULT ON NULL AS IDENTITY CONSTRAINT pk_organizacion PRIMARY KEY,
    ruc             CHAR(11 BYTE)      NOT NULL,
    nombre          VARCHAR2(150 BYTE) NOT NULL,
    tipo            VARCHAR2(40 BYTE)  NOT NULL,
    telefono        VARCHAR2(20 BYTE),
    email           VARCHAR2(100 BYTE),
    plan_servicio   VARCHAR2(30 BYTE)  DEFAULT 'ESTANDAR' NOT NULL,
    activo          NUMBER(1)          DEFAULT 1 NOT NULL,
    eliminado       NUMBER(1)          DEFAULT 0 NOT NULL,
    fecha_registro  TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    created_at      TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    created_by      NUMBER(10),
    updated_at      TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    CONSTRAINT ck_org_ruc   CHECK (REGEXP_LIKE(ruc, '^((10|20)[0-9]{9}|00000000000|SR[0-9]{9})$')),
    CONSTRAINT ck_org_tipo  CHECK (tipo IN ('PLATAFORMA','ESTADO_CENTRAL','GOBIERNO_CENTRAL','MUNICIPALIDAD','ONG','IGLESIA','PRIVADA','EMPRESA_PRIVADA','COMUNIDAD','DEFENSA_CIVIL')),
    CONSTRAINT ck_org_flags CHECK (activo IN (0, 1) AND eliminado IN (0, 1) AND (eliminado = 0 OR activo = 0))
);

CREATE TABLE usuario (
    id_usuario      NUMBER(10) GENERATED BY DEFAULT ON NULL AS IDENTITY CONSTRAINT pk_usuario PRIMARY KEY,
    id_organizacion NUMBER(10)         NOT NULL CONSTRAINT fk_usu_org REFERENCES organizacion(id_organizacion),
    tipo_documento  VARCHAR2(25 BYTE)  NOT NULL,
    num_documento   VARCHAR2(25 BYTE)  NOT NULL,
    nombres         VARCHAR2(100 BYTE) NOT NULL,
    apellidos       VARCHAR2(100 BYTE) NOT NULL,
    email           VARCHAR2(100 BYTE) NOT NULL,
    password_hash   VARCHAR2(255 BYTE) NOT NULL,
    requiere_cambio_clave NUMBER(1) DEFAULT 1 NOT NULL CONSTRAINT ck_usu_cambio_clave CHECK (requiere_cambio_clave IN (0,1)),
    rol             VARCHAR2(30 BYTE)  NOT NULL,
    activo          NUMBER(1)          DEFAULT 1 NOT NULL,
    eliminado       NUMBER(1)          DEFAULT 0 NOT NULL,
    fecha_registro  TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    created_at      TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    created_by      NUMBER(10),
    updated_at      TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    CONSTRAINT ck_usu_tipdoc CHECK (tipo_documento IN ('DNI','CE','PASAPORTE')),
    CONSTRAINT ck_usu_rol    CHECK (rol IN ('SUPER_ADMIN','ADMIN_ORG','ADMIN','COORDINADOR','EMPADRONADOR','JEFE_ALBERGUE','GESTOR_ACOPIO')),
    CONSTRAINT ck_usu_flags  CHECK (activo IN (0, 1) AND eliminado IN (0, 1) AND (eliminado = 0 OR activo = 0)),
    CONSTRAINT ck_usu_trim   CHECK (TRIM(num_documento) IS NOT NULL AND TRIM(email) IS NOT NULL)
);

CREATE TABLE donante (
    id_donante     NUMBER(10) GENERATED BY DEFAULT ON NULL AS IDENTITY CONSTRAINT pk_donante PRIMARY KEY,
    tipo_donante   VARCHAR2(30 BYTE)  NOT NULL,
    tipo_documento VARCHAR2(25 BYTE)  NOT NULL,
    num_documento  VARCHAR2(25 BYTE)  NOT NULL,
    nombre         VARCHAR2(150 BYTE) NOT NULL,
    telefono       VARCHAR2(20 BYTE),
    email          VARCHAR2(100 BYTE),
    password_hash  VARCHAR2(255 BYTE),
    activo         NUMBER(1)          DEFAULT 1 NOT NULL,
    eliminado      NUMBER(1)          DEFAULT 0 NOT NULL,
    fecha_registro TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    created_at     TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    created_by     NUMBER(10),
    updated_at     TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    CONSTRAINT ck_dnt_tipo   CHECK (tipo_donante IN ('PERSONA','EMPRESA','ONG','ESTADO','COOPERACION_INT')),
    CONSTRAINT ck_dnt_tipdoc CHECK (tipo_documento IN ('DNI','RUC','CE','PASAPORTE','CODIGO_INT')),
    CONSTRAINT ck_dnt_flags  CHECK (activo IN (0, 1) AND eliminado IN (0, 1) AND (eliminado = 0 OR activo = 0)),
    CONSTRAINT ck_dnt_trim   CHECK (TRIM(num_documento) IS NOT NULL AND (email IS NULL OR TRIM(email) IS NOT NULL))
);

-- -----------------------------------------------------------------------------
-- DOMINIO 3: EMERGENCIAS, ALBERGUES Y ACOPIOS
-- -----------------------------------------------------------------------------
CREATE TABLE emergencia (
    id_emergencia    NUMBER(10) GENERATED BY DEFAULT ON NULL AS IDENTITY CONSTRAINT pk_emergencia PRIMARY KEY,
    codigo_sinpad    VARCHAR2(30 BYTE),
    latitud NUMBER(10,7),
    longitud NUMBER(10,7),
    CONSTRAINT ck_emerg_coords CHECK ((latitud IS NULL AND longitud IS NULL) OR (latitud IS NOT NULL AND longitud IS NOT NULL AND latitud BETWEEN -90 AND 90 AND longitud BETWEEN -180 AND 180)),
    nombre           VARCHAR2(150 BYTE) NOT NULL,
    tipo_fenomeno    VARCHAR2(40 BYTE)  NOT NULL,
    id_distrito      CHAR(6 BYTE)       NOT NULL CONSTRAINT fk_emerg_dist REFERENCES distrito(id_distrito),
    fecha_inicio     DATE               NOT NULL,
    fecha_fin        DATE,
    nivel_afectacion VARCHAR2(30 BYTE)  NOT NULL,
    estado           VARCHAR2(25 BYTE)  DEFAULT 'ACTIVA' NOT NULL,
    id_usuario_crea  NUMBER(10)         NOT NULL CONSTRAINT fk_emerg_usu REFERENCES usuario(id_usuario),
    eliminado        NUMBER(1)          DEFAULT 0 NOT NULL,
    fecha_registro   TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    created_at       TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    created_by       NUMBER(10),
    updated_at       TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    CONSTRAINT ck_emerg_fechas CHECK (fecha_fin IS NULL OR fecha_fin >= fecha_inicio),
    CONSTRAINT ck_emerg_cierre CHECK ((estado = 'CERRADA' AND fecha_fin IS NOT NULL) OR (estado <> 'CERRADA' AND fecha_fin IS NULL)),
    CONSTRAINT ck_emerg_fenom  CHECK (tipo_fenomeno IN ('SISMO','HUAYCO','INUNDACION','DESLIZAMIENTO','HELADA_FRIAJE','INCENDIO','TSUNAMI','OTRO')),
    CONSTRAINT ck_emerg_nivel  CHECK (nivel_afectacion IN ('LEVE','MODERADO','SEVERO','CRITICO','MEGA_DESASTRE')),
    CONSTRAINT ck_emerg_estado CHECK (estado IN ('ACTIVA','CONTROLADA','CERRADA')),
    CONSTRAINT ck_emerg_flags  CHECK (eliminado IN (0, 1))
);

CREATE TABLE albergue (
    id_albergue          NUMBER(10) GENERATED BY DEFAULT ON NULL AS IDENTITY CONSTRAINT pk_albergue PRIMARY KEY,
    id_emergencia        NUMBER(10)         NOT NULL CONSTRAINT fk_alb_emerg REFERENCES emergencia(id_emergencia),
    id_organizacion      NUMBER(10)         NOT NULL CONSTRAINT fk_alb_org REFERENCES organizacion(id_organizacion),
    id_encargado         NUMBER(10)         CONSTRAINT fk_alb_enc REFERENCES usuario(id_usuario),
    id_distrito          CHAR(6 BYTE)       NOT NULL CONSTRAINT fk_alb_dist REFERENCES distrito(id_distrito),
    nombre               VARCHAR2(150 BYTE) NOT NULL,
    direccion            VARCHAR2(255 BYTE) NOT NULL,
    latitud              NUMBER(10,7)       NOT NULL,
    longitud             NUMBER(10,7)       NOT NULL,
    capacidad_maxima     NUMBER(6,0)        NOT NULL,
    aforo_actual         NUMBER(6,0)        DEFAULT 0 NOT NULL,
    capacidad_almacen_m3 NUMBER(10,2)       NOT NULL,
    volumen_actual_m3    NUMBER(10,2)       DEFAULT 0 NOT NULL,
    capacidad_almacen_kg NUMBER(12,2)       NOT NULL,
    peso_actual_kg       NUMBER(12,2)       DEFAULT 0 NOT NULL,
    tiene_olla_comun     NUMBER(1)          DEFAULT 1 NOT NULL,
    estado               VARCHAR2(25 BYTE)  DEFAULT 'ABIERTO' NOT NULL,
    version              NUMBER(10)         DEFAULT 0 NOT NULL,
    eliminado            NUMBER(1)          DEFAULT 0 NOT NULL,
    fecha_registro       TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    created_at           TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    created_by           NUMBER(10),
    updated_at           TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    -- uq_alb_id_emerg sirve como clave padre para FKs compuestas que validan pertenencia a la misma emergencia
    CONSTRAINT uq_alb_id_emerg UNIQUE (id_albergue, id_emergencia),
    CONSTRAINT ck_alb_coord    CHECK (latitud BETWEEN -90 AND 90 AND longitud BETWEEN -180 AND 180),
    CONSTRAINT ck_alb_aforo    CHECK (capacidad_maxima > 0 AND aforo_actual >= 0 AND aforo_actual <= capacidad_maxima),
    CONSTRAINT ck_alb_alm      CHECK (capacidad_almacen_m3 > 0 AND capacidad_almacen_kg > 0
                                  AND volumen_actual_m3 >= 0 AND volumen_actual_m3 <= capacidad_almacen_m3
                                  AND peso_actual_kg >= 0 AND peso_actual_kg <= capacidad_almacen_kg),
    CONSTRAINT ck_alb_estado   CHECK (estado IN ('ABIERTO','SATURADO','CERRADO')),
    CONSTRAINT ck_alb_flags    CHECK (tiene_olla_comun IN (0, 1) AND eliminado IN (0, 1))
);

CREATE TABLE punto_acopio (
    id_acopio         NUMBER(10) GENERATED BY DEFAULT ON NULL AS IDENTITY CONSTRAINT pk_punto_acopio PRIMARY KEY,
    id_organizacion   NUMBER(10)         NOT NULL CONSTRAINT fk_aco_org REFERENCES organizacion(id_organizacion),
    id_distrito       CHAR(6 BYTE)       NOT NULL CONSTRAINT fk_aco_dist REFERENCES distrito(id_distrito),
    id_responsable    NUMBER(10)         CONSTRAINT fk_aco_resp REFERENCES usuario(id_usuario),
    nombre            VARCHAR2(150 BYTE) NOT NULL,
    direccion         VARCHAR2(255 BYTE) NOT NULL,
    latitud           NUMBER(10,7),
    longitud          NUMBER(10,7),
    tipo_punto        VARCHAR2(25 BYTE)  DEFAULT 'CENTRAL' NOT NULL,
    capacidad_m3      NUMBER(10,2)       NOT NULL,
    volumen_actual_m3 NUMBER(10,2)       DEFAULT 0 NOT NULL,
    capacidad_max_kg  NUMBER(12,2)       NOT NULL,
    peso_actual_kg    NUMBER(12,2)       DEFAULT 0 NOT NULL,
    estado            VARCHAR2(25 BYTE)  DEFAULT 'ABIERTO' NOT NULL,
    version           NUMBER(10)         DEFAULT 0 NOT NULL,
    eliminado         NUMBER(1)          DEFAULT 0 NOT NULL,
    fecha_registro    TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    created_at        TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    created_by        NUMBER(10),
    updated_at        TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    CONSTRAINT ck_aco_coord  CHECK ((latitud IS NULL AND longitud IS NULL) OR (latitud BETWEEN -90 AND 90 AND longitud BETWEEN -180 AND 180)),
    CONSTRAINT ck_aco_tipo   CHECK (tipo_punto IN ('CENTRAL','LOCAL','HUB_MUNICIPAL','RECEPCION_DIRECTA')),
    CONSTRAINT ck_aco_cap    CHECK (capacidad_m3 > 0 AND capacidad_max_kg > 0
                                AND volumen_actual_m3 >= 0 AND volumen_actual_m3 <= capacidad_m3
                                AND peso_actual_kg >= 0 AND peso_actual_kg <= capacidad_max_kg),
    CONSTRAINT ck_aco_estado CHECK (estado IN ('ABIERTO','SATURADO','CERRADO')),
    CONSTRAINT ck_aco_flags  CHECK (eliminado IN (0, 1))
);

CREATE TABLE asignacion_operador (
    id_asig_operador NUMBER(10) GENERATED BY DEFAULT ON NULL AS IDENTITY CONSTRAINT pk_asignacion_operador PRIMARY KEY,
    id_usuario       NUMBER(10) NOT NULL CONSTRAINT fk_asigop_usu REFERENCES usuario(id_usuario),
    id_albergue      NUMBER(10) CONSTRAINT fk_asigop_alb REFERENCES albergue(id_albergue),
    id_acopio        NUMBER(10) CONSTRAINT fk_asigop_aco REFERENCES punto_acopio(id_acopio),
    fecha_desde      DATE       DEFAULT SYSDATE NOT NULL,
    fecha_hasta      DATE,
    activo           NUMBER(1)  DEFAULT 1 NOT NULL,
    created_at       TIMESTAMP  DEFAULT SYSTIMESTAMP NOT NULL,
    created_by       NUMBER(10),
    updated_at       TIMESTAMP  DEFAULT SYSTIMESTAMP NOT NULL,
    CONSTRAINT ck_asigop_xor      CHECK ((id_albergue IS NOT NULL AND id_acopio IS NULL) OR (id_albergue IS NULL AND id_acopio IS NOT NULL)),
    CONSTRAINT ck_asigop_fechas   CHECK (fecha_hasta IS NULL OR fecha_hasta >= fecha_desde),
    CONSTRAINT ck_asigop_vigencia CHECK (activo = 1 OR fecha_hasta IS NOT NULL),
    CONSTRAINT ck_asigop_flags    CHECK (activo IN (0, 1))
);

-- -----------------------------------------------------------------------------
-- DOMINIO 4: DAMNIFICADOS, DISPERSIÓN Y REUNIFICACIÓN FAMILIAR (Observación #5)
-- -----------------------------------------------------------------------------
CREATE TABLE familia (
    id_familia             NUMBER(10) GENERATED BY DEFAULT ON NULL AS IDENTITY CONSTRAINT pk_familia PRIMARY KEY,
    codigo_familia         VARCHAR2(30 BYTE)  NOT NULL CONSTRAINT uq_fam_codigo UNIQUE,
    id_distrito_origen     CHAR(6 BYTE)       NOT NULL CONSTRAINT fk_fam_dist REFERENCES distrito(id_distrito),
    direccion_origen       VARCHAR2(255 BYTE) NOT NULL,
    condicion_vivienda     VARCHAR2(30 BYTE)  NOT NULL,
    telefono               VARCHAR2(20 BYTE),
    estado_familia         VARCHAR2(25 BYTE)  DEFAULT 'CONSOLIDADA' NOT NULL,
    id_familia_destino     NUMBER(10),
    puntaje_vulnerabilidad NUMBER(6,2)        DEFAULT 0 NOT NULL,
    fecha_registro         TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    created_at             TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    created_by             NUMBER(10),
    updated_at             TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    CONSTRAINT uq_fam_fus_orig UNIQUE (id_familia, id_familia_destino),
    CONSTRAINT ck_fam_viv      CHECK (condicion_vivienda IN ('SIN_DANO','AFECTADA','INHABITABLE','DESTRUIDA')),
    CONSTRAINT ck_fam_estado   CHECK (estado_familia IN ('PROVISIONAL','CONSOLIDADA','FUSIONADA')),
    CONSTRAINT ck_fam_fusion   CHECK ((estado_familia = 'FUSIONADA' AND id_familia_destino IS NOT NULL AND id_familia_destino <> id_familia)
                                   OR (estado_familia <> 'FUSIONADA' AND id_familia_destino IS NULL))
);

CREATE TABLE nacionalidad (codigo VARCHAR2(2 BYTE) PRIMARY KEY, nombre VARCHAR2(100 CHAR) NOT NULL UNIQUE);
INSERT INTO nacionalidad (codigo,nombre) VALUES ('AD','Andorra');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('AE','Emiratos Árabes Unidos');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('AF','Afganistán');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('AG','Antigua y Barbuda');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('AI','Anguila');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('AL','Albania');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('AM','Armenia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('AO','Angola');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('AQ','Antártida');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('AR','Argentina');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('AS','Samoa Americana');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('AT','Austria');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('AU','Australia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('AW','Aruba');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('AX','Islas Åland');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('AZ','Azerbaiyán');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('BA','Bosnia y Herzegovina');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('BB','Barbados');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('BD','Bangladés');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('BE','Bélgica');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('BF','Burkina Faso');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('BG','Bulgaria');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('BH','Baréin');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('BI','Burundi');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('BJ','Benín');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('BL','San Bartolomé');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('BM','Bermudas');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('BN','Brunéi');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('BO','Bolivia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('BQ','Caribe neerlandés');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('BR','Brasil');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('BS','Bahamas');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('BT','Bután');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('BV','Isla Bouvet');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('BW','Botsuana');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('BY','Bielorrusia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('BZ','Belice');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('CA','Canadá');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('CC','Islas Cocos');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('CD','República Democrática del Congo');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('CF','República Centroafricana');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('CG','República del Congo');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('CH','Suiza');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('CI','Costa de Marfil');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('CK','Islas Cook');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('CL','Chile');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('CM','Camerún');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('CN','China');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('CO','Colombia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('CR','Costa Rica');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('CU','Cuba');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('CV','Cabo Verde');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('CW','Curazao');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('CX','Isla de Navidad');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('CY','Chipre');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('CZ','Chequia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('DE','Alemania');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('DJ','Yibuti');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('DK','Dinamarca');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('DM','Dominica');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('DO','República Dominicana');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('DZ','Argelia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('EC','Ecuador');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('EE','Estonia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('EG','Egipto');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('EH','Sáhara Occidental');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('ER','Eritrea');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('ES','España');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('ET','Etiopía');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('FI','Finlandia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('FJ','Fiyi');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('FK','Islas Malvinas');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('FM','Micronesia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('FO','Islas Feroe');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('FR','Francia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('GA','Gabón');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('GB','Reino Unido');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('GD','Granada');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('GE','Georgia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('GF','Guayana Francesa');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('GG','Guernesey');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('GH','Ghana');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('GI','Gibraltar');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('GL','Groenlandia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('GM','Gambia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('GN','Guinea');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('GP','Guadalupe');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('GQ','Guinea Ecuatorial');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('GR','Grecia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('GS','Islas Georgia del Sur y Sándwich del Sur');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('GT','Guatemala');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('GU','Guam');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('GW','Guinea-Bisáu');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('GY','Guyana');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('HK','RAE de Hong Kong (China)');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('HM','Islas Heard y McDonald');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('HN','Honduras');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('HR','Croacia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('HT','Haití');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('HU','Hungría');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('ID','Indonesia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('IE','Irlanda');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('IL','Israel');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('IM','Isla de Man');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('IN','India');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('IO','Territorio Británico del Océano Índico');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('IQ','Irak');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('IR','Irán');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('IS','Islandia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('IT','Italia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('JE','Jersey');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('JM','Jamaica');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('JO','Jordania');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('JP','Japón');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('KE','Kenia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('KG','Kirguistán');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('KH','Camboya');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('KI','Kiribati');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('KM','Comoras');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('KN','San Cristóbal y Nieves');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('KP','Corea del Norte');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('KR','Corea del Sur');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('KW','Kuwait');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('KY','Islas Caimán');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('KZ','Kazajistán');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('LA','Laos');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('LB','Líbano');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('LC','Santa Lucía');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('LI','Liechtenstein');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('LK','Sri Lanka');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('LR','Liberia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('LS','Lesoto');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('LT','Lituania');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('LU','Luxemburgo');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('LV','Letonia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('LY','Libia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('MA','Marruecos');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('MC','Mónaco');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('MD','Moldavia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('ME','Montenegro');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('MF','San Martín');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('MG','Madagascar');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('MH','Islas Marshall');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('MK','Macedonia del Norte');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('ML','Mali');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('MM','Myanmar (Birmania)');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('MN','Mongolia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('MO','RAE de Macao (China)');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('MP','Islas Marianas del Norte');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('MQ','Martinica');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('MR','Mauritania');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('MS','Montserrat');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('MT','Malta');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('MU','Mauricio');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('MV','Maldivas');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('MW','Malaui');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('MX','México');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('MY','Malasia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('MZ','Mozambique');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('NA','Namibia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('NC','Nueva Caledonia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('NE','Níger');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('NF','Isla Norfolk');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('NG','Nigeria');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('NI','Nicaragua');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('NL','Países Bajos');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('NO','Noruega');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('NP','Nepal');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('NR','Nauru');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('NU','Niue');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('NZ','Nueva Zelanda');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('OM','Omán');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('PA','Panamá');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('PE','Perú');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('PF','Polinesia Francesa');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('PG','Papúa Nueva Guinea');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('PH','Filipinas');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('PK','Pakistán');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('PL','Polonia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('PM','San Pedro y Miquelón');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('PN','Islas Pitcairn');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('PR','Puerto Rico');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('PS','Territorios Palestinos');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('PT','Portugal');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('PW','Palaos');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('PY','Paraguay');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('QA','Catar');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('RE','Reunión');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('RO','Rumania');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('RS','Serbia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('RU','Rusia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('RW','Ruanda');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('SA','Arabia Saudita');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('SB','Islas Salomón');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('SC','Seychelles');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('SD','Sudán');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('SE','Suecia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('SG','Singapur');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('SH','Santa Elena');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('SI','Eslovenia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('SJ','Svalbard y Jan Mayen');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('SK','Eslovaquia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('SL','Sierra Leona');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('SM','San Marino');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('SN','Senegal');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('SO','Somalia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('SR','Surinam');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('SS','Sudán del Sur');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('ST','Santo Tomé y Príncipe');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('SV','El Salvador');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('SX','Sint Maarten');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('SY','Siria');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('SZ','Esuatini');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('TC','Islas Turcas y Caicos');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('TD','Chad');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('TF','Territorios Australes Franceses');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('TG','Togo');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('TH','Tailandia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('TJ','Tayikistán');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('TK','Tokelau');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('TL','Timor-Leste');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('TM','Turkmenistán');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('TN','Túnez');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('TO','Tonga');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('TR','Turquía');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('TT','Trinidad y Tobago');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('TV','Tuvalu');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('TW','Taiwán');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('TZ','Tanzania');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('UA','Ucrania');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('UG','Uganda');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('UM','Islas menores alejadas de EE. UU.');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('US','Estados Unidos');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('UY','Uruguay');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('UZ','Uzbekistán');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('VA','Ciudad del Vaticano');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('VC','San Vicente y las Granadinas');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('VE','Venezuela');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('VG','Islas Vírgenes Británicas');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('VI','Islas Vírgenes de EE. UU.');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('VN','Vietnam');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('VU','Vanuatu');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('WF','Wallis y Futuna');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('WS','Samoa');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('YE','Yemen');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('YT','Mayotte');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('ZA','Sudáfrica');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('ZM','Zambia');
INSERT INTO nacionalidad (codigo,nombre) VALUES ('ZW','Zimbabue');

CREATE TABLE integrante (
    id_integrante          NUMBER(10) GENERATED BY DEFAULT ON NULL AS IDENTITY CONSTRAINT pk_integrante PRIMARY KEY,
    id_familia             NUMBER(10)         NOT NULL CONSTRAINT fk_int_familia REFERENCES familia(id_familia),
    tipo_documento         VARCHAR2(25 BYTE)  DEFAULT 'INDOCUMENTADO_TEMP' NOT NULL,
    num_documento          VARCHAR2(25 BYTE),
    nombres                VARCHAR2(100 BYTE) NOT NULL,
    apellidos              VARCHAR2(100 BYTE) NOT NULL,
    fecha_nacimiento       DATE               NOT NULL,
    sexo                   CHAR(1 BYTE)       NOT NULL,
    nacionalidad           VARCHAR2(2 BYTE) DEFAULT 'PE' NOT NULL CONSTRAINT fk_int_nacionalidad REFERENCES nacionalidad(codigo),
    parentesco             VARCHAR2(30 BYTE)  DEFAULT 'INDIVIDUAL_PROVISIONAL' NOT NULL,
    es_jefe                NUMBER(1)          DEFAULT 0 NOT NULL,
    es_receptor_autorizado NUMBER(1)          DEFAULT 0 NOT NULL,
    es_gestante            NUMBER(1)          DEFAULT 0 NOT NULL,
    tiene_discapacidad     NUMBER(1)          DEFAULT 0 NOT NULL,
    enfermedad_cronica     NUMBER(1)          DEFAULT 0 NOT NULL,
    necesidades_especiales VARCHAR2(255 BYTE),
    estado                 VARCHAR2(25 BYTE)  DEFAULT 'ACTIVO' NOT NULL,
    fecha_registro         TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    created_at             TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    created_by             NUMBER(10),
    updated_at             TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    CONSTRAINT ck_int_tipdoc   CHECK (tipo_documento IN ('DNI','CE','PASAPORTE','CUI_MENOR','INDOCUMENTADO_TEMP')),
    CONSTRAINT ck_int_doc_cons CHECK ((tipo_documento = 'INDOCUMENTADO_TEMP' AND num_documento IS NULL)
                                   OR (tipo_documento <> 'INDOCUMENTADO_TEMP' AND num_documento IS NOT NULL)),
    CONSTRAINT ck_int_trim     CHECK (num_documento IS NULL OR TRIM(num_documento) IS NOT NULL),
    CONSTRAINT ck_int_sexo     CHECK (sexo IN ('M','F')),
    CONSTRAINT ck_int_gestante CHECK (NOT (sexo = 'M' AND es_gestante = 1)),
    CONSTRAINT ck_int_jefe_aut CHECK (NOT (es_jefe = 1 AND es_receptor_autorizado = 0)),
    CONSTRAINT ck_int_flags    CHECK (es_jefe IN (0, 1) AND es_receptor_autorizado IN (0, 1) AND es_gestante IN (0, 1)
                                  AND tiene_discapacidad IN (0, 1) AND enfermedad_cronica IN (0, 1)),
    CONSTRAINT ck_int_estado   CHECK (estado IN ('ACTIVO','EGRESADO','FALLECIDO'))
);

CREATE TABLE empadronamiento (
    id_empadronamiento NUMBER(10) GENERATED BY DEFAULT ON NULL AS IDENTITY CONSTRAINT pk_empadronamiento PRIMARY KEY,
    id_familia         NUMBER(10)        NOT NULL CONSTRAINT fk_emp_familia REFERENCES familia(id_familia),
    id_albergue        NUMBER(10)        NOT NULL,
    id_emergencia      NUMBER(10)        NOT NULL,
    id_promotor        NUMBER(10)        NOT NULL CONSTRAINT fk_emp_promotor REFERENCES usuario(id_usuario),
    tipo_registro      VARCHAR2(25 BYTE) DEFAULT 'FAMILIAR' NOT NULL,
    numero_carpa       VARCHAR2(20 BYTE),
    fecha_registro     TIMESTAMP         DEFAULT SYSTIMESTAMP NOT NULL,
    fecha_salida       TIMESTAMP,
    estado_empad       VARCHAR2(25 BYTE) DEFAULT 'ACTIVO' NOT NULL,
    estado_ayuda       VARCHAR2(25 BYTE) DEFAULT 'PENDIENTE' NOT NULL,
    created_at         TIMESTAMP         DEFAULT SYSTIMESTAMP NOT NULL,
    created_by         NUMBER(10),
    updated_at         TIMESTAMP         DEFAULT SYSTIMESTAMP NOT NULL,
    CONSTRAINT uq_emp_fam_id        UNIQUE (id_familia, id_empadronamiento),
    CONSTRAINT uq_emp_fam_alb_emerg UNIQUE (id_empadronamiento, id_familia, id_albergue, id_emergencia),
    CONSTRAINT fk_emp_alb_emerg     FOREIGN KEY (id_albergue, id_emergencia)
                                    REFERENCES albergue(id_albergue, id_emergencia) DEFERRABLE INITIALLY IMMEDIATE,
    CONSTRAINT ck_emp_tipo          CHECK (tipo_registro IN ('INDIVIDUAL_PROVISIONAL','FAMILIAR')),
    CONSTRAINT ck_emp_fechas        CHECK (fecha_salida IS NULL OR fecha_salida >= fecha_registro),
    CONSTRAINT ck_emp_salida_est    CHECK ((estado_empad = 'ACTIVO' AND fecha_salida IS NULL) OR (estado_empad <> 'ACTIVO' AND fecha_salida IS NOT NULL)),
    CONSTRAINT ck_emp_estado        CHECK (estado_empad IN ('ACTIVO','EGRESADO','FUSIONADO','TRASLADADO')),
    CONSTRAINT ck_emp_ayuda         CHECK (estado_ayuda IN ('PENDIENTE','EN_ATENCION','ATENDIDO'))
);

CREATE TABLE integrante_familia_hist (
    id_hist        NUMBER(12) GENERATED BY DEFAULT ON NULL AS IDENTITY CONSTRAINT pk_integrante_familia_hist PRIMARY KEY,
    id_integrante  NUMBER(10)         NOT NULL CONSTRAINT fk_ifh_int REFERENCES integrante(id_integrante),
    id_familia_ant NUMBER(10)         NOT NULL CONSTRAINT fk_ifh_fam_ant REFERENCES familia(id_familia),
    id_familia_nue NUMBER(10)         NOT NULL CONSTRAINT fk_ifh_fam_nue REFERENCES familia(id_familia),
    id_empad_ant   NUMBER(10),
    id_empad_nue   NUMBER(10),
    fecha_cambio   TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    id_usuario     NUMBER(10)         NOT NULL CONSTRAINT fk_ifh_usu REFERENCES usuario(id_usuario),
    motivo         VARCHAR2(250 BYTE) NOT NULL,
    created_at     TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    created_by     NUMBER(10),
    updated_at     TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    CONSTRAINT fk_ifh_emp_ant_fam FOREIGN KEY (id_familia_ant, id_empad_ant)
                                  REFERENCES empadronamiento(id_familia, id_empadronamiento) DEFERRABLE INITIALLY IMMEDIATE,
    CONSTRAINT fk_ifh_emp_nue_fam FOREIGN KEY (id_familia_nue, id_empad_nue)
                                  REFERENCES empadronamiento(id_familia, id_empadronamiento) DEFERRABLE INITIALLY IMMEDIATE,
    CONSTRAINT ck_ifh_distintas   CHECK (id_familia_ant <> id_familia_nue)
);

CREATE TABLE fusion_familia (
    id_fusion          NUMBER(12) GENERATED BY DEFAULT ON NULL AS IDENTITY CONSTRAINT pk_fusion_familia PRIMARY KEY,
    id_familia_origen  NUMBER(10)         NOT NULL CONSTRAINT fk_fus_orig REFERENCES familia(id_familia),
    id_familia_destino NUMBER(10)         NOT NULL CONSTRAINT fk_fus_dest REFERENCES familia(id_familia),
    fecha_fusion       TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    id_usuario         NUMBER(10)         NOT NULL CONSTRAINT fk_fus_usu REFERENCES usuario(id_usuario),
    motivo             VARCHAR2(250 BYTE) NOT NULL,
    created_at         TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    created_by         NUMBER(10),
    updated_at         TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    -- Un solo índice no-único cubre uq_fus_origen, fk_fus_orig y fk_fus_orig_dest sin prefijo redundante
    CONSTRAINT uq_fus_origen    UNIQUE (id_familia_origen)
        USING INDEX (CREATE INDEX ix_fus_orig_dest ON fusion_familia (id_familia_origen, id_familia_destino)),
    -- Orden (id_familia_destino, id_familia_origen) cubre fk_fus_dest sin índice extra
    CONSTRAINT uq_fus_dest_orig UNIQUE (id_familia_destino, id_familia_origen)
        USING INDEX (CREATE UNIQUE INDEX uq_fus_dest_orig ON fusion_familia (id_familia_destino, id_familia_origen)),
    CONSTRAINT fk_fus_orig_dest FOREIGN KEY (id_familia_origen, id_familia_destino)
                                REFERENCES familia(id_familia, id_familia_destino) DEFERRABLE INITIALLY IMMEDIATE,
    CONSTRAINT ck_fus_distintas CHECK (id_familia_origen <> id_familia_destino)
);

-- Vincula familia(id_familia_destino, id_familia) con fusion_familia(id_familia_destino, id_familia_origen)
-- DEFERRABLE INITIALLY DEFERRED permite insertar/actualizar ambas tablas dentro de la misma transacción
ALTER TABLE familia ADD CONSTRAINT fk_fam_fus_par
    FOREIGN KEY (id_familia_destino, id_familia)
    REFERENCES fusion_familia(id_familia_destino, id_familia_origen)
    DEFERRABLE INITIALLY DEFERRED;

-- -----------------------------------------------------------------------------
-- DOMINIO 5: CATÁLOGO MAESTRO DE INSUMOS (Observación #3)
-- -----------------------------------------------------------------------------
CREATE TABLE unidad_medida (
    id_unidad        NUMBER(10) GENERATED BY DEFAULT ON NULL AS IDENTITY CONSTRAINT pk_unidad_medida PRIMARY KEY,
    codigo           VARCHAR2(15 BYTE) NOT NULL CONSTRAINT uq_uni_codigo UNIQUE,
    nombre           VARCHAR2(60 BYTE) NOT NULL,
    tipo_logistico   VARCHAR2(20 BYTE) NOT NULL,
    factor_peso_kg   NUMBER(10,3)      NOT NULL,
    permite_fraccion NUMBER(1)         DEFAULT 0 NOT NULL,
    activo           NUMBER(1)         DEFAULT 1 NOT NULL,
    created_at       TIMESTAMP         DEFAULT SYSTIMESTAMP NOT NULL,
    created_by       NUMBER(10),
    updated_at       TIMESTAMP         DEFAULT SYSTIMESTAMP NOT NULL,
    CONSTRAINT ck_uni_peso  CHECK (factor_peso_kg > 0),
    CONSTRAINT ck_uni_flags CHECK (permite_fraccion IN (0, 1) AND activo IN (0, 1))
);

CREATE TABLE categoria_insumo (
    id_categoria   NUMBER(10) GENERATED BY DEFAULT ON NULL AS IDENTITY CONSTRAINT pk_categoria_insumo PRIMARY KEY,
    codigo_cat     VARCHAR2(15 BYTE)  NOT NULL CONSTRAINT uq_cat_codigo UNIQUE,
    nombre         VARCHAR2(100 BYTE) NOT NULL CONSTRAINT uq_cat_nombre UNIQUE,
    descripcion    VARCHAR2(255 BYTE),
    prioridad_base NUMBER(2,0)        DEFAULT 5 NOT NULL,
    activo         NUMBER(1)          DEFAULT 1 NOT NULL,
    created_at     TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    created_by     NUMBER(10),
    updated_at     TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    CONSTRAINT ck_cat_prio  CHECK (prioridad_base BETWEEN 1 AND 10),
    CONSTRAINT ck_cat_flags CHECK (activo IN (0, 1))
);

CREATE TABLE insumo (
    id_insumo        NUMBER(10) GENERATED BY DEFAULT ON NULL AS IDENTITY CONSTRAINT pk_insumo PRIMARY KEY,
    sku              VARCHAR2(30 BYTE)  NOT NULL CONSTRAINT uq_ins_sku UNIQUE,
    id_categoria     NUMBER(10)         NOT NULL CONSTRAINT fk_ins_cat REFERENCES categoria_insumo(id_categoria),
    id_unidad        NUMBER(10)         NOT NULL CONSTRAINT fk_ins_uni REFERENCES unidad_medida(id_unidad),
    nombre           VARCHAR2(150 BYTE) NOT NULL,
    presentacion     VARCHAR2(80 BYTE)  NOT NULL,
    es_perecible     NUMBER(1)          DEFAULT 0 NOT NULL,
    apto_olla_comun  NUMBER(1)          DEFAULT 0 NOT NULL,
    volumen_m3       NUMBER(8,4)        NOT NULL,
    umbral_crit_100p NUMBER(12,2)       DEFAULT 0 NOT NULL,
    umbral_min_100p  NUMBER(12,2)       DEFAULT 0 NOT NULL,
    stock_max_def    NUMBER(12,2)       NOT NULL,
    activo           NUMBER(1)          DEFAULT 1 NOT NULL,
    created_at       TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    created_by       NUMBER(10),
    updated_at       TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    CONSTRAINT uq_ins_nom_pres UNIQUE (nombre, presentacion),
    CONSTRAINT ck_ins_vol      CHECK (volumen_m3 > 0),
    CONSTRAINT ck_ins_umbrales CHECK (umbral_crit_100p >= 0 AND umbral_crit_100p <= umbral_min_100p AND umbral_min_100p <= stock_max_def),
    CONSTRAINT ck_ins_flags    CHECK (es_perecible IN (0, 1) AND apto_olla_comun IN (0, 1) AND activo IN (0, 1))
);

-- -----------------------------------------------------------------------------
-- DOMINIO 6: LOGÍSTICA MACRO -> MICRO, STOCK FÍSICO Y SEMÁFORO (Obs. #2 y #4)
-- Nota: En donacion con modalidad DIRECTA_ALBERGUE, id_acopio representa el
-- punto de acopio supervisor/administrador que registra y audita el acta.
-- -----------------------------------------------------------------------------
CREATE TABLE donacion (
    id_donacion            NUMBER(10) GENERATED BY DEFAULT ON NULL AS IDENTITY CONSTRAINT pk_donacion PRIMARY KEY,
    codigo_acta            VARCHAR2(30 BYTE)  NOT NULL CONSTRAINT uq_dnc_acta UNIQUE,
    id_donante             NUMBER(10)         NOT NULL CONSTRAINT fk_dnc_donante REFERENCES donante(id_donante),
    id_acopio              NUMBER(10)         NOT NULL CONSTRAINT fk_dnc_acopio REFERENCES punto_acopio(id_acopio),
    id_emergencia_destino  NUMBER(10)         CONSTRAINT fk_dnc_emerg REFERENCES emergencia(id_emergencia) DEFERRABLE INITIALLY IMMEDIATE,
    id_albergue_destino    NUMBER(10),
    modalidad_entrega      VARCHAR2(30 BYTE)  DEFAULT 'DEJA_EN_ACOPIO' NOT NULL,
    estado                 VARCHAR2(25 BYTE)  DEFAULT 'REGISTRADA' NOT NULL,
    fecha_registro         TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    fecha_estimada_llegada DATE,
    fecha_recepcion        TIMESTAMP,
    id_usuario_recibe      NUMBER(10)         CONSTRAINT fk_dnc_usurec REFERENCES usuario(id_usuario),
    observaciones          VARCHAR2(255 BYTE),
    created_at             TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    created_by             NUMBER(10),
    updated_at             TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    CONSTRAINT uq_dnc_id_aco      UNIQUE (id_donacion, id_acopio),
    CONSTRAINT fk_dnc_alb_emerg   FOREIGN KEY (id_albergue_destino, id_emergencia_destino)
                                  REFERENCES albergue(id_albergue, id_emergencia) DEFERRABLE INITIALLY IMMEDIATE,
    CONSTRAINT ck_dnc_modalidad   CHECK (modalidad_entrega IN ('DEJA_EN_ACOPIO','RECOJO','DIRECTA_ALBERGUE')),
    CONSTRAINT ck_dnc_directa_alb CHECK ((modalidad_entrega = 'DIRECTA_ALBERGUE' AND id_albergue_destino IS NOT NULL AND id_emergencia_destino IS NOT NULL)
                                      OR (modalidad_entrega <> 'DIRECTA_ALBERGUE' AND id_albergue_destino IS NULL)),
    CONSTRAINT ck_dnc_estado      CHECK (estado IN ('REGISTRADA','EN_TRANSITO','RECIBIDA','DISTRIBUIDA','LIQUIDADA','CANCELADA')),
    CONSTRAINT ck_dnc_recep       CHECK (fecha_recepcion IS NULL OR fecha_recepcion >= fecha_registro),
    CONSTRAINT ck_dnc_recep_est   CHECK ((estado IN ('RECIBIDA','DISTRIBUIDA','LIQUIDADA') AND fecha_recepcion IS NOT NULL AND id_usuario_recibe IS NOT NULL)
                                      OR (estado IN ('REGISTRADA','EN_TRANSITO','CANCELADA') AND fecha_recepcion IS NULL AND id_usuario_recibe IS NULL))
);

CREATE TABLE detalle_donacion (
    id_det_donacion     NUMBER(10) GENERATED BY DEFAULT ON NULL AS IDENTITY CONSTRAINT pk_detalle_donacion PRIMARY KEY,
    id_donacion         NUMBER(10)        NOT NULL,
    id_acopio           NUMBER(10)        NOT NULL,
    id_insumo           NUMBER(10)        NOT NULL CONSTRAINT fk_ddon_ins REFERENCES insumo(id_insumo),
    nro_lote            VARCHAR2(40 BYTE) DEFAULT 'S/L' NOT NULL,
    fecha_vencimiento   DATE,
    cantidad            NUMBER(12,2)      NOT NULL,
    cantidad_disponible NUMBER(12,2)      NOT NULL,
    estado_lote         VARCHAR2(25 BYTE) DEFAULT 'APTO' NOT NULL,
    version             NUMBER(10)        DEFAULT 0 NOT NULL,
    created_at          TIMESTAMP         DEFAULT SYSTIMESTAMP NOT NULL,
    created_by          NUMBER(10),
    updated_at          TIMESTAMP         DEFAULT SYSTIMESTAMP NOT NULL,
    -- uq_ddon_lote incluye id_acopio para cubrir fk_ddon_dnc_aco sin índice adicional
    CONSTRAINT uq_ddon_lote       UNIQUE (id_donacion, id_acopio, id_insumo, nro_lote),
    CONSTRAINT uq_ddon_id_aco_ins UNIQUE (id_det_donacion, id_acopio, id_insumo),
    CONSTRAINT fk_ddon_dnc_aco    FOREIGN KEY (id_donacion, id_acopio)
                                  REFERENCES donacion(id_donacion, id_acopio) DEFERRABLE INITIALLY IMMEDIATE,
    CONSTRAINT ck_ddon_cant       CHECK (cantidad > 0 AND cantidad_disponible >= 0 AND cantidad_disponible <= cantidad),
    CONSTRAINT ck_ddon_estado     CHECK (estado_lote IN ('APTO','CUARENTENA','BLOQUEADO_VENCIDO'))
);

CREATE TABLE stock_acopio (
    id_acopio       NUMBER(10)   NOT NULL CONSTRAINT fk_staco_aco REFERENCES punto_acopio(id_acopio),
    id_insumo       NUMBER(10)   NOT NULL CONSTRAINT fk_staco_ins REFERENCES insumo(id_insumo),
    stock_actual    NUMBER(12,2) DEFAULT 0 NOT NULL,
    stock_maximo    NUMBER(12,2) NOT NULL,
    fecha_actualiza TIMESTAMP    DEFAULT SYSTIMESTAMP NOT NULL,
    version         NUMBER(10)   DEFAULT 0 NOT NULL,
    created_at      TIMESTAMP    DEFAULT SYSTIMESTAMP NOT NULL,
    created_by      NUMBER(10),
    updated_at      TIMESTAMP    DEFAULT SYSTIMESTAMP NOT NULL,
    CONSTRAINT pk_stock_acopio PRIMARY KEY (id_acopio, id_insumo),
    CONSTRAINT ck_staco_lim    CHECK (stock_actual >= 0 AND stock_maximo > 0 AND stock_actual <= stock_maximo)
);

CREATE TABLE asignacion_albergue (
    id_asignacion       NUMBER(10) GENERATED BY DEFAULT ON NULL AS IDENTITY CONSTRAINT pk_asignacion_albergue PRIMARY KEY,
    numero_guia         VARCHAR2(30 BYTE)  NOT NULL CONSTRAINT uq_asig_guia UNIQUE,
    id_acopio           NUMBER(10)         NOT NULL CONSTRAINT fk_asig_aco REFERENCES punto_acopio(id_acopio),
    id_albergue         NUMBER(10)         NOT NULL CONSTRAINT fk_asig_alb REFERENCES albergue(id_albergue),
    placa_vehiculo      VARCHAR2(15 BYTE),
    conductor_nombre    VARCHAR2(100 BYTE),
    fecha_asignacion    TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    fecha_recepcion     TIMESTAMP,
    estado              VARCHAR2(25 BYTE)  DEFAULT 'EN_TRANSITO' NOT NULL,
    id_usuario_despacha NUMBER(10)         NOT NULL CONSTRAINT fk_asig_usudesp REFERENCES usuario(id_usuario),
    id_usuario_recibe   NUMBER(10)         CONSTRAINT fk_asig_usurec REFERENCES usuario(id_usuario),
    observacion         VARCHAR2(255 BYTE),
    created_at          TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    created_by          NUMBER(10),
    updated_at          TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    CONSTRAINT uq_asig_id_aco_alb UNIQUE (id_asignacion, id_acopio, id_albergue),
    CONSTRAINT ck_asig_estado     CHECK (estado IN ('DESPACHADA','EN_TRANSITO','RECIBIDA','RECIBIDA_CON_MERMA','ANULADA')),
    CONSTRAINT ck_asig_fechas     CHECK (fecha_recepcion IS NULL OR fecha_recepcion >= fecha_asignacion),
    CONSTRAINT ck_asig_recep_est  CHECK ((estado IN ('RECIBIDA','RECIBIDA_CON_MERMA') AND fecha_recepcion IS NOT NULL AND id_usuario_recibe IS NOT NULL)
                                      OR (estado IN ('DESPACHADA','EN_TRANSITO','ANULADA') AND fecha_recepcion IS NULL AND id_usuario_recibe IS NULL))
);

CREATE TABLE detalle_asignacion (
    id_det_asignacion   NUMBER(10) GENERATED BY DEFAULT ON NULL AS IDENTITY CONSTRAINT pk_detalle_asignacion PRIMARY KEY,
    id_asignacion       NUMBER(10)   NOT NULL,
    id_det_donacion     NUMBER(10)   NOT NULL,
    id_acopio           NUMBER(10)   NOT NULL,
    id_albergue         NUMBER(10)   NOT NULL,
    id_insumo           NUMBER(10)   NOT NULL,
    cantidad_enviada    NUMBER(12,2) NOT NULL,
    cantidad_recibida   NUMBER(12,2) DEFAULT 0 NOT NULL,
    cantidad_disponible NUMBER(12,2) DEFAULT 0 NOT NULL,
    version             NUMBER(10)   DEFAULT 0 NOT NULL,
    created_at          TIMESTAMP    DEFAULT SYSTIMESTAMP NOT NULL,
    created_by          NUMBER(10),
    updated_at          TIMESTAMP    DEFAULT SYSTIMESTAMP NOT NULL,
    -- uq_dasig_lote incluye (id_acopio, id_albergue) para cubrir fk_dasig_asig_aco sin índice adicional
    CONSTRAINT uq_dasig_lote        UNIQUE (id_asignacion, id_acopio, id_albergue, id_det_donacion),
    CONSTRAINT uq_dasig_id_aco_ins  UNIQUE (id_det_asignacion, id_acopio, id_insumo),
    CONSTRAINT uq_dasig_id_alb_ins  UNIQUE (id_det_asignacion, id_albergue, id_insumo),
    CONSTRAINT fk_dasig_asig_aco    FOREIGN KEY (id_asignacion, id_acopio, id_albergue)
                                    REFERENCES asignacion_albergue(id_asignacion, id_acopio, id_albergue) DEFERRABLE INITIALLY IMMEDIATE,
    CONSTRAINT fk_dasig_ddon_aco    FOREIGN KEY (id_det_donacion, id_acopio, id_insumo)
                                    REFERENCES detalle_donacion(id_det_donacion, id_acopio, id_insumo) DEFERRABLE INITIALLY IMMEDIATE,
    CONSTRAINT ck_dasig_cant        CHECK (cantidad_enviada > 0 AND cantidad_recibida >= 0
                                       AND cantidad_recibida <= cantidad_enviada
                                       AND cantidad_disponible >= 0 AND cantidad_disponible <= cantidad_recibida)
);

CREATE TABLE stock_albergue (
    id_albergue     NUMBER(10)   NOT NULL CONSTRAINT fk_stalb_alb REFERENCES albergue(id_albergue),
    id_insumo       NUMBER(10)   NOT NULL CONSTRAINT fk_stalb_ins REFERENCES insumo(id_insumo),
    stock_actual    NUMBER(12,2) DEFAULT 0 NOT NULL,
    stock_critico   NUMBER(12,2) NOT NULL,
    stock_minimo    NUMBER(12,2) NOT NULL,
    stock_maximo    NUMBER(12,2) NOT NULL,
    fecha_actualiza TIMESTAMP    DEFAULT SYSTIMESTAMP NOT NULL,
    version         NUMBER(10)   DEFAULT 0 NOT NULL,
    created_at      TIMESTAMP    DEFAULT SYSTIMESTAMP NOT NULL,
    created_by      NUMBER(10),
    updated_at      TIMESTAMP    DEFAULT SYSTIMESTAMP NOT NULL,
    CONSTRAINT pk_stock_albergue PRIMARY KEY (id_albergue, id_insumo),
    CONSTRAINT ck_stalb_umbrales CHECK (stock_actual >= 0 AND stock_critico >= 0
                                    AND stock_critico <= stock_minimo
                                    AND stock_minimo <= stock_maximo
                                    AND stock_actual <= stock_maximo)
);

CREATE TABLE semaforo_insumo (
    id_semaforo     NUMBER(10) GENERATED BY DEFAULT ON NULL AS IDENTITY CONSTRAINT pk_semaforo_insumo PRIMARY KEY,
    id_albergue     NUMBER(10)        NOT NULL,
    id_insumo       NUMBER(10)        NOT NULL,
    nivel           VARCHAR2(10 BYTE) DEFAULT 'ROJO' NOT NULL,
    origen          VARCHAR2(10 BYTE) DEFAULT 'AUTO' NOT NULL,
    fecha_actualiza TIMESTAMP         DEFAULT SYSTIMESTAMP NOT NULL,
    id_usuario      NUMBER(10)        CONSTRAINT fk_sem_usu REFERENCES usuario(id_usuario),
    version         NUMBER(10)        DEFAULT 0 NOT NULL,
    created_at      TIMESTAMP         DEFAULT SYSTIMESTAMP NOT NULL,
    created_by      NUMBER(10),
    updated_at      TIMESTAMP         DEFAULT SYSTIMESTAMP NOT NULL,
    CONSTRAINT uq_sem_alb_ins    UNIQUE (id_albergue, id_insumo),
    CONSTRAINT fk_sem_stalb      FOREIGN KEY (id_albergue, id_insumo)
                                 REFERENCES stock_albergue(id_albergue, id_insumo) DEFERRABLE INITIALLY IMMEDIATE,
    CONSTRAINT ck_sem_nivel      CHECK (nivel IN ('VERDE','NARANJA','ROJO')),
    CONSTRAINT ck_sem_origen     CHECK (origen IN ('AUTO','MANUAL')),
    CONSTRAINT ck_sem_manual_usu CHECK ((origen = 'MANUAL' AND id_usuario IS NOT NULL) OR (origen = 'AUTO'))
);

-- -----------------------------------------------------------------------------
-- DOMINIO 7: DISTRIBUCIÓN, OLLA COMÚN, TRAZABILIDAD Y ANTIFRAUDE (Obs. #5 y #6)
-- Nota de negocio: entrega.tipo_entrega se mantiene independiente de ciclo_ayuda.tipo_ayuda
-- porque dentro de un mismo ciclo operativo se pueden entregar distintos tipos de kits.
-- -----------------------------------------------------------------------------
CREATE TABLE ciclo_ayuda (
    id_ciclo      NUMBER(10) GENERATED BY DEFAULT ON NULL AS IDENTITY CONSTRAINT pk_ciclo_ayuda PRIMARY KEY,
    id_emergencia NUMBER(10)        NOT NULL CONSTRAINT fk_ciclo_emerg REFERENCES emergencia(id_emergencia),
    codigo_ciclo  VARCHAR2(40 BYTE) NOT NULL,
    nombre VARCHAR2(150 CHAR),
    tipo_ayuda    VARCHAR2(25 BYTE) NOT NULL,
    dia_operativo DATE              NOT NULL,
    estado        VARCHAR2(25 BYTE) DEFAULT 'ABIERTO' NOT NULL,
    created_at    TIMESTAMP         DEFAULT SYSTIMESTAMP NOT NULL,
    created_by    NUMBER(10),
    updated_at    TIMESTAMP         DEFAULT SYSTIMESTAMP NOT NULL,
    CONSTRAINT uq_ciclo_emerg    UNIQUE (id_emergencia, codigo_ciclo),
    CONSTRAINT uq_ciclo_dia_tipo UNIQUE (id_emergencia, dia_operativo, tipo_ayuda),
    CONSTRAINT uq_ciclo_id_emerg UNIQUE (id_ciclo, id_emergencia),
    CONSTRAINT ck_ciclo_tipo     CHECK (tipo_ayuda IN ('RACION_DIARIA','DESAYUNO_OLLA','ALMUERZO_OLLA','CENA_OLLA','SUPLEMENTO_OLLA','KIT_ABRIGO','KIT_HIGIENE','KIT_SALUD','OTRO')),
    CONSTRAINT ck_ciclo_estado   CHECK (estado IN ('ABIERTO','CERRADO'))
);

CREATE TABLE entrega (
    id_entrega             NUMBER(10) GENERATED BY DEFAULT ON NULL AS IDENTITY CONSTRAINT pk_entrega PRIMARY KEY,
    id_empadronamiento     NUMBER(10)         NOT NULL,
    id_familia             NUMBER(10)         NOT NULL,
    id_albergue            NUMBER(10)         NOT NULL,
    id_emergencia          NUMBER(10)         NOT NULL,
    id_ciclo               NUMBER(10)         NOT NULL,
    id_integrante_receptor NUMBER(10)         NOT NULL,
    tipo_entrega           VARCHAR2(20 BYTE)  NOT NULL,
    fecha_entrega          TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    fecha_dia              DATE GENERATED ALWAYS AS (TRUNC(CAST(fecha_entrega AS DATE))) VIRTUAL,
    estado                 VARCHAR2(25 BYTE)  DEFAULT 'VALIDA' NOT NULL,
    id_usuario             NUMBER(10)         NOT NULL CONSTRAINT fk_ent_usu REFERENCES usuario(id_usuario),
    observacion            VARCHAR2(255 BYTE),
    created_at             TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    created_by             NUMBER(10),
    updated_at             TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    CONSTRAINT uq_ent_id_alb        UNIQUE (id_entrega, id_albergue),
    CONSTRAINT uq_ent_id_ciclo_fam  UNIQUE (id_entrega, id_ciclo, id_familia),
    CONSTRAINT fk_ent_recep         FOREIGN KEY (id_integrante_receptor)
                                    REFERENCES integrante(id_integrante),
    CONSTRAINT fk_ent_emp_fam_alb   FOREIGN KEY (id_empadronamiento, id_familia, id_albergue, id_emergencia)
                                    REFERENCES empadronamiento(id_empadronamiento, id_familia, id_albergue, id_emergencia) DEFERRABLE INITIALLY IMMEDIATE,
    CONSTRAINT fk_ent_ciclo_emerg   FOREIGN KEY (id_ciclo, id_emergencia)
                                    REFERENCES ciclo_ayuda(id_ciclo, id_emergencia) DEFERRABLE INITIALLY IMMEDIATE,
    CONSTRAINT ck_ent_tipo          CHECK (tipo_entrega IN ('RACION_DIARIA','KIT_ABRIGO','KIT_HIGIENE','KIT_SALUD','OTRO')),
    CONSTRAINT ck_ent_estado        CHECK (estado IN ('VALIDA','ANULADA'))
);

CREATE TABLE detalle_entrega (
    id_det_entrega NUMBER(10) GENERATED BY DEFAULT ON NULL AS IDENTITY CONSTRAINT pk_detalle_entrega PRIMARY KEY,
    id_entrega     NUMBER(10)   NOT NULL,
    id_albergue    NUMBER(10)   NOT NULL,
    id_insumo      NUMBER(10)   NOT NULL CONSTRAINT fk_dent_ins REFERENCES insumo(id_insumo),
    cantidad       NUMBER(12,2) NOT NULL,
    created_at     TIMESTAMP    DEFAULT SYSTIMESTAMP NOT NULL,
    created_by     NUMBER(10),
    updated_at     TIMESTAMP    DEFAULT SYSTIMESTAMP NOT NULL,
    -- uq_dent_insumo cubre fk_dent_ent_alb y garantiza unicidad de (id_entrega, id_insumo)
    CONSTRAINT uq_dent_insumo      UNIQUE (id_entrega, id_albergue, id_insumo),
    CONSTRAINT uq_dent_id_alb_ins  UNIQUE (id_det_entrega, id_albergue, id_insumo),
    CONSTRAINT fk_dent_ent_alb     FOREIGN KEY (id_entrega, id_albergue)
                                   REFERENCES entrega(id_entrega, id_albergue) DEFERRABLE INITIALLY IMMEDIATE,
    CONSTRAINT ck_dent_cant        CHECK (cantidad > 0)
);

CREATE TABLE consumo_interno (
    id_consumo          NUMBER(10) GENERATED BY DEFAULT ON NULL AS IDENTITY CONSTRAINT pk_consumo_interno PRIMARY KEY,
    id_albergue         NUMBER(10)         NOT NULL,
    id_emergencia       NUMBER(10)         NOT NULL,
    id_ciclo            NUMBER(10),
    tipo_consumo        VARCHAR2(20 BYTE)  DEFAULT 'OLLA_COMUN' NOT NULL,
    turno_olla          VARCHAR2(20 BYTE),
    raciones_preparadas NUMBER(6,0)        DEFAULT 0 NOT NULL,
    fecha_consumo       TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    estado              VARCHAR2(25 BYTE)  DEFAULT 'VALIDO' NOT NULL,
    id_usuario          NUMBER(10)         NOT NULL CONSTRAINT fk_con_usu REFERENCES usuario(id_usuario),
    observacion         VARCHAR2(255 BYTE),
    created_at          TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    created_by          NUMBER(10),
    updated_at          TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    CONSTRAINT uq_con_id_alb      UNIQUE (id_consumo, id_albergue),
    -- uq_con_id_ciclo sirve como clave padre de fk_ben_con_ciclo e impide asociar beneficios nominales a consumos sin ciclo
    CONSTRAINT uq_con_id_ciclo    UNIQUE (id_consumo, id_ciclo),
    CONSTRAINT fk_con_alb_emerg   FOREIGN KEY (id_albergue, id_emergencia)
                                  REFERENCES albergue(id_albergue, id_emergencia) DEFERRABLE INITIALLY IMMEDIATE,
    CONSTRAINT fk_con_ciclo_emerg FOREIGN KEY (id_ciclo, id_emergencia)
                                  REFERENCES ciclo_ayuda(id_ciclo, id_emergencia) DEFERRABLE INITIALLY IMMEDIATE,
    CONSTRAINT ck_con_tipo        CHECK (tipo_consumo IN ('OLLA_COMUN','ENFERMERIA','MERMA')),
    CONSTRAINT ck_con_turno       CHECK (turno_olla IS NULL OR turno_olla IN ('DESAYUNO','ALMUERZO','CENA','SUPLEMENTO')),
    CONSTRAINT ck_con_olla        CHECK ((tipo_consumo = 'OLLA_COMUN' AND id_ciclo IS NOT NULL AND turno_olla IS NOT NULL AND raciones_preparadas > 0)
                                      OR (tipo_consumo <> 'OLLA_COMUN' AND id_ciclo IS NULL AND turno_olla IS NULL AND raciones_preparadas = 0)),
    CONSTRAINT ck_con_estado      CHECK (estado IN ('VALIDO','ANULADO'))
);

CREATE TABLE detalle_consumo (
    id_det_consumo NUMBER(10) GENERATED BY DEFAULT ON NULL AS IDENTITY CONSTRAINT pk_detalle_consumo PRIMARY KEY,
    id_consumo     NUMBER(10)   NOT NULL,
    id_albergue    NUMBER(10)   NOT NULL,
    id_insumo      NUMBER(10)   NOT NULL CONSTRAINT fk_dcon_ins REFERENCES insumo(id_insumo),
    cantidad       NUMBER(12,2) NOT NULL,
    created_at     TIMESTAMP    DEFAULT SYSTIMESTAMP NOT NULL,
    created_by     NUMBER(10),
    updated_at     TIMESTAMP    DEFAULT SYSTIMESTAMP NOT NULL,
    -- uq_dcon_insumo cubre fk_dcon_con_alb y garantiza unicidad de (id_consumo, id_insumo)
    CONSTRAINT uq_dcon_insumo      UNIQUE (id_consumo, id_albergue, id_insumo),
    CONSTRAINT uq_dcon_id_alb_ins  UNIQUE (id_det_consumo, id_albergue, id_insumo),
    CONSTRAINT fk_dcon_con_alb     FOREIGN KEY (id_consumo, id_albergue)
                                   REFERENCES consumo_interno(id_consumo, id_albergue) DEFERRABLE INITIALLY IMMEDIATE,
    CONSTRAINT ck_dcon_cant        CHECK (cantidad > 0)
);

CREATE TABLE distribucion_lote (
    id_dist_lote      NUMBER(12) GENERATED BY DEFAULT ON NULL AS IDENTITY CONSTRAINT pk_distribucion_lote PRIMARY KEY,
    id_det_entrega    NUMBER(10),
    id_det_consumo    NUMBER(10),
    id_det_asignacion NUMBER(10)   NOT NULL,
    id_albergue       NUMBER(10)   NOT NULL,
    id_insumo         NUMBER(10)   NOT NULL,
    cantidad          NUMBER(12,2) NOT NULL,
    created_at        TIMESTAMP    DEFAULT SYSTIMESTAMP NOT NULL,
    created_by        NUMBER(10),
    updated_at        TIMESTAMP    DEFAULT SYSTIMESTAMP NOT NULL,
    CONSTRAINT fk_dl_dasig_alb_ins FOREIGN KEY (id_det_asignacion, id_albergue, id_insumo)
                                   REFERENCES detalle_asignacion(id_det_asignacion, id_albergue, id_insumo) DEFERRABLE INITIALLY IMMEDIATE,
    CONSTRAINT fk_dl_dent_alb_ins  FOREIGN KEY (id_det_entrega, id_albergue, id_insumo)
                                   REFERENCES detalle_entrega(id_det_entrega, id_albergue, id_insumo) DEFERRABLE INITIALLY IMMEDIATE,
    CONSTRAINT fk_dl_dcon_alb_ins  FOREIGN KEY (id_det_consumo, id_albergue, id_insumo)
                                   REFERENCES detalle_consumo(id_det_consumo, id_albergue, id_insumo) DEFERRABLE INITIALLY IMMEDIATE,
    CONSTRAINT ck_dl_cant          CHECK (cantidad > 0),
    CONSTRAINT ck_dl_xor           CHECK ((id_det_entrega IS NOT NULL AND id_det_consumo IS NULL)
                                       OR (id_det_entrega IS NULL AND id_det_consumo IS NOT NULL))
);

CREATE TABLE beneficio_persona (
    id_beneficio   NUMBER(12) GENERATED BY DEFAULT ON NULL AS IDENTITY CONSTRAINT pk_beneficio_persona PRIMARY KEY,
    id_integrante  NUMBER(10)        NOT NULL,
    id_familia     NUMBER(10)        NOT NULL,
    id_ciclo       NUMBER(10)        NOT NULL,
    id_entrega     NUMBER(10),
    id_consumo     NUMBER(10),
    estado         VARCHAR2(25 BYTE) DEFAULT 'VIGENTE' NOT NULL,
    fecha_registro TIMESTAMP         DEFAULT SYSTIMESTAMP NOT NULL,
    created_at     TIMESTAMP         DEFAULT SYSTIMESTAMP NOT NULL,
    created_by     NUMBER(10),
    updated_at     TIMESTAMP         DEFAULT SYSTIMESTAMP NOT NULL,
    CONSTRAINT fk_ben_int           FOREIGN KEY (id_integrante)
                                    REFERENCES integrante(id_integrante),
    CONSTRAINT fk_ben_fam           FOREIGN KEY (id_familia)
                                    REFERENCES familia(id_familia),
    CONSTRAINT fk_ben_ent_ciclo_fam FOREIGN KEY (id_entrega, id_ciclo, id_familia)
                                    REFERENCES entrega(id_entrega, id_ciclo, id_familia) DEFERRABLE INITIALLY IMMEDIATE,
    CONSTRAINT fk_ben_con_ciclo     FOREIGN KEY (id_consumo, id_ciclo)
                                    REFERENCES consumo_interno(id_consumo, id_ciclo) DEFERRABLE INITIALLY IMMEDIATE,
    CONSTRAINT ck_ben_estado        CHECK (estado IN ('VIGENTE','ANULADO')),
    CONSTRAINT ck_ben_canal_xor     CHECK ((id_entrega IS NOT NULL AND id_consumo IS NULL)
                                        OR (id_entrega IS NULL AND id_consumo IS NOT NULL))
);

CREATE TABLE movimiento_inventario (
    id_movimiento     NUMBER(12) GENERATED BY DEFAULT ON NULL AS IDENTITY CONSTRAINT pk_movimiento_inventario PRIMARY KEY,
    tipo_mov          VARCHAR2(25 BYTE) NOT NULL,
    id_insumo         NUMBER(10)        NOT NULL CONSTRAINT fk_mov_ins REFERENCES insumo(id_insumo),
    id_acopio         NUMBER(10)        CONSTRAINT fk_mov_aco REFERENCES punto_acopio(id_acopio),
    id_albergue       NUMBER(10)        CONSTRAINT fk_mov_alb REFERENCES albergue(id_albergue),
    cantidad          NUMBER(12,2)      NOT NULL,
    signo             NUMBER(2,0)       NOT NULL,
    id_det_donacion   NUMBER(10),
    id_det_asignacion NUMBER(10),
    id_det_entrega    NUMBER(10),
    id_det_consumo    NUMBER(10),
    fecha_mov         TIMESTAMP         DEFAULT SYSTIMESTAMP NOT NULL,
    id_usuario        NUMBER(10)        NOT NULL CONSTRAINT fk_mov_usu REFERENCES usuario(id_usuario),
    created_at        TIMESTAMP         DEFAULT SYSTIMESTAMP NOT NULL,
    created_by        NUMBER(10),
    updated_at        TIMESTAMP         DEFAULT SYSTIMESTAMP NOT NULL,
    CONSTRAINT fk_mov_ddon_aco_ins  FOREIGN KEY (id_det_donacion, id_acopio, id_insumo)
                                    REFERENCES detalle_donacion(id_det_donacion, id_acopio, id_insumo) DEFERRABLE INITIALLY IMMEDIATE,
    CONSTRAINT fk_mov_dasig_aco_ins FOREIGN KEY (id_det_asignacion, id_acopio, id_insumo)
                                    REFERENCES detalle_asignacion(id_det_asignacion, id_acopio, id_insumo) DEFERRABLE INITIALLY IMMEDIATE,
    CONSTRAINT fk_mov_dasig_alb_ins FOREIGN KEY (id_det_asignacion, id_albergue, id_insumo)
                                    REFERENCES detalle_asignacion(id_det_asignacion, id_albergue, id_insumo) DEFERRABLE INITIALLY IMMEDIATE,
    CONSTRAINT fk_mov_dent_alb_ins  FOREIGN KEY (id_det_entrega, id_albergue, id_insumo)
                                    REFERENCES detalle_entrega(id_det_entrega, id_albergue, id_insumo) DEFERRABLE INITIALLY IMMEDIATE,
    CONSTRAINT fk_mov_dcon_alb_ins  FOREIGN KEY (id_det_consumo, id_albergue, id_insumo)
                                    REFERENCES detalle_consumo(id_det_consumo, id_albergue, id_insumo) DEFERRABLE INITIALLY IMMEDIATE,
    CONSTRAINT ck_mov_tipo          CHECK (tipo_mov IN ('INGRESO_ACOPIO','SALIDA_ACOPIO','ENTRADA_ALBERGUE','SALIDA_ENTREGA','SALIDA_OLLA','SALIDA_ENFERMERIA','AJUSTE','MERMA','DEVOLUCION_ACOPIO')),
    CONSTRAINT ck_mov_ubic          CHECK ((id_acopio IS NOT NULL AND id_albergue IS NULL) OR (id_acopio IS NULL AND id_albergue IS NOT NULL)),
    CONSTRAINT ck_mov_cant          CHECK (cantidad > 0 AND signo IN (-1, 1)),
    CONSTRAINT ck_mov_coherencia    CHECK (
        (tipo_mov = 'INGRESO_ACOPIO'                      AND signo =  1 AND id_acopio IS NOT NULL   AND id_det_donacion IS NOT NULL AND id_det_asignacion IS NULL     AND id_det_entrega IS NULL     AND id_det_consumo IS NULL) OR
        (tipo_mov = 'SALIDA_ACOPIO'                       AND signo = -1 AND id_acopio IS NOT NULL   AND id_det_donacion IS NULL     AND id_det_asignacion IS NOT NULL AND id_det_entrega IS NULL     AND id_det_consumo IS NULL) OR
        (tipo_mov = 'ENTRADA_ALBERGUE'                    AND signo =  1 AND id_albergue IS NOT NULL AND id_det_donacion IS NULL     AND id_det_asignacion IS NOT NULL AND id_det_entrega IS NULL     AND id_det_consumo IS NULL) OR
        (tipo_mov = 'SALIDA_ENTREGA'                      AND signo = -1 AND id_albergue IS NOT NULL AND id_det_donacion IS NULL     AND id_det_asignacion IS NULL     AND id_det_entrega IS NOT NULL AND id_det_consumo IS NULL) OR
        (tipo_mov IN ('SALIDA_OLLA','SALIDA_ENFERMERIA')  AND signo = -1 AND id_albergue IS NOT NULL AND id_det_donacion IS NULL     AND id_det_asignacion IS NULL     AND id_det_entrega IS NULL     AND id_det_consumo IS NOT NULL) OR
        (tipo_mov = 'DEVOLUCION_ACOPIO'                   AND signo =  1 AND id_acopio IS NOT NULL   AND id_det_donacion IS NULL     AND id_det_asignacion IS NOT NULL AND id_det_entrega IS NULL     AND id_det_consumo IS NULL) OR
        (tipo_mov = 'MERMA'                               AND signo = -1 AND id_det_entrega IS NULL  AND (
            (id_acopio IS NOT NULL   AND id_det_donacion IS NOT NULL AND id_det_asignacion IS NULL AND id_det_consumo IS NULL) OR
            (id_albergue IS NOT NULL AND id_det_donacion IS NULL     AND (
                (id_det_asignacion IS NOT NULL AND id_det_consumo IS NULL) OR
                (id_det_asignacion IS NULL     AND id_det_consumo IS NOT NULL)
            ))
        )) OR
        (tipo_mov = 'AJUSTE'                              AND id_det_donacion IS NULL                AND id_det_asignacion IS NULL   AND id_det_entrega IS NULL        AND id_det_consumo IS NULL)
    )
);

-- -----------------------------------------------------------------------------
-- DOMINIO 8: IDEMPOTENCIA Y AUDITORÍA FORENSE
-- Nota: id_resultado_ref, usuario_app e id_usuario en tablas de auditoría/logs son
-- referencias suaves sin FK para preservar la bitácora ante rollbacks o depuraciones.
-- -----------------------------------------------------------------------------
CREATE TABLE solicitud_operacion (
    id_solicitud     NUMBER(12) GENERATED BY DEFAULT ON NULL AS IDENTITY CONSTRAINT pk_solicitud_operacion PRIMARY KEY,
    id_usuario       NUMBER(10)         NOT NULL CONSTRAINT fk_sol_usu REFERENCES usuario(id_usuario),
    tipo_operacion   VARCHAR2(30 BYTE)  NOT NULL,
    clave_idempot    VARCHAR2(100 BYTE) NOT NULL,
    hash_payload     VARCHAR2(64 BYTE)  NOT NULL,
    id_resultado_ref NUMBER(12),
    estado           VARCHAR2(25 BYTE)  DEFAULT 'COMPLETADA' NOT NULL,
    fecha_registro   TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    created_at       TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    created_by       NUMBER(10),
    updated_at       TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL,
    CONSTRAINT uq_sol_idempot UNIQUE (id_usuario, tipo_operacion, clave_idempot),
    CONSTRAINT ck_sol_estado  CHECK (estado IN ('EN_PROCESO','COMPLETADA','FALLIDA'))
);

CREATE TABLE auditoria_cambio (
    id_aud        NUMBER(12) GENERATED BY DEFAULT ON NULL AS IDENTITY CONSTRAINT pk_auditoria_cambio PRIMARY KEY,
    tabla         VARCHAR2(40 BYTE) NOT NULL,
    operacion     CHAR(1 BYTE)      NOT NULL,
    pk_valor      VARCHAR2(80 BYTE) NOT NULL,
    valor_antes   CLOB,
    valor_despues CLOB,
    usuario_app   NUMBER(10),
    usuario_bd    VARCHAR2(60 BYTE) DEFAULT SYS_CONTEXT('USERENV', 'SESSION_USER') NOT NULL,
    ip_terminal   VARCHAR2(45 BYTE) DEFAULT SYS_CONTEXT('USERENV', 'IP_ADDRESS'),
    fecha_cambio  TIMESTAMP         DEFAULT SYSTIMESTAMP NOT NULL,
    CONSTRAINT ck_aud_json_ant CHECK (valor_antes IS JSON),
    CONSTRAINT ck_aud_json_des CHECK (valor_despues IS JSON),
    CONSTRAINT ck_aud_op       CHECK (operacion IN ('I','U','D'))
);

CREATE TABLE log_error (
    id_log       NUMBER(12) GENERATED BY DEFAULT ON NULL AS IDENTITY CONSTRAINT pk_log_error PRIMARY KEY,
    modulo       VARCHAR2(60 BYTE)  NOT NULL,
    codigo_error NUMBER(6,0)        NOT NULL,
    mensaje      VARCHAR2(500 BYTE) NOT NULL,
    traza        CLOB,
    id_usuario   NUMBER(10),
    fecha_log    TIMESTAMP          DEFAULT SYSTIMESTAMP NOT NULL
);

-- =============================================================================
-- SECCIÓN A: ÍNDICES ÚNICOS BASADOS EN FUNCIONES (ANTIFRAUDE, SOFT-DELETE Y DOCUMENTOS)
-- =============================================================================

-- 1. Unicidad condicional en registros no eliminados (permite re-registrar RUC, email, documento y SINPAD)
CREATE UNIQUE INDEX uq_org_ruc_activo ON organizacion (
    CASE WHEN eliminado = 0 THEN ruc END
);

CREATE UNIQUE INDEX uq_usu_email_activo ON usuario (
    CASE WHEN eliminado = 0 THEN LOWER(TRIM(email)) END
);

CREATE UNIQUE INDEX uq_usu_doc_activo ON usuario (
    CASE WHEN eliminado = 0 THEN tipo_documento END,
    CASE WHEN eliminado = 0 THEN UPPER(TRIM(num_documento)) END
);

CREATE UNIQUE INDEX uq_dnt_doc_activo ON donante (
    CASE WHEN eliminado = 0 THEN tipo_documento END,
    CASE WHEN eliminado = 0 THEN UPPER(TRIM(num_documento)) END
);

CREATE UNIQUE INDEX uq_dnt_email_activo ON donante (
    CASE WHEN eliminado = 0 AND email IS NOT NULL THEN LOWER(TRIM(email)) END
);

CREATE UNIQUE INDEX uq_emerg_sinpad_activo ON emergencia (
    CASE WHEN eliminado = 0 AND codigo_sinpad IS NOT NULL THEN UPPER(TRIM(codigo_sinpad)) END
);

-- 2. Unicidad de documento en integrante activo permitiendo múltiples INDOCUMENTADO_TEMP (num_documento IS NULL)
--    y permitiendo re-empadronar en otra familia si el registro histórico anterior está EGRESADO/FALLECIDO
CREATE UNIQUE INDEX uq_int_documento ON integrante (
    CASE WHEN estado = 'ACTIVO' AND num_documento IS NOT NULL THEN tipo_documento END,
    CASE WHEN estado = 'ACTIVO' AND num_documento IS NOT NULL THEN UPPER(TRIM(num_documento)) END
);

-- 3. Un solo Jefe de Familia activo por familia
CREATE UNIQUE INDEX uq_int_jefe_activo ON integrante (
    CASE WHEN es_jefe = 1 AND estado = 'ACTIVO' THEN id_familia END
);

-- 4. Evita asignaciones activas duplicadas del mismo operador al mismo albergue o acopio
CREATE UNIQUE INDEX uq_asigop_activa ON asignacion_operador (
    CASE WHEN activo = 1 THEN id_usuario END,
    CASE WHEN activo = 1 THEN id_albergue END,
    CASE WHEN activo = 1 THEN id_acopio END
);

-- 5. Una familia no puede estar activa en dos albergues en la misma emergencia
CREATE UNIQUE INDEX uq_emp_familia_activo ON empadronamiento (
    CASE WHEN estado_empad = 'ACTIVO' THEN id_familia END,
    CASE WHEN estado_empad = 'ACTIVO' THEN id_emergencia END
);

-- 6. Anti-doble entrega a nivel de familia por día y tipo de entrega
-- Nota: En Oracle 26ai no se permite referenciar columnas virtuales (fecha_dia) dentro de
-- expresiones de índices funcionales (ORA-54034), por lo que se usa TRUNC(CAST(fecha_entrega AS DATE)).
CREATE UNIQUE INDEX uq_ent_familia_dia ON entrega (
    CASE WHEN estado = 'VALIDA' THEN id_familia END,
    CASE WHEN estado = 'VALIDA' THEN TRUNC(CAST(fecha_entrega AS DATE)) END,
    CASE WHEN estado = 'VALIDA' THEN tipo_entrega END
);

-- 7. Anti-doble beneficio nominal vigente por integrante y ciclo (permite re-entregar si fue ANULADO)
CREATE UNIQUE INDEX uq_ben_int_ciclo ON beneficio_persona (
    CASE WHEN estado = 'VIGENTE' THEN id_integrante END,
    CASE WHEN estado = 'VIGENTE' THEN id_ciclo END
);

-- =============================================================================
-- SECCIÓN B: ÍNDICES DE SOPORTE OPERATIVO Y COBERTURA TOTAL DE LLAVES FORÁNEAS
-- Nota:
--   - ix_prov_dep e ix_dist_prov se omiten porque uq_prov_nombre y uq_dist_nombre
--     ya cubren cod_departamento y cod_provincia como columnas líderes.
--   - ix_dent_ent_alb e ix_dcon_con_alb se omiten porque uq_dent_insumo y uq_dcon_insumo
--     ya cubren (id_entrega, id_albergue) e (id_consumo, id_albergue).
--   - ix_ddon_dnc_aco, ix_dasig_asig_aco, ix_ifh_fam_ant e ix_ifh_fam_nue se omiten porque
--     sus FKs quedan cubiertas como prefijo de uq_ddon_lote, uq_dasig_lote, ix_ifh_emp_ant_fam e ix_ifh_emp_nue_fam.
-- =============================================================================

-- Índices compuestos para cursores FEFO, Semáforo, Kardex, Colas de Atención y Auditoría
CREATE INDEX ix_int_familia_est     ON integrante (id_familia, estado);
CREATE INDEX ix_emp_alb_emerg_est   ON empadronamiento (id_albergue, id_emergencia, estado_empad, estado_ayuda);
CREATE INDEX ix_emp_fam_est         ON empadronamiento (id_familia, estado_empad);
CREATE INDEX ix_ddon_fefo           ON detalle_donacion (id_acopio, id_insumo, estado_lote, fecha_vencimiento, cantidad_disponible);
CREATE INDEX ix_dasig_fefo          ON detalle_asignacion (id_albergue, id_insumo, cantidad_disponible, id_det_donacion, id_det_asignacion);
CREATE INDEX ix_staco_ins_aco       ON stock_acopio (id_insumo, id_acopio);
CREATE INDEX ix_stalb_ins_alb       ON stock_albergue (id_insumo, id_albergue);
CREATE INDEX ix_sem_nivel_alb       ON semaforo_insumo (nivel, id_albergue);
CREATE INDEX ix_dl_dasig            ON distribucion_lote (id_det_asignacion, id_albergue, id_insumo);
CREATE INDEX ix_dl_dent             ON distribucion_lote (id_det_entrega, id_albergue, id_insumo);
CREATE INDEX ix_dl_dcon             ON distribucion_lote (id_det_consumo, id_albergue, id_insumo);
CREATE INDEX ix_mov_alb_ins_fec     ON movimiento_inventario (id_albergue, id_insumo, fecha_mov);
CREATE INDEX ix_mov_aco_ins_fec     ON movimiento_inventario (id_acopio, id_insumo, fecha_mov);
CREATE INDEX ix_aud_tabla_pk        ON auditoria_cambio (tabla, pk_valor, fecha_cambio);
CREATE INDEX ix_log_modulo_fec      ON log_error (modulo, fecha_log);

-- Índices de cobertura de llaves foráneas restantes (garantiza 0 FKs sin índice y 0 prefijos redundantes)
CREATE INDEX ix_usu_org             ON usuario (id_organizacion);
CREATE INDEX ix_emerg_dist          ON emergencia (id_distrito);
CREATE INDEX ix_emerg_usu           ON emergencia (id_usuario_crea);
CREATE INDEX ix_alb_emerg           ON albergue (id_emergencia);
CREATE INDEX ix_alb_org             ON albergue (id_organizacion);
CREATE INDEX ix_alb_enc             ON albergue (id_encargado);
CREATE INDEX ix_alb_dist            ON albergue (id_distrito);
CREATE INDEX ix_aco_org             ON punto_acopio (id_organizacion);
CREATE INDEX ix_aco_dist            ON punto_acopio (id_distrito);
CREATE INDEX ix_aco_resp            ON punto_acopio (id_responsable);
CREATE INDEX ix_asigop_usu_act      ON asignacion_operador (id_usuario, activo);
CREATE INDEX ix_asigop_alb          ON asignacion_operador (id_albergue);
CREATE INDEX ix_asigop_aco          ON asignacion_operador (id_acopio);
CREATE INDEX ix_fam_dist            ON familia (id_distrito_origen);
CREATE INDEX ix_fam_dest_id         ON familia (id_familia_destino, id_familia);
CREATE INDEX ix_emp_promotor        ON empadronamiento (id_promotor);
CREATE INDEX ix_ifh_int_fec         ON integrante_familia_hist (id_integrante, fecha_cambio);
CREATE INDEX ix_ifh_emp_ant_fam     ON integrante_familia_hist (id_familia_ant, id_empad_ant);
CREATE INDEX ix_ifh_emp_nue_fam     ON integrante_familia_hist (id_familia_nue, id_empad_nue);
CREATE INDEX ix_ifh_usu             ON integrante_familia_hist (id_usuario);
CREATE INDEX ix_fus_usu             ON fusion_familia (id_usuario);
CREATE INDEX ix_ins_cat             ON insumo (id_categoria);
CREATE INDEX ix_ins_uni             ON insumo (id_unidad);
CREATE INDEX ix_dnc_donante         ON donacion (id_donante);
CREATE INDEX ix_dnc_acopio_est      ON donacion (id_acopio, estado);
CREATE INDEX ix_dnc_emerg           ON donacion (id_emergencia_destino);
CREATE INDEX ix_dnc_alb_emerg       ON donacion (id_albergue_destino, id_emergencia_destino);
CREATE INDEX ix_dnc_usurec          ON donacion (id_usuario_recibe);
CREATE INDEX ix_ddon_ins            ON detalle_donacion (id_insumo);
CREATE INDEX ix_asig_aco            ON asignacion_albergue (id_acopio);
CREATE INDEX ix_asig_alb_est        ON asignacion_albergue (id_albergue, estado, fecha_asignacion);
CREATE INDEX ix_asig_usudesp        ON asignacion_albergue (id_usuario_despacha);
CREATE INDEX ix_asig_usurec         ON asignacion_albergue (id_usuario_recibe);
CREATE INDEX ix_dasig_ddon_aco      ON detalle_asignacion (id_det_donacion, id_acopio, id_insumo);
CREATE INDEX ix_sem_usu             ON semaforo_insumo (id_usuario);
CREATE INDEX ix_ent_emp_fam_alb     ON entrega (id_empadronamiento, id_familia, id_albergue, id_emergencia);
CREATE INDEX ix_ent_ciclo_emerg     ON entrega (id_ciclo, id_emergencia);
CREATE INDEX ix_ent_recep           ON entrega (id_integrante_receptor);
CREATE INDEX ix_ent_usu             ON entrega (id_usuario);
CREATE INDEX ix_dent_ins            ON detalle_entrega (id_insumo);
CREATE INDEX ix_con_alb_emerg       ON consumo_interno (id_albergue, id_emergencia);
CREATE INDEX ix_con_ciclo_emerg     ON consumo_interno (id_ciclo, id_emergencia);
CREATE INDEX ix_con_usu             ON consumo_interno (id_usuario);
CREATE INDEX ix_dcon_ins            ON detalle_consumo (id_insumo);
CREATE INDEX ix_ben_int             ON beneficio_persona (id_integrante);
CREATE INDEX ix_ben_fam             ON beneficio_persona (id_familia);
CREATE INDEX ix_ben_ent_ciclo_fam   ON beneficio_persona (id_entrega, id_ciclo, id_familia);
CREATE INDEX ix_ben_con_ciclo       ON beneficio_persona (id_consumo, id_ciclo);
CREATE INDEX ix_mov_ins             ON movimiento_inventario (id_insumo);
CREATE INDEX ix_mov_ddon_aco_ins    ON movimiento_inventario (id_det_donacion, id_acopio, id_insumo);
CREATE INDEX ix_mov_dasig_aco_ins   ON movimiento_inventario (id_det_asignacion, id_acopio, id_insumo);
CREATE INDEX ix_mov_dasig_alb_ins   ON movimiento_inventario (id_det_asignacion, id_albergue, id_insumo);
CREATE INDEX ix_mov_dent_alb_ins    ON movimiento_inventario (id_det_entrega, id_albergue, id_insumo);
CREATE INDEX ix_mov_dcon_alb_ins    ON movimiento_inventario (id_det_consumo, id_albergue, id_insumo);
CREATE INDEX ix_mov_usu             ON movimiento_inventario (id_usuario);
COMMIT;


-- #############################################################################
-- PARTE 2: VISTAS OPERATIVAS (02_views_joins.sql)
-- #############################################################################

-- =============================================================================
-- PROYECTO AYNI - FASE 1: CAPA DE LECTURA, DASHBOARDS Y REPORTES (02_views_joins.sql)
-- Motor: Oracle AI Database 26ai Free (FREEPDB1) / Compatible con Oracle 19c+
-- Componentes cubiertos:
--   1. Joins: INNER JOIN, LEFT OUTER JOIN y operadores de conjunto (UNION ALL).
--   2. Vistas: 6 vistas operativas desacopladas para el backend web de Ayni-web.
-- =============================================================================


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


-- #############################################################################
-- PARTE 3: FUNCIONES PL/SQL (03_functions.sql)
-- #############################################################################

-- =============================================================================
-- PROYECTO AYNI - FASE 2: MOTOR DE CÁLCULO Y REGLAS DE NEGOCIO (03_functions.sql)
-- Motor: Oracle AI Database 26ai Free (FREEPDB1) / Compatible con Oracle 19c+
-- Componentes cubiertos:
--   1. Funciones PL/SQL modulares (incluyendo función DETERMINISTIC).
--   2. Estructuras de Control: IF / ELSIF / ELSE, expresiones y sentencias CASE,
--      y bucles iterativos FOR sobre cursores implícitos.
--   3. Manejo de Excepciones de consulta (NO_DATA_FOUND, VALUE_ERROR, OTHERS).
-- =============================================================================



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


-- #############################################################################
-- PARTE 4: TRIGGERS DE TRAZABILIDAD, SEMAFORO Y AUDITORIA (04_triggers.sql)
-- #############################################################################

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


-- #############################################################################
-- PARTE 5: PAQUETES TRANSACCIONALES CORE (05_packages_core.sql)
-- #############################################################################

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

-- =============================================================================
-- RECOMPILACION Y VERIFICACION DE OBJETOS
-- =============================================================================
BEGIN
    DBMS_UTILITY.COMPILE_SCHEMA(schema => USER, compile_all => FALSE);
END;
/
COMMIT;

SELECT object_type, COUNT(*) AS total,
       SUM(CASE WHEN status = 'VALID' THEN 1 ELSE 0 END) AS validos
  FROM user_objects
 WHERE object_type IN ('TABLE','VIEW','FUNCTION','TRIGGER','PACKAGE','PACKAGE BODY','INDEX')
 GROUP BY object_type
 ORDER BY object_type;
