import React from 'react';
import { Trash2 } from 'lucide-react';
import LogisticsCascade from './LogisticsCascade';
import { InfoTip } from './Tooltip';

const normalize = (value) =>
  String(value || '')
    .trim()
    .replace(/\s+/g, ' ')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase();

export function newLot() {
  return {
    id_insumo: null,
    selected_insumo: null,
    nombre: '',
    presentacion: '',
    id_unidad: '',
    id_categoria: '',
    volumen_m3: '',
    stock_max_def: '',
    apto_olla_comun: 0,
    es_perecible: 0,
    cantidad: '',
    nro_lote: '',
    fecha_vencimiento: ''
  };
}

function existingProduct(lot, items = []) {
  if (lot.selected_insumo) return lot.selected_insumo;
  if (lot.id_insumo) {
    const byId = items.find((row) => Number(row.id_insumo) === Number(lot.id_insumo));
    if (byId) return byId;
  }
  if (!lot.nombre || !lot.presentacion) return null;
  return (
    items.find(
      (row) =>
        normalize(row.nombre) === normalize(lot.nombre) &&
        normalize(row.presentacion) === normalize(lot.presentacion)
    ) || null
  );
}

export function donationLine(lot, items = []) {
  const existing = existingProduct(lot, items);
  const {
    cantidad,
    nro_lote,
    fecha_vencimiento,
    id_insumo,
    selected_insumo,
    ...fields
  } = lot;

  const product = existing
    ? { id_insumo: Number(existing.id_insumo) }
    : {
        producto: {
          ...fields,
          id_unidad: Number(fields.id_unidad),
          id_categoria: Number(fields.id_categoria),
          stock_max_def: Number(fields.stock_max_def),
          volumen_m3: Number(fields.volumen_m3)
        }
      };

  return {
    ...product,
    cantidad: Number(cantidad),
    fecha_vencimiento: (existing ?? lot).es_perecible ? fecha_vencimiento : null
  };
}

export default function DonationLot({ lot, masters, index, actaPreview, update, remove }) {
  const existing = existingProduct(lot, masters?.insumos || []);
  const data = existing ?? lot;
  const unit = masters?.unidades?.find((u) => Number(u.id_unidad) === Number(data.id_unidad));
  const autoLotPreview = actaPreview
    ? `${String(actaPreview).replace(/^ACT/, 'LOT')}-${String(index + 1).padStart(2, '0')}`
    : 'Se asignará al guardar';

  const handleSelectCategoria = (catId) => {
    const keepInsumo =
      existing && catId && String(existing.id_categoria) === String(catId);
    if (keepInsumo) {
      update({ id_categoria: catId });
    } else {
      update({
        id_categoria: catId,
        id_insumo: null,
        selected_insumo: null,
        ...(existing
          ? {
              nombre: '',
              presentacion: '',
              id_unidad: '',
              es_perecible: 0,
              apto_olla_comun: 0,
              volumen_m3: '',
              stock_max_def: '',
              fecha_vencimiento: ''
            }
          : {})
      });
    }
  };

  const handleSelectInsumo = (insumoObj) => {
    if (!insumoObj) {
      update({
        id_insumo: null,
        selected_insumo: null,
        nombre: '',
        presentacion: '',
        id_unidad: '',
        es_perecible: 0,
        apto_olla_comun: 0,
        volumen_m3: '',
        stock_max_def: '',
        fecha_vencimiento: ''
      });
      return;
    }
    // Autocompleta categoría, unidad de medida y atributos del catálogo automáticamente
    update({
      id_insumo: insumoObj.id_insumo,
      selected_insumo: insumoObj,
      id_categoria: String(insumoObj.id_categoria),
      id_unidad: String(insumoObj.id_unidad),
      nombre: insumoObj.nombre,
      presentacion: insumoObj.presentacion,
      es_perecible: Number(insumoObj.es_perecible || 0),
      apto_olla_comun: Number(insumoObj.apto_olla_comun || 0),
      volumen_m3: insumoObj.volumen_m3,
      stock_max_def: insumoObj.stock_max_def,
      fecha_vencimiento: insumoObj.es_perecible ? lot.fecha_vencimiento : ''
    });
  };

  const handleSelectUnidad = (uniId) => {
    update({ id_unidad: uniId });
  };

  return (
    <fieldset className="donation-lot">
      <legend>Producto / Lote {index + 1}</legend>

      {/* Cascada Logística: Categoría -> Insumo (SKU/Nombre) + Unidad de Medida */}
      <LogisticsCascade
        categoriasSeed={masters?.categorias}
        unidadesSeed={masters?.unidades}
        idCategoria={data.id_categoria}
        idUnidad={data.id_unidad}
        selectedInsumo={existing}
        onSelectCategoria={handleSelectCategoria}
        onSelectInsumo={handleSelectInsumo}
        onSelectUnidad={handleSelectUnidad}
      />

      {!existing && (
        <div className="form-grid">
          <label>
            <span className="field-label-row">Nombre de producto nuevo</span>
            <input
              value={lot.nombre}
              onChange={(e) => update({ nombre: e.target.value })}
              maxLength={150}
              placeholder="Ej. Quinua Perlada (si no existe en catálogo)"
              required
            />
          </label>
          <label>
            <span className="field-label-row">Presentación</span>
            <input
              value={lot.presentacion}
              onChange={(e) => update({ presentacion: e.target.value })}
              maxLength={80}
              placeholder="Ej. Bolsa de 1 kg o Caja x 24"
              required
            />
          </label>
        </div>
      )}

      <div className="form-grid">
        <label>
          <span className="field-label-row">
            <span>Cantidad recibida</span>
            {unit && (
              <small className="mono" style={{ color: 'var(--accent)' }}>
                ({unit.codigo})
              </small>
            )}
          </span>
          <input
            type="number"
            placeholder={unit?.permite_fraccion ? 'Ej. 25.5' : 'Ej. 50'}
            min={unit?.permite_fraccion ? '0.01' : '1'}
            step={unit?.permite_fraccion ? '0.01' : '1'}
            required
            value={lot.cantidad}
            onChange={(e) => update({ cantidad: e.target.value })}
          />
        </label>

        <label>
          <span className="field-label-row">
            <span>Número de lote</span>
            <InfoTip text="Código generado automáticamente por el sistema para trazabilidad y prioridad FEFO." />
          </span>
          <input
            type="text"
            className="mono"
            readOnly
            value={autoLotPreview}
          />
        </label>

        {!!data.es_perecible && (
          <label>
            <span className="field-label-row">
              <span>Fecha de vencimiento</span>
              <InfoTip text="El sistema prioriza despachar primero los lotes con fecha más cercana (FEFO)." />
            </span>
            <input
              type="date"
              required
              value={lot.fecha_vencimiento}
              onChange={(e) => update({ fecha_vencimiento: e.target.value })}
            />
          </label>
        )}
      </div>

      {existing ? (
        <p className="inline-note" style={{ margin: 0 }}>
          Insumo del catálogo seleccionado (<strong className="mono">{existing.sku}</strong>): categoría, unidad y reglas FEFO completadas automáticamente.
        </p>
      ) : (
        <div className="form-grid">
          <label>
            <span className="field-label-row">
              <span>Volumen por unidad (m³)</span>
              <InfoTip text="Espacio aproximado que ocupa una unidad en almacén (ej. 0.005 m³)." />
            </span>
            <input
              type="number"
              placeholder="Ej. 0.005"
              min="0.0001"
              step="0.0001"
              max="9999.9999"
              value={lot.volumen_m3}
              onChange={(e) => update({ volumen_m3: e.target.value })}
              required
            />
          </label>
          <label>
            <span className="field-label-row">
              <span>Stock máximo de referencia</span>
              <InfoTip text="Cantidad óptima de referencia usada por el semáforo de abastecimiento." />
            </span>
            <input
              type="number"
              placeholder="Ej. 500"
              min="0.01"
              step="0.01"
              max="9999999999.99"
              value={lot.stock_max_def}
              onChange={(e) => update({ stock_max_def: e.target.value })}
              required
            />
          </label>
          <label className="lot-flag">
            <input
              type="checkbox"
              checked={!!lot.es_perecible}
              onChange={(e) =>
                update({ es_perecible: Number(e.target.checked), fecha_vencimiento: '' })
              }
            />
            <span>Tiene fecha de vencimiento</span>
          </label>
          <label className="lot-flag">
            <input
              type="checkbox"
              checked={!!lot.apto_olla_comun}
              onChange={(e) => update({ apto_olla_comun: Number(e.target.checked) })}
            />
            <span>Apto para olla común</span>
          </label>
        </div>
      )}

      {remove && (
        <div>
          <button type="button" className="btn btn-secondary" onClick={remove}>
            <Trash2 size={15} /> Quitar producto
          </button>
        </div>
      )}
    </fieldset>
  );
}
