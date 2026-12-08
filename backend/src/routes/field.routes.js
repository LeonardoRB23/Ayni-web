const express=require('express');
const {query,withTransaction}=require('../config/db');
const {requireAuthStrict}=require('../middleware/auth');
const {allowRoles,shelterFilter,depotFilter,familyFilter,deny}=require('../middleware/scope');
const {availableInventory}=require('../middleware/inventory');
const router=express.Router();
router.use(requireAuthStrict);
router.get('/inventario/:tipo/:id',allowRoles('SUPER_ADMIN','ADMIN','ADMIN_ORG','JEFE_ALBERGUE','GESTOR_ACOPIO'),async(req,res,next)=>{
  try {
    const {tipo}=req.params,id=Number(req.params.id);
    if(!['albergue','acopio'].includes(tipo)||!Number.isSafeInteger(id)||id<1)return deny(res);
    const permitted=req.scope.global || (tipo==='albergue' ? (req.scope.orgAdmin || req.user.rol==='JEFE_ALBERGUE') && req.scope.albergues.includes(id) : (req.scope.orgAdmin || req.user.rol==='GESTOR_ACOPIO') && req.scope.acopios.includes(id));
    if(!permitted)return deny(res);
    res.set('Cache-Control','no-store');res.json({ok:true,data:await availableInventory(tipo,id)});
  }catch(error){next(error);}
});
router.get('/resumen-acopio',allowRoles('SUPER_ADMIN','ADMIN','ADMIN_ORG','GESTOR_ACOPIO'),async(req,res,next)=>{
  try {
    const sites=await query(`SELECT id_acopio,nombre,capacidad_m3,capacidad_max_kg,peso_actual_kg,volumen_actual_m3 FROM punto_acopio WHERE ${depotFilter(req)}`);
    const counts=await query(`SELECT (SELECT COUNT(*) FROM donacion WHERE ${depotFilter(req)} AND estado='RECIBIDA') AS donaciones,
      (SELECT COUNT(*) FROM asignacion_albergue WHERE ${depotFilter(req)} AND estado='EN_TRANSITO') AS guias_en_transito,
      (SELECT COUNT(*) FROM vw_alertas_vencimiento_fefo WHERE tipo_ubicacion='PUNTO_ACOPIO' AND ${depotFilter(req,'id_ubicacion')}) AS alertas FROM dual`);
    const inventory=await Promise.all(sites.rows.map(async site=>({...site,suministros:await availableInventory('acopio',site.id_acopio)})));
    res.json({ok:true,sedes:inventory,kpis:counts.rows[0]});
  }catch(error){next(error);}
});
router.get('/familias',allowRoles('SUPER_ADMIN','ADMIN','ADMIN_ORG','COORDINADOR','EMPADRONADOR','JEFE_ALBERGUE'),async(req,res,next)=>{
  try {
    const q=String(req.query.q||'').trim();
    const result=await query(`SELECT f.id_familia,f.codigo_familia,f.estado_familia,f.puntaje_vulnerabilidad,
      (SELECT MIN(i.nombres||' '||i.apellidos) FROM integrante i WHERE i.id_familia=f.id_familia AND i.es_jefe=1 AND i.estado='ACTIVO') AS representante,
      e.id_albergue,a.nombre AS albergue,e.numero_carpa,e.id_empadronamiento
      FROM familia f JOIN empadronamiento e ON e.id_familia=f.id_familia AND e.estado_empad='ACTIVO'
      JOIN albergue a ON a.id_albergue=e.id_albergue
      WHERE ${shelterFilter(req,'e.id_albergue')}
        AND (:q IS NULL OR INSTR(UPPER(f.codigo_familia),UPPER(:q))>0 OR EXISTS (
          SELECT 1 FROM integrante i WHERE i.id_familia=f.id_familia AND i.estado='ACTIVO' AND (INSTR(i.num_documento,:q)>0 OR INSTR(UPPER(i.nombres||' '||i.apellidos),UPPER(:q))>0)))
      ORDER BY f.puntaje_vulnerabilidad DESC,f.id_familia DESC`,{q:q||null});
    res.json({ok:true,data:result.rows});
  } catch(error){next(error);}
});
router.post('/semaforos/:id',allowRoles('SUPER_ADMIN','ADMIN','ADMIN_ORG','COORDINADOR'),async(req,res,next)=>{
  try {
    if(!['ROJO','NARANJA'].includes(req.body.nivel)) return res.status(400).json({ok:false,error:{title:'Nivel inválido',message:'Seleccione rojo o naranja.'}});
    const changed=await withTransaction(async conn=>{
      const result=await conn.execute(`UPDATE semaforo_insumo SET nivel=:nivel,origen='MANUAL',id_usuario=:usuario,fecha_actualiza=SYSTIMESTAMP,updated_at=SYSTIMESTAMP,version=version+1
        WHERE id_semaforo=:id AND ${shelterFilter(req)}`,{nivel:req.body.nivel,usuario:req.user.id_usuario,id:Number(req.params.id)});
      return result.rowsAffected;
    });
    if(!changed) return deny(res);
    res.json({ok:true,message:'Alerta manual actualizada.'});
  } catch(error){next(error);}
});
router.get('/entregas-hoy',allowRoles('SUPER_ADMIN','ADMIN','ADMIN_ORG','JEFE_ALBERGUE'),async(req,res,next)=>{
  try {
    const result=await query(`SELECT e.id_entrega,f.codigo_familia,e.tipo_entrega,e.fecha_entrega,e.estado
      FROM entrega e JOIN familia f ON f.id_familia=e.id_familia
      WHERE e.fecha_dia=TRUNC(SYSDATE) AND e.estado='VALIDA' AND ${shelterFilter(req,'e.id_albergue')}
      ORDER BY e.fecha_entrega DESC`);
    res.json({ok:true,data:result.rows});
  } catch(error){next(error);}
});

const {special,invalid}=require('../services/cycles');
function emergencyScope(req,column='id_emergencia'){
 return req.scope.global?'1=1':`${column} IN (SELECT id_emergencia FROM albergue WHERE ${shelterFilter(req)})`;
}
router.get('/campanas',allowRoles('SUPER_ADMIN','ADMIN','ADMIN_ORG','COORDINADOR','JEFE_ALBERGUE'),async(req,res,next)=>{
 try {
  const r=await query(`SELECT c.id_ciclo,c.id_emergencia,c.nombre,c.tipo_ayuda,c.estado,TO_CHAR(c.dia_operativo,'YYYY-MM-DD') AS dia_operativo,e.nombre AS emergencia
   FROM ciclo_ayuda c JOIN emergencia e ON e.id_emergencia=c.id_emergencia
   WHERE c.tipo_ayuda IN ('KIT_ABRIGO','KIT_HIGIENE','KIT_SALUD') AND ${emergencyScope(req,'c.id_emergencia')}
   ${req.user.rol==='JEFE_ALBERGUE'?"AND c.estado='ABIERTO' AND c.dia_operativo<=TRUNC(SYSDATE)":''} ORDER BY c.dia_operativo DESC,c.id_ciclo DESC`);
  const date=await query("SELECT TO_CHAR(SYSDATE,'YYYY-MM-DD') AS hoy FROM dual");
  res.json({ok:true,data:r.rows,hoy:date.rows[0].hoy});
 }catch(e){next(e);}
});
router.post('/campanas',allowRoles('SUPER_ADMIN','ADMIN','ADMIN_ORG','COORDINADOR'),async(req,res,next)=>{
 try {
  const b=req.body;if(!special.includes(b.tipo_ayuda)||typeof b.nombre!=='string'||!b.nombre.trim()||b.nombre.trim().length>150)invalid('Indica el nombre y el tipo de campaña.');
  const allowed=await query(`SELECT id_emergencia FROM emergencia WHERE id_emergencia=:id AND estado<>'CERRADA' AND ${emergencyScope(req)}`,{id:Number(b.id_emergencia)});
  if(!allowed.rows.length)return deny(res);
  const id=await withTransaction(async(conn,oracle)=>{
   await conn.execute('SELECT id_emergencia FROM emergencia WHERE id_emergencia=:id FOR UPDATE WAIT 5',{id:Number(b.id_emergencia)});
   const duplicate=await conn.execute('SELECT id_ciclo FROM ciclo_ayuda WHERE id_emergencia=:id AND tipo_ayuda=:tipo AND dia_operativo=TRUNC(SYSDATE)',{id:Number(b.id_emergencia),tipo:b.tipo_ayuda});
   if(duplicate.rows.length)invalid('Ya existe una campaña de este tipo para hoy en esta emergencia.');
   const r=await conn.execute(`INSERT INTO ciclo_ayuda(id_emergencia,codigo_ciclo,nombre,tipo_ayuda,dia_operativo,created_by)
    VALUES(:em,:tipo||'-'||TO_CHAR(SYSDATE,'YYYYMMDD'),:nombre,:tipo,TRUNC(SYSDATE),:usuario) RETURNING id_ciclo INTO :id`,{em:Number(b.id_emergencia),tipo:b.tipo_ayuda,nombre:b.nombre.trim(),usuario:req.user.id_usuario,id:{dir:oracle.BIND_OUT,type:oracle.NUMBER}});
   return r.outBinds.id[0];
  });res.status(201).json({ok:true,id,message:'Campaña abierta.'});
 }catch(e){next(e);}
});
router.post('/campanas/:id/cerrar',allowRoles('SUPER_ADMIN','ADMIN','ADMIN_ORG','COORDINADOR'),async(req,res,next)=>{
 try {
  const n=await withTransaction(async conn=>(await conn.execute(`UPDATE ciclo_ayuda SET estado='CERRADO',updated_at=SYSTIMESTAMP
    WHERE id_ciclo=:id AND estado='ABIERTO' AND tipo_ayuda IN ('KIT_ABRIGO','KIT_HIGIENE','KIT_SALUD') AND ${emergencyScope(req)}`,{id:Number(req.params.id)})).rowsAffected);
  if(!n)return deny(res,'La campaña no está abierta o no pertenece a tu zona.');
  res.json({ok:true,message:'Campaña cerrada.'});
 }catch(e){next(e);}
});
module.exports=router;
