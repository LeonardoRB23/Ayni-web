# Plan Maestro de Implementación SQL y PL/SQL (`Ayni-web`)

## 1. Propósito Arquitectónico y Beneficios en `Ayni-web`

Este plan define la implementación de la capa lógica de datos sobre **Oracle AI Database 26ai Free (`FREEPDB1`)** y el esquema físico de 36 tablas ([`01_schema_ddl.sql`](./01_schema_ddl.sql)).

### Beneficios Técnicos Directos
1. **Alto Rendimiento (Cero *Network Round-Trips* Intermedios)**:
   - Operaciones críticas como el reparto **FEFO** (*First Expired, First Out*) y el bloqueo antifraude por integrante se ejecutan en memoria (**SGA/PGA**) mediante **Paquetes PL/SQL**, **Cursores con `FOR UPDATE`** y enlaces masivos (`BULK COLLECT` / `FORALL`), reduciendo entre 15 y 20 viajes de red por transacción a **1 sola llamada** desde el backend.
2. **Desacoplamiento y Menor Estrés en el Backend**:
   - El backend web consume **6 Vistas maestras** para dashboards y reportes complejos (sin acoplarse a `JOIN`s de 8 tablas) e invoca **4 Paquetes transaccionales** que resuelven internamente los bloqueos de concurrencia y recálculos en cascada.
3. **Seguridad Forense e Inmutabilidad**:
   - Principio de mínimo privilegio (el backend opera vía `SELECT` en vistas y `EXECUTE` en paquetes).
   - **Kardex inmutable** protegido por trigger, auditoría forense en formato **JSON** (`auditoria_cambio`) y bitácora de errores e intentos de fraude persistida mediante `PRAGMA AUTONOMOUS_TRANSACTION` (`log_error`).
4. **Orden y Mantenibilidad (Única Fuente de la Verdad)**:
   - Las fórmulas humanitarias (puntaje de vulnerabilidad `0..100`, umbrales por cada 100 personas, niveles de semáforo) viven en funciones deterministas centralizadas.

---

## 2. Flujo de Interacción Arquitectónica

```mermaid
flowchart TD
    UI["Frontend / API Ayni-web"] -->|GET Dashboards & Reportes| V["Fase 1: Vistas + Joins<br/>(02_views_joins.sql)"]
    UI -->|POST / PUT Operaciones Críticas| SP["Fase 4: Paquetes y Procedimientos Almacenados<br/>(05_packages_core.sql)"]

    subgraph Motor PL/SQL en Oracle 26ai
        SP --> TX["Transacciones<br/>(Idempotencia, SAVEPOINT, SET CONSTRAINTS DEFERRED)"]
        SP --> FN["Fase 2: Funciones + Control<br/>(03_functions.sql)"]
        SP --> CUR["Cursores FEFO + Records + Colecciones<br/>(BULK COLLECT / FORALL)"]
        SP -->|DML sobre Tablas| TRG["Fase 3: Triggers + Compound Trigger<br/>(04_triggers.sql)"]
        SP -->|Captura de Fallos| EXC["Excepciones + PRAGMA AUTONOMOUS_TRANSACTION<br/>(Registro en log_error)"]
    end
```

---

## 3. Hoja de Ruta por Fases y Scripts (`./database`)

```mermaid
flowchart LR
    F1["Fase 1<br/>02_views_joins.sql<br/>(Vistas + Joins)"] --> F2["Fase 2<br/>03_functions.sql<br/>(Funciones + Control)"]
    F2 --> F3["Fase 3<br/>04_triggers.sql<br/>(Triggers + Compound)"]
    F3 --> F4["Fase 4<br/>05_packages_core.sql<br/>(Excepciones, Records,<br/>Colecciones, Cursores,<br/>Transacciones y SPs)"]
    F4 --> F5["Fase 5<br/>06_seed_and_tests.sql<br/>(Datos de Prueba y<br/>Verificación Integral)"]
```

---

### Fase 1: Capa de Lectura y Reportes (`02_views_joins.sql`)
**Componentes cubiertos:** **Joins** (`INNER JOIN`, `LEFT OUTER JOIN`, `UNION ALL`) y **Vistas** (`CREATE OR REPLACE VIEW`).

| Vista | Tipos de Joins y Tablas Base | Caso de Uso en Ayni-web |
| :--- | :--- | :--- |
| `vw_tablero_semaforo_albergue` | `INNER JOIN` (`albergue`, `emergencia`, `distrito`, `stock_albergue`, `insumo`, `categoria_insumo`, `unidad_medida`, `semaforo_insumo`) + `LEFT OUTER JOIN` (`usuario`) | **Dashboard Logístico COEN/INDECI:** Mapa en vivo de albergues en `ROJO`/`NARANJA`/`VERDE`, % de aforo y capacidad física libre (`kg`/`m³`). |
| `vw_cola_prioridad_atencion` | `INNER JOIN` (`empadronamiento`, `familia`, `albergue`) + `LEFT OUTER JOIN` (`integrante` jefe activo y conteo de entregas válidas del día) | **Módulo del Promotor:** Cola priorizada por `puntaje_vulnerabilidad DESC` y `estado_ayuda` para atención ordenada en el albergue. |
| `vw_trazabilidad_donacion_fefo` | `INNER JOIN` (`donante`, `donacion`, `detalle_donacion`) + `LEFT OUTER JOIN` (`detalle_asignacion`, `asignacion_albergue`, `distribucion_lote`, `detalle_entrega`, `entrega`, `detalle_consumo`, `consumo_interno`) | **Portal de Transparencia:** Trazabilidad extremo a extremo desde el acta del donante hasta la familia o turno de olla común que consumió el lote. |
| `vw_kardex_auditable` | `INNER JOIN` (`movimiento_inventario`, `insumo`, `unidad_medida`, `usuario`) + `LEFT OUTER JOIN` (`punto_acopio`, `albergue`, detalles de origen) | **Módulo del Auditor:** Libro mayor inmutable de entradas (`+1`) y salidas (`-1`) con documento de respaldo y responsable. |
| `vw_alertas_vencimiento_fefo` | `INNER JOIN` de lotes en acopio (`detalle_donacion`) `UNION ALL` `INNER JOIN` de lotes en albergue (`detalle_asignacion`) | **Bandeja del Almacenero:** Alertas tempranas de lotes con saldo `> 0` próximos a vencer (`<= 15` días) o vencidos. |
| `vw_padron_reunificacion_familiar` | `INNER JOIN` (`fusion_familia`, `familia` origen/destino, `usuario`) + `LEFT OUTER JOIN` (`integrante_familia_hist`, `integrante`) | **Módulo Social:** Auditoría de familias provisionales absorbidas en familias consolidadas y traslado de integrantes. |

---

### Fase 2: Motor de Cálculo y Reglas de Negocio (`03_functions.sql`)
**Componentes cubiertos:** **Funciones PL/SQL**, **Estructuras de Control** (`IF/ELSIF/ELSE`, `CASE`, bucles `FOR`) y manejo de **Excepciones** de consulta.

1. **`fn_calcular_puntaje_vulnerabilidad(p_id_familia IN NUMBER) RETURN NUMBER`**
   - Evalúa integrantes con `estado = 'ACTIVO'` (menores de 5 años, mayores de 65 años, `es_gestante = 1`, `tiene_discapacidad = 1`, `enfermedad_cronica = 1`) y la `condicion_vivienda` (`COLAPSADA`, `INHABITABLE`) retornando un puntaje normalizado entre `0` y `100`.
2. **`fn_calcular_umbral_albergue(p_id_albergue IN NUMBER, p_id_insumo IN NUMBER, p_tipo_umbral IN VARCHAR2) RETURN NUMBER`**
   - Escala dinámicamente el `stock_critico` o `stock_minimo` del insumo en función del `aforo_actual` del albergue ($\lceil \text{aforo\_actual} / 100 \rceil \times \text{umbral\_100p}$).
3. **`fn_evaluar_nivel_semaforo(p_stock_actual IN NUMBER, p_stock_critico IN NUMBER, p_stock_minimo IN NUMBER) RETURN VARCHAR2 DETERMINISTIC`**
   - Retorna `'ROJO'` (`<= stock_critico`), `'NARANJA'` (`<= stock_minimo`) o `'VERDE'` (`> stock_minimo`).
4. **`fn_verificar_elegibilidad_ciclo(p_id_familia IN NUMBER, p_id_ciclo IN NUMBER) RETURN NUMBER`**
   - Retorna `1` si ningún integrante activo de la familia posee un beneficio `'VIGENTE'` en `beneficio_persona` para ese `id_ciclo`, o `0` si ya fue atendido.
5. **`fn_disponibilidad_fisica_almacen(p_tipo_ubicacion IN VARCHAR2, p_id_ubicacion IN NUMBER, p_peso_kg IN NUMBER, p_vol_m3 IN NUMBER) RETURN NUMBER`**
   - Verifica si el `punto_acopio` o `albergue` cuenta con capacidad ponderal (`kg`) y volumétrica (`m³`) disponible antes de aceptar un ingreso.

---

### Fase 3: Automatización Reactiva y Blindaje Forense (`04_triggers.sql`)
**Componentes cubiertos:** **Triggers** (`BEFORE/AFTER EACH ROW`, `BEFORE STATEMENT`) y **Compound Triggers** con **Colecciones** en memoria.

1. **`trg_biu_trazabilidad_*` (Control de Trazabilidad y Concurrencia Optimista)**:
   - Actualiza `updated_at := SYSTIMESTAMP`, `fecha_actualiza := SYSTIMESTAMP` e incrementa `:NEW.version := :OLD.version + 1` en `albergue`, `punto_acopio`, `stock_acopio`, `stock_albergue`, `detalle_donacion` y `detalle_asignacion`.
2. **`trg_comp_stock_semaforo` (`COMPOUND TRIGGER` sobre `stock_albergue`)**:
   - Evita el error `ORA-04091` (tabla mutante) acumulando en una colección indexada (`INDEX BY PLS_INTEGER`) los pares `(id_albergue, id_insumo)` modificados en `AFTER EACH ROW` y actualizando `semaforo_insumo` en `AFTER STATEMENT` mediante `fn_evaluar_nivel_semaforo` (respetando overrides con `origen = 'MANUAL'`).
3. **`trg_au_albergue_aforo_umbrales` (`AFTER UPDATE OF aforo_actual ON albergue`)**:
   - Cuando varía el número de personas albergadas, recalcula `stock_critico` y `stock_minimo` en `stock_albergue`, disparando en cascada la actualización del semáforo.
4. **`trg_bud_kardex_inmutable` (`BEFORE UPDATE OR DELETE ON movimiento_inventario`)**:
   - Impide con `RAISE_APPLICATION_ERROR(-20010, ...)` cualquier alteración o borrado de filas en el Kardex.
5. **`trg_aiud_auditoria_*` (Auditoría Forense JSON)**:
   - Registra automáticamente en `auditoria_cambio` los estados `valor_antes` y `valor_despues` construidos con `JSON_OBJECT(...)` para `entrega`, `stock_albergue`, `semaforo_insumo`, `familia` y `donacion`.

---

### Fase 4: Paquetes Transaccionales, Cursores FEFO y Colecciones (`05_packages_core.sql`)
**Componentes cubiertos:** **Procedimientos Almacenados**, **Excepciones Personalizadas**, **Cursores Explícitos (`FOR UPDATE`)**, **Records**, **Colecciones (`BULK COLLECT` / `FORALL`)**, **Estructuras de Control** y **Transacciones**.

#### 4.1. `pkg_auditoria_soporte`
- **Catálogo de Excepciones de Dominio**:
  - `e_stock_fefo_insuficiente` (`-20001`)
  - `e_capacidad_fisica_excedida` (`-20002`)
  - `e_doble_beneficio_detectado` (`-20003`)
  - `e_conflicto_concurrencia_opt` (`-20004`)
  - `e_operacion_duplicada_idempot` (`-20005`)
  - `e_lote_bloqueado_o_vencido` (`-20006`)
- **`sp_registrar_log_error`**: Emplea `PRAGMA AUTONOMOUS_TRANSACTION` para persistir cualquier excepción y su traza (`DBMS_UTILITY.FORMAT_ERROR_BACKTRACE`) en `log_error` de forma independiente al `ROLLBACK` principal.
- **`sp_iniciar_idempotencia` / `sp_finalizar_idempotencia`**: Gestiona `solicitud_operacion` mediante transacción autónoma para evitar duplicidad por reintentos HTTP.

#### 4.2. `pkg_logistica_macro`
- **`sp_registrar_donacion_acta`**: Inserta cabecera en `donacion`, procesa una colección de lotes hacia `detalle_donacion`, valida capacidad física del `punto_acopio`, actualiza `stock_acopio` y asienta `'INGRESO_ACOPIO'` (`+1`) en `movimiento_inventario`.
- **`sp_despachar_guia_albergue`**: Abre el **Cursor Explícito FEFO** sobre `detalle_donacion` (`FOR UPDATE OF cantidad_disponible WAIT 3`, apoyado en `ix_ddon_fefo`), consume lotes en orden de vencimiento usando un `WHILE v_pendiente > 0 LOOP`, popula una colección de **Records** de tramos asignados, inserta con `FORALL` en `detalle_asignacion` y registra `'SALIDA_ACOPIO'` (`-1`) en el Kardex.
- **`sp_confirmar_recepcion_albergue`**: Registra la recepción física en el albergue, contabiliza mermas de transporte si `cantidad_recibida < cantidad_enviada`, incrementa `stock_albergue` y asienta `'ENTRADA_ALBERGUE'` (`+1`).

#### 4.3. `pkg_distribucion_humanitaria`
- **`sp_registrar_entrega_familiar`**:
  1. Valida idempotencia y elegibilidad del ciclo (`fn_verificar_elegibilidad_ciclo`).
  2. Inserta `entrega` y `detalle_entrega`.
  3. Ejecuta el **Cursor FEFO en albergue** (`ix_dasig_fefo`) guardando los lotes consumidos en `distribucion_lote`.
  4. Obtiene con `BULK COLLECT` a los integrantes activos de la familia e inserta en bloque con **`FORALL`** sus candados en `beneficio_persona`.
  5. Descuenta `stock_albergue`, actualiza `empadronamiento.estado_ayuda` y escribe `'SALIDA_ENTREGA'` (`-1`) en el Kardex.
- **`sp_registrar_consumo_olla_comun`**: Verifica que los insumos tengan `apto_olla_comun = 1`, consume lotes por FEFO para el turno (`DESAYUNO`, `ALMUERZO`, `CENA`), registra a los beneficiarios en `beneficio_persona` y asienta `'SALIDA_OLLA'` (`-1`).
- **`sp_anular_entrega`**: Establece `SAVEPOINT`, marca la entrega como `'ANULADA'`, anula los registros de `beneficio_persona` (liberando el índice funcional `uq_ben_int_ciclo`), restituye el saldo a los lotes de `detalle_asignacion` y genera el contra-asiento `'AJUSTE'` (`+1`) en el Kardex.

#### 4.4. `pkg_damnificados_reunificacion`
- **`sp_empadronar_familia`**: Registra a la familia y su colección de integrantes (incluyendo `INDOCUMENTADO_TEMP`), calcula su puntaje con `fn_calcular_puntaje_vulnerabilidad`, actualiza el `aforo_actual` del albergue y crea el registro en `empadronamiento`.
- **`sp_fusionar_familias`**: Ejecuta **`SET CONSTRAINTS ALL DEFERRED`** para resolver la relación circular diferible entre `familia` (`fk_fam_fus_par`) y `fusion_familia`, traslada a los integrantes dejando constancia en `integrante_familia_hist` y recalcula la vulnerabilidad del núcleo consolidado.

---

### Fase 5: Datos Semilla y Pruebas de Verificación (`06_seed_and_tests.sql`)
**Propósito:** Validar de extremo a extremo que todos los objetos compilen con estado `VALID` en `FREEPDB1` y superen las pruebas de estrés:
1. **Prueba FEFO Multicapa:** Donación con 3 lotes de distintas fechas de vencimiento y verificación de que el cursor consume primero el más próximo a vencer.
2. **Prueba Reactiva de Semáforo:** Verificación de transición automática `VERDE` → `NARANJA` → `ROJO` tras entregas sucesivas.
3. **Prueba Antifraude y Transacción Autónoma:** Intento de doble entrega en el mismo ciclo verificando el disparo de `-20003`, el `ROLLBACK` de la entrega y la persistencia del intento en `log_error`.
4. **Prueba de Reunificación Diferible:** Fusión de una familia `'PROVISIONAL'` en una `'CONSOLIDADA'` verificando la integridad diferida al hacer `COMMIT`.

---

## 4. Matriz Resumen de Cobertura Curricular y Funcional

| Elemento SQL / PL/SQL | Script Asignado | Rol Específico en `Ayni-web` |
| :--- | :--- | :--- |
| **1. Joins** | `02_views_joins.sql` | Cruce relacional de los 8 dominios (Ubigeo, Albergues, Stock, FEFO, Familias y Kardex). |
| **2. Vistas** | `02_views_joins.sql` | 6 contratos de lectura directa para dashboards, colas de prioridad y transparencia. |
| **3. Funciones** | `03_functions.sql` | Puntaje de vulnerabilidad (`0..100`), umbrales dinámicos por 100p, semáforo y elegibilidad. |
| **4. Excepciones** | `05_packages_core.sql` | Códigos `-20001` a `-20010` con persistencia forense en `log_error`. |
| **5. Cursores** | `05_packages_core.sql` | Cursores explícitos parametrizados con `FOR UPDATE` para consumo de lotes FEFO. |
| **6. Estructuras de control** | `03_functions.sql`, `05_packages_core.sql` | Bucles `WHILE` de partición de lotes, `FOR` de colecciones, `IF/ELSIF` y `CASE`. |
| **7. Records** | `05_packages_core.sql` | Tipos `RECORD` para tramos de lote FEFO, ítems de despacho y fichas de integrantes. |
| **8. Colecciones** | `04_triggers.sql`, `05_packages_core.sql` | Tablas indexadas en `COMPOUND TRIGGER` y `BULK COLLECT` / `FORALL` en entregas y beneficios. |
| **9. Transacciones** | `05_packages_core.sql` | `PRAGMA AUTONOMOUS_TRANSACTION`, `SET CONSTRAINTS ALL DEFERRED` y `SAVEPOINT`. |
| **10. Triggers** | `04_triggers.sql` | `COMPOUND TRIGGER` del semáforo, recálculo por aforo, Kardex inmutable y auditoría JSON. |
| **11. Procedimientos almacenados** | `05_packages_core.sql` | 4 paquetes PL/SQL que exponen todas las operaciones transaccionales al backend web. |
