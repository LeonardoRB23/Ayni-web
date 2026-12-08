const {oracledb}=require('../config/db');
const special=['KIT_ABRIGO','KIT_HIGIENE','KIT_SALUD'];
function invalid(message){const e=new Error(message);e.status=400;throw e;}
async function resolveCycle(conn,{shelter,type,campaign,user}){
 const location=await conn.execute('SELECT id_emergencia FROM albergue WHERE id_albergue=:id',{id:shelter});
 const emergency=location.rows[0]?.ID_EMERGENCIA;if(!emergency)invalid('Selecciona un albergue válido.');
 if(special.includes(type)){
  const r=await conn.execute("SELECT id_ciclo FROM ciclo_ayuda WHERE id_ciclo=:id AND id_emergencia=:em AND tipo_ayuda=:tipo AND estado='ABIERTO' AND dia_operativo<=TRUNC(SYSDATE) FOR UPDATE WAIT 5",{id:Number(campaign)||0,em:emergency,tipo:type});
  if(!r.rows.length)invalid('La campaña seleccionada no está abierta para esta emergencia y tipo de ayuda.');
  return r.rows[0].ID_CICLO;
 }
 if(!['RACION_DIARIA','DESAYUNO_OLLA','ALMUERZO_OLLA','CENA_OLLA','SUPLEMENTO_OLLA'].includes(type))invalid('Tipo de ayuda inválido.');
 // Serialize daily creation per emergency; keep the lock until the stock operation commits.
 await conn.execute('SELECT id_emergencia FROM emergencia WHERE id_emergencia=:id FOR UPDATE WAIT 5',{id:emergency});
 const existing=await conn.execute('SELECT id_ciclo,estado FROM ciclo_ayuda WHERE id_emergencia=:em AND tipo_ayuda=:tipo AND dia_operativo=TRUNC(SYSDATE) FOR UPDATE WAIT 5',{em:emergency,tipo:type});
 if(existing.rows.length){if(existing.rows[0].ESTADO!=='ABIERTO')invalid('El ciclo diario de hoy está cerrado.');return existing.rows[0].ID_CICLO;}
 const r=await conn.execute(`INSERT INTO ciclo_ayuda(id_emergencia,codigo_ciclo,tipo_ayuda,dia_operativo,created_by)
 VALUES(:em,:tipo||'-'||TO_CHAR(SYSDATE,'YYYYMMDD'),:tipo,TRUNC(SYSDATE),:usuario) RETURNING id_ciclo INTO :id`,{em:emergency,tipo:type,usuario:user,id:{dir:oracledb.BIND_OUT,type:oracledb.NUMBER}});
 return r.outBinds.id[0];
}
module.exports={resolveCycle,special,invalid};
