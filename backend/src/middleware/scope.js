const { query } = require('../config/db');

const legacyRoles = {
  PROMOTOR: 'EMPADRONADOR',
  ALMACENERO: 'GESTOR_ACOPIO',
  ENCARGADO: 'JEFE_ALBERGUE',
  // Roles fusionados al pasar de 7 a 5 roles
  ADMIN: 'SUPER_ADMIN',
  COORDINADOR: 'ADMIN_ORG'
};

const normalizeRole = (role) => legacyRoles[role] || role;
const isSuperAdmin = (role) => normalizeRole(role) === 'SUPER_ADMIN';
const isOrgAdmin = (role) => normalizeRole(role) === 'ADMIN_ORG';
const isAnyAdmin = (role) => isSuperAdmin(role) || isOrgAdmin(role);

const activeAssignment =
  'ao.activo = 1 AND ao.fecha_desde <= SYSDATE AND (ao.fecha_hasta IS NULL OR ao.fecha_hasta >= SYSDATE)';

async function loadScope(user) {
  const rol = normalizeRole(user.rol);
  const global = isSuperAdmin(rol);
  const orgAdmin = isOrgAdmin(rol);
  const orgId = Number(user.id_organizacion);

  if (orgAdmin) {
    const [shelters, depots] = await Promise.all([
      query(
        'SELECT id_albergue, nombre AS nombre_albergue FROM albergue WHERE id_organizacion = :org AND eliminado = 0',
        { org: orgId }
      ),
      query(
        'SELECT id_acopio, nombre AS nombre_acopio FROM punto_acopio WHERE id_organizacion = :org AND eliminado = 0',
        { org: orgId }
      )
    ]);
    return {
      global: false,
      orgAdmin: true,
      orgId,
      rol,
      asignaciones: [
        ...shelters.rows.map((s) => ({ id_albergue: s.id_albergue, nombre_albergue: s.nombre_albergue, id_acopio: null, nombre_acopio: null })),
        ...depots.rows.map((d) => ({ id_albergue: null, nombre_albergue: null, id_acopio: d.id_acopio, nombre_acopio: d.nombre_acopio }))
      ],
      albergues: shelters.rows.map((s) => s.id_albergue),
      acopios: depots.rows.map((d) => d.id_acopio)
    };
  }

  const assignments = await query(
    `SELECT ao.id_asig_operador, ao.id_albergue, ao.id_acopio, al.nombre AS nombre_albergue, pa.nombre AS nombre_acopio
       FROM asignacion_operador ao
       LEFT JOIN albergue al ON al.id_albergue = ao.id_albergue
       LEFT JOIN punto_acopio pa ON pa.id_acopio = ao.id_acopio
      WHERE ao.id_usuario = :id AND ${activeAssignment}`,
    { id: user.id_usuario }
  );

  let asignaciones = assignments.rows;
  let albergues = asignaciones.map((a) => a.id_albergue).filter(Boolean);
  const acopios = asignaciones.map((a) => a.id_acopio).filter(Boolean);

  // Si un EMPADRONADOR aún no tiene un turno vigente explícito, puede empadronar en los albergues activos de su organización
  if (rol === 'EMPADRONADOR' && albergues.length === 0) {
    const orgShelters = await query(
      "SELECT id_albergue, nombre AS nombre_albergue FROM albergue WHERE id_organizacion = :org AND eliminado = 0 AND estado <> 'CERRADO' ORDER BY id_albergue",
      { org: orgId }
    );
    if (orgShelters.rows.length > 0) {
      albergues = orgShelters.rows.map((s) => s.id_albergue);
      asignaciones = orgShelters.rows.map((s) => ({
        id_asig_operador: null,
        id_albergue: s.id_albergue,
        id_acopio: null,
        nombre_albergue: s.nombre_albergue,
        nombre_acopio: null
      }));
    }
  }

  return {
    global,
    orgAdmin: false,
    orgId,
    rol,
    asignaciones,
    albergues,
    acopios
  };
}

function idFilter(column, ids) {
  const safe = [...new Set(ids)].map(Number).filter(Number.isSafeInteger);
  return safe.length ? `${column} IN (${safe.join(',')})` : '1 = 0';
}

function orgFilter(req, column = 'id_organizacion') {
  if (req.scope.global) return '1 = 1';
  return `${column} = ${Number(req.user.id_organizacion)}`;
}

// demand = true: Red Humanitaria (lectura global de albergues activos y semáforos para despachos inter-org)
// demand = false: Gestión privada (estrictamente su organización o sede asignada)
function shelterFilter(req, column = 'id_albergue', demand = false) {
  if (req.scope.global) return '1 = 1';
  if (demand && (req.scope.orgAdmin || req.user.rol === 'GESTOR_ACOPIO')) return '1 = 1';
  if (req.scope.orgAdmin) {
    return `${column} IN (SELECT id_albergue FROM albergue WHERE id_organizacion = ${Number(req.user.id_organizacion)} AND eliminado = 0)`;
  }
  return idFilter(column, req.scope.albergues);
}

function depotFilter(req, column = 'id_acopio') {
  if (req.scope.global) return '1 = 1';
  if (req.scope.orgAdmin) {
    return `${column} IN (SELECT id_acopio FROM punto_acopio WHERE id_organizacion = ${Number(req.user.id_organizacion)} AND eliminado = 0)`;
  }
  return idFilter(column, req.scope.acopios);
}

function familyFilter(req, column = 'id_familia') {
  if (req.scope.global) return '1 = 1';
  return `${column} IN (SELECT ep.id_familia FROM empadronamiento ep WHERE ep.estado_empad = 'ACTIVO' AND ${shelterFilter(req, 'ep.id_albergue')})`;
}

function deny(res, message = 'Esta operación no corresponde a su rol, organización o sede vigente.') {
  return res.status(403).json({
    ok: false,
    error: { title: 'Acceso restringido', message }
  });
}

function allowRoles(...roles) {
  return (req, res, next) => (roles.includes(req.user.rol) ? next() : deny(res));
}

module.exports = {
  normalizeRole,
  isSuperAdmin,
  isOrgAdmin,
  isAnyAdmin,
  loadScope,
  idFilter,
  orgFilter,
  shelterFilter,
  depotFilter,
  familyFilter,
  deny,
  allowRoles,
  activeAssignment
};
