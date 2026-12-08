const { query } = require('../config/db');
// Match the eligibility rules used by Oracle's FEFO cursors.
async function availableInventory(type, site) {
  const shelter = type === 'albergue';
  const source = shelter ? `detalle_asignacion lot JOIN detalle_donacion dd ON dd.id_det_donacion=lot.id_det_donacion AND dd.id_acopio=lot.id_acopio AND dd.id_insumo=lot.id_insumo` : 'detalle_donacion lot';
  const donor = shelter ? 'dd' : 'lot';
  return (await query(`SELECT lot.id_insumo,i.nombre,i.apto_olla_comun,u.codigo AS unidad_medida,SUM(lot.cantidad_disponible) AS disponible
    FROM ${source} JOIN insumo i ON i.id_insumo=lot.id_insumo JOIN unidad_medida u ON u.id_unidad=i.id_unidad
    WHERE lot.id_${type}=:site AND lot.cantidad_disponible>0 AND ${donor}.estado_lote='APTO'
      AND (${donor}.fecha_vencimiento IS NULL OR TRUNC(${donor}.fecha_vencimiento)>=TRUNC(SYSDATE))
    GROUP BY lot.id_insumo,i.nombre,i.apto_olla_comun,u.codigo ORDER BY i.nombre`,{site})).rows;
}
async function validateInventory(type,site,items,quantity='cantidad',meal=false) {
  const fail=message=>{const error=new Error(message);error.status=400;throw error;};
  if(!Array.isArray(items)||!items.length)fail('Agrega al menos un suministro disponible.');
  const totals=new Map();
  for(const item of items){const id=Number(item.id_insumo),amount=Number(item[quantity]);if(!Number.isSafeInteger(id)||id<1||!Number.isFinite(amount)||amount<=0)fail('Selecciona un suministro y una cantidad válida.');totals.set(id,(totals.get(id)||0)+amount);}
  const stock=await availableInventory(type,site);
  for(const [id,amount] of totals){const item=stock.find(i=>i.id_insumo===id);if(!item||amount>item.disponible+0.000001||meal&&item.apto_olla_comun!==1)fail('La cantidad solicitada supera el stock disponible o el suministro no es apto para este consumo. Actualiza el inventario.');}
  // Oracle locks and rechecks the lots inside the subsequent transaction.
}
module.exports={availableInventory,validateInventory};
