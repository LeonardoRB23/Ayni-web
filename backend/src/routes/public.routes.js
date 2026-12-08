const express = require('express');
const bcrypt = require('bcryptjs');
const { query, withTransaction } = require('../config/db');
const { nextCode } = require('../middleware/operations');

const router = express.Router();

const publicOrgTypes = ['ESTADO_CENTRAL', 'MUNICIPALIDAD', 'ONG', 'EMPRESA_PRIVADA', 'COMUNIDAD'];

function badRequest(res, title, message) {
  return res.status(400).json({ ok: false, error: { title, message } });
}

// =============================================================================
// 1. GET /api/public/mapa
// Directorio & Mapa público de Puntos de Acopio y Albergues con Organización + Semáforo
// =============================================================================
router.get('/mapa', async (_req, res, next) => {
  try {
    const [pointsRes, needsRes, emergRes, insRes] = await Promise.all([
      query(`
        SELECT 'albergue' AS tipo,
               al.id_albergue AS id,
               al.id_emergencia,
               em.nombre AS nombre_emergencia,
               al.id_organizacion,
               o.nombre AS nombre_organizacion,
               o.tipo AS tipo_organizacion,
               al.id_distrito,
               d.nombre AS nombre_distrito,
               p.nombre AS nombre_provincia,
               dep.nombre AS nombre_departamento,
               al.nombre,
               al.direccion,
               al.estado,
               al.latitud,
               al.longitud,
               al.aforo_actual,
               al.capacidad_maxima,
               al.capacidad_almacen_kg - al.peso_actual_kg AS capacidad_libre_kg,
               NULL AS tipo_punto
          FROM albergue al
          INNER JOIN organizacion o ON o.id_organizacion = al.id_organizacion
          INNER JOIN emergencia em ON em.id_emergencia = al.id_emergencia
          INNER JOIN distrito d ON d.id_distrito = al.id_distrito
          INNER JOIN provincia p ON p.cod_provincia = d.cod_provincia
          INNER JOIN departamento dep ON dep.cod_departamento = p.cod_departamento
         WHERE al.eliminado = 0
           AND al.estado <> 'CERRADO'
           AND o.activo = 1
           AND o.eliminado = 0
        UNION ALL
        SELECT 'acopio' AS tipo,
               pa.id_acopio AS id,
               NULL AS id_emergencia,
               NULL AS nombre_emergencia,
               pa.id_organizacion,
               o.nombre AS nombre_organizacion,
               o.tipo AS tipo_organizacion,
               pa.id_distrito,
               d.nombre AS nombre_distrito,
               p.nombre AS nombre_provincia,
               dep.nombre AS nombre_departamento,
               pa.nombre,
               pa.direccion,
               pa.estado,
               pa.latitud,
               pa.longitud,
               NULL AS aforo_actual,
               NULL AS capacidad_maxima,
               pa.capacidad_max_kg - pa.peso_actual_kg AS capacidad_libre_kg,
               pa.tipo_punto
          FROM punto_acopio pa
          INNER JOIN organizacion o ON o.id_organizacion = pa.id_organizacion
          INNER JOIN distrito d ON d.id_distrito = pa.id_distrito
          INNER JOIN provincia p ON p.cod_provincia = d.cod_provincia
          INNER JOIN departamento dep ON dep.cod_departamento = p.cod_departamento
         WHERE pa.eliminado = 0
           AND pa.estado <> 'CERRADO'
           AND pa.tipo_punto <> 'RECEPCION_DIRECTA'
           AND o.activo = 1
           AND o.eliminado = 0
      `),
      query(`
        SELECT id_albergue,
               id_insumo,
               nombre_insumo,
               unidad_medida,
               nivel_semaforo,
               stock_actual,
               stock_critico,
               stock_minimo,
               GREATEST(stock_minimo - stock_actual, 0) AS faltante
          FROM vw_tablero_semaforo_albergue
         WHERE nivel_semaforo IN ('ROJO', 'NARANJA')
            OR stock_actual < stock_minimo
         ORDER BY orden_criticidad ASC, prioridad_base DESC, nombre_insumo ASC
      `),
      query(`
        SELECT id_emergencia, nombre, tipo_fenomeno, nivel_afectacion
          FROM emergencia
         WHERE eliminado = 0 AND estado <> 'CERRADA'
         ORDER BY id_emergencia DESC
      `),
      query(`
        SELECT ins.id_insumo, ins.sku, ins.nombre, ins.presentacion,
               ins.es_perecible, cat.nombre AS categoria,
               um.codigo AS unidad_medida, um.permite_fraccion
          FROM insumo ins
          INNER JOIN categoria_insumo cat ON cat.id_categoria = ins.id_categoria
          INNER JOIN unidad_medida um ON um.id_unidad = ins.id_unidad
         WHERE ins.activo = 1
         ORDER BY cat.prioridad_base DESC, ins.nombre ASC
      `)
    ]);

    const puntos = pointsRes.rows.map((point) => ({
      ...point,
      necesidades:
        point.tipo === 'albergue'
          ? needsRes.rows.filter((need) => need.id_albergue === point.id)
          : null
    }));

    res.json({
      ok: true,
      puntos,
      emergencias: emergRes.rows,
      insumos: insRes.rows
    });
  } catch (err) {
    next(err);
  }
});

// =============================================================================
// 2. POST /api/public/solicitar-acceso
// Registro virtual de nueva organización (activo=0) + primer ADMIN_ORG (activo=0)
// Incluye regla Opción A para juntas vecinales / voluntariados sin RUC (SR000000001)
// =============================================================================
router.post('/solicitar-acceso', async (req, res, next) => {
  try {
    const { organizacion = {}, admin = {} } = req.body || {};

    const orgNombre = String(organizacion.nombre || '').trim();
    const orgTipo = String(organizacion.tipo || '').trim();
    const sinRuc = Boolean(organizacion.sin_ruc);
    const orgRucInput = String(organizacion.ruc || '').trim();
    const orgTelefono = organizacion.telefono ? String(organizacion.telefono).trim() : null;
    const orgEmail = organizacion.email ? String(organizacion.email).trim().toLowerCase() : null;

    const tipoDoc = String(admin.tipo_documento || 'DNI').trim();
    const numDoc = String(admin.num_documento || '').trim();
    const nombres = String(admin.nombres || '').trim();
    const apellidos = String(admin.apellidos || '').trim();
    const adminEmail = String(admin.email || '').trim().toLowerCase();
    const password = String(admin.password || '');

    if (!orgNombre || orgNombre.length > 150) {
      return badRequest(res, 'Nombre requerido', 'Ingrese el nombre de la organización (máx. 150 caracteres).');
    }
    if (!publicOrgTypes.includes(orgTipo)) {
      return badRequest(res, 'Tipo inválido', 'Seleccione un tipo de organización válido.');
    }
    if (!sinRuc && !/^(10|20)[0-9]{9}$/.test(orgRucInput)) {
      return badRequest(res, 'RUC inválido', 'El RUC debe tener 11 dígitos y comenzar con 10 o 20, o marque la casilla "Sin RUC".');
    }
    if (orgEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(orgEmail)) {
      return badRequest(res, 'Correo institucional inválido', 'Revise el correo de la organización.');
    }
    if (!['DNI', 'CE', 'PASAPORTE'].includes(tipoDoc)) {
      return badRequest(res, 'Documento inválido', 'Seleccione DNI, CE o Pasaporte.');
    }
    if (!numDoc || (tipoDoc === 'DNI' && !/^\d{8}$/.test(numDoc))) {
      return badRequest(res, 'Documento inválido', 'Ingrese un número de documento válido (8 dígitos para DNI).');
    }
    if (!nombres || !apellidos) {
      return badRequest(res, 'Datos del administrador', 'Ingrese los nombres y apellidos del primer administrador.');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
      return badRequest(res, 'Correo inválido', 'Ingrese un correo electrónico válido para el administrador.');
    }
    if (password.length < 8 || password.length > 72) {
      return badRequest(res, 'Contraseña débil', 'La contraseña debe tener entre 8 y 72 caracteres.');
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const created = await withTransaction(async (conn, oracle) => {
      let finalRuc = orgRucInput;
      if (sinRuc) {
        await conn.execute('LOCK TABLE organizacion IN EXCLUSIVE MODE WAIT 5');
        const seqRes = await conn.execute(
          `SELECT NVL(MAX(TO_NUMBER(SUBSTR(ruc, 3))), 0) + 1 AS NEXT_SR
             FROM organizacion
            WHERE REGEXP_LIKE(ruc, '^SR[0-9]{9}$')`
        );
        const nextNum = Number(seqRes.rows[0].NEXT_SR || 1);
        finalRuc = 'SR' + String(nextNum).padStart(9, '0');
      }

      const orgIns = await conn.execute(
        `INSERT INTO organizacion (ruc, nombre, tipo, telefono, email, plan_servicio, activo, eliminado)
         VALUES (:ruc, :nombre, :tipo, :telefono, :email, 'INSTITUCIONAL', 0, 0)
         RETURNING id_organizacion INTO :id_org`,
        {
          ruc: finalRuc,
          nombre: orgNombre,
          tipo: orgTipo,
          telefono: orgTelefono || null,
          email: orgEmail || null,
          id_org: { dir: oracle.BIND_OUT, type: oracle.NUMBER }
        }
      );
      const idOrg = orgIns.outBinds.id_org[0];

      const usuIns = await conn.execute(
        `INSERT INTO usuario (
           id_organizacion, tipo_documento, num_documento, nombres, apellidos,
           email, password_hash, requiere_cambio_clave, rol, activo, eliminado
         ) VALUES (
           :id_org, :tipo_doc, :num_doc, :nombres, :apellidos,
           :email, :hash, 0, 'ADMIN_ORG', 0, 0
         ) RETURNING id_usuario INTO :id_usu`,
        {
          id_org: idOrg,
          tipo_doc: tipoDoc,
          num_doc: numDoc,
          nombres,
          apellidos,
          email: adminEmail,
          hash: passwordHash,
          id_usu: { dir: oracle.BIND_OUT, type: oracle.NUMBER }
        }
      );

      return {
        id_organizacion: idOrg,
        id_usuario: usuIns.outBinds.id_usu[0],
        ruc: finalRuc
      };
    });

    return res.status(201).json({
      ok: true,
      id_organizacion: created.id_organizacion,
      id_usuario: created.id_usuario,
      ruc_asignado: created.ruc,
      es_sin_ruc: sinRuc,
      message:
        'Tu solicitud fue enviada correctamente y está en revisión por el equipo de gobernanza de Ayni Web. Podrás iniciar sesión una vez aprobada.'
    });
  } catch (err) {
    if (err.errorNum === 1) {
      return res.status(409).json({
        ok: false,
        error: {
          title: 'Registro duplicado',
          message:
            'El RUC, correo electrónico o documento del administrador ya se encuentra registrado en el sistema.'
        }
      });
    }
    return next(err);
  }
});

// =============================================================================
// 3. POST /api/public/donaciones
// Registro público de compromiso/donación desde el Portal de Donantes (sin login)
// =============================================================================
router.post('/donaciones', async (req, res, next) => {
  try {
    const {
      donante = {},
      id_acopio,
      modalidad_entrega = 'DEJA_EN_ACOPIO',
      fecha_estimada_llegada = null,
      id_emergencia_destino = null,
      id_albergue_destino = null,
      observaciones = null,
      lotes = []
    } = req.body || {};

    const tipoDonante = String(donante.tipo_donante || 'PERSONA').trim();
    const tipoDoc = String(donante.tipo_documento || 'DNI').trim();
    const numDoc = String(donante.num_documento || '').trim();
    const nombreDonante = String(donante.nombre || '').trim();
    const telDonante = donante.telefono ? String(donante.telefono).trim() : '';
    const emailDonante = donante.email ? String(donante.email).trim().toLowerCase() : null;

    if (!['PERSONA', 'EMPRESA', 'ONG', 'ESTADO', 'COOPERACION_INT'].includes(tipoDonante)) {
      return badRequest(res, 'Tipo de donante inválido', 'Selecciona un tipo de donante válido.');
    }
    if (!['DNI', 'RUC', 'CE', 'PASAPORTE', 'CODIGO_INT'].includes(tipoDoc) || !numDoc) {
      return badRequest(res, 'Documento requerido', 'Ingresa un documento válido para emitir tu solicitud.');
    }
    if (tipoDoc === 'DNI' && !/^\d{8}$/.test(numDoc)) {
      return badRequest(res, 'DNI inválido', 'El DNI debe tener 8 dígitos.');
    }
    if (tipoDoc === 'RUC' && !/^\d{11}$/.test(numDoc)) {
      return badRequest(res, 'RUC inválido', 'El RUC debe tener 11 dígitos.');
    }
    if (!nombreDonante || nombreDonante.length > 150) {
      return badRequest(res, 'Nombre requerido', 'Ingresa tu nombre completo o razón social.');
    }
    if (!telDonante || telDonante.length < 6 || telDonante.length > 20) {
      return badRequest(
        res,
        'Teléfono de contacto obligatorio',
        'Ingresa un número de teléfono o celular para que el gestor del centro de acopio pueda coordinar contigo.'
      );
    }
    if (emailDonante && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailDonante)) {
      return badRequest(res, 'Correo inválido', 'Ingresa un correo electrónico válido o déjalo vacío.');
    }
    const reqModalidad = ['DEJA_EN_ACOPIO', 'RECOJO'].includes(String(modalidad_entrega))
      ? String(modalidad_entrega)
      : 'DEJA_EN_ACOPIO';
    const estDateStr =
      fecha_estimada_llegada && /^\d{4}-\d{2}-\d{2}$/.test(String(fecha_estimada_llegada))
        ? String(fecha_estimada_llegada)
        : null;
    if (!Number.isSafeInteger(Number(id_acopio)) || Number(id_acopio) < 1) {
      return badRequest(
        res,
        'Punto de acopio obligatorio',
        'Debes seleccionar el Punto de Acopio donde entregarás físicamente la donación.'
      );
    }
    if (!Array.isArray(lotes) || !lotes.length) {
      return badRequest(res, 'Insumos requeridos', 'Agrega al menos un insumo con cantidad mayor a cero.');
    }

    const result = await withTransaction(async (conn, oracle) => {
      // Verificar punto de acopio abierto
      const acoRes = await conn.execute(
        `SELECT pa.id_acopio, pa.nombre, pa.direccion, o.nombre AS organizacion
           FROM punto_acopio pa
           JOIN organizacion o ON o.id_organizacion = pa.id_organizacion
          WHERE pa.id_acopio = :id AND pa.eliminado = 0 AND pa.estado <> 'CERRADO' AND o.activo = 1`,
        { id: Number(id_acopio) }
      );
      if (!acoRes.rows.length) {
        const err = new Error('El punto de acopio seleccionado no se encuentra disponible.');
        err.status = 400;
        throw err;
      }
      const acoInfo = acoRes.rows[0];

      // Resolver destino sugerido (si eligió albergue, sincronizamos su emergencia y modalidad)
      let emergId = id_emergencia_destino ? Number(id_emergencia_destino) : null;
      let albergueId = id_albergue_destino ? Number(id_albergue_destino) : null;
      let modalidad = reqModalidad;

      if (albergueId) {
        const albRes = await conn.execute(
          "SELECT id_albergue, id_emergencia FROM albergue WHERE id_albergue = :id AND eliminado = 0 AND estado <> 'CERRADO'",
          { id: albergueId }
        );
        if (!albRes.rows.length) {
          const err = new Error('El albergue sugerido no se encuentra activo.');
          err.status = 400;
          throw err;
        }
        emergId = Number(albRes.rows[0].ID_EMERGENCIA);
        modalidad = 'DIRECTA_ALBERGUE';
      }

      // Buscar o crear donante (y actualizar sus datos de contacto si ya existía)
      await conn.execute('LOCK TABLE donante IN EXCLUSIVE MODE WAIT 5');
      const existingDon = await conn.execute(
        'SELECT id_donante FROM donante WHERE tipo_documento = :td AND num_documento = :nd AND eliminado = 0',
        { td: tipoDoc, nd: numDoc }
      );
      let idDonante;
      if (existingDon.rows.length) {
        idDonante = existingDon.rows[0].ID_DONANTE;
        await conn.execute(
          `UPDATE donante
              SET nombre = :nom,
                  telefono = :tel,
                  email = NVL(:em, email),
                  updated_at = SYSTIMESTAMP
            WHERE id_donante = :id`,
          { nom: nombreDonante, tel: telDonante, em: emailDonante, id: idDonante }
        );
      } else {
        const newDon = await conn.execute(
          `INSERT INTO donante (tipo_donante, tipo_documento, num_documento, nombre, telefono, email)
           VALUES (:t, :td, :nd, :nom, :tel, :em)
           RETURNING id_donante INTO :id`,
          {
            t: tipoDonante,
            td: tipoDoc,
            nd: numDoc,
            nom: nombreDonante,
            tel: telDonante,
            em: emailDonante,
            id: { dir: oracle.BIND_OUT, type: oracle.NUMBER }
          }
        );
        idDonante = newDon.outBinds.id[0];
      }

      // Validar insumos
      for (const lot of lotes) {
        const cant = Number(lot.cantidad);
        if (!Number.isSafeInteger(Number(lot.id_insumo)) || !Number.isFinite(cant) || cant <= 0) {
          const err = new Error('Cada línea debe tener un insumo válido y una cantidad mayor a cero.');
          err.status = 400;
          throw err;
        }
        const insCheck = await conn.execute(
          `SELECT i.nombre, i.es_perecible, u.permite_fraccion
             FROM insumo i JOIN unidad_medida u ON u.id_unidad = i.id_unidad
            WHERE i.id_insumo = :id AND i.activo = 1`,
          { id: Number(lot.id_insumo) }
        );
        if (!insCheck.rows.length) {
          const err = new Error('Uno de los insumos seleccionados no está activo.');
          err.status = 400;
          throw err;
        }
        if (!insCheck.rows[0].PERMITE_FRACCION && !Number.isInteger(cant)) {
          const err = new Error('Ingresa una cantidad entera para insumos no fraccionables.');
          err.status = 400;
          throw err;
        }
        if (insCheck.rows[0].ES_PERECIBLE === 1) {
          if (!lot.fecha_vencimiento || !/^\d{4}-\d{2}-\d{2}$/.test(String(lot.fecha_vencimiento))) {
            const err = new Error(`Indica una fecha de vencimiento vigente para "${insCheck.rows[0].NOMBRE}".`);
            err.status = 400;
            throw err;
          }
        } else {
          lot.fecha_vencimiento = null;
        }
      }

      // Crear SOLICITUD de donación en estado REGISTRADA (NO suma stock ni Kardex hasta recepción física)
      const codigoActa = await nextCode(conn, 'donacion', 'codigo_acta', 'ACT');
      const donIns = await conn.execute(
        `INSERT INTO donacion (
           codigo_acta, id_donante, id_acopio, id_emergencia_destino, id_albergue_destino,
           modalidad_entrega, estado, fecha_estimada_llegada, observaciones
         ) VALUES (
           :acta, :donante, :acopio, :emerg, :albergue,
           :modalidad, 'REGISTRADA',
           CASE WHEN :fecEst IS NOT NULL THEN TO_DATE(:fecEst, 'YYYY-MM-DD') ELSE NULL END,
           :obs
         ) RETURNING id_donacion INTO :id`,
        {
          acta: codigoActa,
          donante: idDonante,
          acopio: Number(id_acopio),
          emerg: emergId,
          albergue: albergueId,
          modalidad,
          fecEst: estDateStr,
          obs: observaciones ? String(observaciones).slice(0, 255) : 'Solicitud enviada desde Portal Público de Donantes',
          id: { dir: oracle.BIND_OUT, type: oracle.NUMBER }
        }
      );
      const idDonacion = donIns.outBinds.id[0];

      // Registrar detalle ofrecido con cantidad_disponible = 0 y estado CUARENTENA
      // (solo pasa a APTO y suma al inventario cuando el gestor del centro de acopio confirma la recepción física)
      const loteBase = codigoActa.replace(/^ACT/, 'LOT');
      for (let i = 0; i < lotes.length; i++) {
        const lot = lotes[i];
        const nroLote = `${loteBase}-${String(i + 1).padStart(2, '0')}`;
        const fecVenc = lot.fecha_vencimiento ? String(lot.fecha_vencimiento).slice(0, 10) : null;
        const cant = Number(lot.cantidad);
        await conn.execute(
          `INSERT INTO detalle_donacion (
             id_donacion, id_acopio, id_insumo, nro_lote, fecha_vencimiento, cantidad, cantidad_disponible, estado_lote
           ) VALUES (
             :dnc, :aco, :ins, :lote,
             CASE WHEN :fec IS NOT NULL THEN TO_DATE(:fec, 'YYYY-MM-DD') ELSE NULL END,
             :cant, 0, 'CUARENTENA'
           )`,
          {
            dnc: idDonacion,
            aco: Number(id_acopio),
            ins: Number(lot.id_insumo),
            lote: nroLote,
            fec: fecVenc,
            cant
          }
        );
      }

      return {
        id_donacion: idDonacion,
        codigo_acta: codigoActa,
        estado: 'REGISTRADA',
        nombre_acopio: acoInfo.NOMBRE,
        direccion_acopio: acoInfo.DIRECCION,
        organizacion_acopio: acoInfo.ORGANIZACION
      };
    });

    return res.status(201).json({
      ok: true,
      ...result,
      message: `Tu solicitud de donación (${result.codigo_acta}) fue enviada al Centro de Acopio. El gestor se pondrá en contacto contigo y los insumos recién ingresarán al inventario cuando los entregues físicamente.`
    });
  } catch (err) {
    return next(err);
  }
});

// =============================================================================
// 4. POST /api/public/trazabilidad (Transparencia pública por acta o DNI/RUC)
// =============================================================================
router.post('/trazabilidad', async (req, res, next) => {
  try {
    const key = String(req.body.consulta || '').trim();
    if (key.length < 6 || key.length > 40) {
      return res.status(400).json({
        ok: false,
        error: {
          title: 'Revise la búsqueda',
          message: 'Ingrese el código completo del acta o su documento.'
        }
      });
    }
    const result = await query(
      `SELECT codigo_acta,fecha_recepcion_acopio,nombre_punto_acopio,id_det_donacion,
      nombre_insumo,unidad_medida,nro_lote,cantidad_donada_lote,saldo_lote_en_acopio,
      id_det_asignacion,numero_guia,nombre_albergue_destino,cantidad_enviada_albergue,cantidad_recibida_albergue,
      (SELECT fecha_asignacion FROM asignacion_albergue a WHERE a.id_asignacion=v.id_asignacion) AS fecha_despacho,
      id_dist_lote,cantidad_consumida_tramo,etapa_actual_tramo,codigo_familia_beneficiaria,
      tipo_consumo,turno_olla,fecha_entrega,fecha_consumo
      FROM vw_trazabilidad_donacion_fefo v
      WHERE UPPER(codigo_acta)=UPPER(:key) OR doc_num_donante=:key
      ORDER BY codigo_acta,id_det_donacion,id_det_asignacion,id_dist_lote`,
      { key }
    );
    const lots = new Map();
    for (const row of result.rows) {
      const id = row.id_det_donacion;
      if (!lots.has(id)) {
        lots.set(id, {
          codigo_acta: row.codigo_acta,
          fecha_recepcion: row.fecha_recepcion_acopio,
          acopio: row.nombre_punto_acopio,
          insumo: row.nombre_insumo,
          unidad: row.unidad_medida,
          lote: row.nro_lote,
          donado: row.cantidad_donada_lote,
          reserva: row.saldo_lote_en_acopio,
          despachos: new Map()
        });
      }
      if (row.id_det_asignacion) {
        const shipments = lots.get(id).despachos;
        if (!shipments.has(row.id_det_asignacion)) {
          shipments.set(row.id_det_asignacion, {
            guia: row.numero_guia,
            fecha: row.fecha_despacho,
            albergue: row.nombre_albergue_destino,
            enviado: row.cantidad_enviada_albergue,
            recibido: row.cantidad_recibida_albergue,
            destinos: new Map()
          });
        }
        if (row.id_dist_lote) {
          shipments.get(row.id_det_asignacion).destinos.set(row.id_dist_lote, {
            cantidad: row.cantidad_consumida_tramo,
            familia: row.codigo_familia_beneficiaria,
            uso: row.tipo_consumo || row.etapa_actual_tramo,
            turno: row.turno_olla,
            fecha: row.fecha_entrega || row.fecha_consumo
          });
        }
      }
    }
    res.set('Cache-Control', 'no-store');
    res.json({
      ok: true,
      lotes: [...lots.values()].map((l) => ({
        ...l,
        despachos: [...l.despachos.values()].map((d) => ({
          ...d,
          destinos: [...d.destinos.values()]
        }))
      }))
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;
