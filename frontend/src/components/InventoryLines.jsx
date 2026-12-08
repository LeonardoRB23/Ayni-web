import React, { useEffect, useState } from 'react';
import { Plus, RefreshCw, Trash2 } from 'lucide-react';
import CatalogSelect from './CatalogSelect';
import OperationModal from './OperationModal';
import { TableSkeleton } from './Skeleton';
import { api } from '../services/api';
import { formatNumber } from '../utils/format';

export function useInventory(type, site, revision = 0) {
  const [state, setState] = useState({ data: [], loading: true, error: '', site: null });
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let active = true;
    setState({ data: [], loading: true, error: '', site });
    if (!site) {
      setState({ data: [], loading: false, error: 'Selecciona una sede.', site });
      return;
    }
    api
      .get(`/operaciones/inventario/${type}/${site}`)
      .then((r) => {
        if (active) setState({ data: r.data, loading: false, error: '', site });
      })
      .catch((e) => {
        if (active) setState({ data: [], loading: false, error: e.message, site });
      });
    return () => {
      active = false;
    };
  }, [type, site, revision, refresh]);
  return {
    ...state,
    data: state.site === site ? state.data : [],
    reload: () => setRefresh((v) => v + 1)
  };
}

export function InventoryTable({ items }) {
  return items.length ? (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Suministro</th>
            <th>Disponible</th>
            <th>Unidad</th>
          </tr>
        </thead>
        <tbody>
          {items.map((i) => (
            <tr key={i.id_insumo}>
              <td style={{ fontWeight: 600 }}>{i.nombre}</td>
              <td className="mono" style={{ fontWeight: 700, color: '#166b50' }}>
                {formatNumber(i.disponible)}
              </td>
              <td>{i.unidad_medida}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  ) : (
    <p style={{ padding: '0.75rem 0', color: 'var(--text-secondary)' }}>
      No hay suministros disponibles en esta sede.
    </p>
  );
}

export function InventoryButton({ inventory }) {
  return (
    <OperationModal title="Ver suministros disponibles" onOpen={inventory.reload}>
      {inventory.loading ? (
        <TableSkeleton rows={4} cols={3} />
      ) : inventory.error ? (
        <p role="alert">{inventory.error}</p>
      ) : (
        <InventoryTable items={inventory.data} />
      )}
      <p style={{ marginTop: '0.75rem', fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
        Se muestran las cantidades aptas y no vencidas que se pueden retirar.
      </p>
    </OperationModal>
  );
}

export default function InventoryLines({
  inventory,
  items,
  onChange,
  quantity = 'cantidad',
  meal = false
}) {
  const stock = inventory.data.filter((i) => !meal || i.apto_olla_comun === 1);
  const update = (index, changes) =>
    onChange(items.map((row, i) => (i === index ? { ...row, ...changes } : row)));

  return (
    <section className="inventory-lines">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
        <small style={{ color: 'var(--text-secondary)' }}>
          {stock.length > 0
            ? `${formatNumber(stock.length, 0)} suministros disponibles en esta sede`
            : 'Consulta la disponibilidad antes de registrar'}
        </small>
        <button type="button" className="btn btn-secondary" onClick={inventory.reload}>
          <RefreshCw size={14} /> Actualizar stock
        </button>
      </div>

      {inventory.loading ? (
        <TableSkeleton rows={2} cols={3} />
      ) : inventory.error ? (
        <p role="alert" className="alert-banner alert-error">
          {inventory.error}
        </p>
      ) : !stock.length ? (
        <p role="status" className="inline-note">
          No hay suministros disponibles{meal ? ' aptos para olla común' : ''} en esta sede.
        </p>
      ) : null}

      {stock.length > 0 &&
        items.map((item, index) => {
          const selected = stock.find((s) => s.id_insumo === Number(item.id_insumo));
          const used = items.reduce(
            (n, row, i) =>
              i !== index && Number(row.id_insumo) === Number(item.id_insumo)
                ? n + Number(row[quantity] || 0)
                : n,
            0
          );
          const remaining = Math.max(0, (selected?.disponible || 0) - used);
          return (
            <div className="inventory-line" key={index}>
              <div className="form-group">
                <span className="field-label-row">Suministro</span>
                <CatalogSelect
                  label="Suministro"
                  placeholder="Buscar suministro disponible…"
                  required
                  value={selected ? item.id_insumo : ''}
                  onChange={(e) =>
                    update(index, { id_insumo: Number(e.target.value), [quantity]: '' })
                  }
                >
                  <option value="">Selecciona un suministro</option>
                  {stock
                    .filter(
                      (s) =>
                        s.id_insumo === Number(item.id_insumo) ||
                        !items.some((r, i) => i !== index && Number(r.id_insumo) === s.id_insumo)
                    )
                    .map((s) => (
                      <option key={s.id_insumo} value={s.id_insumo}>
                        {s.nombre} · {formatNumber(s.disponible)} {s.unidad_medida} disponibles
                      </option>
                    ))}
                </CatalogSelect>
              </div>

              <label>
                <span className="field-label-row">Cantidad</span>
                <input
                  required
                  type="number"
                  min="0.01"
                  step="0.01"
                  max={remaining}
                  placeholder={selected ? `Máx. ${formatNumber(remaining)}` : 'Ej. 10'}
                  value={item[quantity]}
                  onChange={(e) => update(index, { [quantity]: e.target.value })}
                />
                <small>
                  {selected
                    ? `Disponible: ${formatNumber(remaining)} ${selected.unidad_medida}`
                    : 'Selecciona primero un suministro'}
                </small>
              </label>

              <button
                type="button"
                className="btn btn-secondary"
                style={{ alignSelf: 'center' }}
                disabled={items.length === 1}
                onClick={() => onChange(items.filter((_, i) => i !== index))}
                aria-label="Quitar suministro"
              >
                <Trash2 size={15} /> Quitar
              </button>
            </div>
          );
        })}

      <div>
        <button
          type="button"
          className="btn btn-secondary"
          disabled={inventory.loading || !stock.length || items.length >= stock.length}
          onClick={() => onChange([...items, { id_insumo: '', [quantity]: '' }])}
        >
          <Plus size={15} /> Agregar otro suministro
        </button>
      </div>
    </section>
  );
}
