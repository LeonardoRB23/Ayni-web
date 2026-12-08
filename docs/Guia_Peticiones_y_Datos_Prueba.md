# Guía de Peticiones y Datos de Prueba Reales (`AYNI_WEB`)

Esta guía complementa el script [`database/02_seed_data.sql`](file:///d:/UNMSM/6to%20CICLO/BD2/Ayni-web/database/02_seed_data.sql) y el generador [`database/generate_seed_data.py`](file:///d:/UNMSM/6to%20CICLO/BD2/Ayni-web/database/generate_seed_data.py). Proporciona las credenciales de acceso, la descripción de los casos borde pre-cargados y una colección de peticiones HTTP (JSON / cURL) para interactuar y realizar pruebas con los endpoints de la API web.

---

## 1. Resumen de la Semilla de Datos Cargada

- **Escenario Operativo**: Cuenca Media y Alta del Río Rímac (Lurigancho-Chosica, Chaclacayo, Huarochirí, SJL y Huachipa) ante temporada de huaicos y desbordes.
- **Volumen Total**:
  - **36 tablas pobladas** con integridad referencial 100% satisfecha (1,477 sentencias `INSERT`).
  - **5 Emergencias oficiales SINPAD**: 3 Activas (Chosica, Chaclacayo), 1 Controlada (Campoy) y 1 Cerrada (Santa Eulalia).
  - **15 Albergues humanitarios**: 12 Abiertos con aforo y control de almacén volumétrico/ponderal, 3 Cerrados.
  - **4 Puntos de acopio**: 1 Macrorregional Central (Huachipa), 2 Locales (Chosica, Matucana) y 1 Hub Parroquial (Chaclacayo).
  - **160 Familias damnificadas**: 155 Consolidadas/Provisionales y 5 FUSIONADAS formalmente.
  - **562 Integrantes individuales**: 160 Jefes de hogar autorizados, gestantes, lactantes, adultos mayores y 15 indocumentados temporales.
  - **18 Usuarios del sistema** con roles operativos y contraseña unificada.
  - **11 Donantes**: Empresas líderes (Alicorp, Gloria, San Fernando, Backus), ONGs (Cáritas), Cooperación Internacional (JICA) y personas naturales.
  - **25 Insumos maestros** clasificados en 5 categorías (Alimentos, Agua, Abrigo, Higiene, Salud).
  - **20 Donaciones oficiales** con actas legales, incluyendo 4 donaciones directas a albergue.
  - **27 Lotes físicos** con caducidades escalonadas para probar el cursor FEFO.
  - **16 Lotes locales** asignados a albergues mediante guías de remisión.
  - **16 Semáforos de stock**: Incluye estados críticos `ROJO` y `NARANJA` para verificar alertas en el frontend.
  - **12 Ciclos de ayuda**: Raciones diarias, desayuno, almuerzo, abrigo e higiene.
  - **40 Entregas familiares** (80 detalles) con verificación de receptores autorizados.
  - **5 Consumos internos**: Preparación de almuerzos comunitarios en ollas comunes y registro de mermas justificadas por caídas/humedad.
  - **Kardex inmutable** (`movimiento_inventario`) con trazabilidad estricta de entradas y salidas (+1 / -1).

---

## 2. Cuentas de Acceso y Credenciales de Prueba

Todos los usuarios tienen la **contraseña unificada**:  
🔑 **`Ayni2026!`** *(Hash Bcrypt: `$2b$10$NAHW1SCon0cUIURoabf3fe/y.lJoVDSnOOtwOrpxUwxrjE4Ixt546`)*.

| ID | Rol | Nombres y Apellidos | Correo Electrónico (Login) | Entidad / Organización | Ubicación Asignada |
| :---: | :--- | :--- | :--- | :--- | :--- |
| **1** | `ADMIN` | Carlos Alberto Mendoza | `admin.general@ayni.pe` | INDECI Central | Plataforma Global |
| **2** | `COORDINADOR` | Patricia Elena Rojas | `coord.chosica@ayni.pe` | Mun. Lurigancho-Chosica | Zona Chosica / Rímac |
| **3** | `COORDINADOR` | Jorge Luis Paredes | `coord.chaclacayo@ayni.pe` | Mun. Chaclacayo | Zona Chaclacayo |
| **4** | `COORDINADOR` | Lucía María Castro | `coord.indeci@ayni.pe` | INDECI Operaciones | Supervisión COE |
| **5** | `ENCARGADO` | Manuel Antonio Chávez | `encargado.sanpedro@ayni.pe` | Mun. Chosica | Albergue Estadio Solís García |
| **6** | `ENCARGADO` | Rosa Herminia Vílchez | `encargado.carossio@ayni.pe` | Mun. Chosica | Albergue Quirio / Carossio |
| **7** | `ENCARGADO` | Fernando José Tello | `encargado.huachipa@ayni.pe` | INDECI | Albergue Campoy SJL |
| **8** | `ENCARGADO` | Carmen Beatriz Navarro | `encargado.chaclacayo@ayni.pe` | Mun. Chaclacayo | Albergue Paco Yunque |
| **9** | `ALMACENERO` | Roberto Daniel Morales | `almacen.central@ayni.pe` | INDECI | Acopio Huachipa (Central) |
| **10** | `ALMACENERO` | Walter David Guillén | `almacen.chosica@ayni.pe` | Mun. Chosica | Acopio Chosica (Local) |
| **11** | `PROMOTOR` | Ana Sofía Gutiérrez | `promotor.campo1@ayni.pe` | Mun. Chosica | Albergues Chosica |
| **12** | `PROMOTOR` | Diego Alonso Vargas | `promotor.campo2@ayni.pe` | Mun. Chaclacayo | Albergues Chaclacayo |
| **13** | `PROMOTOR` | Valeria Nicole Peña | `promotor.campo3@ayni.pe` | Cáritas Lima Este | Albergues SJL |
| **14** | `AUDITOR` | Gustavo Adolfo Silva | `auditor.contraloria@ayni.pe` | Contraloría / INDECI | Fiscalización Externa |
| **15** | `AUDITOR` | Milagros Esther Córdova | `auditor.general@ayni.pe` | Cáritas del Perú | Control Interno |
| **17** | `ALMACENERO` | Elena María Sarmiento | `almacen.chaclacayo@ayni.pe` | Mun. Chaclacayo | Hub Chaclacayo |
| **18** | `ENCARGADO` | Gabriel Andrés Bustamante | `encargado.cruzroja@ayni.pe` | Cruz Roja Peruana | Albergue Morón |

---

## 3. Catálogo de Casos Borde Pre-cargados para Pruebas

Para validar que la aplicación maneja situaciones complejas de emergencia sin caerse, se precargaron los siguientes casos específicos:

### Caso Borde 1: Damnificados Indocumentados Temporales
- **En la base de datos**: Tabla `integrante` con `tipo_documento = 'INDOCUMENTADO_TEMP'` y `num_documento IS NULL`.
- **Registros clave**:
  - `id_integrante = 3`: Thiago Gabriel Quispe (9 años), hijo de María Quispe (`id_familia = 1`), perdió su documento durante la evacuación en la Quebrada Quirio.
  - Además, existen 12 integrantes adicionales con esta condición en las familias `7, 12, 18, 25, 33, 41, 55, 68, 82, 99, 115 y 130`.
- **Objetivo de prueba**: Verificar que el frontend permite empadronar a estas personas sin exigir DNI obligatorio ni provocar choques de unicidad.

### Caso Borde 2: Reunificación de Familias (`fusion_familia`)
- **En la base de datos**: Tabla `fusion_familia` y `familia.estado_familia = 'FUSIONADA'`.
- **Registros clave**:
  - Familias `156, 157, 158, 159 y 160` fueron fusionadas formalmente hacia las familias `1, 2, 3, 4 y 5`.
  - La tabla `integrante_familia_hist` contiene 5 registros de traslado auditables (`id_hist = 1..5`) que explican el motivo del reencuentro.
- **Objetivo de prueba**: Verificar que en la interfaz, la familia absorbida aparece como inactiva/fusionada y que las actas históricas conservan la trazabilidad original.

### Caso Borde 3: Donaciones Directas a Albergue (`DIRECTA_ALBERGUE`)
- **En la base de datos**: Tabla `donacion` con `modalidad_entrega = 'DIRECTA_ALBERGUE'`, `id_albergue_destino NOT NULL` e `id_emergencia_destino NOT NULL`.
- **Registros clave**:
  - Donación `13` (`ACT-2026-0013`): 200 frazadas llevadas directamente al Albergue Estadio Solís García por el donante Alfonso Benavides.
  - Donación `14` (`ACT-2026-0014`): Agua mineral llevada directamente a I.E. Pablo Patrón.
  - Donación `15` (`ACT-2026-0015`): Conservas entregadas directamente en Complejo Quirio.
- **Objetivo de prueba**: Probar que la app permite registrar donaciones que no pasaron por un centro de acopio físico intermediario.

### Caso Borde 4: Alertas de Semáforo Crítico (`ROJO` y `NARANJA`)
- **En la base de datos**: Tabla `semaforo_insumo` con niveles `ROJO` y `NARANJA`.
- **Registros clave**:
  - Albergue 1 (`id_albergue = 1`): Atún en `NARANJA` (lote próximo a expirar) y Frazadas en `ROJO` (manual fijado por el encargado `id_usuario = 5`).
  - Albergue 4 (`id_albergue = 4`): Atún en `ROJO` (demanda supera el stock disponible).
  - Albergue 10 (`id_albergue = 10`): Leche evaporada en `ROJO`.
- **Objetivo de prueba**: Validar que el dashboard del coordinador y el encargado encienden alarmas visuales y disparan sugerencias de despacho desde los acopios.

### Caso Borde 5: Mermas Accidentales Justificadas
- **En la base de datos**: Tabla `consumo_interno` con `tipo_consumo = 'MERMA'` e `id_ciclo IS NULL`.
- **Registros clave**:
  - `id_consumo = 5`: 10 latas de atún del lote `L-ATU-2026-URG` dañadas por caída accidental de tarima.
  - `id_consumo = 6`: 10 kg de arroz humedecido por lluvia en el Albergue 1.
  - Ambos movimientos están asentados en el Kardex (`movimiento_inventario`) con `signo = -1`.
- **Objetivo de prueba**: Verificar que el módulo de almacén cuadra el saldo físico restando las mermas sin alterar las entregas familiares.

---

## 4. Colección de Peticiones HTTP para Pruebas (cURL y JSON)

A continuación se presentan ejemplos de peticiones listas para ser utilizadas contra los endpoints de la API de Ayni-web:

### 4.1. Autenticación de Operador (Login)
```bash
curl -X POST http://localhost:8000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "encargado.sanpedro@ayni.pe",
    "password": "Ayni2026!"
  }'
```
*Respuesta esperada*: `200 OK` con Token JWT y objeto usuario (`id_usuario: 5`, `rol: "ENCARGADO"`).

---

### 4.2. Registro de Nueva Familia con Damnificado Indocumentado
```bash
curl -X POST http://localhost:8000/api/familias \
  -H "Authorization: Bearer <TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "id_distrito_origen": "150118",
    "direccion_origen": "Quebrada Santo Domingo Mz. F Lote 8, Chosica",
    "condicion_vivienda": "DESTRUIDA",
    "telefono": "987112233",
    "id_albergue": 1,
    "id_emergencia": 1,
    "integrantes": [
      {
        "tipo_documento": "DNI",
        "num_documento": "45891234",
        "nombres": "Juana Rosa",
        "apellidos": "Mamani Condori",
        "fecha_nacimiento": "1990-08-15",
        "sexo": "F",
        "parentesco": "JEFE",
        "es_jefe": 1,
        "es_receptor_autorizado": 1,
        "es_gestante": 0
      },
      {
        "tipo_documento": "INDOCUMENTADO_TEMP",
        "num_documento": null,
        "nombres": "Kevin Jampier",
        "apellidos": "Mamani Mamani",
        "fecha_nacimiento": "2019-11-20",
        "sexo": "M",
        "parentesco": "HIJO",
        "es_jefe": 0,
        "es_receptor_autorizado": 0,
        "necesidades_especiales": "Perdio documento de identidad en huaico"
      }
    ]
  }'
```

---

### 4.3. Reunificación Formal de Familias (`fusion_familia`)
```bash
curl -X POST http://localhost:8000/api/familias/fusion \
  -H "Authorization: Bearer <TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "id_familia_origen": 156,
    "id_familia_destino": 1,
    "motivo": "Reencuentro de abuelos rescatados con familia Quispe en carpa compartida"
  }'
```

---

### 4.4. Ingreso de Donación Directa a Albergue (`DIRECTA_ALBERGUE`)
```bash
curl -X POST http://localhost:8000/api/donaciones \
  -H "Authorization: Bearer <TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "codigo_acta": "ACT-2026-0099",
    "id_donante": 9,
    "id_acopio": 2,
    "modalidad_entrega": "DIRECTA_ALBERGUE",
    "id_albergue_destino": 1,
    "id_emergencia_destino": 1,
    "observaciones": "Entrega directa de 100 frazadas al pie del albergue Solis Garcia",
    "detalles": [
      {
        "id_insumo": 14,
        "nro_lote": "L-FRA-DON-99",
        "fecha_vencimiento": "2030-12-31",
        "cantidad": 100
      }
    ]
  }'
```

---

### 4.5. Entrega Familiar con Algoritmo FEFO
```bash
curl -X POST http://localhost:8000/api/entregas \
  -H "Authorization: Bearer <TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "id_empadronamiento": 1,
    "id_familia": 1,
    "id_albergue": 1,
    "id_emergencia": 1,
    "id_ciclo": 3,
    "id_integrante_receptor": 1,
    "tipo_entrega": "RACION_DIARIA",
    "observacion": "Canasta familiar entregada a Maria Quispe",
    "items": [
      { "id_insumo": 1, "cantidad": 3.0 },
      { "id_insumo": 2, "cantidad": 3.0 }
    ]
  }'
```

---

### 4.6. Salida de Cocina para Olla Común
```bash
curl -X POST http://localhost:8000/api/consumos-internos \
  -H "Authorization: Bearer <TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "id_albergue": 1,
    "id_emergencia": 1,
    "id_ciclo": 4,
    "tipo_consumo": "OLLA_COMUN",
    "turno_olla": "ALMUERZO",
    "raciones_preparadas": 165,
    "observacion": "Almuerzo comunitario arroz con atun para albergados",
    "items": [
      { "id_insumo": 1, "cantidad": 25.0 },
      { "id_insumo": 2, "cantidad": 40.0 }
    ]
  }'
```

---

### 4.7. Registro de Merma Accidental con Lote Específico
```bash
curl -X POST http://localhost:8000/api/consumos-internos/merma \
  -H "Authorization: Bearer <TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "id_albergue": 1,
    "id_emergencia": 1,
    "id_det_asignacion": 2,
    "id_insumo": 2,
    "cantidad": 5.0,
    "motivo": "Latas con deformacion severa por caida de estiba",
    "foto_url": "https://storage.ayni.pe/mermas/2026/latas_caidas_01.jpg"
  }'
```

---

### 4.8. Consulta del Semáforo de Abastecimiento de un Albergue
```bash
curl -X GET http://localhost:8000/api/albergues/1/semaforo \
  -H "Authorization: Bearer <TOKEN>"
```

---

## 5. Instrucciones para Ejecutar el Script en Oracle 26ai

Para aprovisionar la base de datos `FREEPDB1` con esta semilla:

### Opción A: Desde Terminal mediante SQL*Plus
```bash
sqlplus AYNI_WEB/AyniWeb2026@localhost:1521/FREEPDB1 @database/02_seed_data.sql
```

### Opción B: Desde DBeaver / Oracle SQL Developer / VS Code
1. Abre una conexión hacia `localhost:1521/FREEPDB1` con el usuario `AYNI_WEB`.
2. Abre el archivo [`database/02_seed_data.sql`](file:///d:/UNMSM/6to%20CICLO/BD2/Ayni-web/database/02_seed_data.sql).
3. Ejecuta el script completo (tecla `F5` en SQL Developer o *Execute as Script* en DBeaver).
4. El script termina con `COMMIT` y emitirá el mensaje de confirmación en la consola.
