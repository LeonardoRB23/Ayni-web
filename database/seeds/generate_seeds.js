const fs = require('fs');
const path = require('path');

const CSV_PATH = path.resolve(
  'C:/Users/Leonardo/.gemini/antigravity/brain/5f24ad18-773c-42c0-a902-27f06ea08ce8/scratch/ubigeo_distrito.csv'
);
const OUT_DIR = path.resolve(__dirname);

function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function sqlStr(val) {
  if (val === null || val === undefined) return 'NULL';
  return "'" + String(val).trim().replace(/'/g, "''") + "'";
}

// 25 departamentos con macro_region oficial solicitada:
// NORTE, CENTRO, SUR, ORIENTE, LIMA_CALLAO, LIMA_METROPOLITANA
const DEPT_MACRO = {
  '01': 'ORIENTE',            // AMAZONAS
  '02': 'CENTRO',             // ANCASH
  '03': 'SUR',                // APURIMAC
  '04': 'SUR',                // AREQUIPA
  '05': 'SUR',                // AYACUCHO
  '06': 'NORTE',              // CAJAMARCA
  '07': 'LIMA_CALLAO',        // CALLAO
  '08': 'SUR',                // CUSCO
  '09': 'CENTRO',             // HUANCAVELICA
  '10': 'CENTRO',             // HUANUCO
  '11': 'CENTRO',             // ICA
  '12': 'CENTRO',             // JUNIN
  '13': 'NORTE',              // LA LIBERTAD
  '14': 'NORTE',              // LAMBAYEQUE
  '15': 'LIMA_METROPOLITANA', // LIMA
  '16': 'ORIENTE',            // LORETO
  '17': 'ORIENTE',            // MADRE DE DIOS
  '18': 'SUR',                // MOQUEGUA
  '19': 'CENTRO',             // PASCO
  '20': 'NORTE',              // PIURA
  '21': 'SUR',                // PUNO
  '22': 'ORIENTE',            // SAN MARTIN
  '23': 'SUR',                // TACNA
  '24': 'NORTE',              // TUMBES
  '25': 'ORIENTE'             // UCAYALI
};

// Altitudes reales (msnm) para los distritos recientes sin dato en el CSV base
const EXTRA_ALTITUDES = {
  '030612': 2860, // AHUAYRO (Chincheros, Apurímac)
  '050413': 3572, // PUTIS (Huanta, Ayacucho)
  '050512': 1100, // UNION PROGRESO (La Mar, Ayacucho)
  '050513': 750,  // RIO MAGDALENA (La Mar, Ayacucho)
  '050514': 2300, // NINABAMBA (La Mar, Ayacucho)
  '050515': 2650, // PATIBAMBA (La Mar, Ayacucho)
  '080915': 720,  // KUMPIRUSHIATO (La Convención, Cusco)
  '080916': 740,  // CIELO PUNCO (La Convención, Cusco)
  '080917': 660,  // MANITEA (La Convención, Cusco)
  '080918': 585,  // UNION ASHANINKA (La Convención, Cusco)
  '090724': 3180, // LAMBRAS (Tayacaja, Huancavelica)
  '090725': 3120, // COCHABAMBA (Tayacaja, Huancavelica)
  '130112': 147,  // ALTO TRUJILLO (Trujillo, La Libertad)
  '180107': 1385, // SAN ANTONIO (Mariscal Nieto, Moquegua)
  '221006': 510,  // SANTA LUCIA (Tocache, San Martín)
  '250306': 295,  // HUIPOCA (Padre Abad, Ucayali)
  '250307': 420   // BOQUERON (Padre Abad, Ucayali)
};

// Distritos históricamente muy expuestos según registros INDECI / CENEPRED
const MUY_ALTO_EXACT = new Set([
  // Cuenca Rímac / Huaycos Lima y Huarochirí
  '150118', '150108', '150132', '150109', '150126', '150143', '150110', '150106',
  '150711', '150714', '150701', '150722', '150706',
  // Callao Tsunami / Litoral crítico
  '070101', '070105', '070106',
  // El Niño Costa Norte (Tumbes, Piura, Lambayeque, La Libertad)
  '240101', '240102', '240106', '240301', '240304',
  '200101', '200104', '200105', '200107', '200108', '200111', '200114', '200115',
  '200401', '200402', '200501', '200601', '200701', '200801',
  '140101', '140105', '140106', '140112', '140301', '140304', '140305', '140307', '140310', '140311',
  '130101', '130102', '130103', '130105', '130106', '130107', '130111', '130112', '130201', '130701', '131201',
  // Callejón de Huaylas / Costa Áncash (aluviones y sismos)
  '020101', '020105', '020601', '021801', '021809', '022001',
  // Sur sísmico / volcánico / tsunamis
  '110101', '110201', '110301', '110501', '110506',
  '040101', '040102', '040110', '040113', '040120', '040201', '040301', '040501', '040701',
  '180101', '180201', '180301', '230101', '230104', '230110',
  // Inundaciones amazónicas críticas
  '160101', '160108', '160112', '160113', '160201', '160301', '160501',
  '250101', '250105', '250107', '170101',
  // Heladas extremas Puno / Cusco / Huancavelica / Pasco
  '210101', '210401', '210501', '210601', '210801', '211101',
  '080101', '080801', '080901', '090101', '190101'
]);

const BAJO_EXACT = new Set([
  // Distritos urbanos consolidados de menor vulnerabilidad física relativa
  '150113', '150114', '150116', '150120', '150121', '150122', '150130', '150131', '150140', '150141'
]);

function computeRisk(inei, codDep, alt) {
  if (MUY_ALTO_EXACT.has(inei)) return 'MUY_ALTO';
  if (BAJO_EXACT.has(inei)) return 'BAJO';

  // Heladas extremas altoandinas (>3800 msnm)
  if (alt >= 3800) return 'MUY_ALTO';

  // Fenómeno El Niño extremo en Costa Norte baja (< 450 msnm)
  if (['24', '20', '14'].includes(codDep) && alt <= 450) return 'MUY_ALTO';
  if (codDep === '13' && alt <= 350) return 'ALTO';

  // Inundaciones severas en selva baja (< 180 msnm)
  if (['16', '25', '17'].includes(codDep) && alt <= 180) return 'ALTO';

  // Heladas y friaje altoandino (3200 - 3799 msnm)
  if (alt >= 3200) return 'ALTO';

  // Litoral sísmico / tsunami en costa centro-sur (< 200 msnm)
  if (['15', '07', '11', '04', '18', '23', '02'].includes(codDep) && alt <= 200) return 'ALTO';

  // Ceja de selva / quebradas con deslizamientos y huaicos (500 - 2200 msnm en vertiente oriental / sierra)
  if (['01', '10', '12', '19', '22', '08', '03', '05', '06', '09'].includes(codDep) && alt >= 500 && alt <= 2200) {
    return 'ALTO';
  }

  // Resto de sierra media y selva alta moderada
  if (alt >= 2201 && alt < 3200) return 'MEDIO';

  // Valles intermedios o llanuras con exposición moderada/baja
  if (alt > 200 && alt < 500) return 'MEDIO';

  return 'BAJO';
}

// =========================================================================
// 1. PARSE OFFICIAL INEI CSV (25 DEP / 196 PROV / 1,891 DIST)
// =========================================================================
const rawCsv = fs.readFileSync(CSV_PATH, 'utf8');
const parsed = parseCSV(rawCsv);
const headers = parsed[0];
const rawRows = parsed
  .slice(1)
  .filter((r) => r.length >= 10)
  .map((r) => Object.fromEntries(headers.map((h, i) => [h, (r[i] || '').trim()])));

// Limpiar duplicados históricos pre-2014 y centro poblado no distrito
const EXCLUDE_INEI = new Set(['160109', '160114', '150144']);

const districtMap = new Map();

for (const row of rawRows) {
  let inei = row.inei;
  // San Antonio (Mariscal Nieto, Moquegua) aparece con inei='NA' en el CSV base -> código oficial INEI 180107
  if (inei === 'NA' && row.departamento === 'MOQUEGUA' && row.provincia === 'MARISCAL NIETO' && row.distrito === 'SAN ANTONIO') {
    inei = '180107';
  }
  if (!/^\d{6}$/.test(inei) || EXCLUDE_INEI.has(inei)) continue;

  const altRaw = row.altitude;
  let alt = EXTRA_ALTITUDES[inei];
  if (alt === undefined && altRaw && altRaw !== 'NA' && !Number.isNaN(Number(altRaw))) {
    alt = Math.round(Number(altRaw));
  }
  if (alt === undefined) {
    throw new Error(`Altitud faltante para distrito ${inei} (${row.distrito})`);
  }

  const codDep = inei.slice(0, 2);
  const codProv = inei.slice(0, 4);
  districtMap.set(inei, {
    id_distrito: inei,
    cod_provincia: codProv,
    cod_departamento: codDep,
    departamento: row.departamento.toUpperCase(),
    provincia: row.provincia.toUpperCase(),
    distrito: row.distrito.toUpperCase(),
    altitud_msnm: alt,
    nivel_riesgo_historico: computeRisk(inei, codDep, alt)
  });
}

// Agregar distrito 1,891 oficial INEI: Alto Trujillo (Ley 31644, dic 2022)
districtMap.set('130112', {
  id_distrito: '130112',
  cod_provincia: '1301',
  cod_departamento: '13',
  departamento: 'LA LIBERTAD',
  provincia: 'TRUJILLO',
  distrito: 'ALTO TRUJILLO',
  altitud_msnm: 147,
  nivel_riesgo_historico: computeRisk('130112', '13', 147)
});

const districts = [...districtMap.values()].sort((a, b) => a.id_distrito.localeCompare(b.id_distrito));

const deptMap = new Map();
const provMap = new Map();

for (const d of districts) {
  if (!deptMap.has(d.cod_departamento)) {
    deptMap.set(d.cod_departamento, {
      cod_departamento: d.cod_departamento,
      nombre: d.departamento,
      macro_region: DEPT_MACRO[d.cod_departamento]
    });
  }
  if (!provMap.has(d.cod_provincia)) {
    provMap.set(d.cod_provincia, {
      cod_provincia: d.cod_provincia,
      cod_departamento: d.cod_departamento,
      nombre: d.provincia
    });
  }
}

const departments = [...deptMap.values()].sort((a, b) => a.cod_departamento.localeCompare(b.cod_departamento));
const provinces = [...provMap.values()].sort((a, b) => a.cod_provincia.localeCompare(b.cod_provincia));

console.log(`Ubigeo validado: ${departments.length} departamentos, ${provinces.length} provincias, ${districts.length} distritos`);

if (departments.length !== 25 || provinces.length !== 196 || districts.length !== 1891) {
  throw new Error(`Conteos inesperados: ${departments.length} / ${provinces.length} / ${districts.length}`);
}

const riskCounts = districts.reduce((acc, d) => {
  acc[d.nivel_riesgo_historico] = (acc[d.nivel_riesgo_historico] || 0) + 1;
  return acc;
}, {});
console.log('Distribución nivel_riesgo_historico:', riskCounts);

// =========================================================================
// 2. GENERATE 00_reset_and_prepare.sql
// =========================================================================
const resetSql = `-- =============================================================================
-- AYNI WEB - 00_reset_and_prepare.sql (Oracle Database 26ai)
-- Actualiza restricción macro_region en DEPARTAMENTO y limpia tablas dependientes
-- para una carga limpia (Opción A) de los catálogos maestros Ubigeo y Logística.
-- Conserva ORGANIZACION, USUARIO, DONANTE y NACIONALIDAD para mantener acceso.
-- =============================================================================
SET DEFINE OFF;
WHENEVER SQLERROR EXIT SQL.SQLCODE ROLLBACK;

-- 1. Deshabilitar temporalmente trigger de inmutabilidad del Kardex durante reset limpio
ALTER TRIGGER trg_bud_kardex_inmutable DISABLE;

-- 2. Limpieza ordenada por llaves foráneas (hijos -> padres)
-- Dominio 7: Distribución, Olla Común y Kardex
DELETE FROM movimiento_inventario;
DELETE FROM distribucion_lote;
DELETE FROM detalle_consumo;
DELETE FROM consumo_interno;
DELETE FROM beneficio_persona;
DELETE FROM detalle_entrega;
DELETE FROM entrega;
DELETE FROM ciclo_ayuda;

-- Dominio 6: Logística Macro -> Micro y Semáforo
DELETE FROM semaforo_insumo;
DELETE FROM stock_albergue;
DELETE FROM detalle_asignacion;
DELETE FROM asignacion_albergue;
DELETE FROM stock_acopio;
DELETE FROM detalle_donacion;
DELETE FROM donacion;

-- Dominio 4: Damnificados y Reunificación (FK circular diferida)
SET CONSTRAINTS fk_fam_fus_par DEFERRED;
DELETE FROM integrante_familia_hist;
DELETE FROM fusion_familia;
UPDATE familia SET estado_familia = 'CONSOLIDADA', id_familia_destino = NULL WHERE id_familia_destino IS NOT NULL;
DELETE FROM empadronamiento;
DELETE FROM integrante;
DELETE FROM familia;

-- Dominio 3: Emergencias, Albergues, Acopios y Turnos
DELETE FROM asignacion_operador;
DELETE FROM punto_acopio;
DELETE FROM albergue;
DELETE FROM emergencia;

-- Dominio 5: Catálogo Logístico
DELETE FROM insumo;
DELETE FROM categoria_insumo;
DELETE FROM unidad_medida;

-- Dominio 1: Ubigeo INEI
DELETE FROM distrito;
DELETE FROM provincia;
DELETE FROM departamento;

-- Limpiar bitácoras generadas por triggers durante el vaciado
DELETE FROM solicitud_operacion;
DELETE FROM log_error;
DELETE FROM auditoria_cambio;

COMMIT;

-- 3. Rehabilitar trigger de inmutabilidad del Kardex
ALTER TRIGGER trg_bud_kardex_inmutable ENABLE;

-- 4. Actualizar restricción CK_DEP_MACRO con la tabla vacía
DECLARE
  v_cnt NUMBER;
BEGIN
  SELECT COUNT(*) INTO v_cnt
    FROM user_constraints
   WHERE table_name = 'DEPARTAMENTO'
     AND constraint_name = 'CK_DEP_MACRO';
  IF v_cnt > 0 THEN
    EXECUTE IMMEDIATE 'ALTER TABLE departamento DROP CONSTRAINT ck_dep_macro';
  END IF;
  EXECUTE IMMEDIATE
    'ALTER TABLE departamento ADD CONSTRAINT ck_dep_macro CHECK (macro_region IN (''NORTE'',''CENTRO'',''SUR'',''ORIENTE'',''LIMA_CALLAO'',''LIMA_METROPOLITANA''))';
END;
/

-- 5. Reiniciar secuencias IDENTITY de catálogos logísticos
ALTER TABLE categoria_insumo MODIFY (id_categoria GENERATED BY DEFAULT ON NULL AS IDENTITY (START WITH 1));
ALTER TABLE unidad_medida    MODIFY (id_unidad    GENERATED BY DEFAULT ON NULL AS IDENTITY (START WITH 1));
ALTER TABLE insumo           MODIFY (id_insumo    GENERATED BY DEFAULT ON NULL AS IDENTITY (START WITH 1));

PROMPT [OK] Tablas limpiadas y restricción CK_DEP_MACRO actualizada correctamente.
`;

fs.writeFileSync(path.join(OUT_DIR, '00_reset_and_prepare.sql'), resetSql, 'utf8');

// =========================================================================
// 3. GENERATE 01_seed_ubigeo_inei.sql (Idempotent MERGE INTO)
// =========================================================================
const ubigeoLines = [
  '-- =============================================================================',
  '-- AYNI WEB - 01_seed_ubigeo_inei.sql (Oracle Database 26ai)',
  '-- Precarga oficial e idempotente (MERGE INTO) del Ubigeo INEI Perú:',
  `--   * ${departments.length} Departamentos / Regiones Políticas (incl. Callao 07)`,
  `--   * ${provinces.length} Provincias Oficiales INEI`,
  `--   * ${districts.length} Distritos Oficiales INEI con altitud real (msnm) y riesgo histórico`,
  '-- =============================================================================',
  'SET DEFINE OFF;',
  'WHENEVER SQLERROR EXIT SQL.SQLCODE ROLLBACK;',
  '',
  '-- -----------------------------------------------------------------------------',
  `-- 1. DEPARTAMENTO (${departments.length} registros)`,
  '-- -----------------------------------------------------------------------------'
];

for (const dep of departments) {
  ubigeoLines.push(
    `MERGE INTO departamento tgt USING (SELECT ${sqlStr(dep.cod_departamento)} AS cod_departamento, ${sqlStr(dep.nombre)} AS nombre, ${sqlStr(dep.macro_region)} AS macro_region FROM dual) src ` +
      `ON (tgt.cod_departamento = src.cod_departamento) ` +
      `WHEN MATCHED THEN UPDATE SET tgt.nombre = src.nombre, tgt.macro_region = src.macro_region, tgt.updated_at = SYSTIMESTAMP ` +
      `WHEN NOT MATCHED THEN INSERT (cod_departamento, nombre, macro_region, created_at, updated_at) VALUES (src.cod_departamento, src.nombre, src.macro_region, SYSTIMESTAMP, SYSTIMESTAMP);`
  );
}

ubigeoLines.push('COMMIT;', '');
ubigeoLines.push('-- -----------------------------------------------------------------------------');
ubigeoLines.push(`-- 2. PROVINCIA (${provinces.length} registros)`);
ubigeoLines.push('-- -----------------------------------------------------------------------------');

for (const prov of provinces) {
  ubigeoLines.push(
    `MERGE INTO provincia tgt USING (SELECT ${sqlStr(prov.cod_provincia)} AS cod_provincia, ${sqlStr(prov.cod_departamento)} AS cod_departamento, ${sqlStr(prov.nombre)} AS nombre FROM dual) src ` +
      `ON (tgt.cod_provincia = src.cod_provincia) ` +
      `WHEN MATCHED THEN UPDATE SET tgt.cod_departamento = src.cod_departamento, tgt.nombre = src.nombre, tgt.updated_at = SYSTIMESTAMP ` +
      `WHEN NOT MATCHED THEN INSERT (cod_provincia, cod_departamento, nombre, created_at, updated_at) VALUES (src.cod_provincia, src.cod_departamento, src.nombre, SYSTIMESTAMP, SYSTIMESTAMP);`
  );
}

ubigeoLines.push('COMMIT;', '');
ubigeoLines.push('-- -----------------------------------------------------------------------------');
ubigeoLines.push(`-- 3. DISTRITO (${districts.length} registros con altitud real y nivel_riesgo_historico)`);
ubigeoLines.push('-- -----------------------------------------------------------------------------');

districts.forEach((dist, idx) => {
  ubigeoLines.push(
    `MERGE INTO distrito tgt USING (SELECT ${sqlStr(dist.id_distrito)} AS id_distrito, ${sqlStr(dist.cod_provincia)} AS cod_provincia, ${sqlStr(dist.distrito)} AS nombre, ${dist.altitud_msnm} AS altitud_msnm, ${sqlStr(dist.nivel_riesgo_historico)} AS nivel_riesgo_historico FROM dual) src ` +
      `ON (tgt.id_distrito = src.id_distrito) ` +
      `WHEN MATCHED THEN UPDATE SET tgt.cod_provincia = src.cod_provincia, tgt.nombre = src.nombre, tgt.altitud_msnm = src.altitud_msnm, tgt.nivel_riesgo_historico = src.nivel_riesgo_historico, tgt.updated_at = SYSTIMESTAMP ` +
      `WHEN NOT MATCHED THEN INSERT (id_distrito, cod_provincia, nombre, altitud_msnm, nivel_riesgo_historico, created_at, updated_at) VALUES (src.id_distrito, src.cod_provincia, src.nombre, src.altitud_msnm, src.nivel_riesgo_historico, SYSTIMESTAMP, SYSTIMESTAMP);`
  );
  if ((idx + 1) % 250 === 0) {
    ubigeoLines.push('COMMIT;');
  }
});

ubigeoLines.push('COMMIT;');
ubigeoLines.push('PROMPT [OK] Ubigeo INEI cargado: 25 departamentos, 196 provincias y 1,891 distritos.');
ubigeoLines.push('');

fs.writeFileSync(path.join(OUT_DIR, '01_seed_ubigeo_inei.sql'), ubigeoLines.join('\n'), 'utf8');

// =========================================================================
// 4. GENERATE 02_seed_catalogo_logistico.sql (Idempotent MERGE INTO)
// =========================================================================
const categorias = [
  ['AGUA', 'Agua y Purificación', 'Agua segura para consumo humano, bidones y pastillas potabilizadoras', 10],
  ['ALIM_NO_PER', 'Alimentos No Perecibles', 'Granos, menestras, conservas, aceite, azúcar y víveres secos', 10],
  ['ALIM_PER', 'Alimentos Perecibles y Lácteos', 'Lácteos, frutas, verduras, tubérculos y alimentos de consumo rápido', 9],
  ['COCINA_OLLA', 'Olla Común y Combustible', 'Balones de gas GLP, cocinas semi-industriales, ollas, menaje y descartables', 9],
  ['SALUD_HIG', 'Salud, Higiene y Desinfección', 'Botiquines, pañales, toallas higiénicas, jabón, lejía, repelente y mosquiteros', 9],
  ['ABRIGO', 'Abrigo y Pernocte', 'Frazadas, colchones, colchonetas, sábanas y bolsas de dormir', 8],
  ['REFUGIO', 'Refugio Temporal', 'Carpas familiares, calaminas, bobinas de plástico/lonas y triplay', 8],
  ['VESTUARIO', 'Ropa y Calzado', 'Ropa térmica, chompas, calzado y botas de jebe para lodo/inundación', 7],
  ['HERRAMIENTAS', 'Herramientas y Remoción', 'Palas, picos, barretas, carretillas, sacos terreros, linternas y pilas', 7]
];

const unidades = [
  ['KG', 'Kilogramo', 'MASA', 1.0, 1],
  ['LT', 'Litro', 'VOLUMEN', 1.0, 1],
  ['UND', 'Unidad', 'UNIDAD', 0.5, 0],
  ['PAQ', 'Paquete / Bolsa', 'EMPAQUE', 1.0, 0],
  ['CAJA', 'Caja Master', 'EMPAQUE', 12.0, 0],
  ['SACO', 'Saco 50 kg', 'MASA', 50.0, 0],
  ['SACO_25', 'Saco 25 kg', 'MASA', 25.0, 0],
  ['BIDON', 'Bidón 20 L', 'VOLUMEN', 20.0, 0],
  ['GALON', 'Galón (3.785 L)', 'VOLUMEN', 3.8, 0],
  ['KIT', 'Kit Familiar', 'CONJUNTO', 10.0, 0],
  ['BALON_10', 'Balón GLP 10 kg', 'CONJUNTO', 20.0, 0],
  ['PLANCHA', 'Plancha / Lámina', 'UNIDAD', 4.5, 0],
  ['ROLLO', 'Rollo / Bobina', 'EMPAQUE', 25.0, 0]
];

// 33 insumos humanitarios verificados (con Error 2 y Error 3 corregidos + 8 insumos adicionales)
const insumos = [
  // AGUA (Error 2 corregido: AGU-BOT-25L contado por UND = Botella 2.5 L, 0.0030 m3, umbral 120 = 300L)
  ['AGU-BOT-25L', 'AGUA', 'UND', 'Agua Embotellada Sin Gas 2.5 L', 'Botella 2.5 L', 1, 1, 0.0030, 120.00, 240.00, 1200.00],
  ['AGU-BID-20L', 'AGUA', 'BIDON', 'Bidón de Agua Purificada', 'Bidón retornable 20 L', 1, 1, 0.0250, 15.00, 30.00, 150.00],
  ['AGU-PAS-10U', 'AGUA', 'PAQ', 'Pastillas Purificadoras de Agua', 'Blíster x 10 pastillas', 1, 0, 0.0005, 20.00, 50.00, 300.00],

  // ALIM_NO_PER (Error 3 corregido: ANP-SAL-01K unificado a KG)
  ['ANP-ARR-50K', 'ALIM_NO_PER', 'SACO', 'Arroz Extra Superior', 'Saco 50 kg', 1, 1, 0.0650, 2.00, 5.00, 30.00],
  ['ANP-ARR-01K', 'ALIM_NO_PER', 'KG', 'Arroz Superior Fraccionado', 'Bolsa 1 kg', 1, 1, 0.0013, 60.00, 120.00, 800.00],
  ['ANP-LEN-01K', 'ALIM_NO_PER', 'KG', 'Lentejas Criollas', 'Bolsa 1 kg', 1, 1, 0.0013, 30.00, 60.00, 400.00],
  ['ANP-FRE-01K', 'ALIM_NO_PER', 'KG', 'Frejol Canario Seco', 'Bolsa 1 kg', 1, 1, 0.0013, 30.00, 60.00, 400.00],
  ['ANP-FID-500', 'ALIM_NO_PER', 'PAQ', 'Fideos Tallarín / Spaghetti', 'Paquete 500 g', 1, 1, 0.0012, 40.00, 80.00, 500.00],
  ['ANP-ACE-01L', 'ALIM_NO_PER', 'LT', 'Aceite Vegetal Comestible', 'Botella 1 L', 1, 1, 0.0011, 15.00, 30.00, 200.00],
  ['ANP-ATU-170', 'ALIM_NO_PER', 'UND', 'Conserva de Atún en Trozos', 'Lata 170 g abrefácil', 1, 1, 0.0003, 80.00, 160.00, 1000.00],
  ['ANP-AZU-01K', 'ALIM_NO_PER', 'KG', 'Azúcar Rubia Doméstica', 'Bolsa 1 kg', 1, 1, 0.0012, 20.00, 40.00, 300.00],
  ['ANP-AVE-500', 'ALIM_NO_PER', 'PAQ', 'Avena en Hojuelas Precocida', 'Bolsa 500 g', 1, 1, 0.0015, 30.00, 60.00, 400.00],
  ['ANP-SAL-01K', 'ALIM_NO_PER', 'KG', 'Sal Yodada de Mesa', 'Bolsa 1 kg', 0, 1, 0.0010, 5.00, 10.00, 100.00],

  // ALIM_PER
  ['ALP-LEC-400', 'ALIM_PER', 'UND', 'Leche Evaporada Entera', 'Lata 400 g', 1, 1, 0.0005, 60.00, 120.00, 800.00],
  ['ALP-PAP-01K', 'ALIM_PER', 'KG', 'Papa Blanca Fresca', 'Malla a granel kg', 1, 1, 0.0018, 50.00, 100.00, 500.00],

  // COCINA_OLLA
  ['COC-GAS-10K', 'COCINA_OLLA', 'BALON_10', 'Balón de Gas GLP Doméstico', 'Cilindro cargado 10 kg', 0, 1, 0.0450, 2.00, 4.00, 20.00],
  ['COC-DES-100', 'COCINA_OLLA', 'PAQ', 'Menaje Descartable Olla Común', 'Pack 100 platos, vasos y cubiertos', 0, 1, 0.0200, 3.00, 6.00, 40.00],

  // SALUD_HIG
  ['SHG-KIT-FAM', 'SALUD_HIG', 'KIT', 'Kit de Higiene Familiar', 'Caja jabón, pasta, cepillo y papel', 0, 0, 0.0150, 25.00, 50.00, 250.00],
  ['SHG-PAN-M30', 'SALUD_HIG', 'PAQ', 'Pañales Desechables Talla M', 'Paquete x 30 und', 0, 0, 0.0120, 15.00, 30.00, 200.00],
  ['SHG-BOT-AUX', 'SALUD_HIG', 'KIT', 'Botiquín de Primeros Auxilios', 'Estuche gasas, alcohol, vendas', 1, 0, 0.0100, 3.00, 6.00, 40.00],
  ['SHG-ALC-01L', 'SALUD_HIG', 'LT', 'Alcohol Medicinal 70°', 'Frasco 1 L', 1, 0, 0.0012, 10.00, 20.00, 120.00],
  ['SHG-LEJ-01L', 'SALUD_HIG', 'LT', 'Lejía Desinfectante Hipoclorito', 'Botella lejía 1 L', 0, 0, 0.0012, 15.00, 30.00, 200.00],
  ['SHG-TOA-10U', 'SALUD_HIG', 'PAQ', 'Toallas Higiénicas Nocturnas', 'Paquete x 10 unidades', 0, 0, 0.0015, 25.00, 50.00, 300.00],
  ['SHG-REP-120', 'SALUD_HIG', 'UND', 'Repelente contra Insectos / Dengue', 'Frasco spray 120 ml', 1, 0, 0.0004, 20.00, 40.00, 250.00],

  // ABRIGO
  ['ABR-FRA-02P', 'ABRIGO', 'UND', 'Frazada Polar Térmica 2 Plazas', 'Frazada 200x220 cm', 0, 0, 0.0180, 50.00, 100.00, 400.00],
  ['ABR-COL-15P', 'ABRIGO', 'UND', 'Colchón de Espuma 1.5 Plazas', 'Colchón forrado 4"', 0, 0, 0.1800, 40.00, 80.00, 250.00],

  // REFUGIO
  ['REF-CAR-04P', 'REFUGIO', 'UND', 'Carpa Familiar Impermeable', 'Carpa domo 4 personas', 0, 0, 0.0450, 15.00, 25.00, 100.00],
  ['REF-LON-4X6', 'REFUGIO', 'UND', 'Lona Plástica Impermeable', 'Plancha 4m x 6m', 0, 0, 0.0120, 15.00, 30.00, 150.00],
  ['REF-CAL-360', 'REFUGIO', 'PLANCHA', 'Calamina Galvanizada Ondulada', 'Plancha 3.60m x 0.83m', 0, 0, 0.0150, 30.00, 60.00, 300.00],

  // VESTUARIO
  ['VES-BOT-JEB', 'VESTUARIO', 'UND', 'Botas de Jebe Caña Alta', 'Par de botas impermeables', 0, 0, 0.0120, 25.00, 50.00, 250.00],

  // HERRAMIENTAS
  ['HER-PAL-REC', 'HERRAMIENTAS', 'UND', 'Pala Cuchara Mango Madera', 'Herramienta estándar', 0, 0, 0.0150, 10.00, 20.00, 100.00],
  ['HER-LIN-LED', 'HERRAMIENTAS', 'UND', 'Linterna LED Recargable', 'Linterna de emergencia', 0, 0, 0.0020, 10.00, 25.00, 120.00],
  ['HER-SAC-TER', 'HERRAMIENTAS', 'UND', 'Saco Terrero de Polipropileno', 'Saco vacío para defensa ribereña', 0, 0, 0.0010, 100.00, 250.00, 1500.00]
];

const logLines = [
  '-- =============================================================================',
  '-- AYNI WEB - 02_seed_catalogo_logistico.sql (Oracle Database 26ai)',
  '-- Precarga idempotente (MERGE INTO) del Catálogo Maestro Logístico:',
  `--   * ${categorias.length} Categorías de Insumo`,
  `--   * ${unidades.length} Unidades de Medida`,
  `--   * ${insumos.length} Insumos Humanitarios con umbrales por cada 100 personas`,
  '-- =============================================================================',
  'SET DEFINE OFF;',
  'WHENEVER SQLERROR EXIT SQL.SQLCODE ROLLBACK;',
  '',
  '-- -----------------------------------------------------------------------------',
  `-- 1. CATEGORIA_INSUMO (${categorias.length} registros)`,
  '-- -----------------------------------------------------------------------------'
];

for (const [codigo_cat, nombre, descripcion, prioridad_base] of categorias) {
  logLines.push(
    `MERGE INTO categoria_insumo tgt USING (SELECT ${sqlStr(codigo_cat)} AS codigo_cat, ${sqlStr(nombre)} AS nombre, ${sqlStr(descripcion)} AS descripcion, ${prioridad_base} AS prioridad_base FROM dual) src ` +
      `ON (tgt.codigo_cat = src.codigo_cat) ` +
      `WHEN MATCHED THEN UPDATE SET tgt.nombre = src.nombre, tgt.descripcion = src.descripcion, tgt.prioridad_base = src.prioridad_base, tgt.activo = 1, tgt.updated_at = SYSTIMESTAMP ` +
      `WHEN NOT MATCHED THEN INSERT (codigo_cat, nombre, descripcion, prioridad_base, activo, created_at, updated_at) VALUES (src.codigo_cat, src.nombre, src.descripcion, src.prioridad_base, 1, SYSTIMESTAMP, SYSTIMESTAMP);`
  );
}

logLines.push('COMMIT;', '');
logLines.push('-- -----------------------------------------------------------------------------');
logLines.push(`-- 2. UNIDAD_MEDIDA (${unidades.length} registros)`);
logLines.push('-- -----------------------------------------------------------------------------');

for (const [codigo, nombre, tipo_logistico, factor_peso_kg, permite_fraccion] of unidades) {
  logLines.push(
    `MERGE INTO unidad_medida tgt USING (SELECT ${sqlStr(codigo)} AS codigo, ${sqlStr(nombre)} AS nombre, ${sqlStr(tipo_logistico)} AS tipo_logistico, ${factor_peso_kg.toFixed(3)} AS factor_peso_kg, ${permite_fraccion} AS permite_fraccion FROM dual) src ` +
      `ON (tgt.codigo = src.codigo) ` +
      `WHEN MATCHED THEN UPDATE SET tgt.nombre = src.nombre, tgt.tipo_logistico = src.tipo_logistico, tgt.factor_peso_kg = src.factor_peso_kg, tgt.permite_fraccion = src.permite_fraccion, tgt.activo = 1, tgt.updated_at = SYSTIMESTAMP ` +
      `WHEN NOT MATCHED THEN INSERT (codigo, nombre, tipo_logistico, factor_peso_kg, permite_fraccion, activo, created_at, updated_at) VALUES (src.codigo, src.nombre, src.tipo_logistico, src.factor_peso_kg, src.permite_fraccion, 1, SYSTIMESTAMP, SYSTIMESTAMP);`
  );
}

logLines.push('COMMIT;', '');
logLines.push('-- -----------------------------------------------------------------------------');
logLines.push(`-- 3. INSUMO (${insumos.length} registros)`);
logLines.push('-- -----------------------------------------------------------------------------');

for (const [
  sku,
  codCat,
  codUni,
  nombre,
  presentacion,
  es_perecible,
  apto_olla_comun,
  volumen_m3,
  umbral_crit_100p,
  umbral_min_100p,
  stock_max_def
] of insumos) {
  logLines.push(
    `MERGE INTO insumo tgt USING (` +
      `SELECT ${sqlStr(sku)} AS sku, c.id_categoria, u.id_unidad, ${sqlStr(nombre)} AS nombre, ${sqlStr(presentacion)} AS presentacion, ` +
      `${es_perecible} AS es_perecible, ${apto_olla_comun} AS apto_olla_comun, ${volumen_m3.toFixed(4)} AS volumen_m3, ` +
      `${umbral_crit_100p.toFixed(2)} AS umbral_crit_100p, ${umbral_min_100p.toFixed(2)} AS umbral_min_100p, ${stock_max_def.toFixed(2)} AS stock_max_def ` +
      `FROM categoria_insumo c JOIN unidad_medida u ON u.codigo = ${sqlStr(codUni)} WHERE c.codigo_cat = ${sqlStr(codCat)}` +
      `) src ON (tgt.sku = src.sku) ` +
      `WHEN MATCHED THEN UPDATE SET tgt.id_categoria = src.id_categoria, tgt.id_unidad = src.id_unidad, tgt.nombre = src.nombre, tgt.presentacion = src.presentacion, ` +
      `tgt.es_perecible = src.es_perecible, tgt.apto_olla_comun = src.apto_olla_comun, tgt.volumen_m3 = src.volumen_m3, ` +
      `tgt.umbral_crit_100p = src.umbral_crit_100p, tgt.umbral_min_100p = src.umbral_min_100p, tgt.stock_max_def = src.stock_max_def, tgt.activo = 1, tgt.updated_at = SYSTIMESTAMP ` +
      `WHEN NOT MATCHED THEN INSERT (sku, id_categoria, id_unidad, nombre, presentacion, es_perecible, apto_olla_comun, volumen_m3, umbral_crit_100p, umbral_min_100p, stock_max_def, activo, created_at, updated_at) ` +
      `VALUES (src.sku, src.id_categoria, src.id_unidad, src.nombre, src.presentacion, src.es_perecible, src.apto_olla_comun, src.volumen_m3, src.umbral_crit_100p, src.umbral_min_100p, src.stock_max_def, 1, SYSTIMESTAMP, SYSTIMESTAMP);`
  );
}

logLines.push('COMMIT;');
logLines.push('');
logLines.push('-- Sincronizar secuencias IDENTITY al valor máximo insertado');
logLines.push('ALTER TABLE categoria_insumo MODIFY (id_categoria GENERATED BY DEFAULT ON NULL AS IDENTITY (START WITH LIMIT VALUE));');
logLines.push('ALTER TABLE unidad_medida    MODIFY (id_unidad    GENERATED BY DEFAULT ON NULL AS IDENTITY (START WITH LIMIT VALUE));');
logLines.push('ALTER TABLE insumo           MODIFY (id_insumo    GENERATED BY DEFAULT ON NULL AS IDENTITY (START WITH LIMIT VALUE));');
logLines.push(`PROMPT [OK] Catálogo logístico cargado: ${categorias.length} categorías, ${unidades.length} unidades y ${insumos.length} insumos.`);
logLines.push('');

fs.writeFileSync(path.join(OUT_DIR, '02_seed_catalogo_logistico.sql'), logLines.join('\n'), 'utf8');

// =========================================================================
// 5. GENERATE run_all_seeds.sql (Master runner for SQL*Plus / SQLcl)
// =========================================================================
const masterSql = `-- =============================================================================
-- AYNI WEB - run_all_seeds.sql (Oracle Database 26ai)
-- Ejecuta la precarga completa de Ubigeo INEI y Catálogo Logístico
-- Uso: sqlplus AYNI_WEB/AyniWeb2026@localhost:1521/FREEPDB1 @run_all_seeds.sql
-- =============================================================================
@@00_reset_and_prepare.sql
@@01_seed_ubigeo_inei.sql
@@02_seed_catalogo_logistico.sql

SELECT 'DEPARTAMENTO'     AS tabla, COUNT(*) AS filas FROM departamento
UNION ALL SELECT 'PROVINCIA',        COUNT(*) FROM provincia
UNION ALL SELECT 'DISTRITO',         COUNT(*) FROM distrito
UNION ALL SELECT 'CATEGORIA_INSUMO', COUNT(*) FROM categoria_insumo
UNION ALL SELECT 'UNIDAD_MEDIDA',    COUNT(*) FROM unidad_medida
UNION ALL SELECT 'INSUMO',           COUNT(*) FROM insumo;
`;

fs.writeFileSync(path.join(OUT_DIR, 'run_all_seeds.sql'), masterSql, 'utf8');
console.log('Archivos generados exitosamente en:', OUT_DIR);
