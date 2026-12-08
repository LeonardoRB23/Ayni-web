/**
 * Generador del Diagrama Físico Interactivo y SVG Vectorial — Ayni Web (Oracle 26ai)
 * Lee el diccionario de datos directamente desde Oracle 26ai (o desde scratch/oracle_schema.json)
 * y genera:
 *   1. database/diagrama_fisico_ayni_web.svg   (SVG vectorial puro de calidad infinita)
 *   2. database/diagrama_fisico_ayni_web.html  (Visor interactivo con zoom, paneo, búsqueda e inspector)
 */
const fs = require('fs');
const path = require('path');

const schemaPath =
  'C:\\Users\\Leonardo\\.gemini\\antigravity\\brain\\5f24ad18-773c-42c0-a902-27f06ea08ce8\\scratch\\oracle_schema.json';
const outDir = 'd:\\UNMSM\\6to CICLO\\BD2\\Ayni-web\\database';

const raw = JSON.parse(fs.readFileSync(schemaPath, 'utf8'));
const tables = {};
for (const [k, v] of Object.entries(raw.tables)) {
  if (!k.startsWith('VW_')) tables[k] = v;
}
const fks = raw.fks.filter((f) => tables[f.from] && tables[f.to]);

// =============================================================================
// DEFINICIÓN DE DOMINIOS Y LAYOUT ARQUITECTÓNICO (37 TABLAS EN 8 DOMINIOS)
// =============================================================================
const DOMAINS = [
  {
    id: 'D1',
    code: 'DOMINIO 1',
    name: 'Geografía · Ubigeo INEI',
    color: '#0f766e',
    bg: '#f0fdfa',
    border: '#99f6e4',
    tables: ['DEPARTAMENTO', 'PROVINCIA', 'DISTRITO']
  },
  {
    id: 'D2',
    code: 'DOMINIO 2',
    name: 'Organizaciones, Actores y Nacionalidad',
    color: '#4338ca',
    bg: '#eef2ff',
    border: '#c7d2fe',
    tables: ['ORGANIZACION', 'USUARIO', 'DONANTE', 'NACIONALIDAD']
  },
  {
    id: 'D5',
    code: 'DOMINIO 5',
    name: 'Catálogo Logístico Maestro',
    color: '#b45309',
    bg: '#fffbeb',
    border: '#fde68a',
    tables: ['CATEGORIA_INSUMO', 'UNIDAD_MEDIDA', 'INSUMO']
  },
  {
    id: 'D3',
    code: 'DOMINIO 3',
    name: 'Emergencias, Sedes y Turnos Operativos',
    color: '#b91c1c',
    bg: '#fef2f2',
    border: '#fecaca',
    tables: ['EMERGENCIA', 'PUNTO_ACOPIO', 'ALBERGUE', 'ASIGNACION_OPERADOR']
  },
  {
    id: 'D4',
    code: 'DOMINIO 4',
    name: 'Damnificados y Reunificación Familiar',
    color: '#6d28d9',
    bg: '#f5f3ff',
    border: '#ddd6fe',
    tables: ['EMPADRONAMIENTO', 'FAMILIA', 'INTEGRANTE', 'FUSION_FAMILIA', 'INTEGRANTE_FAMILIA_HIST']
  },
  {
    id: 'D6',
    code: 'DOMINIO 6',
    name: 'Logística Macro → Micro, Lotes FEFO y Semáforo',
    color: '#047857',
    bg: '#ecfdf5',
    border: '#a7f3d0',
    tables: [
      'DONACION',
      'DETALLE_DONACION',
      'STOCK_ACOPIO',
      'ASIGNACION_ALBERGUE',
      'DETALLE_ASIGNACION',
      'STOCK_ALBERGUE',
      'SEMAFORO_INSUMO'
    ]
  },
  {
    id: 'D7',
    code: 'DOMINIO 7',
    name: 'Distribución Humanitaria, Olla Común y Kardex Inmutable',
    color: '#c2410c',
    bg: '#fff7ed',
    border: '#fed7aa',
    tables: [
      'CICLO_AYUDA',
      'ENTREGA',
      'DETALLE_ENTREGA',
      'BENEFICIO_PERSONA',
      'CONSUMO_INTERNO',
      'DETALLE_CONSUMO',
      'DISTRIBUCION_LOTE',
      'MOVIMIENTO_INVENTARIO'
    ]
  },
  {
    id: 'D8',
    code: 'DOMINIO 8',
    name: 'Auditoría e Idempotencia',
    color: '#334155',
    bg: '#f8fafc',
    border: '#cbd5e1',
    tables: ['AUDITORIA_CAMBIO', 'SOLICITUD_OPERACION', 'LOG_ERROR']
  }
];

const domainByTable = {};
for (const d of DOMAINS) {
  for (const t of d.tables) domainByTable[t] = d;
}

// Geometría de tarjetas y cuadrícula amplia (sin cruces ni solapamientos)
const TABLE_W = 320;
const HEADER_H = 38;
const ROW_H = 22;
const FOOT_PAD = 10;
const COL_GAP = 160; // amplio corredor vertical para líneas ortogonales
const MARGIN_X = 110;
const colX = (c) => MARGIN_X + c * (TABLE_W + COL_GAP);

function tableHeight(name) {
  return HEADER_H + tables[name].columns.length * ROW_H + FOOT_PAD;
}

// Posiciones explícitas (columna + apilado vertical por tier)
const TIER_Y = [170, 1210, 2260, 3150];
const GAP_Y = 64;

const pos = {};
function placeCol(tier, col, list, customGap = GAP_Y) {
  let y = TIER_Y[tier];
  for (const name of list) {
    const h = tableHeight(name);
    pos[name] = {
      name,
      tier,
      col,
      x: colX(col),
      y,
      w: TABLE_W,
      h,
      domain: domainByTable[name]
    };
    y += h + customGap;
  }
}

// TIER 0: Catálogos Maestros y Gobernanza
placeCol(0, 0, ['DEPARTAMENTO', 'PROVINCIA'], 70);
placeCol(0, 1, ['DISTRITO']);
placeCol(0, 2, ['ORGANIZACION', 'DONANTE'], 64);
placeCol(0, 3, ['USUARIO', 'NACIONALIDAD'], 64);
placeCol(0, 4, ['CATEGORIA_INSUMO', 'UNIDAD_MEDIDA'], 64);
placeCol(0, 5, ['INSUMO']);

// TIER 1: Territorio Operativo & Damnificados
placeCol(1, 0, ['EMERGENCIA', 'ASIGNACION_OPERADOR'], 68);
placeCol(1, 1, ['PUNTO_ACOPIO']);
placeCol(1, 2, ['ALBERGUE']);
placeCol(1, 3, ['EMPADRONAMIENTO', 'INTEGRANTE_FAMILIA_HIST'], 68);
placeCol(1, 4, ['FAMILIA', 'FUSION_FAMILIA'], 68);
placeCol(1, 5, ['INTEGRANTE']);

// TIER 2: Logística Macro -> Micro & Semáforo
placeCol(2, 0, ['DONACION']);
placeCol(2, 1, ['DETALLE_DONACION', 'STOCK_ACOPIO'], 64);
placeCol(2, 2, ['ASIGNACION_ALBERGUE']);
placeCol(2, 3, ['DETALLE_ASIGNACION']);
placeCol(2, 4, ['STOCK_ALBERGUE']);
placeCol(2, 5, ['SEMAFORO_INSUMO']);

// TIER 3: Distribución, Olla Común, Kardex & Auditoría
placeCol(3, 0, ['CICLO_AYUDA', 'CONSUMO_INTERNO'], 64);
placeCol(3, 1, ['ENTREGA', 'DETALLE_CONSUMO'], 64);
placeCol(3, 2, ['DETALLE_ENTREGA', 'BENEFICIO_PERSONA'], 64);
placeCol(3, 3, ['DISTRIBUCION_LOTE']);
placeCol(3, 4, ['MOVIMIENTO_INVENTARIO']);
placeCol(3, 5, ['AUDITORIA_CAMBIO', 'SOLICITUD_OPERACION', 'LOG_ERROR'], 44);

// Verificar que las 37 tablas fueron ubicadas
const unplaced = Object.keys(tables).filter((t) => !pos[t]);
if (unplaced.length) {
  throw new Error('Tablas sin ubicar: ' + unplaced.join(', '));
}

// Calcular bounding boxes de cada dominio
const domainBoxes = DOMAINS.map((d) => {
  const boxes = d.tables.map((t) => pos[t]);
  const minX = Math.min(...boxes.map((b) => b.x)) - 28;
  const minY = Math.min(...boxes.map((b) => b.y)) - 54;
  const maxX = Math.max(...boxes.map((b) => b.x + b.w)) + 28;
  const maxY = Math.max(...boxes.map((b) => b.y + b.h)) + 28;
  return { ...d, x: minX, y: minY, w: maxX - minX, h: maxY - minY };
});

const CANVAS_W = Math.max(...domainBoxes.map((b) => b.x + b.w)) + 130;
const CANVAS_H = Math.max(...domainBoxes.map((b) => b.y + b.h)) + 140;

// Corredores horizontales (entre tiers) y verticales (entre columnas)
const H_CORRIDORS = [
  1065, // entre Tier 0 y Tier 1
  2110, // entre Tier 1 y Tier 2
  3015  // entre Tier 2 y Tier 3
];

function vCorridorX(betweenLeftCol) {
  // betweenLeftCol = -1 (izquierda de col 0), 0..4 (entre col c y c+1), 5 (derecha de col 5)
  if (betweenLeftCol < 0) return MARGIN_X - 65;
  if (betweenLeftCol >= 5) return colX(5) + TABLE_W + 65;
  return colX(betweenLeftCol) + TABLE_W + COL_GAP / 2;
}

// Utilidad para Y exacto de una columna dentro de una tabla
function colRowY(tableName, colName) {
  const p = pos[tableName];
  const idx = tables[tableName].columns.findIndex((c) => c.name === colName);
  const safeIdx = idx >= 0 ? idx : 0;
  return p.y + HEADER_H + safeIdx * ROW_H + ROW_H / 2;
}

// =============================================================================
// ENRUTADOR ORTOGONAL CON CARRILES SEPARADOS (EVITA SUPERPOSICIÓN DE LÍNEAS)
// =============================================================================
const vLaneCount = new Map();
const hLaneCount = new Map();

function allocLane(map, key, step = 6, maxSpan = 56) {
  const n = map.get(key) || 0;
  map.set(key, n + 1);
  if (n === 0) return 0;
  const mag = Math.ceil(n / 2) * step;
  const sign = n % 2 === 1 ? 1 : -1;
  return Math.max(-maxSpan, Math.min(maxSpan, sign * mag));
}

function buildRoundedOrthoPath(points, radius = 9) {
  // Limpiar puntos consecutivos duplicados o colineales
  const clean = [];
  for (const pt of points) {
    if (!clean.length) {
      clean.push(pt);
      continue;
    }
    const prev = clean[clean.length - 1];
    if (Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) < 0.5) continue;
    clean.push(pt);
  }
  // Colapsar colineales
  const pts = [];
  for (let i = 0; i < clean.length; i++) {
    if (i > 0 && i < clean.length - 1) {
      const a = clean[i - 1], b = clean[i], c = clean[i + 1];
      if ((Math.abs(a[0] - b[0]) < 0.5 && Math.abs(b[0] - c[0]) < 0.5) ||
          (Math.abs(a[1] - b[1]) < 0.5 && Math.abs(b[1] - c[1]) < 0.5)) {
        continue;
      }
    }
    pts.push(clean[i]);
  }
  if (pts.length < 2) return '';
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const p0 = pts[i - 1];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const v1x = p0[0] - p1[0], v1y = p0[1] - p1[1];
    const v2x = p2[0] - p1[0], v2y = p2[1] - p1[1];
    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);
    const r = Math.min(radius, len1 / 2, len2 / 2);
    const aX = p1[0] + (v1x / len1) * r;
    const aY = p1[1] + (v1y / len1) * r;
    const bX = p1[0] + (v2x / len2) * r;
    const bY = p1[1] + (v2y / len2) * r;
    d += ` L ${aX.toFixed(1)} ${aY.toFixed(1)} Q ${p1[0].toFixed(1)} ${p1[1].toFixed(1)} ${bX.toFixed(1)} ${bY.toFixed(1)}`;
  }
  const last = pts[pts.length - 1];
  d += ` L ${last[0].toFixed(1)} ${last[1].toFixed(1)}`;
  return d;
}

// Ordenar FKs para asignar carriles más cortos primero (centro de corredores)
const sortedFks = [...fks].sort((a, b) => {
  const da = Math.abs(pos[a.from].tier - pos[a.to].tier) + Math.abs(pos[a.from].col - pos[a.to].col);
  const db = Math.abs(pos[b.from].tier - pos[b.to].tier) + Math.abs(pos[b.from].col - pos[b.to].col);
  return da - db;
});

const routedEdges = sortedFks.map((fk, idx) => {
  const src = pos[fk.from];
  const dst = pos[fk.to];
  const y1 = colRowY(fk.from, fk.fromCols[0]);
  const y2 = colRowY(fk.to, fk.toCols[0]);

  let exitSide, enterSide;
  let pts = [];
  const stub = 18;

  if (src.col === dst.col && src.tier === dst.tier) {
    // Misma columna, mismo tier (apiladas verticalmente): conector limpio por el lado derecho
    exitSide = 'R';
    enterSide = 'R';
    const x1 = src.x + src.w;
    const x2 = dst.x + dst.w;
    const laneX = vCorridorX(src.col) + allocLane(vLaneCount, `same-${src.tier}-${src.col}`, 7, 52);
    pts = [
      [x1, y1],
      [laneX, y1],
      [laneX, y2],
      [x2, y2]
    ];
  } else if (src.tier === dst.tier && Math.abs(src.col - dst.col) === 1) {
    // Columnas adyacentes en el mismo tier: conexión directa en el corredor entre ambas
    if (src.col < dst.col) {
      exitSide = 'R';
      enterSide = 'L';
      const x1 = src.x + src.w;
      const x2 = dst.x;
      const midX = vCorridorX(src.col) + allocLane(vLaneCount, `adj-${src.tier}-${src.col}`, 7, 52);
      pts = [
        [x1, y1],
        [midX, y1],
        [midX, y2],
        [x2, y2]
      ];
    } else {
      exitSide = 'L';
      enterSide = 'R';
      const x1 = src.x;
      const x2 = dst.x + dst.w;
      const midX = vCorridorX(dst.col) + allocLane(vLaneCount, `adj-${src.tier}-${dst.col}`, 7, 52);
      pts = [
        [x1, y1],
        [midX, y1],
        [midX, y2],
        [x2, y2]
      ];
    }
  } else if (src.tier === dst.tier) {
    // Mismo tier, columnas no adyacentes: bajar/subir al corredor horizontal cercano
    const dirRight = dst.col > src.col;
    exitSide = dirRight ? 'R' : 'L';
    enterSide = dirRight ? 'L' : 'R';
    const x1 = exitSide === 'R' ? src.x + src.w : src.x;
    const x2 = enterSide === 'R' ? dst.x + dst.w : dst.x;
    const v1Idx = exitSide === 'R' ? src.col : src.col - 1;
    const v2Idx = enterSide === 'R' ? dst.col : dst.col - 1;
    const vx1 = vCorridorX(v1Idx) + allocLane(vLaneCount, `t${src.tier}-v${v1Idx}`, 5, 58);
    const vx2 = vCorridorX(v2Idx) + allocLane(vLaneCount, `t${dst.tier}-v${v2Idx}`, 5, 58);
    const hIdx = src.tier === 0 ? 0 : src.tier - 1;
    const hy = H_CORRIDORS[hIdx] + allocLane(hLaneCount, `h${hIdx}`, 5, 48);
    pts = [
      [x1, y1],
      [vx1, y1],
      [vx1, hy],
      [vx2, hy],
      [vx2, y2],
      [x2, y2]
    ];
  } else {
    // Distinto tier: ruta limpia por corredor vertical -> autopista horizontal -> corredor vertical destino
    const goRight = dst.col >= src.col;
    exitSide = goRight ? 'R' : 'L';
    enterSide = goRight ? 'L' : 'R';
    if (src.col === dst.col) {
      exitSide = 'L';
      enterSide = 'L';
    }
    const x1 = exitSide === 'R' ? src.x + src.w : src.x;
    const x2 = enterSide === 'R' ? dst.x + dst.w : dst.x;
    const v1Idx = exitSide === 'R' ? src.col : src.col - 1;
    const v2Idx = enterSide === 'R' ? dst.col : dst.col - 1;
    const vx1 = vCorridorX(v1Idx) + allocLane(vLaneCount, `v${v1Idx}`, 5, 58);
    const vx2 = vCorridorX(v2Idx) + allocLane(vLaneCount, `v${v2Idx}`, 5, 58);

    // Elegir autopista horizontal entre los tiers
    const hIdx = src.tier > dst.tier ? src.tier - 1 : src.tier;
    const hy = H_CORRIDORS[Math.min(H_CORRIDORS.length - 1, Math.max(0, hIdx))] + allocLane(hLaneCount, `h${hIdx}`, 5, 52);

    if (Math.abs(vx1 - vx2) < 8) {
      pts = [
        [x1, y1],
        [vx1, y1],
        [vx1, y2],
        [x2, y2]
      ];
    } else {
      pts = [
        [x1, y1],
        [vx1, y1],
        [vx1, hy],
        [vx2, hy],
        [vx2, y2],
        [x2, y2]
      ];
    }
  }

  // Punto medio para etiqueta cuando la relación está resaltada
  const midSeg = Math.floor(pts.length / 2);
  const pa = pts[midSeg - 1], pb = pts[midSeg];
  const labelX = (pa[0] + pb[0]) / 2;
  const labelY = (pa[1] + pb[1]) / 2;

  return {
    id: `fk_${idx}`,
    ...fk,
    color: src.domain.color,
    isUserRef: fk.to === 'USUARIO',
    exitSide,
    enterSide,
    start: pts[0],
    end: pts[pts.length - 1],
    d: buildRoundedOrthoPath(pts, 9),
    labelX,
    labelY
  };
});

// =============================================================================
// GENERADOR DE MARCADORES CROW'S FOOT (1 EN PADRE, N EN HIJO)
// =============================================================================
function crowFootSvg(edge) {
  const [sx, sy] = edge.start;
  const [ex, ey] = edge.end;
  // Child side (N): crow's foot pointing into child table
  const sDir = edge.exitSide === 'R' ? 1 : -1;
  const cf = `<path class="cf-mark" d="M ${(sx + sDir * 12).toFixed(1)} ${sy.toFixed(1)} L ${sx.toFixed(1)} ${(sy - 5).toFixed(1)} M ${(sx + sDir * 12).toFixed(1)} ${sy.toFixed(1)} L ${sx.toFixed(1)} ${(sy + 5).toFixed(1)}" />`;
  // Parent side (1): perpendicular tick mark near parent table
  const eDir = edge.enterSide === 'R' ? 1 : -1;
  const tickX = ex + eDir * 8;
  const one = `<path class="cf-mark" d="M ${tickX.toFixed(1)} ${(ey - 5.5).toFixed(1)} L ${tickX.toFixed(1)} ${(ey + 5.5).toFixed(1)}" />`;
  return cf + one;
}

function esc(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// =============================================================================
// CONSTRUCCIÓN DEL SVG VECTORIAL COMPLETO
// =============================================================================
function buildSvgContent(standalone = false) {
  const domainGroups = domainBoxes
    .map(
      (d) => `
    <g class="domain-zone" data-domain="${d.id}">
      <rect x="${d.x}" y="${d.y}" width="${d.w}" height="${d.h}" rx="18" fill="${d.bg}" stroke="${d.border}" stroke-width="2" />
      <rect x="${d.x + 14}" y="${d.y + 10}" width="${Math.min(d.w - 28, Math.max(240, (d.code.length + d.name.length + 3) * 8.1 + 26))}" height="28" rx="8" fill="${d.color}" />
      <text x="${d.x + 26}" y="${d.y + 28}" fill="#ffffff" font-family="Inter, Segoe UI, sans-serif" font-size="12" font-weight="700" letter-spacing="0.04em">${esc(d.code)} · ${esc(d.name.toUpperCase())}</text>
    </g>`
    )
    .join('\n');

  const edgeGroups = routedEdges
    .map((e) => {
      const dash = e.deferrable ? ' stroke-dasharray="6 4"' : '';
      const labelText = `${e.fromCols.join(', ')} → ${e.toCols.join(', ')}`;
      const pillW = Math.max(90, labelText.length * 6.4 + 16);
      return `
    <g class="fk-edge${e.isUserRef ? ' fk-user' : ''}${e.deferrable ? ' fk-def' : ''}" data-id="${e.id}" data-from="${e.from}" data-to="${e.to}" data-name="${esc(e.name)}" style="--edge-color:${e.color}">
      <path class="fk-hit" d="${e.d}" fill="none" stroke="transparent" stroke-width="12" />
      <path class="fk-path" d="${e.d}" fill="none" stroke="${e.color}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"${dash} />
      <g class="fk-marks" stroke="${e.color}" stroke-width="1.6" fill="none" stroke-linecap="round">${crowFootSvg(e)}</g>
      <g class="fk-label" transform="translate(${e.labelX.toFixed(1)}, ${e.labelY.toFixed(1)})">
        <rect x="${(-pillW / 2).toFixed(1)}" y="-10" width="${pillW.toFixed(1)}" height="20" rx="6" fill="#1e293b" stroke="${e.color}" stroke-width="1.2" />
        <text x="0" y="3.8" text-anchor="middle" fill="#f8fafc" font-family="JetBrains Mono, Consolas, monospace" font-size="9.5" font-weight="600">${esc(labelText)}</text>
      </g>
    </g>`;
    })
    .join('\n');

  const tableGroups = Object.values(pos)
    .map((p) => {
      const tbl = tables[p.name];
      const rows = tbl.columns
        .map((c, idx) => {
          const ry = p.y + HEADER_H + idx * ROW_H;
          const rowFill = idx % 2 === 1 ? '#fafaf9' : '#ffffff';
          let badge = '';
          if (c.pk && c.fk) {
            badge = `<rect x="${p.x + 8}" y="${ry + 4}" width="32" height="14" rx="3.5" fill="#fef3c7" stroke="#d97706" stroke-width="0.9"/><text x="${p.x + 24}" y="${ry + 14}" text-anchor="middle" fill="#92400e" font-family="JetBrains Mono, Consolas, monospace" font-size="8.2" font-weight="700">PFK</text>`;
          } else if (c.pk) {
            badge = `<rect x="${p.x + 8}" y="${ry + 4}" width="24" height="14" rx="3.5" fill="#fef3c7" stroke="#d97706" stroke-width="0.9"/><text x="${p.x + 20}" y="${ry + 14}" text-anchor="middle" fill="#92400e" font-family="JetBrains Mono, Consolas, monospace" font-size="8.5" font-weight="700">PK</text>`;
          } else if (c.fk) {
            badge = `<rect x="${p.x + 8}" y="${ry + 4}" width="24" height="14" rx="3.5" fill="#e0e7ff" stroke="#4f46e5" stroke-width="0.9"/><text x="${p.x + 20}" y="${ry + 14}" text-anchor="middle" fill="#3730a3" font-family="JetBrains Mono, Consolas, monospace" font-size="8.5" font-weight="700">FK</text>`;
          } else if (c.uq) {
            badge = `<rect x="${p.x + 8}" y="${ry + 4}" width="24" height="14" rx="3.5" fill="#f3e8ff" stroke="#7c3aed" stroke-width="0.9"/><text x="${p.x + 20}" y="${ry + 14}" text-anchor="middle" fill="#5b21b6" font-family="JetBrains Mono, Consolas, monospace" font-size="8.5" font-weight="700">UQ</text>`;
          }
          const colColor = c.pk ? '#0f172a' : c.fk ? '#1e3a8a' : '#334155';
          const colWeight = c.pk ? '700' : '500';
          const nnMark = !c.nullable ? '*' : '';
          return `
        <rect x="${p.x + 1}" y="${ry}" width="${p.w - 2}" height="${ROW_H}" fill="${rowFill}" />
        ${badge}
        <text x="${p.x + 44}" y="${ry + 14.5}" fill="${colColor}" font-family="JetBrains Mono, Consolas, monospace" font-size="10.2" font-weight="${colWeight}">${esc(c.name.toLowerCase())}${nnMark}</text>
        <text x="${p.x + p.w - 10}" y="${ry + 14.5}" text-anchor="end" fill="#64748b" font-family="JetBrains Mono, Consolas, monospace" font-size="9.4">${esc(c.type)}</text>`;
        })
        .join('');

      return `
    <g class="table-node" data-table="${p.name}" data-domain="${p.domain.id}">
      <rect class="table-shadow" x="${p.x + 2}" y="${p.y + 4}" width="${p.w}" height="${p.h}" rx="11" fill="#0f172a" fill-opacity="0.06" />
      <rect class="table-box" x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="11" fill="#ffffff" stroke="${p.domain.color}" stroke-width="1.8" />
      <path d="M ${p.x} ${p.y + 11} Q ${p.x} ${p.y} ${p.x + 11} ${p.y} L ${p.x + p.w - 11} ${p.y} Q ${p.x + p.w} ${p.y} ${p.x + p.w} ${p.y + 11} L ${p.x + p.w} ${p.y + HEADER_H} L ${p.x} ${p.y + HEADER_H} Z" fill="${p.domain.color}" />
      <text x="${p.x + 12}" y="${p.y + 24}" fill="#ffffff" font-family="Inter, Segoe UI, sans-serif" font-size="12.5" font-weight="800" letter-spacing="0.02em">${esc(p.name)}</text>
      <text x="${p.x + p.w - 10}" y="${p.y + 23}" text-anchor="end" fill="#ffffff" fill-opacity="0.82" font-family="JetBrains Mono, Consolas, monospace" font-size="9.5">${tbl.columns.length} cols</text>
      ${rows}
      <rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="11" fill="none" stroke="${p.domain.color}" stroke-width="1.8" pointer-events="none" />
    </g>`;
    })
    .join('\n');

  const titleBanner = `
  <g class="diagram-banner">
    <rect x="${MARGIN_X - 28}" y="22" width="${CANVAS_W - 2 * MARGIN_X + 24}" height="74" rx="16" fill="#0f172a" />
    <text x="${MARGIN_X}" y="53" fill="#ffffff" font-family="Inter, Segoe UI, sans-serif" font-size="22" font-weight="800">AYNI WEB · MODELO FÍSICO DE BASE DE DATOS (ORACLE AI DATABASE 26ai)</text>
    <text x="${MARGIN_X}" y="77" fill="#cbd5e1" font-family="Inter, Segoe UI, sans-serif" font-size="12.5">37 Tablas Físicas (3FN + Desnormalización Controlada) · 82 Llaves Foráneas · 6 Vistas · 5 Funciones · 15 Triggers · 4 Paquetes PL/SQL</text>
    <g transform="translate(${CANVAS_W - 640}, 42)" font-family="JetBrains Mono, Consolas, monospace" font-size="10.5" fill="#e2e8f0">
      <rect x="0" y="-12" width="24" height="15" rx="3.5" fill="#fef3c7"/><text x="12" y="-1" text-anchor="middle" fill="#92400e" font-weight="700">PK</text><text x="31" y="-1">Clave Primaria</text>
      <rect x="135" y="-12" width="24" height="15" rx="3.5" fill="#e0e7ff"/><text x="147" y="-1" text-anchor="middle" fill="#3730a3" font-weight="700">FK</text><text x="166" y="-1">Clave Foránea</text>
      <line x1="275" y1="-5" x2="312" y2="-5" stroke="#38bdf8" stroke-width="2" /><text x="320" y="-1">FK Inmediata</text>
      <line x1="415" y1="-5" x2="452" y2="-5" stroke="#f59e0b" stroke-width="2" stroke-dasharray="5 3" /><text x="460" y="-1">FK Deferrable</text>
      <text x="0" y="22" fill="#94a3b8">* NOT NULL  ·  Notación Crow's Foot:  —| (1 padre)  ──&lt; (N hijo)</text>
    </g>
  </g>`;

  const svgStyle = standalone
    ? `<style>
        .fk-edge .fk-path, .fk-edge .fk-marks { opacity: 0.48; }
        .fk-edge .fk-label { display: none; }
      </style>`
    : '';

  return `<svg id="er-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${CANVAS_W} ${CANVAS_H}" width="${CANVAS_W}" height="${CANVAS_H}" style="background:#f6f4f0;">
  ${svgStyle}
  <defs>
    <pattern id="dot-grid" width="28" height="28" patternUnits="userSpaceOnUse">
      <circle cx="1.5" cy="1.5" r="1.1" fill="#d6d3cd" />
    </pattern>
  </defs>
  <rect width="${CANVAS_W}" height="${CANVAS_H}" fill="#f6f4f0" />
  <rect width="${CANVAS_W}" height="${CANVAS_H}" fill="url(#dot-grid)" opacity="0.65" />
  ${titleBanner}
  <g id="layer-domains">${domainGroups}</g>
  <g id="layer-edges">${edgeGroups}</g>
  <g id="layer-tables">${tableGroups}</g>
</svg>`;
}

// 1. Escribir SVG vectorial independiente
const svgFile = path.join(outDir, 'diagrama_fisico_ayni_web.svg');
fs.writeFileSync(svgFile, buildSvgContent(true), 'utf8');

// 2. Construir Visor Interactivo HTML autocontenido (cero dependencias externas)
const metadataForClient = {
  canvasW: CANVAS_W,
  canvasH: CANVAS_H,
  domains: domainBoxes.map(({ id, code, name, color, x, y, w, h, tables: tlist }) => ({
    id, code, name, color, x, y, w, h, tables: tlist
  })),
  tables: Object.fromEntries(
    Object.values(pos).map((p) => [
      p.name,
      {
        ...p,
        domain: { id: p.domain.id, code: p.domain.code, name: p.domain.name, color: p.domain.color },
        columns: tables[p.name].columns
      }
    ])
  ),
  fks: routedEdges.map(({ id, name, from, to, fromCols, toCols, deferrable, isUserRef }) => ({
    id, name, from, to, fromCols, toCols, deferrable, isUserRef
  }))
};

const htmlContent = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Ayni Web · Diagrama Físico Interactivo (Oracle 26ai · 37 Tablas)</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 100%; height: 100%; overflow: hidden; font-family: Inter, "Segoe UI", system-ui, sans-serif; background: #0f172a; color: #0f172a; }
  .shell { display: flex; flex-direction: column; width: 100vw; height: 100vh; }

  /* Barra superior de controles */
  .toolbar {
    display: flex; align-items: center; gap: 10px; flex-wrap: wrap;
    padding: 8px 14px; background: #0f172a; color: #f8fafc;
    border-bottom: 1px solid #1e293b; z-index: 30; user-select: none;
  }
  .brand { display: flex; align-items: center; gap: 8px; font-weight: 800; font-size: 14px; margin-right: 6px; white-space: nowrap; }
  .brand-dot { width: 10px; height: 10px; border-radius: 50%; background: #ea580c; box-shadow: 0 0 10px #ea580c; }
  .search-wrap { position: relative; flex: 0 1 240px; min-width: 170px; }
  .search-wrap input {
    width: 100%; padding: 6px 10px; border-radius: 8px; border: 1px solid #334155;
    background: #1e293b; color: #f8fafc; font-size: 12.5px; outline: none;
  }
  .search-wrap input:focus { border-color: #38bdf8; }
  .search-results {
    position: absolute; top: calc(100% + 4px); left: 0; right: 0; max-height: 280px; overflow-y: auto;
    background: #1e293b; border: 1px solid #334155; border-radius: 8px; box-shadow: 0 14px 30px rgba(0,0,0,0.45);
    display: none; z-index: 50;
  }
  .search-results.open { display: block; }
  .search-item { padding: 7px 10px; font-size: 12px; cursor: pointer; display: flex; justify-content: space-between; align-items: center; border-bottom: 1px solid #0f172a; }
  .search-item:hover { background: #334155; }
  .search-item small { color: #94a3b8; font-size: 10.5px; }

  .btn-group { display: flex; align-items: center; gap: 4px; background: #1e293b; padding: 3px; border-radius: 8px; border: 1px solid #334155; }
  .tbtn {
    border: none; background: transparent; color: #e2e8f0; padding: 5px 9px; border-radius: 6px;
    font-size: 12px; font-weight: 600; cursor: pointer; white-space: nowrap; transition: background 0.14s, color 0.14s;
  }
  .tbtn:hover { background: #334155; color: #fff; }
  .tbtn.active { background: #ea580c; color: #fff; }
  .tbtn.export { background: #0284c7; color: #fff; }
  .tbtn.export:hover { background: #0369a1; }
  .zoom-readout { font-family: "JetBrains Mono", Consolas, monospace; font-size: 11.5px; color: #94a3b8; min-width: 44px; text-align: center; }

  /* Barra de salto rápido por dominio */
  .domain-bar {
    display: flex; align-items: center; gap: 6px; overflow-x: auto;
    padding: 6px 14px; background: #162033; border-bottom: 1px solid #1e293b; z-index: 25;
  }
  .dpill {
    display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px;
    border: 1px solid #334155; background: #0f172a; color: #e2e8f0; font-size: 11.5px; font-weight: 600;
    cursor: pointer; white-space: nowrap; transition: transform 0.12s, border-color 0.12s;
  }
  .dpill:hover { transform: translateY(-1px); border-color: #94a3b8; color: #fff; }
  .dpill .swatch { width: 9px; height: 9px; border-radius: 50%; flex-shrink: 0; }

  /* Área de lienzo interactivo + inspector lateral */
  .workspace { position: relative; flex: 1; display: flex; overflow: hidden; background: #f6f4f0; }
  .viewport { position: relative; flex: 1; overflow: hidden; cursor: grab; touch-action: none; }
  .viewport.dragging { cursor: grabbing; }
  .stage { position: absolute; top: 0; left: 0; transform-origin: 0 0; will-change: transform; }

  /* Estilos interactivos sobre el SVG */
  .table-node { cursor: pointer; transition: opacity 0.18s ease; }
  .table-node:hover .table-box { stroke-width: 3; filter: drop-shadow(0 6px 14px rgba(15,23,42,0.18)); }
  .fk-edge .fk-path, .fk-edge .fk-marks { opacity: 0.42; transition: opacity 0.18s ease, stroke-width 0.18s ease; }
  .fk-edge .fk-label { opacity: 0; pointer-events: none; transition: opacity 0.15s ease; }
  .fk-edge:hover .fk-path { opacity: 1 !important; stroke-width: 3 !important; }
  .fk-edge:hover .fk-marks { opacity: 1 !important; }
  .fk-edge:hover .fk-label { opacity: 1 !important; }

  /* Modos de filtrado de aristas */
  svg.hide-user-fks .fk-edge.fk-user { display: none; }
  svg.edges-selected-only .fk-edge { opacity: 0; pointer-events: none; }
  svg.show-all-labels .fk-edge .fk-label { opacity: 0.92; }

  /* Modo Spotlight al seleccionar una tabla */
  svg.has-selection .table-node { opacity: 0.18; }
  svg.has-selection .table-node.is-selected,
  svg.has-selection .table-node.is-related { opacity: 1; }
  svg.has-selection .table-node.is-selected .table-box { stroke-width: 3.4; filter: drop-shadow(0 8px 18px rgba(15,23,42,0.28)); }
  svg.has-selection .fk-edge { opacity: 0.06; }
  svg.has-selection .fk-edge.is-highlight { opacity: 1 !important; pointer-events: auto; display: inline !important; }
  svg.has-selection .fk-edge.is-highlight .fk-path { opacity: 1; stroke-width: 2.8; }
  svg.has-selection .fk-edge.is-highlight .fk-marks { opacity: 1; stroke-width: 2.3; }
  svg.has-selection .fk-edge.is-highlight .fk-label { opacity: 1; }
  svg.has-selection .fk-edge.is-out .fk-path,
  svg.has-selection .fk-edge.is-out .fk-marks { stroke: #0284c7 !important; }
  svg.has-selection .fk-edge.is-in .fk-path,
  svg.has-selection .fk-edge.is-in .fk-marks { stroke: #ea580c !important; }

  /* Panel Inspector derecho */
  .inspector {
    width: 340px; max-width: 92vw; background: #ffffff; border-left: 1px solid #e2e8f0;
    display: flex; flex-direction: column; z-index: 20; box-shadow: -8px 0 24px rgba(15,23,42,0.08);
    transition: margin-right 0.2s ease;
  }
  .inspector.closed { margin-right: -340px; }
  .insp-head { padding: 14px 16px; border-bottom: 1px solid #e2e8f0; display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; }
  .insp-title { font-weight: 800; font-size: 15px; color: #0f172a; word-break: break-word; }
  .insp-domain { font-size: 11px; font-weight: 700; margin-top: 3px; }
  .insp-close { border: 1px solid #cbd5e1; background: #f8fafc; border-radius: 6px; padding: 3px 8px; font-size: 12px; cursor: pointer; }
  .insp-body { flex: 1; overflow-y: auto; padding: 12px 16px; display: flex; flex-direction: column; gap: 14px; }
  .insp-sec-title { font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; color: #64748b; font-weight: 700; margin-bottom: 6px; }
  .rel-list { display: flex; flex-direction: column; gap: 6px; }
  .rel-chip {
    border: 1px solid #e2e8f0; border-radius: 8px; padding: 7px 9px; background: #f8fafc;
    cursor: pointer; text-align: left; transition: border-color 0.14s, background 0.14s;
  }
  .rel-chip:hover { background: #f1f5f9; border-color: #94a3b8; }
  .rel-chip.out { border-left: 3px solid #0284c7; }
  .rel-chip.in  { border-left: 3px solid #ea580c; }
  .rel-chip strong { display: block; font-size: 12px; color: #0f172a; }
  .rel-chip code { font-family: "JetBrains Mono", Consolas, monospace; font-size: 10.5px; color: #475569; }
  .col-table { width: 100%; border-collapse: collapse; font-size: 11.2px; }
  .col-table td { padding: 4px 5px; border-bottom: 1px solid #f1f5f9; font-family: "JetBrains Mono", Consolas, monospace; }
  .col-table td:last-child { text-align: right; color: #64748b; }
  .tag { display: inline-block; padding: 1px 4px; border-radius: 3px; font-size: 9px; font-weight: 700; margin-right: 4px; }
  .tag-pk { background: #fef3c7; color: #92400e; }
  .tag-fk { background: #e0e7ff; color: #3730a3; }
  .tag-uq { background: #f3e8ff; color: #5b21b6; }

  .hint-pill {
    position: absolute; bottom: 14px; left: 14px; background: rgba(15,23,42,0.88); color: #e2e8f0;
    padding: 7px 12px; border-radius: 10px; font-size: 11.5px; pointer-events: none; z-index: 15;
    backdrop-filter: blur(6px);
  }
</style>
</head>
<body>
<div class="shell">
  <header class="toolbar">
    <div class="brand"><span class="brand-dot"></span>Ayni Web · Diagrama Físico (37 Tablas · 82 FKs)</div>

    <div class="search-wrap">
      <input id="searchInput" type="text" placeholder="Buscar tabla o columna (ej. albergue, fefo)…" autocomplete="off" />
      <div id="searchResults" class="search-results"></div>
    </div>

    <div class="btn-group">
      <button class="tbtn" id="btnZoomOut" title="Alejar">−</button>
      <span class="zoom-readout" id="zoomLabel">100%</span>
      <button class="tbtn" id="btnZoomIn" title="Acercar">+</button>
      <button class="tbtn" id="btnFit" title="Ver todo el diagrama">Ajustar todo</button>
      <button class="tbtn" id="btnReset100" title="Zoom 100%">100%</button>
    </div>

    <div class="btn-group">
      <button class="tbtn active" id="btnModeAll">Todas las FKs (82)</button>
      <button class="tbtn" id="btnModeNoUser" title="Oculta las 15 FKs de auditoría hacia USUARIO para ver más limpio el negocio">Sin FKs a USUARIO (67)</button>
      <button class="tbtn" id="btnModeSelected" title="Muestra conexiones solo de la tabla seleccionada">Solo seleccionada</button>
    </div>

    <div class="btn-group">
      <button class="tbtn" id="btnLabels">Etiquetas FK</button>
      <button class="tbtn" id="btnClearSel" style="display:none">Limpiar selección (Esc)</button>
    </div>

    <div class="btn-group" style="margin-left:auto">
      <button class="tbtn export" id="btnExportSvg">Descargar SVG</button>
      <button class="tbtn export" id="btnExportPng">Descargar PNG HD</button>
    </div>
  </header>

  <nav class="domain-bar" id="domainBar" aria-label="Saltar a dominio"></nav>

  <div class="workspace">
    <div class="viewport" id="viewport">
      <div class="stage" id="stage">
        ${buildSvgContent(false)}
      </div>
      <div class="hint-pill">
        Rueda del mouse: Zoom · Arrastrar: Mover · Clic en cualquier tabla: resaltar relaciones (Azul = Padres · Naranja = Hijos) · Esc: limpiar
      </div>
    </div>

    <aside class="inspector closed" id="inspector">
      <div class="insp-head">
        <div>
          <div class="insp-title" id="inspTitle">—</div>
          <div class="insp-domain" id="inspDomain">—</div>
        </div>
        <button class="insp-close" id="inspClose">✕</button>
      </div>
      <div class="insp-body" id="inspBody"></div>
    </aside>
  </div>
</div>

<script>
const META = ${JSON.stringify(metadataForClient)};
const viewport = document.getElementById('viewport');
const stage = document.getElementById('stage');
const svg = document.getElementById('er-svg');
const zoomLabel = document.getElementById('zoomLabel');
const inspector = document.getElementById('inspector');
const inspTitle = document.getElementById('inspTitle');
const inspDomain = document.getElementById('inspDomain');
const inspBody = document.getElementById('inspBody');
const btnClearSel = document.getElementById('btnClearSel');

let scale = 0.45;
let tx = 20;
let ty = 20;
let selectedTable = null;

function applyTransform(animate = false) {
  stage.style.transition = animate ? 'transform 0.28s cubic-bezier(0.22,1,0.36,1)' : 'none';
  stage.style.transform = \`translate(\${tx}px, \${ty}px) scale(\${scale})\`;
  zoomLabel.textContent = Math.round(scale * 100) + '%';
}

function fitToBox(x, y, w, h, pad = 36, animate = true) {
  const vw = viewport.clientWidth;
  const vh = viewport.clientHeight;
  const s = Math.min((vw - pad * 2) / w, (vh - pad * 2) / h, 1.35);
  scale = Math.max(0.12, s);
  tx = (vw - w * scale) / 2 - x * scale;
  ty = (vh - h * scale) / 2 - y * scale;
  applyTransform(animate);
}

function fitAll(animate = true) {
  fitToBox(0, 0, META.canvasW, META.canvasH, 24, animate);
}

function zoomAround(factor, cx, cy) {
  const next = Math.min(2.6, Math.max(0.12, scale * factor));
  const ratio = next / scale;
  tx = cx - (cx - tx) * ratio;
  ty = cy - (cy - ty) * ratio;
  scale = next;
  applyTransform(false);
}

// Pan & Zoom con mouse
let dragging = false, startX = 0, startY = 0, origTx = 0, origTy = 0, moved = false;
viewport.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  dragging = true;
  moved = false;
  startX = e.clientX;
  startY = e.clientY;
  origTx = tx;
  origTy = ty;
  viewport.classList.add('dragging');
});
window.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const dx = e.clientX - startX;
  const dy = e.clientY - startY;
  if (Math.hypot(dx, dy) > 4) moved = true;
  tx = origTx + dx;
  ty = origTy + dy;
  applyTransform(false);
});
window.addEventListener('pointerup', () => {
  dragging = false;
  viewport.classList.remove('dragging');
});

viewport.addEventListener('wheel', (e) => {
  e.preventDefault();
  const rect = viewport.getBoundingClientRect();
  const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
  zoomAround(factor, e.clientX - rect.left, e.clientY - rect.top);
}, { passive: false });

// Botones de zoom
document.getElementById('btnZoomIn').onclick = () => zoomAround(1.25, viewport.clientWidth / 2, viewport.clientHeight / 2);
document.getElementById('btnZoomOut').onclick = () => zoomAround(1 / 1.25, viewport.clientWidth / 2, viewport.clientHeight / 2);
document.getElementById('btnFit').onclick = () => fitAll(true);
document.getElementById('btnReset100').onclick = () => {
  const cx = viewport.clientWidth / 2;
  const cy = viewport.clientHeight / 2;
  zoomAround(1 / scale, cx, cy);
};

// Modos de visualización de FKs
const modeBtns = {
  all: document.getElementById('btnModeAll'),
  noUser: document.getElementById('btnModeNoUser'),
  selOnly: document.getElementById('btnModeSelected')
};
function setEdgeMode(mode) {
  Object.values(modeBtns).forEach((b) => b.classList.remove('active'));
  modeBtns[mode].classList.add('active');
  svg.classList.toggle('hide-user-fks', mode === 'noUser');
  svg.classList.toggle('edges-selected-only', mode === 'selOnly');
}
modeBtns.all.onclick = () => setEdgeMode('all');
modeBtns.noUser.onclick = () => setEdgeMode('noUser');
modeBtns.selOnly.onclick = () => setEdgeMode('selOnly');

const btnLabels = document.getElementById('btnLabels');
btnLabels.onclick = () => {
  btnLabels.classList.toggle('active');
  svg.classList.toggle('show-all-labels', btnLabels.classList.contains('active'));
};

// Barra de dominios
const domainBar = document.getElementById('domainBar');
META.domains.forEach((d) => {
  const btn = document.createElement('button');
  btn.className = 'dpill';
  btn.innerHTML = \`<span class="swatch" style="background:\${d.color}"></span>\${d.code}: \${d.name} (\${d.tables.length})\`;
  btn.onclick = () => fitToBox(d.x, d.y, d.w, d.h, 36, true);
  domainBar.appendChild(btn);
});

// Selección de tabla + Inspector
function clearSelection() {
  selectedTable = null;
  svg.classList.remove('has-selection');
  svg.querySelectorAll('.table-node').forEach((n) => n.classList.remove('is-selected', 'is-related'));
  svg.querySelectorAll('.fk-edge').forEach((e) => e.classList.remove('is-highlight', 'is-in', 'is-out'));
  inspector.classList.add('closed');
  btnClearSel.style.display = 'none';
}

function selectTable(name, focus = false) {
  const t = META.tables[name];
  if (!t) return;
  selectedTable = name;
  svg.classList.add('has-selection');
  btnClearSel.style.display = 'inline-block';

  const outgoing = META.fks.filter((f) => f.from === name);
  const incoming = META.fks.filter((f) => f.to === name);
  const related = new Set([name, ...outgoing.map((f) => f.to), ...incoming.map((f) => f.from)]);

  svg.querySelectorAll('.table-node').forEach((n) => {
    const tn = n.dataset.table;
    n.classList.toggle('is-selected', tn === name);
    n.classList.toggle('is-related', tn !== name && related.has(tn));
  });

  svg.querySelectorAll('.fk-edge').forEach((e) => {
    const isOut = e.dataset.from === name;
    const isIn = e.dataset.to === name;
    e.classList.toggle('is-highlight', isOut || isIn);
    e.classList.toggle('is-out', isOut);
    e.classList.toggle('is-in', isIn && !isOut);
  });

  // Llenar inspector
  inspTitle.textContent = name;
  inspDomain.textContent = \`\${t.domain.code} · \${t.domain.name}\`;
  inspDomain.style.color = t.domain.color;

  const outHtml = outgoing.length
    ? outgoing.map((f) => \`<button class="rel-chip out" data-jump="\${f.to}"><strong>→ \${f.to}</strong><code>(\${f.fromCols.join(', ')}) → (\${f.toCols.join(', ')}) · \${f.name}\${f.deferrable ? ' [DEF]' : ''}</code></button>\`).join('')
    : '<div style="font-size:12px;color:#94a3b8">Ninguna referencia saliente (tabla catálogo raíz).</div>';

  const inHtml = incoming.length
    ? incoming.map((f) => \`<button class="rel-chip in" data-jump="\${f.from}"><strong>← \${f.from}</strong><code>(\${f.fromCols.join(', ')}) → (\${f.toCols.join(', ')}) · \${f.name}\${f.deferrable ? ' [DEF]' : ''}</code></button>\`).join('')
    : '<div style="font-size:12px;color:#94a3b8">Ninguna tabla hija referencia a esta tabla.</div>';

  const colsHtml = t.columns.map((c) => {
    const badges = [
      c.pk ? '<span class="tag tag-pk">PK</span>' : '',
      c.fk ? '<span class="tag tag-fk">FK</span>' : '',
      !c.pk && c.uq ? '<span class="tag tag-uq">UQ</span>' : ''
    ].join('');
    return \`<tr><td>\${badges}\${c.name.toLowerCase()}\${c.nullable ? '' : '*'}</td><td>\${c.type}</td></tr>\`;
  }).join('');

  inspBody.innerHTML = \`
    <div>
      <div class="insp-sec-title">Referencias a Tablas Padre (\${outgoing.length}) — Azul</div>
      <div class="rel-list">\${outHtml}</div>
    </div>
    <div>
      <div class="insp-sec-title">Referenciada por Tablas Hijas (\${incoming.length}) — Naranja</div>
      <div class="rel-list">\${inHtml}</div>
    </div>
    <div>
      <div class="insp-sec-title">Columnas Físicas (\${t.columns.length})</div>
      <table class="col-table">\${colsHtml}</table>
    </div>
  \`;

  inspBody.querySelectorAll('[data-jump]').forEach((el) => {
    el.onclick = () => selectTable(el.dataset.jump, true);
  });

  inspector.classList.remove('closed');
  if (focus) {
    fitToBox(t.x - 120, t.y - 80, t.w + 240, t.h + 160, 40, true);
  }
}

svg.querySelectorAll('.table-node').forEach((node) => {
  node.addEventListener('click', (e) => {
    if (moved) return;
    e.stopPropagation();
    const tn = node.dataset.table;
    if (selectedTable === tn) clearSelection();
    else selectTable(tn, false);
  });
});

viewport.addEventListener('click', (e) => {
  if (moved) return;
  if (!e.target.closest('.table-node')) clearSelection();
});
document.getElementById('inspClose').onclick = clearSelection;
btnClearSel.onclick = clearSelection;
window.addEventListener('keydown', (e) => { if (e.key === 'Escape') clearSelection(); });

// Buscador de tablas y columnas
const searchInput = document.getElementById('searchInput');
const searchResults = document.getElementById('searchResults');
const allTables = Object.values(META.tables);

searchInput.addEventListener('input', () => {
  const q = searchInput.value.trim().toLowerCase();
  if (!q) { searchResults.classList.remove('open'); return; }
  const matches = allTables
    .map((t) => {
      const nameHit = t.name.toLowerCase().includes(q);
      const colHit = t.columns.find((c) => c.name.toLowerCase().includes(q));
      if (!nameHit && !colHit) return null;
      return { t, hint: nameHit ? t.domain.code : 'col: ' + colHit.name.toLowerCase() };
    })
    .filter(Boolean)
    .slice(0, 12);

  if (!matches.length) {
    searchResults.innerHTML = '<div class="search-item"><small>Sin coincidencias</small></div>';
  } else {
    searchResults.innerHTML = matches.map((m) => \`<div class="search-item" data-t="\${m.t.name}"><span>\${m.t.name}</span><small>\${m.hint}</small></div>\`).join('');
    searchResults.querySelectorAll('.search-item[data-t]').forEach((item) => {
      item.onclick = () => {
        searchResults.classList.remove('open');
        searchInput.value = item.dataset.t;
        selectTable(item.dataset.t, true);
      };
    });
  }
  searchResults.classList.add('open');
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('.search-wrap')) searchResults.classList.remove('open');
});

// Exportar SVG vectorial puro
document.getElementById('btnExportSvg').onclick = () => {
  const clone = svg.cloneNode(true);
  clone.removeAttribute('class');
  const styleEl = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  styleEl.textContent = '.fk-edge .fk-path,.fk-edge .fk-marks{opacity:0.5}.fk-edge .fk-label{display:none}';
  clone.insertBefore(styleEl, clone.firstChild);
  const blob = new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'diagrama_fisico_ayni_web.svg';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
};

// Exportar PNG HD (2x resolución)
document.getElementById('btnExportPng').onclick = () => {
  const clone = svg.cloneNode(true);
  const styleEl = document.createElementNS('http://www.w3.org/2000/svg', 'style');
  styleEl.textContent = '.fk-edge .fk-path,.fk-edge .fk-marks{opacity:0.55}.fk-edge .fk-label{display:none}';
  clone.insertBefore(styleEl, clone.firstChild);
  const svgStr = new XMLSerializer().serializeToString(clone);
  const img = new Image();
  const url = URL.createObjectURL(new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' }));
  img.onload = () => {
    const scaleOut = 1.5;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(META.canvasW * scaleOut);
    canvas.height = Math.round(META.canvasH * scaleOut);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#f6f4f0';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    URL.revokeObjectURL(url);
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = 'diagrama_fisico_ayni_web_HD.png';
    a.click();
  };
  img.src = url;
};

// Ajuste inicial al cargar
window.addEventListener('load', () => fitAll(false));
window.addEventListener('resize', () => applyTransform(false));
</script>
</body>
</html>`;

const htmlFile = path.join(outDir, 'diagrama_fisico_ayni_web.html');
fs.writeFileSync(htmlFile, htmlContent, 'utf8');

console.log('Generated SVG:', svgFile, (Buffer.byteLength(buildSvgContent(true)) / 1024).toFixed(1), 'KB');
console.log('Generated HTML:', htmlFile, (Buffer.byteLength(htmlContent) / 1024).toFixed(1), 'KB');
console.log('Canvas size:', CANVAS_W, 'x', CANVAS_H);
console.log('Tables:', Object.keys(pos).length, 'FKs:', routedEdges.length);
