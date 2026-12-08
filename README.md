# Ayni-web Blueprint

## System Overview
**Ayni-web** es una plataforma de gestión logística humanitaria, empadronamiento de familias damnificadas, control de albergues, olla común, trazabilidad FEFO (*First Expired, First Out*) y auditoría forense construida sobre **Oracle AI Database 26ai Free (`FREEPDB1`)**.

Su arquitectura de datos convergente modela **36 tablas en 3FN/BCNF** distribuidas en **8 dominios operativos** (Ubigeo INEI, Seguridad/Actores, Emergencias/Albergues/Acopios, Damnificados/Reunificación Familiar, Catálogo de Insumos, Logística Macro→Micro y Semáforo, Distribución/Olla Común/Kardex e Idempotencia/Auditoría Forense).

## Subdirectories & System Boundaries
- [database](./database/README.md) - Especificación técnica completa del esquema Oracle (`AYNI_WEB` en `FREEPDB1`), incluyendo el aprovisionamiento de usuario (`00_create_user.sql`), el DDL de las 36 tablas, 80 llaves foráneas y 17 índices estratégicos/funcionales (`01_schema_ddl.sql`), y el modelo Entidad-Relación nativo para Draw.io (`ayni_web_er_diagram.drawio`).

## Global Invariants
- **Integridad Referencial y Geográfica (`[01_schema_ddl.sql:ck_dep_cod]`, `[01_schema_ddl.sql:ck_prov_cod]`, `[01_schema_ddl.sql:ck_dist_cod]`, `[01_schema_ddl.sql:fk_emp_alb_emerg]`)**: Toda ubicación respeta la jerarquía estricta de códigos INEI (`2` → `4` → `6` dígitos), y todo empadronamiento vincula una familia a un par válido `(id_albergue, id_emergencia)`.
- **Prevención Declarativa de Doble Beneficio y Doble Empadronamiento (`[01_schema_ddl.sql:uq_empad_familia_activo]`, `[01_schema_ddl.sql:uq_entrega_familia_dia]`, `[01_schema_ddl.sql:uq_ben_int_ciclo]`)**: Índices únicos funcionales y restricciones compuestas impiden que una familia esté activa en más de un albergue por emergencia, que reciba dos entregas válidas del mismo tipo el mismo día, o que un integrante duplique beneficio en el mismo `ciclo_ayuda`.
- **Conservación de Inventario, Capacidad Física y Trazabilidad FEFO (`[01_schema_ddl.sql:ck_alb_aforo]`, `[01_schema_ddl.sql:ck_alb_alm]`, `[01_schema_ddl.sql:ck_ddon_cant]`, `[01_schema_ddl.sql:ck_dasig_cant]`, `[01_schema_ddl.sql:ck_dl_xor]`)**: Ningún punto de acopio ni albergue puede superar su aforo o capacidad máxima en kilogramos; los saldos disponibles por lote nunca exceden las cantidades recibidas y toda salida micro queda trazada en `distribucion_lote` y en el Kardex (`movimiento_inventario`).
- **Idempotencia y Auditoría Forense (`[01_schema_ddl.sql:uq_sol_idempot]`, `[01_schema_ddl.sql:ck_aud_json_ant]`, `[01_schema_ddl.sql:ck_aud_json_des]`)**: Las operaciones transaccionales se protegen mediante `(id_usuario, tipo_operacion, clave_idempot)` y los cambios auditados preservan estados anterior/posterior validados como JSON (`IS JSON`).

## Global Side Effects
- **Instancia Oracle Local (`localhost:1521/FREEPDB1`)**: Los scripts en `./database` crean y mutan el esquema `AYNI_WEB` en el tablespace `USERS` de `FREEPDB1` (`[00_create_user.sql:CREATE USER AYNI_WEB]`, `[01_schema_ddl.sql:CREATE TABLE]`).

## System Verification
- Run: `sqlplus -S "AYNI_WEB/AyniWeb2026@localhost:1521/FREEPDB1" <<< "SELECT object_type, status, COUNT(*) FROM user_objects GROUP BY object_type, status;"`
