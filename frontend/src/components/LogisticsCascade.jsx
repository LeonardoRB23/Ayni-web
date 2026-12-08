import React, { useCallback, useMemo, useState } from 'react';
import AsyncCatalogSelect from './AsyncCatalogSelect';
import {
  normalizeQuery,
  useAsyncCatalogSearch,
  useSmallCatalog
} from '../hooks/useCatalogSearch';

export default function LogisticsCascade({
  categoriasSeed = null,
  unidadesSeed = null,
  idCategoria = '',
  idUnidad = '',
  selectedInsumo = null,
  onSelectCategoria,
  onSelectInsumo,
  onSelectUnidad,
  disableUnidadWhenInsumoSelected = true
}) {
  const { items: categorias, loading: loadingCat } = useSmallCatalog(
    'logistica_categorias',
    '/catalogs/logistica/categorias',
    categoriasSeed
  );
  const { items: unidades, loading: loadingUni } = useSmallCatalog(
    'logistica_unidades',
    '/catalogs/logistica/unidades',
    unidadesSeed
  );

  const [catInput, setCatInput] = useState('');
  const [insInput, setInsInput] = useState('');
  const [insMenuOpen, setInsMenuOpen] = useState(false);
  const [uniInput, setUniInput] = useState('');

  const catOptions = useMemo(() => {
    const q = normalizeQuery(catInput);
    const list = q
      ? categorias.filter(
          (c) =>
            normalizeQuery(c.nombre).includes(q) ||
            normalizeQuery(c.codigo_cat).includes(q)
        )
      : categorias;
    return list.map((c) => ({
      value: String(c.id_categoria),
      label: c.nombre
    }));
  }, [categorias, catInput]);

  const currentCatOption = useMemo(() => {
    if (!idCategoria) return null;
    const found = categorias.find((c) => String(c.id_categoria) === String(idCategoria));
    return found ? { value: String(found.id_categoria), label: found.nombre } : null;
  }, [categorias, idCategoria]);

  const buildInsUrl = useCallback(
    (q) => {
      const params = new URLSearchParams({ limit: '20' });
      if (idCategoria) params.set('id_categoria', String(idCategoria));
      if (q) params.set('q', q);
      return `/catalogs/logistica/insumos?${params.toString()}`;
    },
    [idCategoria]
  );

  const { items: insumos, loading: loadingIns } = useAsyncCatalogSearch({
    enabled: true,
    parentKey: String(idCategoria || 'ALL'),
    inputValue: insInput,
    menuOpen: insMenuOpen,
    minChars: 0,
    debounceMs: 300,
    buildUrl: buildInsUrl
  });

  const insOptions = useMemo(
    () =>
      insumos.map((ins) => ({
        value: String(ins.id_insumo),
        label: `${ins.nombre} (${ins.presentacion})`,
        sku: ins.sku,
        unidad_codigo: ins.unidad_codigo || ins.unidad_medida,
        raw: ins
      })),
    [insumos]
  );

  const currentInsOption = useMemo(() => {
    if (!selectedInsumo) return null;
    return {
      value: String(selectedInsumo.id_insumo),
      label: `${selectedInsumo.nombre} (${selectedInsumo.presentacion})`,
      sku: selectedInsumo.sku,
      unidad_codigo: selectedInsumo.unidad_codigo || selectedInsumo.unidad_medida,
      raw: selectedInsumo
    };
  }, [selectedInsumo]);

  const uniOptions = useMemo(() => {
    const q = normalizeQuery(uniInput);
    const list = q
      ? unidades.filter(
          (u) =>
            normalizeQuery(u.codigo).includes(q) ||
            normalizeQuery(u.nombre).includes(q)
        )
      : unidades;
    return list.map((u) => ({
      value: String(u.id_unidad),
      label: `${u.nombre} (${u.codigo})`
    }));
  }, [unidades, uniInput]);

  const currentUniOption = useMemo(() => {
    if (!idUnidad) return null;
    const found = unidades.find((u) => String(u.id_unidad) === String(idUnidad));
    return found
      ? {
          value: String(found.id_unidad),
          label: `${found.nombre} (${found.codigo})`
        }
      : null;
  }, [unidades, idUnidad]);

  return (
    <div className="form-grid" style={{ marginBottom: '0.85rem' }}>
      <div className="form-group">
        <span className="field-label-row">Categoría de insumo</span>
        <AsyncCatalogSelect
          label="Categoría de insumo"
          placeholder="Buscar categoría (ej. Agua, Alimentos)…"
          options={catOptions}
          value={currentCatOption}
          inputValue={catInput}
          onInputChange={(val, meta) => {
            if (meta.action === 'input-change') setCatInput(val);
            if (meta.action === 'menu-close') setCatInput('');
          }}
          onChange={(opt) => {
            setCatInput('');
            onSelectCategoria?.(opt ? opt.value : '');
          }}
          isLoading={loadingCat}
        />
      </div>

      <div className="form-group form-field-wide">
        <span className="field-label-row">Buscar insumo en catálogo (por nombre o SKU)</span>
        <AsyncCatalogSelect
          label="Insumo del catálogo"
          placeholder={
            currentCatOption
              ? `Buscar en ${currentCatOption.label} por nombre o SKU…`
              : 'Buscar en todo el catálogo (ej. Arroz, AGU-BOT-25L, Gas)…'
          }
          options={insOptions}
          value={currentInsOption}
          inputValue={insInput}
          onInputChange={(val, meta) => {
            if (meta.action === 'input-change') setInsInput(val);
            if (meta.action === 'menu-close') setInsInput('');
          }}
          onMenuOpen={() => setInsMenuOpen(true)}
          onMenuClose={() => setInsMenuOpen(false)}
          onChange={(opt) => {
            setInsInput('');
            onSelectInsumo?.(opt ? opt.raw : null);
          }}
          isLoading={loadingIns}
          noOptionsMessage={() =>
            'Sin coincidencias en catálogo. Puedes registrar un producto nuevo abajo.'
          }
          formatOptionLabel={(opt) => (
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.6rem', alignItems: 'center' }}>
              <div>
                <div style={{ fontWeight: 600 }}>{opt.label}</div>
                <small className="mono" style={{ color: 'var(--text-muted)', fontSize: '0.73rem' }}>
                  {opt.sku}
                </small>
              </div>
              {opt.unidad_codigo && (
                <span className="badge badge-info mono" style={{ fontSize: '0.68rem' }}>
                  {opt.unidad_codigo}
                </span>
              )}
            </div>
          )}
        />
      </div>

      <div className="form-group">
        <span className="field-label-row">Unidad de medida</span>
        <AsyncCatalogSelect
          label="Unidad de medida"
          placeholder="Buscar unidad (ej. KG, SACO, BALON_10)…"
          options={uniOptions}
          value={currentUniOption}
          inputValue={uniInput}
          onInputChange={(val, meta) => {
            if (meta.action === 'input-change') setUniInput(val);
            if (meta.action === 'menu-close') setUniInput('');
          }}
          onChange={(opt) => {
            setUniInput('');
            onSelectUnidad?.(opt ? opt.value : '');
          }}
          isDisabled={Boolean(disableUnidadWhenInsumoSelected && selectedInsumo)}
          isLoading={loadingUni}
          isClearable={!selectedInsumo}
          required
        />
      </div>
    </div>
  );
}
