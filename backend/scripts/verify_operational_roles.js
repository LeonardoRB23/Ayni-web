const assert=require('node:assert/strict'),db=require('../src/config/db');
(async()=>{const pool=await db.initPool(),conn=await pool.getConnection();let server;
try{
 db.query=async(sql,b={},opts={})=>{const r=await conn.execute(sql,b,opts);return {rows:(r.rows||[]).map(db.normalizeRowKeys),rowsAffected:r.rowsAffected,outBinds:r.outBinds};};db.withTransaction=async(fn)=>fn(conn,db.oracledb);
 const token=require('../src/middleware/auth').issueToken((await db.query('SELECT * FROM usuario WHERE id_usuario=1')).rows[0]);server=require('../src/server').app.listen(0);await new Promise(r=>server.once('listening',r));
 async function req(path,body,t=token){let r=await fetch('http://localhost:'+server.address().port+'/api'+path,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',Authorization:'Bearer '+t},body:body?JSON.stringify(body):undefined});return {status:r.status,...await r.json()};}
 let org=await req('/admin/organizaciones',{ruc:'20999999871',nombre:'Organizacion temporal QA',tipo:'ONG',email:'qa@example.org'});assert.equal(org.status,201,JSON.stringify(org));
 let found=await req('/usuarios/buscar-operativos?q=ana');assert.equal(found.status,200);assert.ok(found.usuarios.length<=3);
 let u=await req('/admin/usuarios',{id_organizacion:org.id,tipo_documento:'DNI',num_documento:'99998761',nombres:'Prueba',apellidos:'Temporal',email:'test.rollback@ayni.pe',rol:'EMPADRONADOR'});assert.equal(u.status,201,JSON.stringify(u));
 let login=await req('/auth/login',{email:'test.rollback@ayni.pe',password:'Ayni99998761'});assert.equal(login.status,200,JSON.stringify(login));assert.equal(login.user.id_organizacion,org.id);assert.equal(login.user.requiere_cambio_clave,1);assert.equal((await req('/catalogs/maestros',null,login.token)).status,403);
 let change=await req('/auth/cambiar-clave',{actual:'Ayni99998761',nueva:'MiNuevaClave2026!'},login.token);assert.equal(change.status,200,JSON.stringify(change));assert.equal((await req('/catalogs/maestros',null,change.token)).status,200);assert.equal((await req('/auth/me',null,login.token)).status,401);
 let a=await req('/admin/asignaciones',{id_usuario:u.id,id_albergue:1,fecha_desde:'2026-01-01T00:00:00Z',fecha_hasta:'2027-01-01T00:00:00Z'});assert.equal(a.status,201,JSON.stringify(a));
 let cat=await req('/catalogs/maestros',null,change.token);assert.deepEqual(cat.albergues.map(x=>x.id_albergue),[1]);
 let trace=(await db.query('SELECT codigo_acta FROM vw_trazabilidad_donacion_fefo FETCH FIRST 1 ROW ONLY')).rows[0];let result=await req('/public/trazabilidad',{consulta:trace.codigo_acta});assert.equal(result.status,200,JSON.stringify(result));assert.ok(result.lotes.length);assert.ok(!JSON.stringify(result).includes('num_documento'));

 const geo=(await db.query('SELECT id_distrito FROM distrito FETCH FIRST 1 ROW ONLY')).rows[0].id_distrito;
 let emergency=await req('/admin/emergencias',{nombre:'Verificacion temporal',tipo_fenomeno:'SISMO',id_distrito:geo,fecha_inicio:'2026-11-26',nivel_afectacion:'LEVE',latitud:-12,longitud:-77});assert.equal(emergency.status,201,JSON.stringify(emergency));
 let shelter=await req('/admin/albergues',{id_emergencia:emergency.id,id_organizacion:1,id_distrito:geo,nombre:'Sede temporal',direccion:'Prueba',latitud:-12,longitud:-77,capacidad_maxima:100,capacidad_almacen_m3:100,capacidad_almacen_kg:1000,tiene_olla_comun:true});assert.equal(shelter.status,201,JSON.stringify(shelter));
 let depot=await req('/admin/acopios',{id_organizacion:1,id_distrito:geo,nombre:'Acopio temporal',direccion:'Prueba',latitud:-12,longitud:-77,tipo_punto:'LOCAL',capacidad_m3:100,capacidad_max_kg:1000});assert.equal(depot.status,201,JSON.stringify(depot));
 const coord=require('../src/middleware/auth').issueToken((await db.query('SELECT * FROM usuario WHERE id_usuario=2')).rows[0]);
 let families=await req('/operaciones/familias',null,coord);assert.equal(families.status,200);assert.ok(families.data.every(f=>f.id_albergue===1));
 assert.equal((await req('/admin/catalogos',null,coord)).status,403);
 const other=(await db.query("SELECT id_familia FROM empadronamiento WHERE id_albergue=7 AND estado_empad='ACTIVO' FETCH FIRST 1 ROW ONLY")).rows[0];
 if(other)assert.equal((await req('/catalogs/familias/'+other.id_familia+'/integrantes',null,coord)).status,403);

 let enrolled=await req('/transactions/damnificados/empadronar',{id_distrito_origen:geo,direccion_origen:'Prueba',condicion_vivienda:'AFECTADA',id_albergue:shelter.id,tipo_registro:'INDIVIDUAL_PROVISIONAL',integrantes:[{tipo_documento:'INDOCUMENTADO_TEMP',num_documento:null,nombres:'Prueba',apellidos:'Temporal',fecha_nacimiento:'1990-01-01',sexo:'F',nacionalidad:'VE',parentesco:'JEFE',es_jefe:1}]});assert.equal(enrolled.status,201,JSON.stringify(enrolled));assert.equal(enrolled.familia.estado_familia,'PROVISIONAL');
 let member=(await db.query('SELECT nacionalidad,num_documento,es_receptor_autorizado FROM integrante WHERE id_familia=:id',{id:enrolled.familia.id_familia})).rows[0];assert.equal(member.nacionalidad,'VE');assert.equal(member.num_documento,null);assert.equal(member.es_receptor_autorizado,1);
 let sem=(await db.query('SELECT id_semaforo FROM semaforo_insumo WHERE id_albergue=1 FETCH FIRST 1 ROW ONLY')).rows[0];assert.equal((await req('/operaciones/semaforos/'+sem.id_semaforo,{nivel:'ROJO'},coord)).status,200);

 const {resolveCycle}=require('../src/services/cycles');
 const daily=await resolveCycle(conn,{shelter:shelter.id,type:'RACION_DIARIA',user:1});
 assert.equal(await resolveCycle(conn,{shelter:shelter.id,type:'RACION_DIARIA',user:1}),daily);
 const lunch=await resolveCycle(conn,{shelter:shelter.id,type:'ALMUERZO_OLLA',user:1});assert.notEqual(lunch,daily);
 const supplement=await resolveCycle(conn,{shelter:shelter.id,type:'SUPLEMENTO_OLLA',user:1});assert.notEqual(supplement,lunch);
 let campaign=await req('/operaciones/campanas',{id_emergencia:emergency.id,nombre:'Kit de abrigo - Prueba',tipo_ayuda:'KIT_ABRIGO'});assert.equal(campaign.status,201,JSON.stringify(campaign));
 assert.equal(await resolveCycle(conn,{shelter:shelter.id,type:'KIT_ABRIGO',campaign:campaign.id,user:1}),campaign.id);
 await assert.rejects(()=>resolveCycle(conn,{shelter:shelter.id,type:'KIT_SALUD',campaign:campaign.id,user:1}),e=>e.status===400);
 assert.equal((await req('/operaciones/campanas/'+campaign.id+'/cerrar',{})).status,200);
 await assert.rejects(()=>resolveCycle(conn,{shelter:shelter.id,type:'KIT_ABRIGO',campaign:campaign.id,user:1}),e=>e.status===400);
 assert.equal((await req('/operaciones/campanas',{id_emergencia:emergency.id,nombre:'Fuera de zona',tipo_ayuda:'KIT_SALUD'},coord)).status,403);
 const blanket=(await db.query('SELECT id_insumo FROM insumo WHERE activo=1 AND es_perecible=0 FETCH FIRST 1 ROW ONLY')).rows[0];
 let donation=await req('/transactions/logistica/donaciones',{id_acopio:depot.id,id_donante:1,lotes:[{id_insumo:blanket.id_insumo,nro_lote:'TEST-NULL-EXPIRY',fecha_vencimiento:'2000-01-01',cantidad:1}]});assert.equal(donation.status,201,JSON.stringify(donation));
 const noExpiry=(await db.query('SELECT fecha_vencimiento FROM detalle_donacion WHERE id_donacion=:id',{id:donation.id_donacion})).rows;assert.equal(noExpiry[0].fecha_vencimiento,null);
 const perishable=(await db.query('SELECT dd.id_det_donacion FROM detalle_donacion dd JOIN insumo i ON i.id_insumo=dd.id_insumo WHERE i.es_perecible=1 FETCH FIRST 1 ROW ONLY')).rows[0];
 await assert.rejects(()=>conn.execute('UPDATE detalle_donacion SET fecha_vencimiento=NULL WHERE id_det_donacion=:id',{id:perishable.id_det_donacion}),e=>e.errorNum===20006);
 await assert.rejects(()=>conn.execute("UPDATE detalle_donacion SET fecha_vencimiento=TRUNC(SYSDATE)-1 WHERE id_det_donacion=:id",{id:perishable.id_det_donacion}),e=>e.errorNum===20006);

 const food=(await db.query('SELECT id_insumo FROM insumo WHERE activo=1 AND apto_olla_comun=1 FETCH FIRST 1 ROW ONLY')).rows[0];
 let foodDonation=await req('/transactions/logistica/donaciones',{id_acopio:depot.id,id_donante:1,lotes:[{id_insumo:food.id_insumo,nro_lote:'TEST-DAILY',fecha_vencimiento:'2099-12-31',cantidad:10}]});assert.equal(foodDonation.status,201,JSON.stringify(foodDonation));
 let dispatch=await req('/transactions/logistica/despachos-fefo',{id_acopio:depot.id,id_albergue:shelter.id,items:[{id_insumo:food.id_insumo,cantidad_solicitada:10}]});assert.equal(dispatch.status,201,JSON.stringify(dispatch));
 let receive=await req('/transactions/logistica/confirmar-recepcion',{id_asignacion:dispatch.id_asignacion,recepciones:dispatch.tramos_fefo.map(t=>({id_det_asignacion:t.id_det_asignacion,cantidad_recibida:t.cantidad_enviada}))});assert.equal(receive.status,200,JSON.stringify(receive));
 let meal=await req('/transactions/distribucion/olla-comun',{id_albergue:shelter.id,turno_olla:'ALMUERZO',raciones_preparadas:1,items:[{id_insumo:food.id_insumo,cantidad:1}]});assert.equal(meal.status,201,JSON.stringify(meal));
 assert.equal((await db.query('SELECT id_ciclo FROM consumo_interno WHERE id_consumo=:id',{id:meal.id_consumo})).rows[0].id_ciclo,lunch);
 const receptor=(await db.query('SELECT id_integrante FROM integrante WHERE id_familia=:id AND es_receptor_autorizado=1',{id:enrolled.familia.id_familia})).rows[0];
 let delivery=await req('/transactions/distribucion/entregas-familiares',{id_empadronamiento:enrolled.id_empadronamiento,id_integrante_receptor:receptor.id_integrante,tipo_entrega:'RACION_DIARIA',items:[{id_insumo:food.id_insumo,cantidad:1}]});assert.equal(delivery.status,201,JSON.stringify(delivery));
 assert.equal((await db.query('SELECT id_ciclo FROM entrega WHERE id_entrega=:id',{id:delivery.id_entrega})).rows[0].id_ciclo,daily);
 let variant=await req('/transactions/insumos',{id_base:food.id_insumo,marca:'Marca temporal QA'});assert.equal(variant.status,201,JSON.stringify(variant));
 const repeated=await req('/transactions/insumos',{id_base:food.id_insumo,marca:'  MARCA   temporal QA  '});assert.equal(repeated.id_insumo,variant.id_insumo);
 const invalidBrand=await req('/transactions/insumos',{id_base:food.id_insumo,marca:'123!!!'});assert.equal(invalidBrand.status,400);
 const v=(await db.query('SELECT id_categoria,id_unidad,es_perecible FROM insumo WHERE id_insumo=:id',{id:variant.id_insumo})).rows[0];const original=(await db.query('SELECT id_categoria,id_unidad,es_perecible FROM insumo WHERE id_insumo=:id',{id:food.id_insumo})).rows[0];assert.deepEqual(v,original);
 console.log('PASS actual meal and daily delivery without client cycle IDs, FEFO inventory transaction');
 console.log('PASS daily reuse, lunch/supplement, named campaigns, closure, scope, nonperishable NULL, Oracle expiration validation');
 console.log('PASS: enrollment without document, nationality, provisional family, authorized head and manual alert');
 console.log('PASS: emergency and site creation, coordinator scope and cross-site denial');
 console.log('PASS: user creation, forced password change, token revocation, dated assignment, scope, public trace');
}catch(e){console.error(e);process.exitCode=1;}finally{await conn.rollback();await conn.close();if(server)server.close();await db.closePool();}})();
