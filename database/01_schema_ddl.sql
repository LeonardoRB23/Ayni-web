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
SET DEFINE OFF;
SET ECHO ON;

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

EXIT;
