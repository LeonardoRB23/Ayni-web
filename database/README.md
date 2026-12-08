# Database Schema & Convergent Architecture (`database`)

## Overview
Este paquete contiene el aprovisionamiento del esquema y la definición DDL física en **Oracle AI Database 26ai Free (`FREEPDB1`)** para **Ayni-web**, un sistema de gestión logística humanitaria, empadronamiento de damnificados, control de albergues, olla común y auditoría forense ante desastres y emergencias.

El modelo relacional está normalizado en **3FN / BCNF** (con desnormalización controlada de contadores físicos respaldados por el Kardex) y comprende **36 tablas organizadas en 8 dominios funcionales** (442 columnas visibles), **81 llaves foráneas (`FOREIGN KEY`)** (100 % cubiertas en orden posicional exacto por índices B-Tree y con soporte `DEFERRABLE` en las claves compuestas de contexto), **36 llaves primarias (`PRIMARY KEY`)**, **37 restricciones de unicidad (`UNIQUE`)**, **445 restricciones de validación (`CHECK` y `NOT NULL`)** y **83 índices explícitos** (12 índices únicos basados en funciones para prevención de fraude/duplicidad, indocumentados y borrado lógico, y 71 índices B-Tree sin prefijos redundantes para cursores FEFO, semáforo de abastecimiento, Kardex, bitácoras y cobertura total de llaves foráneas).

```mermaid
flowchart LR
    D1["Dominio 1: Ubigeo INEI<br/>(3 tablas)"] --> D3["Dominio 3: Emergencias,<br/>Albergues y Acopios (4 tablas)"]
    D2["Dominio 2: Actores y<br/>Seguridad (3 tablas)"] --> D3
    D5["Dominio 5: Catálogo Maestro<br/>de Insumos (3 tablas)"] --> D6["Dominio 6: Logística Macro→Micro,<br/>Stock y Semáforo (7 tablas)"]
    D3 --> D6
    D3 --> D4["Dominio 4: Damnificados y<br/>Reunificación Familiar (5 tablas)"]
    D4 --> D7["Dominio 7: Distribución, Olla Común,<br/>FEFO y Antifraude (8 tablas)"]
    D6 --> D7
    D2 --> D8["Dominio 8: Idempotencia y<br/>Auditoría Forense (3 tablas)"]
```

---

## Interface

### Archivos del Paquete
- [`00_create_user.sql`](./00_create_user.sql): Script de aprovisionamiento en `FREEPDB1` que crea el esquema/usuario `AYNI_WEB` en el tablespace `USERS` y le otorga privilegios de administración y desarrollo (`[00_create_user.sql:AYNI_WEB]`).
- [`01_schema_ddl.sql`](./01_schema_ddl.sql): Script DDL convergente con las 36 tablas, 599 restricciones declarativas e índices estratégicos y funcionales (`[01_schema_ddl.sql:departamento]` a `[01_schema_ddl.sql:ix_mov_usu]`).
- [`ayni_web_er_diagram.drawio`](./ayni_web_er_diagram.drawio): Diagrama Entidad-Relación nativo para Draw.io (estilo Oracle SQL Developer Data Modeler / DBeaver) con las 36 tablas y sus llaves foráneas enrutadas ortogonalmente.

---

### Especificación de Entidades por Dominio (36 Tablas)

Las 34 tablas maestras, de catálogo y transaccionales (excluyendo únicamente las bitácoras *append-only* `auditoria_cambio` y `log_error`) incorporan las columnas de trazabilidad `created_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL`, `created_by NUMBER(10)` y `updated_at TIMESTAMP DEFAULT SYSTIMESTAMP NOT NULL`, conservando `fecha_registro` y `fecha_actualiza` por compatibilidad con consultas y con el diagrama ER (sincronizadas por trigger `BEFORE INSERT OR UPDATE`).

#### Dominio 1: Geografía / Ubigeo Oficial INEI (3 Tablas)
| Tabla | Clave Primaria (PK) | Claves Foráneas (FK) | Claves Únicas / FBI (UQ) | Atributos Clave y Rol Funcional |
| :--- | :--- | :--- | :--- | :--- |
| `departamento` (`[01_schema_ddl.sql:departamento]`) | `cod_departamento` (`CHAR(2)`, `pk_departamento`) | — | `uq_dep_nombre` (`nombre`) | Catálogo de primer nivel político-administrativo INEI (`01`–`25`), clasificado por `macro_region`. |
| `provincia` (`[01_schema_ddl.sql:provincia]`) | `cod_provincia` (`CHAR(4)`, `pk_provincia`) | `fk_prov_dep` → `departamento(cod_departamento)` | `uq_prov_nombre` (`cod_departamento`, `nombre`) | Segundo nivel administrativo; sus primeros 2 dígitos coinciden con `cod_departamento`. |
| `distrito` (`[01_schema_ddl.sql:distrito]`) | `id_distrito` (`CHAR(6)`, `pk_distrito`) | `fk_dist_prov` → `provincia(cod_provincia)` | `uq_dist_nombre` (`cod_provincia`, `nombre`) | Nivel distrital INEI de 6 dígitos con `altitud_msnm` y `nivel_riesgo_historico` (`DEFAULT 'MEDIO'`). |

#### Dominio 2: Actores, Organizaciones y Seguridad Operativa (3 Tablas)
| Tabla | Clave Primaria (PK) | Claves Foráneas (FK) | Claves Únicas / FBI (UQ) | Atributos Clave y Rol Funcional |
| :--- | :--- | :--- | :--- | :--- |
| `organizacion` (`[01_schema_ddl.sql:organizacion]`) | `id_organizacion` (`NUMBER(10)`, `pk_organizacion`) | — | FBI `uq_org_ruc_activo` (`ruc` cuando `eliminado = 0`) | Entidades públicas o privadas (`GOBIERNO_CENTRAL`, `MUNICIPALIDAD`, `ONG`, `IGLESIA`, `PRIVADA`, `DEFENSA_CIVIL`) que administran albergues o centros de acopio (`ck_org_ruc`, `ck_org_tipo`, `ck_org_flags`). |
| `usuario` (`[01_schema_ddl.sql:usuario]`) | `id_usuario` (`NUMBER(10)`, `pk_usuario`) | `fk_usu_org` → `organizacion(id_organizacion)` | FBI `uq_usu_email_activo` (`LOWER(TRIM(email))` cuando `eliminado = 0`), FBI `uq_usu_doc_activo` (`tipo_documento`, `UPPER(TRIM(num_documento))` cuando `eliminado = 0`) | Operadores del sistema con control de acceso basado en roles (`ADMIN`, `COORDINADOR`, `PROMOTOR`, `ENCARGADO`, `ALMACENERO`, `AUDITOR`). |
| `donante` (`[01_schema_ddl.sql:donante]`) | `id_donante` (`NUMBER(10)`, `pk_donante`) | — | FBI `uq_dnt_doc_activo` (`tipo_documento`, `UPPER(TRIM(num_documento))` cuando `eliminado = 0`), FBI `uq_dnt_email_activo` (`LOWER(TRIM(email))` cuando `eliminado = 0 AND email IS NOT NULL`) | Personas naturales, empresas, ONGs, entidades estatales o cooperación internacional que aportan donaciones (`ck_dnt_tipo`, `ck_dnt_tipdoc`, `ck_dnt_flags`). |

#### Dominio 3: Emergencias, Albergues y Puntos de Acopio (4 Tablas)
| Tabla | Clave Primaria (PK) | Claves Foráneas (FK) | Claves Únicas / FBI (UQ) | Atributos Clave y Rol Funcional |
| :--- | :--- | :--- | :--- | :--- |
| `emergencia` (`[01_schema_ddl.sql:emergencia]`) | `id_emergencia` (`NUMBER(10)`, `pk_emergencia`) | `fk_emerg_dist` → `distrito(id_distrito)`, `fk_emerg_usu` → `usuario(id_usuario)` | FBI `uq_emerg_sinpad_activo` (`UPPER(TRIM(codigo_sinpad))` cuando `eliminado = 0`) | Evento de desastre registrado en SINPAD con validación de cierre (`ck_emerg_cierre`). |
| `albergue` (`[01_schema_ddl.sql:albergue]`) | `id_albergue` (`NUMBER(10)`, `pk_albergue`) | `fk_alb_emerg` → `emergencia`, `fk_alb_org` → `organizacion`, `fk_alb_enc` → `usuario` (NULL), `fk_alb_dist` → `distrito` | `uq_alb_id_emerg` (`id_albergue`, `id_emergencia`) | **Núcleo operativo central**. Registra coordenadas GPS, aforo (`aforo_actual` / `capacidad_maxima`), almacén volumétrico (`volumen_actual_m3` / `capacidad_almacen_m3`) y ponderal (`peso_actual_kg` / `capacidad_almacen_kg`), `tiene_olla_comun` y `version`. |
| `punto_acopio` (`[01_schema_ddl.sql:punto_acopio]`) | `id_acopio` (`NUMBER(10)`, `pk_punto_acopio`) | `fk_aco_org` → `organizacion`, `fk_aco_dist` → `distrito`, `fk_aco_resp` → `usuario` (NULL) | — | Centros de recepción macro (`CENTRAL`, `LOCAL`, `HUB_MUNICIPAL`) con geolocalización opcional (`latitud`, `longitud`, `ck_aco_coord`), control volumétrico (`volumen_actual_m3` / `capacidad_m3`), ponderal (`peso_actual_kg` / `capacidad_max_kg`) y `version`. |
| `asignacion_operador` (`[01_schema_ddl.sql:asignacion_operador]`) | `id_asig_operador` (`NUMBER(10)`, `pk_asignacion_operador`) | `fk_asigop_usu` → `usuario`, `fk_asigop_alb` → `albergue` (NULL), `fk_asigop_aco` → `punto_acopio` (NULL) | FBI `uq_asigop_activa` (`id_usuario`, `id_albergue`, `id_acopio` cuando `activo = 1`) | Asignación temporal de operadores a un albergue o a un punto de acopio con exclusión mutua (`ck_asigop_xor`) y vigencia (`ck_asigop_vigencia`). |

#### Dominio 4: Damnificados, Dispersión y Reunificación Familiar (5 Tablas)
| Tabla | Clave Primaria (PK) | Claves Foráneas (FK) | Claves Únicas / FBI (UQ) | Atributos Clave y Rol Funcional |
| :--- | :--- | :--- | :--- | :--- |
| `familia` (`[01_schema_ddl.sql:familia]`) | `id_familia` (`NUMBER(10)`, `pk_familia`) | `fk_fam_dist` → `distrito(id_distrito)`, `fk_fam_fus_par` → `fusion_familia(id_familia_destino, id_familia_origen)` (`DEFERRABLE INITIALLY DEFERRED`) | `uq_fam_codigo` (`codigo_familia`), `uq_fam_fus_orig` (`id_familia`, `id_familia_destino`) | Unidad familiar damnificada con `condicion_vivienda`, `puntaje_vulnerabilidad`, `estado_familia` (`PROVISIONAL`, `CONSOLIDADA`, `FUSIONADA`) y vínculo bidireccional diferible hacia `fusion_familia`. |
| `integrante` (`[01_schema_ddl.sql:integrante]`) | `id_integrante` (`NUMBER(10)`, `pk_integrante`) | `fk_int_familia` → `familia(id_familia)` | FBI `uq_int_documento`, FBI `uq_int_jefe_activo` | Persona damnificada que admite múltiples registros `INDOCUMENTADO_TEMP` con `num_documento IS NULL` y permite actualizar `id_familia` durante procesos de reunificación familiar sin bloquear entregas históricas. |
| `empadronamiento` (`[01_schema_ddl.sql:empadronamiento]`) | `id_empadronamiento` (`NUMBER(10)`, `pk_empadronamiento`) | `fk_emp_familia` → `familia`, `fk_emp_alb_emerg` → `albergue(id_albergue, id_emergencia)`, `fk_emp_promotor` → `usuario` | `uq_emp_fam_id` (`id_familia`, `id_empadronamiento`), `uq_emp_fam_alb_emerg` (`id_empadronamiento`, `id_familia`, `id_albergue`, `id_emergencia`), FBI `uq_emp_familia_activo` | Vincula una familia con un albergue dentro de una emergencia específica y valida coherencia de `fecha_salida` (`ck_emp_salida_est`). |
| `integrante_familia_hist` (`[01_schema_ddl.sql:integrante_familia_hist]`) | `id_hist` (`NUMBER(12)`, `pk_integrante_familia_hist`) | `fk_ifh_int` → `integrante`, `fk_ifh_fam_ant` → `familia`, `fk_ifh_fam_nue` → `familia`, `fk_ifh_emp_ant_fam` → `empadronamiento(id_familia, id_empadronamiento)`, `fk_ifh_emp_nue_fam` → `empadronamiento(id_familia, id_empadronamiento)`, `fk_ifh_usu` → `usuario` | — | Historial auditable (*append-only*) de reubicación de integrantes entre núcleos familiares validando pertenencia de los empadronamientos anterior y nuevo. |
| `fusion_familia` (`[01_schema_ddl.sql:fusion_familia]`) | `id_fusion` (`NUMBER(12)`, `pk_fusion_familia`) | `fk_fus_orig` → `familia(id_familia)`, `fk_fus_dest` → `familia(id_familia)`, `fk_fus_orig_dest` → `familia(id_familia, id_familia_destino)`, `fk_fus_usu` → `usuario(id_usuario)` | `uq_fus_origen` (`id_familia_origen` vía `ix_fus_orig_dest`), `uq_fus_dest_orig` (`id_familia_destino`, `id_familia_origen`) | Registro formal (*append-only*) de absorción de una familia provisional (`id_familia_origen`) dentro de una familia consolidada (`id_familia_destino`) con integridad bidireccional declarativa. |

#### Dominio 5: Catálogo Maestro de Insumos (3 Tablas)
| Tabla | Clave Primaria (PK) | Claves Foráneas (FK) | Claves Únicas / FBI (UQ) | Atributos Clave y Rol Funcional |
| :--- | :--- | :--- | :--- | :--- |
| `unidad_medida` (`[01_schema_ddl.sql:unidad_medida]`) | `id_unidad` (`NUMBER(10)`, `pk_unidad_medida`) | — | `uq_uni_codigo` (`codigo`) | Define unidades logísticas, su conversión a peso (`factor_peso_kg`), `permite_fraccion` y vigencia `activo` (`ck_uni_flags`). |
| `categoria_insumo` (`[01_schema_ddl.sql:categoria_insumo]`) | `id_categoria` (`NUMBER(10)`, `pk_categoria_insumo`) | — | `uq_cat_codigo` (`codigo_cat`), `uq_cat_nombre` (`nombre`) | Clasificación de insumos con `prioridad_base` en escala `1..10` y vigencia `activo` (`ck_cat_flags`). |
| `insumo` (`[01_schema_ddl.sql:insumo]`) | `id_insumo` (`NUMBER(10)`, `pk_insumo`) | `fk_ins_cat` → `categoria_insumo`, `fk_ins_uni` → `unidad_medida` | `uq_ins_sku` (`sku`), `uq_ins_nom_pres` (`nombre`, `presentacion`) | Catálogo maestro con banderas `es_perecible`, `apto_olla_comun`, `volumen_m3` y umbrales paramétricos por cada 100 personas (`umbral_crit_100p`, `umbral_min_100p`, `stock_max_def`). |

#### Dominio 6: Logística Macro → Micro, Stock Físico y Semáforo (7 Tablas)
| Tabla | Clave Primaria (PK) | Claves Foráneas (FK) | Claves Únicas / FBI (UQ) | Atributos Clave y Rol Funcional |
| :--- | :--- | :--- | :--- | :--- |
| `donacion` (`[01_schema_ddl.sql:donacion]`) | `id_donacion` (`NUMBER(10)`, `pk_donacion`) | `fk_dnc_donante` → `donante`, `fk_dnc_acopio` → `punto_acopio`, `fk_dnc_emerg` → `emergencia` (NULL), `fk_dnc_alb_emerg` → `albergue(id_albergue, id_emergencia)` (NULL), `fk_dnc_usurec` → `usuario` (NULL) | `uq_dnc_acta` (`codigo_acta`), `uq_dnc_id_aco` (`id_donacion`, `id_acopio`) | Cabecera de ingreso de donación mediante acta con soporte para `DIRECTA_ALBERGUE` (`id_albergue_destino` validado contra `id_emergencia_destino` vía `ck_dnc_directa_alb` y `fk_dnc_alb_emerg`). |
| `detalle_donacion` (`[01_schema_ddl.sql:detalle_donacion]`) | `id_det_donacion` (`NUMBER(10)`, `pk_detalle_donacion`) | `fk_ddon_dnc_aco` → `donacion(id_donacion, id_acopio)`, `fk_ddon_ins` → `insumo(id_insumo)` | `uq_ddon_lote` (`id_donacion`, `id_acopio`, `id_insumo`, `nro_lote`), `uq_ddon_id_aco_ins` (`id_det_donacion`, `id_acopio`, `id_insumo`) | Lote físico ingresado en acopio con `id_acopio`, `fecha_vencimiento` (para FEFO), `cantidad`, `cantidad_disponible`, `estado_lote` y `version`. |
| `stock_acopio` (`[01_schema_ddl.sql:stock_acopio]`) | `(id_acopio, id_insumo)` (`pk_stock_acopio`) | `fk_staco_aco` → `punto_acopio`, `fk_staco_ins` → `insumo` | — | Saldo físico consolidado por punto de acopio e insumo con control de `stock_maximo` y columna `version` para concurrencia. |
| `asignacion_albergue` (`[01_schema_ddl.sql:asignacion_albergue]`) | `id_asignacion` (`NUMBER(10)`, `pk_asignacion_albergue`) | `fk_asig_aco` → `punto_acopio`, `fk_asig_alb` → `albergue`, `fk_asig_usudesp` → `usuario`, `fk_asig_usurec` → `usuario` (NULL) | `uq_asig_guia` (`numero_guia`), `uq_asig_id_aco_alb` (`id_asignacion`, `id_acopio`, `id_albergue`) | Guía de remisión/despacho desde un punto de acopio hacia un albergue con validación de `fecha_recepcion` (`ck_asig_recep_est`). |
| `detalle_asignacion` (`[01_schema_ddl.sql:detalle_asignacion]`) | `id_det_asignacion` (`NUMBER(10)`, `pk_detalle_asignacion`) | `fk_dasig_asig_aco` → `asignacion_albergue(id_asignacion, id_acopio, id_albergue)`, `fk_dasig_ddon_aco` → `detalle_donacion(id_det_donacion, id_acopio, id_insumo)` | `uq_dasig_lote` (`id_asignacion`, `id_acopio`, `id_albergue`, `id_det_donacion`), `uq_dasig_id_aco_ins` (`id_det_asignacion`, `id_acopio`, `id_insumo`), `uq_dasig_id_alb_ins` (`id_det_asignacion`, `id_albergue`, `id_insumo`) | Trazabilidad de lote transferido al albergue que garantiza identidad de `id_acopio`, `id_albergue` e `id_insumo` entre la donación de origen y la guía de asignación, con `version`. |
| `stock_albergue` (`[01_schema_ddl.sql:stock_albergue]`) | `(id_albergue, id_insumo)` (`pk_stock_albergue`) | `fk_stalb_alb` → `albergue`, `fk_stalb_ins` → `insumo` | — | Inventario local del albergue con umbrales dinámicos (`stock_critico`, `stock_minimo`, `stock_maximo`) y `version`. |
| `semaforo_insumo` (`[01_schema_ddl.sql:semaforo_insumo]`) | `id_semaforo` (`NUMBER(10)`, `pk_semaforo_insumo`) | `fk_sem_stalb` → `stock_albergue(id_albergue, id_insumo)`, `fk_sem_usu` → `usuario` (NULL) | `uq_sem_alb_ins` (`id_albergue`, `id_insumo`) | Estado de alerta logística (`VERDE`, `NARANJA`, `ROJO`) calculado automáticamente (`AUTO`) o fijado manualmente (`MANUAL` con `id_usuario IS NOT NULL` vía `ck_sem_manual_usu`). |

#### Dominio 7: Distribución, Olla Común, Trazabilidad FEFO y Antifraude (8 Tablas)
| Tabla | Clave Primaria (PK) | Claves Foráneas (FK) | Claves Únicas / FBI (UQ) | Atributos Clave y Rol Funcional |
| :--- | :--- | :--- | :--- | :--- |
| `ciclo_ayuda` (`[01_schema_ddl.sql:ciclo_ayuda]`) | `id_ciclo` (`NUMBER(10)`, `pk_ciclo_ayuda`) | `fk_ciclo_emerg` → `emergencia(id_emergencia)` | `uq_ciclo_emerg` (`id_emergencia`, `codigo_ciclo`), `uq_ciclo_dia_tipo` (`id_emergencia`, `dia_operativo`, `tipo_ayuda`), `uq_ciclo_id_emerg` (`id_ciclo`, `id_emergencia`) | Ventana/jornada operativa (`dia_operativo`, `tipo_ayuda`) dentro de una emergencia para controlar entregas y turnos de olla común. |
| `entrega` (`[01_schema_ddl.sql:entrega]`) | `id_entrega` (`NUMBER(10)`, `pk_entrega`) | `fk_ent_recep` → `integrante(id_integrante)`, `fk_ent_emp_fam_alb` → `empadronamiento(id_empadronamiento, id_familia, id_albergue, id_emergencia)`, `fk_ent_ciclo_emerg` → `ciclo_ayuda(id_ciclo, id_emergencia)`, `fk_ent_usu` → `usuario(id_usuario)` | `uq_ent_id_alb` (`id_entrega`, `id_albergue`), `uq_ent_id_ciclo_fam` (`id_entrega`, `id_ciclo`, `id_familia`), FBI `uq_ent_familia_dia` | Acta de entrega directa a una familia dentro de un ciclo obligatorio (`id_ciclo NOT NULL`). Preserva `id_familia` histórico en el momento de la entrega y valida que empadronamiento, albergue, emergencia y ciclo coincidan. |
| `detalle_entrega` (`[01_schema_ddl.sql:detalle_entrega]`) | `id_det_entrega` (`NUMBER(10)`, `pk_detalle_entrega`) | `fk_dent_ent_alb` → `entrega(id_entrega, id_albergue)`, `fk_dent_ins` → `insumo(id_insumo)` | `uq_dent_insumo` (`id_entrega`, `id_albergue`, `id_insumo`), `uq_dent_id_alb_ins` (`id_det_entrega`, `id_albergue`, `id_insumo`) | Ítems y cantidades entregadas por acta familiar, exponiendo claves compuestas para lote FEFO y validación de Kardex. |
| `consumo_interno` (`[01_schema_ddl.sql:consumo_interno]`) | `id_consumo` (`NUMBER(10)`, `pk_consumo_interno`) | `fk_con_alb_emerg` → `albergue(id_albergue, id_emergencia)`, `fk_con_ciclo_emerg` → `ciclo_ayuda(id_ciclo, id_emergencia)` (NULL), `fk_con_usu` → `usuario(id_usuario)` | `uq_con_id_alb` (`id_consumo`, `id_albergue`), `uq_con_id_ciclo` (`id_consumo`, `id_ciclo`) | Salida colectiva de insumos (`estado IN ('VALIDO','ANULADO')`) por `OLLA_COMUN` (exige `id_ciclo IS NOT NULL`, `turno_olla IS NOT NULL` y `raciones_preparadas > 0`) o `ENFERMERIA`/`MERMA` (exige `id_ciclo IS NULL`). |
| `detalle_consumo` (`[01_schema_ddl.sql:detalle_consumo]`) | `id_det_consumo` (`NUMBER(10)`, `pk_detalle_consumo`) | `fk_dcon_con_alb` → `consumo_interno(id_consumo, id_albergue)`, `fk_dcon_ins` → `insumo(id_insumo)` | `uq_dcon_insumo` (`id_consumo`, `id_albergue`, `id_insumo`), `uq_dcon_id_alb_ins` (`id_det_consumo`, `id_albergue`, `id_insumo`) | Insumos y cantidades empleadas en un registro de consumo interno, exponiendo claves compuestas para lote FEFO y validación de Kardex. |
| `distribucion_lote` (`[01_schema_ddl.sql:distribucion_lote]`) | `id_dist_lote` (`NUMBER(12)`, `pk_distribucion_lote`) | `fk_dl_dasig_alb_ins` → `detalle_asignacion(id_det_asignacion, id_albergue, id_insumo)`, `fk_dl_dent_alb_ins` → `detalle_entrega(id_det_entrega, id_albergue, id_insumo)` (NULL), `fk_dl_dcon_alb_ins` → `detalle_consumo(id_det_consumo, id_albergue, id_insumo)` (NULL) | — | Tabla puente de trazabilidad **FEFO** que garantiza declarativamente que el lote de `detalle_asignacion` y la salida (`detalle_entrega` XOR `detalle_consumo`) compartan el mismo `id_albergue` e `id_insumo`. |
| `beneficio_persona` (`[01_schema_ddl.sql:beneficio_persona]`) | `id_beneficio` (`NUMBER(12)`, `pk_beneficio_persona`) | `fk_ben_int` → `integrante(id_integrante)`, `fk_ben_fam` → `familia(id_familia)`, `fk_ben_ent_ciclo_fam` → `entrega(id_entrega, id_ciclo, id_familia)` (NULL), `fk_ben_con_ciclo` → `consumo_interno(id_consumo, id_ciclo)` (NULL) | FBI `uq_ben_int_ciclo` (`id_integrante`, `id_ciclo` cuando `estado = 'VIGENTE'`) | Candado antifraude nominal (`id_ciclo NOT NULL`, `id_familia NOT NULL`) que vincula el beneficio al integrante y valida `id_familia` incluso en consumos de olla común sin bloquear su posterior reunificación familiar. |
| `movimiento_inventario` (`[01_schema_ddl.sql:movimiento_inventario]`) | `id_movimiento` (`NUMBER(12)`, `pk_movimiento_inventario`) | `fk_mov_ins` → `insumo`, `fk_mov_aco` → `punto_acopio` (NULL), `fk_mov_alb` → `albergue` (NULL), `fk_mov_ddon_aco_ins` → `detalle_donacion(id_det_donacion, id_acopio, id_insumo)` (NULL), `fk_mov_dasig_aco_ins` → `detalle_asignacion(id_det_asignacion, id_acopio, id_insumo)` (NULL), `fk_mov_dasig_alb_ins` → `detalle_asignacion(id_det_asignacion, id_albergue, id_insumo)` (NULL), `fk_mov_dent_alb_ins` → `detalle_entrega(id_det_entrega, id_albergue, id_insumo)` (NULL), `fk_mov_dcon_alb_ins` → `detalle_consumo(id_det_consumo, id_albergue, id_insumo)` (NULL), `fk_mov_usu` → `usuario` | — | **Kardex inmutable** de entradas (`signo = 1`) y salidas (`signo = -1`) con validación estricta `ck_mov_coherencia` y FKs ternarias hacia las tablas de detalle que garantizan coincidencia exacta de lote/detalle, ubicación e `id_insumo`. |

#### Dominio 8: Idempotencia y Auditoría Forense (3 Tablas)
| Tabla | Clave Primaria (PK) | Claves Foráneas (FK) | Claves Únicas / FBI (UQ) | Atributos Clave y Rol Funcional |
| :--- | :--- | :--- | :--- | :--- |
| `solicitud_operacion` (`[01_schema_ddl.sql:solicitud_operacion]`) | `id_solicitud` (`NUMBER(12)`, `pk_solicitud_operacion`) | `fk_sol_usu` → `usuario(id_usuario)` | `uq_sol_idempot` (`id_usuario`, `tipo_operacion`, `clave_idempot`) | Control de idempotencia de transacciones críticas mediante `clave_idempot` y `hash_payload` (`EN_PROCESO`, `COMPLETADA`, `FALLIDA`). |
| `auditoria_cambio` (`[01_schema_ddl.sql:auditoria_cambio]`) | `id_aud` (`NUMBER(12)`, `pk_auditoria_cambio`) | — | — | Bitácora forense de operaciones `I`/`U`/`D` con instantáneas JSON (`valor_antes`, `valor_despues`) y contexto de sesión (`SESSION_USER`, `IP_ADDRESS`). |
| `log_error` (`[01_schema_ddl.sql:log_error]`) | `id_log` (`NUMBER(12)`, `pk_log_error`) | — | — | Registro de excepciones PL/SQL (`PRAGMA AUTONOMOUS_TRANSACTION`) con `modulo`, `codigo_error`, `mensaje` y `traza` (`CLOB`). |

---

### Especificación de Índices Explícitos (83 Índices)

> **Nota para consultas Oracle (FBI)**: Los 12 índices únicos funcionales emplean expresiones `CASE WHEN ... END`; para que el optimizador de Oracle utilice estos índices en búsquedas de autenticación o documento, las consultas `SELECT` deben replicar la expresión exacta del `CASE WHEN` en su cláusula `WHERE`.

#### A. Índices Únicos Basados en Funciones (12 Índices FBI: Antifraude, Indocumentados y Borrado Lógico)
1. `uq_org_ruc_activo` (`[01_schema_ddl.sql:uq_org_ruc_activo]`):
   - **Tabla / Expresión**: `organizacion (CASE WHEN eliminado = 0 THEN ruc END)`
   - **Propósito**: Garantiza unicidad de RUC en organizaciones activas y permite re-registrar el RUC si el registro previo fue eliminado lógicamente (`eliminado = 1`).
2. `uq_usu_email_activo` (`[01_schema_ddl.sql:uq_usu_email_activo]`):
   - **Tabla / Expresión**: `usuario (CASE WHEN eliminado = 0 THEN LOWER(TRIM(email)) END)`
   - **Propósito**: Garantiza unicidad case-insensitive de correo electrónico entre usuarios no eliminados (`eliminado = 0`).
3. `uq_usu_doc_activo` (`[01_schema_ddl.sql:uq_usu_doc_activo]`):
   - **Tabla / Expresión**: `usuario (CASE WHEN eliminado = 0 THEN tipo_documento END, CASE WHEN eliminado = 0 THEN UPPER(TRIM(num_documento)) END)`
   - **Propósito**: Impide duplicidad de documento de identidad normalizado en operadores activos permitiendo re-registro tras baja lógica.
4. `uq_dnt_doc_activo` (`[01_schema_ddl.sql:uq_dnt_doc_activo]`):
   - **Tabla / Expresión**: `donante (CASE WHEN eliminado = 0 THEN tipo_documento END, CASE WHEN eliminado = 0 THEN UPPER(TRIM(num_documento)) END)`
   - **Propósito**: Impide duplicidad de documento/RUC normalizado en donantes activos y habilita el re-registro cuando `eliminado = 1`.
5. `uq_dnt_email_activo` (`[01_schema_ddl.sql:uq_dnt_email_activo]`):
   - **Tabla / Expresión**: `donante (CASE WHEN eliminado = 0 AND email IS NOT NULL THEN LOWER(TRIM(email)) END)`
   - **Propósito**: Impide correos de autenticación duplicados entre donantes activos que poseen cuenta de acceso.
6. `uq_emerg_sinpad_activo` (`[01_schema_ddl.sql:uq_emerg_sinpad_activo]`):
   - **Tabla / Expresión**: `emergencia (CASE WHEN eliminado = 0 AND codigo_sinpad IS NOT NULL THEN UPPER(TRIM(codigo_sinpad)) END)`
   - **Propósito**: Garantiza unicidad del código SINPAD normalizado entre emergencias no eliminadas.
7. `uq_int_documento` (`[01_schema_ddl.sql:uq_int_documento]`):
   - **Tabla / Expresión**: `integrante (CASE WHEN estado = 'ACTIVO' AND num_documento IS NOT NULL THEN tipo_documento END, CASE WHEN estado = 'ACTIVO' AND num_documento IS NOT NULL THEN UPPER(TRIM(num_documento)) END)`
   - **Propósito**: Permite múltiples damnificados con `tipo_documento = 'INDOCUMENTADO_TEMP'` y `num_documento IS NULL`, y permite re-empadronar a una persona en otro núcleo familiar en una emergencia futura si su registro anterior está en estado `EGRESADO` o `FALLECIDO`.
8. `uq_int_jefe_activo` (`[01_schema_ddl.sql:uq_int_jefe_activo]`):
   - **Tabla / Expresión**: `integrante (CASE WHEN es_jefe = 1 AND estado = 'ACTIVO' THEN id_familia END)`
   - **Propósito**: Garantiza que exista a lo sumo **un Jefe de Familia activo** por cada `id_familia`, permitiendo conservar históricos de jefes con estado `EGRESADO` o `FALLECIDO`.
9. `uq_asigop_activa` (`[01_schema_ddl.sql:uq_asigop_activa]`):
   - **Tabla / Expresión**: `asignacion_operador (CASE WHEN activo = 1 THEN id_usuario END, CASE WHEN activo = 1 THEN id_albergue END, CASE WHEN activo = 1 THEN id_acopio END)`
   - **Propósito**: Impide registrar dos asignaciones activas simultáneas del mismo operador al mismo albergue o punto de acopio.
10. `uq_emp_familia_activo` (`[01_schema_ddl.sql:uq_emp_familia_activo]`):
    - **Tabla / Expresión**: `empadronamiento (CASE WHEN estado_empad = 'ACTIVO' THEN id_familia END, CASE WHEN estado_empad = 'ACTIVO' THEN id_emergencia END)`
    - **Propósito**: Impide que una misma familia esté empadronada como `ACTIVO` en dos albergues simultáneamente dentro de la misma emergencia.
11. `uq_ent_familia_dia` (`[01_schema_ddl.sql:uq_ent_familia_dia]`):
    - **Tabla / Expresión**: `entrega (CASE WHEN estado = 'VALIDA' THEN id_familia END, CASE WHEN estado = 'VALIDA' THEN TRUNC(CAST(fecha_entrega AS DATE)) END, CASE WHEN estado = 'VALIDA' THEN tipo_entrega END)`
    - **Propósito**: Bloquea la doble entrega válida de ayuda del mismo `tipo_entrega` a una misma familia en el mismo día calendario, permitiendo re-entregar si la anterior fue `ANULADA`. (Usa `TRUNC(CAST(fecha_entrega AS DATE))` directamente debido a la restricción `ORA-54034` de Oracle sobre columnas virtuales en índices funcionales).
12. `uq_ben_int_ciclo` (`[01_schema_ddl.sql:uq_ben_int_ciclo]`):
    - **Tabla / Expresión**: `beneficio_persona (CASE WHEN estado = 'VIGENTE' THEN id_integrante END, CASE WHEN estado = 'VIGENTE' THEN id_ciclo END)`
    - **Propósito**: Bloquea el doble beneficio `VIGENTE` para un mismo integrante y ciclo de ayuda, permitiendo reemitir el beneficio cuando el anterior fue `ANULADO`.

#### B. Índices Compuestos Operativos y de Cobertura de Llaves Foráneas (71 Índices B-Tree)
- **15 Índices Compuestos Estratégicos (FEFO, Semáforo, Kardex, Colas de Atención, Auditoría y Logs)**:
  - `ix_int_familia_est` (`integrante(id_familia, estado)`): Cálculo de vulnerabilidad familiar y cobertura de `fk_int_familia` (`[01_schema_ddl.sql:ix_int_familia_est]`).
  - `ix_emp_alb_emerg_est` (`empadronamiento(id_albergue, id_emergencia, estado_empad, estado_ayuda)`): Cola priorizada de atención humanitaria y cobertura de `fk_emp_alb_emerg` (`[01_schema_ddl.sql:ix_emp_alb_emerg_est]`).
  - `ix_emp_fam_est` (`empadronamiento(id_familia, estado_empad)`): Búsqueda de historial de empadronamiento por familia y cobertura de `fk_emp_familia` (`[01_schema_ddl.sql:ix_emp_fam_est]`).
  - `ix_ddon_fefo` (`detalle_donacion(id_acopio, id_insumo, estado_lote, fecha_vencimiento, cantidad_disponible)`): Cursor **FEFO** (*First Expired, First Out*) por punto de acopio e insumo para despacho hacia albergues (`[01_schema_ddl.sql:ix_ddon_fefo]`).
  - `ix_dasig_fefo` (`detalle_asignacion(id_albergue, id_insumo, cantidad_disponible, id_det_donacion, id_det_asignacion)`): Cursor **FEFO** en albergue con `cantidad_disponible` antes de `id_det_donacion` para saltar lotes agotados mediante rango directo (`[01_schema_ddl.sql:ix_dasig_fefo]`).
  - `ix_staco_ins_aco` (`stock_acopio(id_insumo, id_acopio)`): Búsqueda inversa de disponibilidad en acopios y cobertura de `fk_staco_ins` (`[01_schema_ddl.sql:ix_staco_ins_aco]`).
  - `ix_stalb_ins_alb` (`stock_albergue(id_insumo, id_albergue)`): Búsqueda inversa de disponibilidad en albergues y cobertura de `fk_stalb_ins` (`[01_schema_ddl.sql:ix_stalb_ins_alb]`).
  - `ix_sem_nivel_alb` (`semaforo_insumo(nivel, id_albergue)`): Tablero de alertas críticas (`nivel = 'ROJO'` / `'NARANJA'`) por albergue (`[01_schema_ddl.sql:ix_sem_nivel_alb]`).
  - `ix_dl_dasig` (`distribucion_lote(id_det_asignacion, id_albergue, id_insumo)`): Trazabilidad hacia adelante (Donante → Acta → Guía → Familias) y cobertura de `fk_dl_dasig_alb_ins` (`[01_schema_ddl.sql:ix_dl_dasig]`).
  - `ix_dl_dent` (`distribucion_lote(id_det_entrega, id_albergue, id_insumo)`): Trazabilidad inversa desde una entrega familiar y cobertura de `fk_dl_dent_alb_ins` (`[01_schema_ddl.sql:ix_dl_dent]`).
  - `ix_dl_dcon` (`distribucion_lote(id_det_consumo, id_albergue, id_insumo)`): Trazabilidad inversa desde un consumo interno y cobertura de `fk_dl_dcon_alb_ins` (`[01_schema_ddl.sql:ix_dl_dcon]`).
  - `ix_mov_alb_ins_fec` (`movimiento_inventario(id_albergue, id_insumo, fecha_mov)`): Reporte de Kardex cronológico por albergue e insumo y cobertura de `fk_mov_alb` (`[01_schema_ddl.sql:ix_mov_alb_ins_fec]`).
  - `ix_mov_aco_ins_fec` (`movimiento_inventario(id_acopio, id_insumo, fecha_mov)`): Reporte de Kardex cronológico por punto de acopio e insumo y cobertura de `fk_mov_aco` (`[01_schema_ddl.sql:ix_mov_aco_ins_fec]`).
  - `ix_aud_tabla_pk` (`auditoria_cambio(tabla, pk_valor, fecha_cambio)`): Reconstrucción forense del historial de cambios de un registro específico (`[01_schema_ddl.sql:ix_aud_tabla_pk]`).
  - `ix_log_modulo_fec` (`log_error(modulo, fecha_log)`): Monitoreo cronológico de excepciones PL/SQL por módulo (`[01_schema_ddl.sql:ix_log_modulo_fec]`).
- **56 Índices B-Tree de Soporte de Llaves Foráneas (`[01_schema_ddl.sql:ix_fus_orig_dest]` y `[01_schema_ddl.sql:ix_usu_org]` a `[01_schema_ddl.sql:ix_mov_usu]`)**:
  - Cubren el 100 % de las 81 llaves foráneas del esquema en el **mismo orden posicional de columnas** (**0 FKs sin índice** y **0 índices no únicos con prefijos redundantes**), eliminando bloqueos de tabla (`TM enqueue locks`) y permitiendo `INDEX RANGE SCAN` directo en toda clave selectiva.

---

## Invariants

### Reglas de Negocio Inferidas y Restricciones Declarativas

1. **Integridad Jerárquica del Ubigeo INEI (`[01_schema_ddl.sql:ck_dep_cod]`, `[01_schema_ddl.sql:ck_prov_cod]`, `[01_schema_ddl.sql:ck_dist_cod]`)**:
   - `cod_departamento` debe tener 2 dígitos numéricos (`^[0-9]{2}$`) y pertenecer a `('COSTA','SIERRA','SELVA','LIMA_METROPOLITANA')`.
   - `cod_provincia` debe tener 4 dígitos numéricos y su prefijo `SUBSTR(cod_provincia, 1, 2)` debe coincidir exactamente con `cod_departamento`.
   - `id_distrito` debe tener 6 dígitos numéricos y su prefijo `SUBSTR(id_distrito, 1, 4)` debe coincidir con `cod_provincia`.

2. **Validación Tributaria, de Identidad Normalizada y Borrado Lógico (`[01_schema_ddl.sql:ck_org_ruc]`, `[01_schema_ddl.sql:ck_int_doc_cons]`, `[01_schema_ddl.sql:uq_int_documento]`)**:
   - El RUC de toda `organizacion` debe cumplir el patrón peruano de 11 dígitos iniciado en `10` o `20` (`^(10|20)[0-9]{9}$`).
   - Los identificadores únicos de entidades con borrado lógico (`organizacion`, `usuario`, `donante`, `emergencia`) se validan mediante índices funcionales normalizados (`LOWER(TRIM(email))`, `UPPER(TRIM(num_documento))`, `UPPER(TRIM(codigo_sinpad))`) condicionados a `eliminado = 0`, permitiendo re-registrar un RUC, correo o documento si el registro anterior fue dado de baja lógica.
   - En `integrante`, `uq_int_documento` valida unicidad solo sobre integrantes en `estado = 'ACTIVO'` con `num_documento IS NOT NULL`, admitiendo múltiples `INDOCUMENTADO_TEMP` y permitiendo re-empadronar en otra familia si el registro histórico anterior está `EGRESADO` o `FALLECIDO`.

3. **Reglas Demográficas, de Jefatura y Pertenencia Familiar en Entregas/Beneficios (`[01_schema_ddl.sql:ck_int_gestante]`, `[01_schema_ddl.sql:ck_int_jefe_aut]`, `[01_schema_ddl.sql:uq_int_jefe_activo]`, `[01_schema_ddl.sql:fk_ent_recep]`, `[01_schema_ddl.sql:fk_ben_int]`, `[01_schema_ddl.sql:fk_ben_ent_ciclo_fam]`)**:
   - Un integrante con `sexo = 'M'` no puede marcarse como gestante (`NOT (sexo = 'M' AND es_gestante = 1)`).
   - Todo jefe de familia (`es_jefe = 1`) debe estar obligatoriamente habilitado como receptor autorizado de ayuda (`es_receptor_autorizado = 1`), existiendo a lo sumo un jefe activo por familia (`uq_int_jefe_activo`).
   - Tanto `entrega` (`fk_ent_recep`) como `beneficio_persona` (`fk_ben_int` + `fk_ben_ent_ciclo_fam`) referencian a `integrante(id_integrante)` preservando la `id_familia` histórica de la entrega sin bloquear la reunificación familiar futura.

4. **Dispersión y Reunificación Familiar con Integridad Diferible (`[01_schema_ddl.sql:ck_fam_fusion]`, `[01_schema_ddl.sql:fk_fam_fus_par]`, `[01_schema_ddl.sql:fk_ifh_emp_ant_fam]`, `[01_schema_ddl.sql:fk_ifh_emp_nue_fam]`)**:
   - Una `familia` solo tiene `id_familia_destino IS NOT NULL` cuando su `estado_familia = 'FUSIONADA'`, nunca puede apuntarse a sí misma (`id_familia_destino <> id_familia`), y el par `(id_familia_destino, id_familia)` está garantizado por la FK diferible `fk_fam_fus_par` contra `fusion_familia(id_familia_destino, id_familia_origen)`.
   - Los traslados históricos de integrantes (`integrante_familia_hist`) validan mediante FKs compuestas diferibles que `id_empad_ant` pertenezca a `id_familia_ant` y que `id_empad_nue` pertenezca a `id_familia_nue`.

5. **Integridad Transversal de Emergencia, Albergue y Ciclo (`[01_schema_ddl.sql:fk_emp_alb_emerg]`, `[01_schema_ddl.sql:fk_ent_emp_fam_alb]`, `[01_schema_ddl.sql:fk_ent_ciclo_emerg]`, `[01_schema_ddl.sql:fk_con_alb_emerg]`, `[01_schema_ddl.sql:fk_con_ciclo_emerg]`, `[01_schema_ddl.sql:fk_dnc_alb_emerg]`)**:
   - `entrega` valida declarativamente que el empadronamiento, la familia, el albergue, la emergencia y el ciclo de ayuda pertenezcan todos al mismo contexto operativo.
   - `consumo_interno` valida que el albergue y el ciclo de ayuda pertenezcan a la misma `id_emergencia`.
   - `donacion` incluye `id_albergue_destino` y exige mediante `ck_dnc_directa_alb` y `fk_dnc_alb_emerg` que toda donación con `modalidad_entrega = 'DIRECTA_ALBERGUE'` especifique un albergue perteneciente a `id_emergencia_destino` (actuando `id_acopio` como el punto de acopio supervisor del acta).

6. **Conservación de Masa e Identidad de Insumo/Ubicación en Cadena FEFO (`[01_schema_ddl.sql:fk_dasig_asig_aco]`, `[01_schema_ddl.sql:fk_dasig_ddon_aco]`, `[01_schema_ddl.sql:fk_dl_dasig_alb_ins]`, `[01_schema_ddl.sql:fk_dl_dent_alb_ins]`, `[01_schema_ddl.sql:fk_dl_dcon_alb_ins]`)**:
   - En `detalle_donacion`: `0 <= cantidad_disponible <= cantidad` y `id_acopio` coincide con la cabecera `donacion` (`fk_ddon_dnc_aco`).
   - En `detalle_asignacion`: `0 <= cantidad_disponible <= cantidad_recibida <= cantidad_enviada`, y las FKs compuestas garantizan que el lote provenga del mismo `id_acopio` que despacha la guía y corresponda al mismo `id_insumo`.
   - En `distribucion_lote`: las FKs compuestas garantizan que el lote de `detalle_asignacion` y el detalle de salida (`detalle_entrega` XOR `detalle_consumo`) compartan exactamente el mismo `id_albergue` y el mismo `id_insumo`.

7. **Umbrales Escalonados, Límites Volumétricos/Ponderales y Semáforo de Stock (`[01_schema_ddl.sql:ck_alb_aforo]`, `[01_schema_ddl.sql:ck_alb_alm]`, `[01_schema_ddl.sql:ck_aco_cap]`, `[01_schema_ddl.sql:ck_stalb_umbrales]`, `[01_schema_ddl.sql:ck_sem_manual_usu]`)**:
   - Tanto `albergue` como `punto_acopio`, `stock_acopio` y `stock_albergue` imponen invariantes físicos declarativos de aforo (`aforo_actual <= capacidad_maxima`), volumen (`volumen_actual_m3 <= capacidad_almacen_m3` / `capacidad_m3`), peso (`peso_actual_kg <= capacidad_almacen_kg` / `capacidad_max_kg`) y stock (`stock_actual <= stock_maximo`), respaldados por bloqueo optimista `version`.
   - En `semaforo_insumo`, cuando `origen = 'MANUAL'`, la restricción `ck_sem_manual_usu` exige registrar el operador responsable (`id_usuario IS NOT NULL`).

8. **Exclusión Mutua de Canal de Beneficio y Regla de Olla Común (`[01_schema_ddl.sql:ck_con_olla]`, `[01_schema_ddl.sql:uq_ben_int_ciclo]`, `[01_schema_ddl.sql:ck_ben_canal_xor]`, `[01_schema_ddl.sql:fk_ben_ent_ciclo_fam]`, `[01_schema_ddl.sql:fk_ben_con_ciclo]`)**:
   - En `consumo_interno`, `ck_con_olla` exige que todo registro con `tipo_consumo = 'OLLA_COMUN'` tenga `id_ciclo IS NOT NULL`, `turno_olla IS NOT NULL` y `raciones_preparadas > 0`.
   - En `beneficio_persona`, el índice funcional único `uq_ben_int_ciclo` combinado con las FKs compuestas hacia `entrega(id_entrega, id_ciclo, id_familia)` y `consumo_interno(id_consumo, id_ciclo)` garantiza que el ciclo y la familia del beneficio coincidan con el documento de origen y que ningún integrante reciba doble beneficio `VIGENTE` en el mismo ciclo.

9. **Coherencia Estricta en Kardex y Validación Ternaria de Detalle (`[01_schema_ddl.sql:ck_mov_coherencia]`, `[01_schema_ddl.sql:fk_mov_ddon_aco_ins]`, `[01_schema_ddl.sql:fk_mov_dasig_aco_ins]`, `[01_schema_ddl.sql:fk_mov_dasig_alb_ins]`, `[01_schema_ddl.sql:fk_mov_dent_alb_ins]`, `[01_schema_ddl.sql:fk_mov_dcon_alb_ins]`)**:
   - `ck_mov_coherencia` vincula cada `tipo_mov` del Kardex (`'INGRESO_ACOPIO'`, `'SALIDA_ACOPIO'`, `'ENTRADA_ALBERGUE'`, `'SALIDA_ENTREGA'`, `'SALIDA_OLLA'`, `'SALIDA_ENFERMERIA'`, `'DEVOLUCION_ACOPIO'`, `'MERMA'`, `'AJUSTE'`) con su `signo` permitido (`1` o `-1`), su ubicación física (`id_acopio` vs `id_albergue`) y su llave foránea ternaria hacia el detalle del documento de origen (`detalle_donacion`, `detalle_asignacion`, `detalle_entrega`, `detalle_consumo`), garantizando coincidencia exacta de `id_insumo` (incluyendo `MERMA` con lote obligatorio en acopio o XOR lote/consumo en albergue).

10. **Auditoría JSON y Control de Idempotencia (`[01_schema_ddl.sql:uq_sol_idempot]`, `[01_schema_ddl.sql:ck_aud_json_ant]`, `[01_schema_ddl.sql:ck_aud_json_des]`)**:
    - `solicitud_operacion` garantiza que una petición repetida con la misma tupla `(id_usuario, tipo_operacion, clave_idempot)` no se ejecute dos veces.
    - `auditoria_cambio` exige que los campos `valor_antes` y `valor_despues` almacenen documentos JSON sintácticamente válidos (`IS JSON`).

---

## Side Effects
- **Configuración de contenedor y sesión SQL\*Plus**: `00_create_user.sql` ejecuta `WHENEVER SQLERROR EXIT SQL.SQLCODE` y `ALTER SESSION SET CONTAINER = FREEPDB1` (`[00_create_user.sql:ALTER SESSION]`).
- **Creación de esquema y permisos**: Crea el usuario `AYNI_WEB` con cuota ilimitada en el tablespace `USERS` y otorga `CONNECT`, `RESOURCE`, `DBA`, `UNLIMITED TABLESPACE`, `CREATE VIEW`, `CREATE TRIGGER`, `CREATE PROCEDURE`, `CREATE SEQUENCE`, `CREATE TYPE` y `CREATE SYNONYM` (`[00_create_user.sql:CREATE USER]`, `[00_create_user.sql:GRANT]`).
- **Materialización de objetos físicos**: `01_schema_ddl.sql` crea en el esquema activo 36 tablas (442 columnas visibles), 31 secuencias de identidad (`GENERATED BY DEFAULT ON NULL AS IDENTITY`), 3 segmentos LOB (`CLOB`), 158 índices totales (incluyendo 72 índices únicos de PK/UK, 3 índices LOB, 12 índices únicos funcionales y 71 índices B-Tree) y 599 restricciones habilitadas (`[01_schema_ddl.sql:CREATE TABLE]`, `[01_schema_ddl.sql:CREATE INDEX]`).
- **Lectura de contexto de entorno Oracle**: Los valores por defecto de `auditoria_cambio` invocan `SYS_CONTEXT('USERENV', 'SESSION_USER')` y `SYS_CONTEXT('USERENV', 'IP_ADDRESS')` en cada inserción (`[01_schema_ddl.sql:SYS_CONTEXT]`).

---

## Verification
- Verificar el estado de las 36 tablas, 158 índices y 599 restricciones en `FREEPDB1`:
  - Run: `sqlplus -S "AYNI_WEB/AyniWeb2026@localhost:1521/FREEPDB1" <<< "SELECT object_type, status, COUNT(*) FROM user_objects GROUP BY object_type, status;"`
