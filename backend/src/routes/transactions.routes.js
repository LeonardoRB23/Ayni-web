const {resolveCycle}=require('../services/cycles');
const {createSupply}=require('../services/createSupply');
const express = require('express');
const {validateInventory}=require('../middleware/inventory');
const { withTransaction, query } = require('../config/db');
const { requireAuthStrict } = require('../middleware/auth');

const { depotFilter } = require('../middleware/scope');
const router = express.Router();
const { authorizeOperation, nextCode } = require('../middleware/operations');
router.use(requireAuthStrict, authorizeOperation);

router.get('/logistica/donaciones', async (req, res, next) => {
  try {
    const result = await query(`
      SELECT d.id_donacion, d.codigo_acta, d.fecha_registro, d.estado, n.nombre AS donante, a.nombre AS acopio
      FROM donacion d JOIN donante n ON n.id_donante = d.id_donante
      JOIN punto_acopio a ON a.id_acopio = d.id_acopio
      WHERE ${depotFilter(req, 'd.id_acopio')}
      ORDER BY d.id_donacion DESC FETCH FIRST 4 ROWS ONLY
    `);
    res.json({ ok: true, data: result.rows });
  } catch (error) { next(error); }
});

router.post('/insumos',async(req,res,next)=>{
 try {
  if (req.body.modo === 'producto') {
    const id = await withTransaction((conn, oracle) => createSupply(conn, oracle, req.body, req.user.id_usuario));
    return res.status(201).json({ok:true, id_insumo:id});
  }
  const {id_base}=req.body;
  const marca=typeof req.body.marca==='string' ? req.body.marca.normalize('NFKC').trim().replace(/\s+/gu,' ') : '';
  if(!Number.isSafeInteger(Number(id_base)) || !/^[\p{L}\p{N}][\p{L}\p{N} .&’'()-]{0,59}$/u.test(marca) || !/\p{L}/u.test(marca))
    return res.status(400).json({ok:false,error:{title:'Revisa la marca',message:'Escribe la marca del envase, con al menos una letra y hasta 60 caracteres.'}});
  const id=await withTransaction(async(conn,oracle)=>{
   const base=await conn.execute("SELECT * FROM insumo WHERE id_insumo=:id AND activo=1 AND sku NOT LIKE 'VAR-%' FOR UPDATE WAIT 5",{id:Number(id_base)});
   if(!base.rows.length){const e=new Error('Selecciona un producto de referencia del catálogo.');e.status=400;throw e;}
   const b=base.rows[0];
   const clean=text=>text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
   const sku='VAR-'+require('node:crypto').createHash('sha256').update(b.SKU+'|'+clean(marca)).digest('hex').slice(0,26);
   const existing=await conn.execute('SELECT id_insumo FROM insumo WHERE sku=:sku AND activo=1',{sku});
   if(existing.rows.length)return existing.rows[0].ID_INSUMO;
   // Use the catalog type, even when the reference name contains a specific brand.
   const types={
     'ALM-ARR':'Arroz','ALM-ATU':'Atún','ALM-FID':'Fideos','ALM-MEN':'Lentejas','ALM-ACE':'Aceite vegetal',
     'ALM-LEC':'Leche evaporada','ALM-AVE':'Avena','ALM-AZU':'Azúcar','ALM-SAL':'Sal','ALM-GAL':'Galletas',
     'AGU-BOT':'Agua mineral','AGU-BID':'Agua en bidón','AGU-PAS':'Pastillas purificadoras',
     'ABR-FRA':'Frazada','ABR-COL':'Colchón','ABR-CAR':'Carpa familiar','ABR-SAB':'Juego de sábanas',
     'HIG-KIT':'Kit de aseo','HIG-JAB':'Jabón','HIG-PAP':'Papel higiénico','HIG-PAN':'Pañales','HIG-PAS':'Pasta dental',
     'MED-ALC':'Alcohol medicinal','MED-BOT':'Botiquín','MED-PAR':'Paracetamol'
   };
   const nombre=(types[b.SKU.split('-').slice(0,2).join('-')] || b.NOMBRE)+' · '+marca;
   if(Buffer.byteLength(nombre)>150){const e=new Error('La marca es demasiado larga.');e.status=400;throw e;}
   const r=await conn.execute(`INSERT INTO insumo(sku,id_categoria,id_unidad,nombre,presentacion,es_perecible,apto_olla_comun,volumen_m3,umbral_crit_100p,umbral_min_100p,stock_max_def,created_by)
    VALUES(:sku,:categoria,:unidad,:nombre,:presentacion,:perecible,:olla,:volumen,:critico,:minimo,:maximo,:usuario) RETURNING id_insumo INTO :id`,
    {sku,categoria:b.ID_CATEGORIA,unidad:b.ID_UNIDAD,nombre,presentacion:b.PRESENTACION,perecible:b.ES_PERECIBLE,olla:b.APTO_OLLA_COMUN,volumen:b.VOLUMEN_M3,critico:b.UMBRAL_CRIT_100P,minimo:b.UMBRAL_MIN_100P,maximo:b.STOCK_MAX_DEF,usuario:req.user.id_usuario,id:{dir:oracle.BIND_OUT,type:oracle.NUMBER}});
   return r.outBinds.id[0];
  });res.status(201).json({ok:true,id_insumo:id});
 }catch(e){next(e);}
});
router.post('/donantes', async (req, res, next) => {
  try {
    const { nombre, tipo_donante = 'PERSONA', tipo_documento = 'DNI', num_documento, telefono = null, email = null } = req.body;
    if (!['PERSONA','EMPRESA','ONG','ESTADO','COOPERACION_INT'].includes(tipo_donante) || !nombre?.trim() || !num_documento?.trim() || !['DNI','RUC','CE','PASAPORTE','CODIGO_INT'].includes(tipo_documento) ||
        (tipo_documento === 'DNI' && !/^\d{8}$/.test(num_documento)) ||
        (tipo_documento === 'RUC' && !/^\d{11}$/.test(num_documento))) {
      return res.status(400).json({ ok: false, error: { title: 'Datos incompletos', message: 'Ingrese nombre y documento válido del donante.' } });
    }
    const id = await withTransaction(async (conn, oracle) => {
      await conn.execute('LOCK TABLE donante IN EXCLUSIVE MODE WAIT 5');
      const existing = await conn.execute('SELECT id_donante FROM donante WHERE tipo_documento = :tipo AND num_documento = :numero AND eliminado = 0', { tipo: tipo_documento, numero: num_documento.trim() });
      if (existing.rows.length) return existing.rows[0].ID_DONANTE;
      const result = await conn.execute(
        'INSERT INTO donante (tipo_donante, tipo_documento, num_documento, nombre, telefono, email, created_by) VALUES (:clase, :tipo, :numero, :nombre, :telefono, :email, :usuario) RETURNING id_donante INTO :id',
        { clase: tipo_donante, tipo: tipo_documento, numero: num_documento.trim(), nombre: nombre.trim(), telefono, email, usuario: req.user.id_usuario, id: { dir: oracle.BIND_OUT, type: oracle.NUMBER } });
      return result.outBinds.id[0];
    });
    res.status(201).json({ ok: true, id_donante: id });
  } catch (error) { next(error); }
});

/**
 * 1. POST /api/transactions/logistica/donaciones
 * Invoca: pkg_logistica_macro.sp_registrar_donacion_acta
 */
router.post('/logistica/donaciones', async (req, res, next) => {
  try {
    const {
      codigo_acta,
      id_donante,
      id_acopio,
      modalidad_entrega = 'DEJA_EN_ACOPIO',
      id_emergencia_destino = null,
      id_albergue_destino = null,
      id_usuario_recibe,
      observaciones = null,
      lotes = [],
      clave_idempot = null
    } = req.body;

    if (!Array.isArray(lotes) || !lotes.length || lotes.some(l => !Number.isFinite(Number(l.cantidad)) || Number(l.cantidad) <= 0 || (!l.producto && !Number.isInteger(Number(l.id_insumo))))) {
      return res.status(400).json({ ok: false, error: { title: 'Revise los insumos', message: 'Agregue al menos un insumo con cantidad mayor que cero.' } });
    }
    const idUsuarioOp = Number(req.user.id_usuario);

    const id_donacion = await withTransaction(async (conn, oracledb) => {
      // Excepción en campo: donación recibida en puerta de albergue (DIRECTA_ALBERGUE)
      // Vincula automáticamente al punto_acopio principal / RECEPCION_DIRECTA de la organización dueña del albergue
      let resolvedAcopio = id_acopio ? Number(id_acopio) : null;
      let resolvedEmergencia = id_emergencia_destino ? Number(id_emergencia_destino) : null;
      let resolvedAlbergue = id_albergue_destino ? Number(id_albergue_destino) : null;

      if (String(modalidad_entrega) === 'DIRECTA_ALBERGUE' && resolvedAlbergue) {
        const albRes = await conn.execute(
          `SELECT id_albergue, id_emergencia, id_organizacion, id_distrito, nombre, direccion, latitud, longitud
             FROM albergue
            WHERE id_albergue = :id AND eliminado = 0`,
          { id: resolvedAlbergue }
        );
        const alb = albRes.rows[0];
        if (!alb) {
          throw Object.assign(new Error('El albergue destino seleccionado no existe.'), { status: 400 });
        }
        resolvedEmergencia = Number(alb.ID_EMERGENCIA);

        if (!resolvedAcopio || req.user.rol === 'JEFE_ALBERGUE') {
          const depotRes = await conn.execute(
            `SELECT id_acopio
               FROM punto_acopio
              WHERE id_organizacion = :org
                AND eliminado = 0
                AND estado <> 'CERRADO'
              ORDER BY CASE tipo_punto WHEN 'RECEPCION_DIRECTA' THEN 0 WHEN 'CENTRAL' THEN 1 ELSE 2 END, id_acopio ASC
              FETCH FIRST 1 ROWS ONLY`,
            { org: Number(alb.ID_ORGANIZACION) }
          );
          if (depotRes.rows.length) {
            resolvedAcopio = Number(depotRes.rows[0].ID_ACOPIO);
          } else {
            const newDepot = await conn.execute(
              `INSERT INTO punto_acopio (
                 id_organizacion, id_distrito, nombre, direccion, latitud, longitud,
                 tipo_punto, capacidad_m3, capacidad_max_kg, estado, created_by
               ) VALUES (
                 :org, :dist, :nom, :dir, :lat, :lng,
                 'RECEPCION_DIRECTA', 500, 50000, 'ABIERTO', :usu
               ) RETURNING id_acopio INTO :id`,
              {
                org: Number(alb.ID_ORGANIZACION),
                dist: alb.ID_DISTRITO,
                nom: `Recepción Directa - ${String(alb.NOMBRE).slice(0, 120)}`,
                dir: alb.DIRECCION,
                lat: alb.LATITUD,
                lng: alb.LONGITUD,
                usu: idUsuarioOp,
                id: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER }
              }
            );
            resolvedAcopio = Number(newDepot.outBinds.id[0]);
          }
        }
      }

      if (!resolvedAcopio) {
        throw Object.assign(new Error('Debe seleccionar un punto de acopio válido.'), { status: 400 });
      }

      for (const lot of lotes) {
        if (lot.producto) lot.id_insumo = await createSupply(conn, oracledb, lot.producto, idUsuarioOp, true);
        const result = await conn.execute(`SELECT i.es_perecible, u.permite_fraccion
          FROM insumo i JOIN unidad_medida u ON u.id_unidad=i.id_unidad
          WHERE i.id_insumo=:id AND i.activo=1`, {id:Number(lot.id_insumo)});
        const item = result.rows[0];
        const amount = Number(lot.cantidad);
        const fail = message => { throw Object.assign(new Error(message), {status:400}); };
        if (!item) fail('Revisa el producto del lote.');
        if (Number(amount.toFixed(2)) !== amount || (!item.PERMITE_FRACCION && !Number.isInteger(amount))) fail('Revisa la cantidad según la unidad elegida.');
        if (!item.ES_PERECIBLE) lot.fecha_vencimiento = null;
        else if (!lot.fecha_vencimiento) fail('Indica el vencimiento del producto perecible.');
      }
      const codigoActa = await nextCode(conn, 'donacion', 'codigo_acta', 'ACT');
      const loteBase = codigoActa.replace(/^ACT/, 'LOT');
      const lotesGenerados = [];

      const binds = {
        p_codigo_acta: codigoActa,
        p_id_donante: Number(id_donante),
        p_id_acopio: resolvedAcopio,
        p_modalidad_entrega: String(modalidad_entrega),
        p_id_emergencia_destino: resolvedEmergencia,
        p_id_albergue_destino: resolvedAlbergue,
        p_id_usuario_recibe: idUsuarioOp,
        p_observaciones: observaciones ? String(observaciones) : null,
        p_clave_idempot: clave_idempot ? String(clave_idempot) : null,
        p_id_donacion_out: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER }
      };

      const lotesBlocks = lotes.map((l, idx) => {
        const kIns = `l_ins_${idx}`;
        const kLot = `l_lot_${idx}`;
        const kFec = `l_fec_${idx}`;
        const kCan = `l_can_${idx}`;
        const autoLote = `${loteBase}-${String(idx + 1).padStart(2, '0')}`;
        lotesGenerados.push(autoLote);
        binds[kIns] = Number(l.id_insumo);
        binds[kLot] = autoLote;
        binds[kFec] = l.fecha_vencimiento ? String(l.fecha_vencimiento).slice(0, 10) : null;
        binds[kCan] = Number(l.cantidad);

        return `
          v_lotes.EXTEND;
          v_lotes(${idx + 1}).id_insumo := :${kIns};
          v_lotes(${idx + 1}).nro_lote := :${kLot};
          v_lotes(${idx + 1}).fecha_vencimiento := CASE WHEN :${kFec} IS NOT NULL THEN TO_DATE(:${kFec}, 'YYYY-MM-DD') ELSE NULL END;
          v_lotes(${idx + 1}).cantidad := :${kCan};
        `;
      }).join('\n');

      const plsql = `
        DECLARE
          v_lotes pkg_logistica_macro.t_lotes_donacion_in := pkg_logistica_macro.t_lotes_donacion_in();
        BEGIN
          ${lotesBlocks}
          pkg_logistica_macro.sp_registrar_donacion_acta(
            p_codigo_acta           => :p_codigo_acta,
            p_id_donante            => :p_id_donante,
            p_id_acopio             => :p_id_acopio,
            p_modalidad_entrega     => :p_modalidad_entrega,
            p_id_emergencia_destino => :p_id_emergencia_destino,
            p_id_albergue_destino   => :p_id_albergue_destino,
            p_id_usuario_recibe     => :p_id_usuario_recibe,
            p_observaciones         => :p_observaciones,
            p_lotes                 => v_lotes,
            p_clave_idempot         => :p_clave_idempot,
            p_id_donacion_out       => :p_id_donacion_out
          );
        END;
      `;

      const result = await conn.execute(plsql, binds);
      return {
        id_donacion: result.outBinds.p_id_donacion_out,
        lotes_generados: lotesGenerados
      };
    });

    const receipt = await query('SELECT codigo_acta FROM donacion WHERE id_donacion = :id', { id: id_donacion.id_donacion });
    return res.status(201).json({
      codigo_acta: receipt.rows[0].codigo_acta,
      lotes_generados: id_donacion.lotes_generados,
      ok: true,
      message: 'Acta de donación, lotes FEFO y asiento en Kardex (+1) registrados exitosamente.',
      id_donacion: id_donacion.id_donacion
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * 2. POST /api/transactions/logistica/despachos-fefo
 * Invoca: pkg_logistica_macro.sp_despachar_guia_albergue (Cursor Explícito FEFO FOR UPDATE)
 */
router.post('/logistica/despachos-fefo', async (req, res, next) => {
  try {
    const {
      numero_guia,
      id_acopio,
      id_albergue,
      placa_vehiculo,
      conductor_nombre,
      id_usuario_despacha,
      observacion = null,
      items = [],
      clave_idempot = null
    } = req.body;

    await validateInventory('acopio',Number(id_acopio),items,'cantidad_solicitada');
    const idUsuarioOp = Number(req.user.id_usuario);

    const id_asignacion = await withTransaction(async (conn, oracledb) => {
      const binds = {
        p_numero_guia: await nextCode(conn, 'asignacion_albergue', 'numero_guia', 'GUI'),
        p_id_acopio: Number(id_acopio),
        p_id_albergue: Number(id_albergue),
        p_placa_vehiculo: placa_vehiculo ? String(placa_vehiculo) : null,
        p_conductor_nombre: conductor_nombre ? String(conductor_nombre) : null,
        p_id_usuario_despacha: idUsuarioOp,
        p_observacion: observacion ? String(observacion) : null,
        p_clave_idempot: clave_idempot ? String(clave_idempot) : null,
        p_id_asignacion_out: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER }
      };

      const itemsBlocks = items.map((it, idx) => {
        const kIns = `it_ins_${idx}`;
        const kCan = `it_can_${idx}`;
        binds[kIns] = Number(it.id_insumo);
        binds[kCan] = Number(it.cantidad_solicitada || it.cantidad);
        return `
          v_items.EXTEND;
          v_items(${idx + 1}).id_insumo := :${kIns};
          v_items(${idx + 1}).cantidad_solicitada := :${kCan};
        `;
      }).join('\n');

      const plsql = `
        DECLARE
          v_items pkg_logistica_macro.t_items_despacho_in := pkg_logistica_macro.t_items_despacho_in();
        BEGIN
          ${itemsBlocks}
          pkg_logistica_macro.sp_despachar_guia_albergue(
            p_numero_guia         => :p_numero_guia,
            p_id_acopio           => :p_id_acopio,
            p_id_albergue         => :p_id_albergue,
            p_placa_vehiculo      => :p_placa_vehiculo,
            p_conductor_nombre    => :p_conductor_nombre,
            p_id_usuario_despacha => :p_id_usuario_despacha,
            p_observacion         => :p_observacion,
            p_items               => v_items,
            p_clave_idempot       => :p_clave_idempot,
            p_id_asignacion_out   => :p_id_asignacion_out
          );
        END;
      `;

      const result = await conn.execute(plsql, binds);
      return result.outBinds.p_id_asignacion_out;
    });

    const guide = await query('SELECT numero_guia FROM asignacion_albergue WHERE id_asignacion = :id', { id: id_asignacion });
    // Devolver los tramos FEFO exactos asignados por el cursor en Oracle
    const tramosFefo = await query(
      `SELECT da.id_det_asignacion, da.id_det_donacion, dd.nro_lote,
              dd.fecha_vencimiento, da.id_insumo, ins.nombre AS nombre_insumo,
              da.cantidad_enviada
         FROM detalle_asignacion da
         INNER JOIN detalle_donacion dd ON dd.id_det_donacion = da.id_det_donacion
         INNER JOIN insumo ins ON ins.id_insumo = da.id_insumo
        WHERE da.id_asignacion = :id_asignacion
        ORDER BY da.id_det_asignacion`,
      { id_asignacion }
    );

    return res.status(201).json({
      ok: true,
      message: 'Guía de remisión despachada con partición automática de lotes por cursor FEFO.',
      id_asignacion,
      numero_guia: guide.rows[0].numero_guia,
      tramos_fefo: tramosFefo.rows
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * 3. POST /api/transactions/logistica/confirmar-recepcion
 * Invoca: pkg_logistica_macro.sp_confirmar_recepcion_albergue
 */
router.post('/logistica/confirmar-recepcion', async (req, res, next) => {
  try {
    const {
      id_asignacion,
      id_usuario_recibe,
      observacion = null,
      recepciones = []
    } = req.body;

    const lines=await query('SELECT id_det_asignacion,cantidad_enviada FROM detalle_asignacion WHERE id_asignacion=:id',{id:Number(id_asignacion)});
    const entries=new Map(recepciones.map(line=>[Number(line.id_det_asignacion),Number(line.cantidad_recibida)]));
    const valid=lines.rows.length>0 && entries.size===recepciones.length && entries.size===lines.rows.length &&
      lines.rows.every(line=>entries.has(line.id_det_asignacion) && Number.isFinite(entries.get(line.id_det_asignacion)) &&
        entries.get(line.id_det_asignacion)>=0 && entries.get(line.id_det_asignacion)<=line.cantidad_enviada);
    const shortage=lines.rows.some(line=>entries.get(line.id_det_asignacion)<line.cantidad_enviada);
    if (!valid || shortage && !observacion?.trim()) return res.status(400).json({ok:false,error:{title:'Revise la recepción',message:'Complete cada cantidad recibida y describa el motivo de cualquier merma.'}});
    const idUsuarioOp = Number(req.user.id_usuario);

    await withTransaction(async (conn) => {
      const binds = {
        p_id_asignacion: Number(id_asignacion),
        p_id_usuario_recibe: idUsuarioOp,
        p_observacion: observacion ? String(observacion) : null
      };

      const recBlocks = recepciones.map((r, idx) => {
        const kDet = `r_det_${idx}`;
        const kCan = `r_can_${idx}`;
        binds[kDet] = Number(r.id_det_asignacion);
        binds[kCan] = Number(r.cantidad_recibida);
        return `
          v_rec.EXTEND;
          v_rec(${idx + 1}).id_det_asignacion := :${kDet};
          v_rec(${idx + 1}).cantidad_recibida := :${kCan};
        `;
      }).join('\n');

      const plsql = `
        DECLARE
          v_rec pkg_logistica_macro.t_recepcion_lotes_in := pkg_logistica_macro.t_recepcion_lotes_in();
        BEGIN
          ${recBlocks}
          pkg_logistica_macro.sp_confirmar_recepcion_albergue(
            p_id_asignacion     => :p_id_asignacion,
            p_id_usuario_recibe => :p_id_usuario_recibe,
            p_observacion       => :p_observacion,
            p_recepciones       => v_rec
          );
        END;
      `;

      await conn.execute(plsql, binds);
    });

    return res.json({
      ok: true,
      message: 'Recepción física confirmada en albergue. Stock, Kardex (+1 / MERMA) y semáforo actualizados.'
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * 4. POST /api/transactions/distribucion/entregas-familiares
 * Invoca: pkg_distribucion_humanitaria.sp_registrar_entrega_familiar
 */
router.post('/distribucion/entregas-familiares', async (req, res, next) => {
  try {
    const {
      id_empadronamiento,
      id_ciclo,
      id_integrante_receptor,
      tipo_entrega = 'RACION_DIARIA',
      id_usuario,
      observacion = null,
      items = [],
      clave_idempot = null
    } = req.body;

    const recipient=await query(`SELECT i.id_integrante FROM integrante i JOIN empadronamiento e ON e.id_familia=i.id_familia
      WHERE e.id_empadronamiento=:emp AND i.id_integrante=:person AND i.estado='ACTIVO' AND i.es_receptor_autorizado=1`,
      {emp:Number(id_empadronamiento),person:Number(id_integrante_receptor)});
    if (!recipient.rows.length) return res.status(400).json({ok:false,error:{title:'Receptor no autorizado',message:'Seleccione un integrante autorizado de esta familia.'}});
    const target=await query('SELECT id_albergue FROM empadronamiento WHERE id_empadronamiento=:id',{id:Number(id_empadronamiento)});
    await validateInventory('albergue',target.rows[0]?.id_albergue || 0,items);
    const idUsuarioOp = Number(req.user.id_usuario);

    const id_entrega = await withTransaction(async (conn, oracledb) => {
      const cycle=await resolveCycle(conn,{shelter:target.rows[0].id_albergue,type:tipo_entrega,campaign:id_ciclo,user:idUsuarioOp});
      const binds = {
        p_id_empadronamiento: Number(id_empadronamiento),
        p_id_ciclo: cycle,
        p_id_integrante_receptor: Number(id_integrante_receptor),
        p_tipo_entrega: String(tipo_entrega),
        p_id_usuario: idUsuarioOp,
        p_observacion: observacion ? String(observacion) : null,
        p_clave_idempot: clave_idempot ? String(clave_idempot) : null,
        p_id_entrega_out: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER }
      };

      const itemsBlocks = items.map((it, idx) => {
        const kIns = `it_ins_${idx}`;
        const kCan = `it_can_${idx}`;
        binds[kIns] = Number(it.id_insumo);
        binds[kCan] = Number(it.cantidad);
        return `
          v_items.EXTEND;
          v_items(${idx + 1}).id_insumo := :${kIns};
          v_items(${idx + 1}).cantidad := :${kCan};
        `;
      }).join('\n');

      const plsql = `
        DECLARE
          v_items pkg_distribucion_humanitaria.t_items_distribucion_in := pkg_distribucion_humanitaria.t_items_distribucion_in();
        BEGIN
          ${itemsBlocks}
          pkg_distribucion_humanitaria.sp_registrar_entrega_familiar(
            p_id_empadronamiento     => :p_id_empadronamiento,
            p_id_ciclo               => :p_id_ciclo,
            p_id_integrante_receptor => :p_id_integrante_receptor,
            p_tipo_entrega           => :p_tipo_entrega,
            p_id_usuario             => :p_id_usuario,
            p_observacion            => :p_observacion,
            p_items                  => v_items,
            p_clave_idempot          => :p_clave_idempot,
            p_id_entrega_out         => :p_id_entrega_out
          );
        END;
      `;

      const result = await conn.execute(plsql, binds);
      return result.outBinds.p_id_entrega_out;
    });

    return res.status(201).json({
      ok: true,
      message: 'Entrega familiar registrada con descuento FEFO, bloqueo antifraude en bloque (FORALL) y Kardex (-1).',
      id_entrega
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * 5. POST /api/transactions/distribucion/olla-comun
 * Invoca: pkg_distribucion_humanitaria.sp_registrar_consumo_olla_comun
 */
router.post('/distribucion/olla-comun', async (req, res, next) => {
  try {
    const {
      id_albergue,
      id_ciclo,
      turno_olla = 'ALMUERZO',
      raciones_preparadas,
      id_usuario,
      observacion = null,
      items = [],
      beneficiarios = [],
      clave_idempot = null
    } = req.body;

    await validateInventory('albergue',Number(id_albergue),items,'cantidad',true);
    const idUsuarioOp = Number(req.user.id_usuario);

    const id_consumo = await withTransaction(async (conn, oracledb) => {
      const cycle=await resolveCycle(conn,{shelter:Number(id_albergue),type:String(turno_olla)+'_OLLA',user:idUsuarioOp});
      const binds = {
        p_id_albergue: Number(id_albergue),
        p_id_ciclo: cycle,
        p_turno_olla: String(turno_olla),
        p_raciones_preparadas: Number(raciones_preparadas),
        p_id_usuario: idUsuarioOp,
        p_observacion: observacion ? String(observacion) : null,
        p_clave_idempot: clave_idempot ? String(clave_idempot) : null,
        p_id_consumo_out: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER }
      };

      const itemsBlocks = items.map((it, idx) => {
        const kIns = `it_ins_${idx}`;
        const kCan = `it_can_${idx}`;
        binds[kIns] = Number(it.id_insumo);
        binds[kCan] = Number(it.cantidad);
        return `
          v_items.EXTEND;
          v_items(${idx + 1}).id_insumo := :${kIns};
          v_items(${idx + 1}).cantidad := :${kCan};
        `;
      }).join('\n');

      const benBlocks = beneficiarios.map((idInt, idx) => {
        const kBen = `ben_${idx}`;
        binds[kBen] = Number(idInt);
        return `
          v_bens.EXTEND;
          v_bens(${idx + 1}) := :${kBen};
        `;
      }).join('\n');

      const plsql = `
        DECLARE
          v_items pkg_distribucion_humanitaria.t_items_distribucion_in := pkg_distribucion_humanitaria.t_items_distribucion_in();
          v_bens  pkg_distribucion_humanitaria.t_ids_integrantes_in   := pkg_distribucion_humanitaria.t_ids_integrantes_in();
        BEGIN
          ${itemsBlocks}
          ${benBlocks}
          pkg_distribucion_humanitaria.sp_registrar_consumo_olla_comun(
            p_id_albergue         => :p_id_albergue,
            p_id_ciclo            => :p_id_ciclo,
            p_turno_olla          => :p_turno_olla,
            p_raciones_preparadas => :p_raciones_preparadas,
            p_id_usuario          => :p_id_usuario,
            p_observacion         => :p_observacion,
            p_items               => v_items,
            p_beneficiarios       => v_bens,
            p_clave_idempot       => :p_clave_idempot,
            p_id_consumo_out      => :p_id_consumo_out
          );
        END;
      `;

      const result = await conn.execute(plsql, binds);
      return result.outBinds.p_id_consumo_out;
    });

    return res.status(201).json({
      ok: true,
      message: 'Consumo de olla común registrado con trazabilidad FEFO y asiento SALIDA_OLLA (-1).',
      id_consumo
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * 6. POST /api/transactions/distribucion/anular-entrega
 * Invoca: pkg_distribucion_humanitaria.sp_anular_entrega
 */
router.post('/distribucion/anular-entrega', async (req, res, next) => {
  try {
    const {
      id_entrega,
      id_usuario_anula,
      motivo_anulacion
    } = req.body;

    if (!motivo_anulacion?.trim()) return res.status(400).json({ok:false,error:{title:'Motivo requerido',message:'Describa por qué se anula la entrega.'}});
    const idUsuarioOp = Number(req.user.id_usuario);

    await withTransaction(async (conn) => {
      await conn.execute(
        `BEGIN
           pkg_distribucion_humanitaria.sp_anular_entrega(
             p_id_entrega       => :p_id_entrega,
             p_id_usuario_anula => :p_id_usuario_anula,
             p_motivo_anulacion => :p_motivo_anulacion
           );
         END;`,
        {
          p_id_entrega: Number(id_entrega),
          p_id_usuario_anula: idUsuarioOp,
          p_motivo_anulacion: String(motivo_anulacion || 'Anulación operativa autorizada')
        }
      );
    });

    return res.json({
      ok: true,
      message: 'Entrega anulada. Saldos FEFO restituidos, beneficios liberados y contra-asiento AJUSTE (+1) registrado en Kardex.'
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * 7. POST /api/transactions/damnificados/empadronar
 * Invoca: pkg_damnificados_reunificacion.sp_empadronar_familia
 */
router.post('/damnificados/empadronar', async (req, res, next) => {
  try {
    const {
      codigo_familia,
      id_distrito_origen,
      direccion_origen,
      condicion_vivienda,
      telefono = null,
      estado_familia = 'CONSOLIDADA',
      id_albergue,
      id_promotor,
      tipo_registro = 'FAMILIAR',
      numero_carpa = null,
      integrantes = []
    } = req.body;

    const idUsuarioOp = Number(req.user.id_usuario);

    const countries=await query('SELECT codigo FROM nacionalidad');
    const validCountries=new Set(countries.rows.map(country=>country.codigo));
    if(!Array.isArray(integrantes)||integrantes.some(m=>!validCountries.has(m?.nacionalidad ?? 'PE')))return res.status(400).json({ok:false,error:{title:'Revisa la nacionalidad',message:'Elige un país de la lista para cada integrante.'}});
    const documents = integrantes.filter(m => m.tipo_documento !== 'INDOCUMENTADO_TEMP').map(m => m.tipo_documento + ':' + m.num_documento);
    const invalid = !integrantes.length || integrantes.filter(m => m.es_jefe).length !== 1 ||
      new Set(documents).size !== documents.length ||
      integrantes.some(m => !String(m.nombres || '').trim() || !String(m.apellidos || '').trim() ||
        !m.fecha_nacimiento || Number.isNaN(Date.parse(m.fecha_nacimiento)) || new Date(m.fecha_nacimiento) > new Date() ||
        (m.tipo_documento === 'DNI' && !/^\d{8}$/.test(m.num_documento)) ||
        (m.tipo_documento !== 'INDOCUMENTADO_TEMP' && !String(m.num_documento || '').trim()));
    if (invalid) return res.status(400).json({ ok: false, error: { title: 'Revise los integrantes', message: 'Complete los datos, ingrese documentos válidos y seleccione un único jefe de familia.' } });
    const out = await withTransaction(async (conn, oracledb) => {
      const binds = {
        p_codigo_familia: await nextCode(conn, 'familia', 'codigo_familia', 'FAM'),
        p_id_distrito_origen: String(id_distrito_origen),
        p_direccion_origen: String(direccion_origen),
        p_condicion_vivienda: String(condicion_vivienda),
        p_telefono: telefono ? String(telefono) : null,
        p_estado_familia: tipo_registro === 'INDIVIDUAL_PROVISIONAL' ? 'PROVISIONAL' : 'CONSOLIDADA',
        p_id_albergue: Number(id_albergue),
        p_id_promotor: idUsuarioOp,
        p_tipo_registro: String(tipo_registro),
        p_numero_carpa: numero_carpa ? String(numero_carpa) : null,
        p_id_familia_out: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER },
        p_id_empadronamiento_out: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER }
      };

      const intBlocks = integrantes.map((m, idx) => {
        const p = `m_${idx}`;
        binds[`${p}_tdoc`] = String(m.tipo_documento || 'INDOCUMENTADO_TEMP');
        binds[`${p}_ndoc`] = m.tipo_documento === 'INDOCUMENTADO_TEMP' ? null : (m.num_documento ? String(m.num_documento) : null);
        binds[`${p}_nom`] = String(m.nombres);
        binds[`${p}_ape`] = String(m.apellidos);
        binds[`${p}_fnac`] = String(m.fecha_nacimiento).slice(0, 10);
        binds[`${p}_sex`] = String(m.sexo);
        binds[`${p}_nac`] = String(m.nacionalidad || 'PE');
        binds[`${p}_par`] = String(m.parentesco || 'OTRO');
        binds[`${p}_jef`] = Number(m.es_jefe ? 1 : 0);
        binds[`${p}_rec`] = Number(m.es_receptor_autorizado || m.es_jefe ? 1 : 0);
        binds[`${p}_ges`] = Number(m.es_gestante ? 1 : 0);
        binds[`${p}_dis`] = Number(m.tiene_discapacidad ? 1 : 0);
        binds[`${p}_enf`] = Number(m.enfermedad_cronica ? 1 : 0);
        binds[`${p}_nec`] = m.necesidades_especiales ? String(m.necesidades_especiales) : null;

        return `
          v_ints.EXTEND;
          v_ints(${idx + 1}).tipo_documento         := :${p}_tdoc;
          v_ints(${idx + 1}).num_documento          := :${p}_ndoc;
          v_ints(${idx + 1}).nombres                := :${p}_nom;
          v_ints(${idx + 1}).apellidos              := :${p}_ape;
          v_ints(${idx + 1}).fecha_nacimiento       := TO_DATE(:${p}_fnac, 'YYYY-MM-DD');
          v_ints(${idx + 1}).sexo                   := :${p}_sex;
          v_ints(${idx + 1}).nacionalidad           := :${p}_nac;
          v_ints(${idx + 1}).parentesco             := :${p}_par;
          v_ints(${idx + 1}).es_jefe                := :${p}_jef;
          v_ints(${idx + 1}).es_receptor_autorizado := :${p}_rec;
          v_ints(${idx + 1}).es_gestante            := :${p}_ges;
          v_ints(${idx + 1}).tiene_discapacidad     := :${p}_dis;
          v_ints(${idx + 1}).enfermedad_cronica     := :${p}_enf;
          v_ints(${idx + 1}).necesidades_especiales := :${p}_nec;
        `;
      }).join('\n');

      const plsql = `
        DECLARE
          v_ints pkg_damnificados_reunificacion.t_fichas_integrantes_in := pkg_damnificados_reunificacion.t_fichas_integrantes_in();
        BEGIN
          ${intBlocks}
          pkg_damnificados_reunificacion.sp_empadronar_familia(
            p_codigo_familia         => :p_codigo_familia,
            p_id_distrito_origen     => :p_id_distrito_origen,
            p_direccion_origen       => :p_direccion_origen,
            p_condicion_vivienda     => :p_condicion_vivienda,
            p_telefono               => :p_telefono,
            p_estado_familia         => :p_estado_familia,
            p_id_albergue            => :p_id_albergue,
            p_id_promotor            => :p_id_promotor,
            p_tipo_registro          => :p_tipo_registro,
            p_numero_carpa           => :p_numero_carpa,
            p_integrantes            => v_ints,
            p_id_familia_out         => :p_id_familia_out,
            p_id_empadronamiento_out => :p_id_empadronamiento_out
          );
        END;
      `;

      const result = await conn.execute(plsql, binds);
      return {
        id_familia: result.outBinds.p_id_familia_out,
        id_empadronamiento: result.outBinds.p_id_empadronamiento_out
      };
    });

    const famInfo = await query(
      `SELECT id_familia, codigo_familia, puntaje_vulnerabilidad, estado_familia
         FROM familia
        WHERE id_familia = :id_familia`,
      { id_familia: out.id_familia }
    );

    return res.status(201).json({
      ok: true,
      message: 'Familia empadronada. Puntaje de vulnerabilidad, aforo y umbrales del albergue recalculados.',
      ...out,
      familia: famInfo.rows[0]
    });
  } catch (err) {
    return next(err);
  }
});

/**
 * 8. POST /api/transactions/damnificados/fusionar-familias
 * Invoca: pkg_damnificados_reunificacion.sp_fusionar_familias (SET CONSTRAINTS ALL DEFERRED)
 */
router.post('/damnificados/fusionar-familias', async (req, res, next) => {
  try {
    const {
      id_familia_origen,
      id_familia_destino,
      id_usuario,
      motivo
    } = req.body;

    const idUsuarioOp = Number(req.user.id_usuario);

    const id_fusion = await withTransaction(async (conn, oracledb) => {
      const result = await conn.execute(
        `BEGIN
           pkg_damnificados_reunificacion.sp_fusionar_familias(
             p_id_familia_origen  => :p_id_familia_origen,
             p_id_familia_destino => :p_id_familia_destino,
             p_id_usuario         => :p_id_usuario,
             p_motivo             => :p_motivo,
             p_id_fusion_out      => :p_id_fusion_out
           );
         END;`,
        {
          p_id_familia_origen: Number(id_familia_origen),
          p_id_familia_destino: Number(id_familia_destino),
          p_id_usuario: idUsuarioOp,
          p_motivo: String(motivo || 'Reunificación familiar verificada en albergue'),
          p_id_fusion_out: { dir: oracledb.BIND_OUT, type: oracledb.NUMBER }
        }
      );
      return result.outBinds.p_id_fusion_out;
    });

    return res.status(201).json({
      ok: true,
      message: 'Reunificación familiar confirmada con SET CONSTRAINTS ALL DEFERRED y recálculo de vulnerabilidad.',
      id_fusion
    });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
