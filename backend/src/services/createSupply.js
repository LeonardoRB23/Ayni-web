const { createHash } = require('node:crypto');

function invalid(message, status = 400) {
  throw Object.assign(new Error(message), { status, statusCode:status, title:message });
}

function catalogText(value, limit, label) {
  const text = typeof value === 'string' ? value.normalize('NFC').trim().replace(/\s+/gu, ' ') : '';
  if (!/[\p{L}\p{N}]/u.test(text) || Buffer.byteLength(text) > limit || /\p{C}/u.test(text)) {
    invalid('Revisa el campo «' + label + '».');
  }
  return text;
}

async function createSupply(conn, oracle, input, user, reuse = false) {
  const nombre = catalogText(input.nombre, 150, 'Nombre del producto');
  const presentacion = catalogText(input.presentacion, 80, 'Presentación');
  const { id_categoria, id_unidad, volumen_m3, stock_max_def, es_perecible, apto_olla_comun } = input;
  if (![id_categoria, id_unidad].every(id => Number.isSafeInteger(id) && id > 0)) invalid('Selecciona una categoría y una unidad.');
  if (![es_perecible, apto_olla_comun].every(flag => [0, 1].includes(flag))) invalid('Revisa los datos de uso y vencimiento.');
  if (!(Number.isFinite(volumen_m3) && volumen_m3 >= 0.0001 && volumen_m3 <= 9999.9999 && Number(volumen_m3.toFixed(4)) === volumen_m3)) invalid('Indica el volumen por unidad con hasta cuatro decimales.');
  if (!(Number.isFinite(stock_max_def) && stock_max_def > 0 && stock_max_def <= 9999999999.99 && Number(stock_max_def.toFixed(2)) === stock_max_def)) invalid('Indica un stock máximo positivo con hasta dos decimales.');

  const active = await conn.execute(`SELECT c.id_categoria FROM categoria_insumo c, unidad_medida u
    WHERE c.id_categoria=:id_categoria AND u.id_unidad=:id_unidad AND c.activo=1 AND u.activo=1
    FOR UPDATE OF c.activo,u.activo`, { id_categoria, id_unidad });
  if (!active.rows.length) invalid('La categoría o la unidad ya no está disponible.');
  const existing = await conn.execute(`SELECT id_insumo,activo,id_unidad,id_categoria,es_perecible,apto_olla_comun,volumen_m3,stock_max_def FROM insumo
    WHERE NLSSORT(nombre,'NLS_SORT=BINARY_AI')=NLSSORT(:nombre,'NLS_SORT=BINARY_AI')
    AND NLSSORT(presentacion,'NLS_SORT=BINARY_AI')=NLSSORT(:presentacion,'NLS_SORT=BINARY_AI')`, {nombre, presentacion});
  if (reuse && existing.rows.length) {
    const item = existing.rows[0];
    if (item.ACTIVO && item.ID_UNIDAD === id_unidad && item.ID_CATEGORIA === id_categoria &&
        item.ES_PERECIBLE === es_perecible && item.APTO_OLLA_COMUN === apto_olla_comun &&
        item.VOLUMEN_M3 === volumen_m3 && item.STOCK_MAX_DEF === stock_max_def) return item.ID_INSUMO;
    invalid('Ya existe un producto con ese nombre y presentación, pero sus datos son distintos. Revisa la presentación.', 409);
  }
  if (existing.rows.length) invalid('Esta presentación ya está registrada. Busca el producto en el catálogo.', 409);
  const key = JSON.stringify([nombre, presentacion]).normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const sku = 'INS-' + createHash('sha256').update(key).digest('hex').slice(0,26);
  try {
    const result = await conn.execute(`INSERT INTO insumo
      (sku,id_categoria,id_unidad,nombre,presentacion,es_perecible,apto_olla_comun,volumen_m3,stock_max_def,created_by)
      VALUES (:sku,:id_categoria,:id_unidad,:nombre,:presentacion,:es_perecible,:apto_olla_comun,:volumen_m3,:stock_max_def,:usuario)
      RETURNING id_insumo INTO :id`, {
      sku, id_categoria, id_unidad, nombre, presentacion,
      es_perecible, apto_olla_comun, volumen_m3, stock_max_def, usuario:user, id:{dir:oracle.BIND_OUT,type:oracle.NUMBER}
    });
    return result.outBinds.id[0];
  } catch (error) {
    if (error.errorNum === 1) invalid('Esta presentación ya está registrada. Busca el producto en el catálogo.', 409);
    throw error;
  }
}

module.exports = { createSupply };
