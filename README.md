<p align="center">
  <img src="frontend/public/assets/ayni-logo.jpg" alt="Logo Ayni-web" width="110" style="border-radius: 50%;" />
</p>

<h1 align="center">Ayni-web</h1>

<p align="center">
  <strong>Plataforma de Gestión Humanitaria, Logística FEFO y Trazabilidad de Emergencias</strong><br />
  Universidad Nacional Mayor de San Marcos (UNMSM) · Base de Datos II
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Oracle_Database-26ai_Free-F80000?logo=oracle&logoColor=white" alt="Oracle 26ai" />
  <img src="https://img.shields.io/badge/Node.js-Express-339933?logo=nodedotjs&logoColor=white" alt="Node.js Express" />
  <img src="https://img.shields.io/badge/React-Vite-61DAFB?logo=react&logoColor=111" alt="React Vite" />
  <img src="https://img.shields.io/badge/Modelo_F%C3%ADsico-37_Tablas_%C2%B7_82_FKs-2E5A36" alt="37 Tablas" />
</p>

---

## Descripción del Proyecto

**Ayni-web** es una aplicación web full-stack diseñada para coordinar la respuesta humanitaria ante emergencias y desastres (huaycos, inundaciones, sismos y deslizamientos). Centraliza en **Oracle Database 26ai Free** el flujo completo desde que un ciudadano o institución ofrece una donación hasta que cada kilo o unidad llega a una familia damnificada o a una olla común.

El proyecto traslada las reglas críticas de integridad, concurrencia y auditoría directamente al motor de base de datos (PL/SQL, triggers, restricciones declarativas e índices funcionales), evitando inconsistencias de inventario, vencimiento de víveres y duplicidad de entregas.

### Capacidades principales
- **Control de vencimientos FEFO (*First Expired, First Out*):** al despachar desde centros de acopio o repartir en albergues, el motor prioriza automáticamente los lotes más próximos a vencer mediante cursores con bloqueo (`FOR UPDATE WAIT 3`) y parte lotes si la cantidad solicitada supera el saldo de uno solo.
- **Solicitudes de donación con validación física:** el portal público registra solicitudes en espera hasta que el gestor del centro de acopio recibe y verifica físicamente los bienes; recién al confirmar ingresan al inventario y al Kardex.
- **Semáforo reactivo de abastecimiento:** recalcula automáticamente los niveles `VERDE`, `NARANJA` y `ROJO` por albergue e insumo según el aforo actualizado, utilizando un *Compound Trigger* que evita el error de tabla mutante (`ORA-04091`).
- **Prevención antifraude y reunificación familiar:** bloquea entregas duplicadas por persona dentro de una misma campaña (`beneficio_persona`) y permite fusionar fichas familiares provisionales separadas durante la evacuación conservando el historial.
- **Kardex inmutable y auditoría forense en JSON:** `movimiento_inventario` prohíbe `UPDATE` y `DELETE` (toda corrección exige un contra-asiento `AJUSTE`), los cambios críticos se registran con antes/después en JSON (`auditoria_cambio`) y los errores se persisten con transacción autónoma (`log_error`).
- **Transparencia ciudadana sin inicio de sesión:** cualquier donante puede consultar con su código de acta o documento el recorrido exacto de su aporte (acopio → guía → albergue → familias / olla común).

---

## Modelo Físico de la Base de Datos

> **Ver diagrama físico interactivo (zoom, paneo, búsqueda de tablas e inspector de FKs):**  
> **[Abrir Visor Interactivo — Ayni-web (GitHub Pages)](https://leonardorb23.github.io/Ayni-web/)**  
> *(También disponible en formato vectorial sin pérdida: [`database/diagrama_fisico_ayni_web.svg`](database/diagrama_fisico_ayni_web.svg) y editable en Draw.io: [`database/ayni_web_er_diagram.drawio`](database/ayni_web_er_diagram.drawio))*

<p align="center">
  <a href="https://leonardorb23.github.io/Ayni-web/">
    <img src="docs/diagrama_fisico_ayni_web.png" alt="Diagrama Físico de la Base de Datos Ayni-web (37 tablas y 82 llaves foráneas)" width="100%" />
  </a>
</p>

### Resumen del esquema en Oracle (`AYNI_WEB@FREEPDB1`)

| Componente | Cantidad | Detalle |
| :--- | :---: | :--- |
| **Tablas físicas (3FN)** | **37** | Organizadas en 8 dominios operativos (4 núcleos funcionales) |
| **Llaves foráneas (`FK`)** | **82** | Incluye claves compuestas de contexto y soporte `DEFERRABLE` |
| **Vistas operativas** | **6** | Semáforo, cola de prioridad, trazabilidad FEFO, Kardex, alertas y reunificación |
| **Paquetes PL/SQL** | **4** | `pkg_logistica_macro`, `pkg_distribucion_humanitaria`, `pkg_damnificados_reunificacion`, `pkg_auditoria_soporte` |
| **Funciones PL/SQL** | **5** | Vulnerabilidad, umbrales por aforo, semáforo, elegibilidad y capacidad física |
| **Triggers activos** | **15** | 2 de automatización (1 *Compound*), 11 de auditoría/trazabilidad, 2 de validación e inmutabilidad |

### Organización de las 37 tablas

| Núcleo funcional | Tablas | Tablas principales |
| :--- | :---: | :--- |
| **1. Territorio, instituciones y sedes** | 9 | `departamento`, `provincia`, `distrito`, `organizacion`, `usuario`, `emergencia`, `albergue`, `punto_acopio`, `asignacion_operador` |
| **2. Personas, familias y reunificación** | 6 | `familia`, `nacionalidad`, `integrante`, `empadronamiento`, `integrante_familia_hist`, `fusion_familia` |
| **3. Productos, donaciones y almacenes** | 10 | `donante`, `unidad_medida`, `categoria_insumo`, `insumo`, `donacion`, `detalle_donacion`, `stock_acopio`, `asignacion_albergue`, `detalle_asignacion`, `stock_albergue` |
| **4. Ayuda diaria, control e historial** | 12 | `semaforo_insumo`, `ciclo_ayuda`, `entrega`, `detalle_entrega`, `consumo_interno`, `detalle_consumo`, `distribucion_lote`, `beneficio_persona`, `movimiento_inventario`, `solicitud_operacion`, `auditoria_cambio`, `log_error` |

---

## Roles y Módulos de la Aplicación

- **Portal público (sin login):** mapa de puntos de acopio y necesidades reales de albergues, registro de solicitud de donación, seguimiento por código de acta/documento y solicitud de registro para nuevas organizaciones.
- **Superadministrador (`SUPER_ADMIN`):** gobernanza multi-organización, aprobación de instituciones, apertura de emergencias, tablero global y auditoría completa.
- **Administrador de organización (`ADMIN_ORG`):** gestión de sedes (albergues y centros de acopio), personal, campañas de ayuda, reunificación familiar y auditoría de su organización.
- **Gestor de acopio (`GESTOR_ACOPIO`):** bandeja de solicitudes web de donación, validación física de actas, control de alertas FEFO y despacho de guías a albergues.
- **Jefe de albergue (`JEFE_ALBERGUE`):** recepción de envíos (con registro de mermas), entrega de canastas priorizadas por vulnerabilidad, olla común, control de stock y gestión de empadronadores de su sede.
- **Empadronador (`EMPADRONADOR`):** registro de familias damnificadas, integrantes (incluidos indocumentados temporales y factores de vulnerabilidad) y consulta de padrón.

---

## Estructura del Repositorio

```text
Ayni-web/
├── database/
│   ├── ayni_web_completo.sql          # Script consolidado: esquema + PL/SQL + catálogos INEI y logístico
│   ├── ayni_web_esquema.sql           # Solo DDL, vistas, funciones, triggers y paquetes
│   ├── 00_create_user.sql             # Creación de usuario AYNI_WEB en FREEPDB1
│   ├── 01_schema_ddl.sql              # DDL modular de tablas, restricciones e índices
│   ├── 02_views_joins.sql             # 6 vistas operativas
│   ├── 03_functions.sql               # 5 funciones de negocio
│   ├── 04_triggers.sql                # 15 triggers (incluye Compound Trigger e inmutabilidad Kardex)
│   ├── 05_packages_core.sql           # 4 paquetes PL/SQL transaccionales
│   ├── 06_seed_and_tests.sql          # Pruebas integrales (FEFO, semáforo, antifraude y fusión)
│   ├── seeds/                         # Precarga oficial INEI (1,891 distritos) y catálogo humanitario
│   ├── diagrama_fisico_ayni_web.html  # Visor interactivo del modelo físico
│   ├── diagrama_fisico_ayni_web.svg   # Diagrama físico vectorial
│   ├── ayni_web_er_diagram.drawio     # Fuente editable en Draw.io
│   ├── README.md                      # Documentación detallada del esquema
│   └── PLAN_IMPLEMENTACION.md         # Arquitectura SQL y PL/SQL por fases
├── backend/                           # API REST en Node.js + Express + node-oracledb
│   ├── src/routes/                    # auth, admin, catalogs, public, transactions, views, field
│   ├── src/middleware/                # JWT, RBAC multi-tenant, manejo de errores ORA
│   └── .env.example                   # Plantilla de variables de entorno
├── frontend/                          # SPA en React + Vite + Leaflet
│   ├── src/components/                # Módulos por rol, mapa interactivo y portal público
│   └── public/diagrama-fisico.html    # Copia local servida en /diagrama-fisico.html
└── docs/
    ├── index.html                     # Publicación del diagrama físico para GitHub Pages
    ├── diagrama_fisico_ayni_web.png   # Vista en alta resolución del modelo físico
    ├── Flujos_Operativos_Ayni_5_Casos.pdf
    ├── Guia_Base_Datos_Ayni.docx
    └── Guia_Peticiones_y_Datos_Prueba.md
```

---

## Instalación y Ejecución Local

### 1. Requisitos previos
- **Oracle Database 26ai Free** (servicio `FREEPDB1` activo en `localhost:1521`)
- **Node.js 18+** y **npm**

### 2. Base de datos (Oracle 26ai)
1. Crear el usuario `AYNI_WEB` ejecutando `database/00_create_user.sql` como `SYS` / `SYSTEM` en `FREEPDB1`.
2. Conectado como `AYNI_WEB`, ejecutar el script consolidado:
   ```sql
   @database/ayni_web_completo.sql
   ```
3. Verificar que todos los objetos estén válidos (`0` inválidos):
   ```sql
   SELECT object_type, status, COUNT(*)
   FROM user_objects
   GROUP BY object_type, status
   ORDER BY object_type;
   ```

### 3. Backend (API Express)
```bash
cd backend
cp .env.example .env
# Configurar DB_USER, DB_PASSWORD, DB_CONNECT_STRING y JWT_SECRET en .env
npm install
npm start
```
El servidor queda disponible en `http://localhost:4000`.

### 4. Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```
La aplicación web queda disponible en `http://localhost:5173` (y el visor del diagrama físico en `http://localhost:5173/diagrama-fisico.html`).

---

## Documentación Adicional

- [Especificación técnica de la base de datos (`database/README.md`)](database/README.md)
- [Plan de implementación SQL y PL/SQL (`database/PLAN_IMPLEMENTACION.md`)](database/PLAN_IMPLEMENTACION.md)
- [Flujos operativos de extremo a extremo (`docs/Flujos_Operativos_Ayni_5_Casos.pdf`)](docs/Flujos_Operativos_Ayni_5_Casos.pdf)
- [Guía de base de datos (`docs/Guia_Base_Datos_Ayni.docx`)](docs/Guia_Base_Datos_Ayni.docx)
- [Guía de peticiones API y datos de prueba (`docs/Guia_Peticiones_y_Datos_Prueba.md`)](docs/Guia_Peticiones_y_Datos_Prueba.md)
