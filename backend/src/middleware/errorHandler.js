/**
 * Traductor centralizado de excepciones de dominio PL/SQL (ORA-20001 a ORA-20010)
 * y restricciones declarativas de Oracle 26ai hacia respuestas HTTP estructuradas.
 */
const DOMAIN_ERRORS = {
  20001: {
    httpStatus: 409,
    code: 'E_STOCK_FEFO_INSUFICIENTE',
    title: 'Stock FEFO Insuficiente'
  },
  20002: {
    httpStatus: 409,
    code: 'E_CAPACIDAD_FISICA_EXCEDIDA',
    title: 'Capacidad Física o Aforo Excedido'
  },
  20003: {
    httpStatus: 409,
    code: 'E_DOBLE_BENEFICIO_DETECTADO',
    title: 'Alerta Antifraude: Doble Beneficio Detectado'
  },
  20004: {
    httpStatus: 409,
    code: 'E_CONFLICTO_CONCURRENCIA_OPT',
    title: 'Conflicto de Estado o Concurrencia Optimista'
  },
  20005: {
    httpStatus: 409,
    code: 'E_OPERACION_DUPLICADA_IDEMPOT',
    title: 'Operación Duplicada (Idempotencia)'
  },
  20006: {
    httpStatus: 400,
    code: 'E_LOTE_BLOQUEADO_O_VENCIDO',
    title: 'Regla de Lote / Insumo Inválida'
  },
  20010: {
    httpStatus: 403,
    code: 'E_KARDEX_INMUTABLE',
    title: 'Violación de Inmutabilidad Forense del Kardex'
  }
};

function extractCleanOraMessage(rawMessage = '') {
  const firstLine = String(rawMessage).split('\n')[0];
  return firstLine.replace(/^ORA-\d+:\s*/, '').trim();
}

function errorHandler(err, req, res, next) {
  if (err.status === 400) return res.status(400).json({ok:false,error:{title:'Revise los datos',message:err.message}});
  const rawMsg = err?.message || String(err);
  const oraMatch = rawMsg.match(/ORA-(\d{5})/);
  const oraNum = err?.errorNum || (oraMatch ? Number(oraMatch[1]) : null);

  if (oraNum && DOMAIN_ERRORS[oraNum]) {
    const info = DOMAIN_ERRORS[oraNum];
    return res.status(info.httpStatus).json({
      ok: false,
      error: {
        oraCode: `ORA-${oraNum}`,
        domainCode: info.code,
        title: info.title,
        message: extractCleanOraMessage(rawMsg)
      }
    });
  }

  if (oraNum === 1) {
    return res.status(409).json({
      ok: false,
      error: {
        oraCode: 'ORA-00001',
        domainCode: 'E_UNICIDAD_VIOLADA',
        title: 'Registro Duplicado',
        message: extractCleanOraMessage(rawMsg)
      }
    });
  }

  if (oraNum === 2290 || oraNum === 2291 || oraNum === 2292) {
    return res.status(400).json({
      ok: false,
      error: {
        oraCode: `ORA-0${oraNum}`,
        domainCode: 'E_INTEGRIDAD_DECLARATIVA',
        title: 'Restricción de Integridad de Base de Datos',
        message: extractCleanOraMessage(rawMsg)
      }
    });
  }

  const status = err.statusCode || 500;
  return res.status(status).json({
    ok: false,
    error: {
      oraCode: oraNum ? `ORA-${oraNum}` : null,
      domainCode: err.code || 'INTERNAL_ERROR',
      title: err.title || 'Error en el Servidor',
      message: extractCleanOraMessage(rawMsg)
    }
  });
}

module.exports = { errorHandler, DOMAIN_ERRORS };
