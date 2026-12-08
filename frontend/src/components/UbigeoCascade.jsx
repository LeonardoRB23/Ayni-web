import React, { useCallback, useEffect, useMemo, useState } from 'react';
import AsyncCatalogSelect from './AsyncCatalogSelect';
import {
  normalizeQuery,
  useAsyncCatalogSearch,
  useSmallCatalog
} from '../hooks/useCatalogSearch';

export default function UbigeoCascade({
  departamentosSeed = null,
  value = '',
  onChange,
  onLocationChange,
  required = true,
  stepNumber = null,
  title = 'Ubicación geográfica (Ubigeo INEI)',
  inline = false
}) {
  const { items: departamentos, loading: loadingDep } = useSmallCatalog(
    'ubigeo_departamentos',
    '/catalogs/ubigeo/departamentos',
    departamentosSeed
  );

  const [depInput, setDepInput] = useState('');
  const [selectedDep, setSelectedDep] = useState(null);

  const [provInput, setProvInput] = useState('');
  const [provMenuOpen, setProvMenuOpen] = useState(false);
  const [selectedProv, setSelectedProv] = useState(null);

  const [distInput, setDistInput] = useState('');
  const [distMenuOpen, setDistMenuOpen] = useState(false);
  const [selectedDist, setSelectedDist] = useState(null);

  useEffect(() => {
    if (!value && selectedDist) {
      setSelectedDist(null);
    }
  }, [value, selectedDist]);

  // 1. Filtro local instantáneo sobre los 25 departamentos en caché
  const depOptions = useMemo(() => {
    const q = normalizeQuery(depInput);
    const list = q
      ? departamentos
          .filter(
            (d) =>
              normalizeQuery(d.nombre).includes(q) || d.cod_departamento.startsWith(q)
          )
          .sort((a, b) => {
            const aS = normalizeQuery(a.nombre).startsWith(q) ? 0 : 1;
            const bS = normalizeQuery(b.nombre).startsWith(q) ? 0 : 1;
            return aS - bS;
          })
      : departamentos;
    return list.map((d) => ({
      value: d.cod_departamento,
      label: d.nombre
    }));
  }, [departamentos, depInput]);

  // 2. Provincias dependientes estrictamente de cod_departamento
  const buildProvUrl = useCallback(
    (q) => {
      if (!selectedDep?.value) return null;
      const params = new URLSearchParams({ cod_departamento: selectedDep.value, limit: '20' });
      if (q) params.set('q', q);
      return `/catalogs/ubigeo/provincias?${params.toString()}`;
    },
    [selectedDep?.value]
  );

  const { items: provincias, loading: loadingProv } = useAsyncCatalogSearch({
    enabled: Boolean(selectedDep?.value),
    parentKey: selectedDep?.value || '',
    inputValue: provInput,
    menuOpen: provMenuOpen,
    minChars: 0,
    debounceMs: 300,
    buildUrl: buildProvUrl
  });

  const provOptions = useMemo(
    () =>
      provincias.map((p) => ({
        value: p.cod_provincia,
        label: p.nombre,
        cod_departamento: p.cod_departamento
      })),
    [provincias]
  );

  // 3. Distritos dependientes estrictamente de cod_provincia
  const buildDistUrl = useCallback(
    (q) => {
      if (!selectedProv?.value) return null;
      const params = new URLSearchParams({ cod_provincia: selectedProv.value, limit: '20' });
      if (q) params.set('q', q);
      return `/catalogs/ubigeo/distritos?${params.toString()}`;
    },
    [selectedProv?.value]
  );

  const { items: distritos, loading: loadingDist } = useAsyncCatalogSearch({
    enabled: Boolean(selectedProv?.value),
    parentKey: selectedProv?.value || '',
    inputValue: distInput,
    menuOpen: distMenuOpen,
    minChars: 2,
    debounceMs: 300,
    buildUrl: buildDistUrl
  });

  const distOptions = useMemo(
    () =>
      distritos.map((d) => ({
        value: d.id_distrito,
        label: d.nombre
      })),
    [distritos]
  );

  // Limpieza en cascada y notificación de ubicación para el mapa
  const handleSelectDep = (option) => {
    setSelectedDep(option || null);
    setDepInput('');
    setSelectedProv(null);
    setProvInput('');
    setSelectedDist(null);
    setDistInput('');
    onChange?.('', null);
    onLocationChange?.(
      option
        ? {
            level: 'departamento',
            cod_departamento: option.value,
            departamento: option.label,
            provincia: '',
            distrito: ''
          }
        : null
    );
  };

  const handleSelectProv = (option) => {
    setSelectedProv(option || null);
    setProvInput('');
    setSelectedDist(null);
    setDistInput('');
    onChange?.('', null);
    onLocationChange?.(
      option
        ? {
            level: 'provincia',
            cod_departamento: selectedDep?.value || '',
            departamento: selectedDep?.label || '',
            provincia: option.label,
            distrito: ''
          }
        : selectedDep
        ? {
            level: 'departamento',
            cod_departamento: selectedDep.value,
            departamento: selectedDep.label,
            provincia: '',
            distrito: ''
          }
        : null
    );
  };

  const handleSelectDist = (option) => {
    setSelectedDist(option || null);
    setDistInput('');
    onChange?.(option ? option.value : '', option || null);
    onLocationChange?.(
      option
        ? {
            level: 'distrito',
            cod_departamento: selectedDep?.value || '',
            departamento: selectedDep?.label || '',
            provincia: selectedProv?.label || '',
            distrito: option.label
          }
        : selectedProv
        ? {
            level: 'provincia',
            cod_departamento: selectedDep?.value || '',
            departamento: selectedDep?.label || '',
            provincia: selectedProv.label,
            distrito: ''
          }
        : null
    );
  };

  const grid = (
    <div className="form-grid" style={{ marginBottom: 0 }}>
      <div className="form-group">
        <span className="field-label-row">Departamento</span>
        <AsyncCatalogSelect
          label="Departamento"
          placeholder="Buscar departamento (ej. Lima, Cusco)…"
          options={depOptions}
          value={selectedDep}
          inputValue={depInput}
          onInputChange={(val, meta) => {
            if (meta.action === 'input-change') setDepInput(val);
            if (meta.action === 'menu-close') setDepInput('');
          }}
          onChange={handleSelectDep}
          isLoading={loadingDep}
          required={required}
        />
      </div>

      <div className="form-group">
        <span className="field-label-row">Provincia</span>
        <AsyncCatalogSelect
          label="Provincia"
          placeholder={
            selectedDep
              ? `Buscar provincia en ${selectedDep.label}…`
              : 'Primero selecciona departamento'
          }
          options={provOptions}
          value={selectedProv}
          inputValue={provInput}
          onInputChange={(val, meta) => {
            if (meta.action === 'input-change') setProvInput(val);
            if (meta.action === 'menu-close') setProvInput('');
          }}
          onMenuOpen={() => setProvMenuOpen(true)}
          onMenuClose={() => setProvMenuOpen(false)}
          onChange={handleSelectProv}
          isDisabled={!selectedDep}
          isLoading={loadingProv}
          required={required}
          noOptionsMessage={() =>
            selectedDep
              ? 'Sin provincias coincidentes en este departamento.'
              : 'Selecciona primero un departamento.'
          }
        />
      </div>

      <div className="form-group">
        <span className="field-label-row">Distrito</span>
        <AsyncCatalogSelect
          label="Distrito"
          placeholder={
            selectedProv
              ? `Buscar distrito en ${selectedProv.label}…`
              : 'Primero selecciona provincia'
          }
          options={distOptions}
          value={selectedDist}
          inputValue={distInput}
          onInputChange={(val, meta) => {
            if (meta.action === 'input-change') setDistInput(val);
            if (meta.action === 'menu-close') setDistInput('');
          }}
          onMenuOpen={() => setDistMenuOpen(true)}
          onMenuClose={() => setDistMenuOpen(false)}
          onChange={handleSelectDist}
          isDisabled={!selectedProv}
          isLoading={loadingDist}
          required={required}
          noOptionsMessage={() => {
            if (!selectedProv) return 'Selecciona primero una provincia.';
            if (distInput.trim().length === 1) return 'Escribe al menos 2 caracteres para buscar…';
            return 'Sin distritos coincidentes en esta provincia.';
          }}
        />
      </div>
    </div>
  );

  if (inline) return grid;

  return (
    <div className="form-section">
      <div className="form-section-title">
        {stepNumber !== null && <span className="form-step-badge">{stepNumber}</span>}
        <span>{title}</span>
      </div>
      {grid}
    </div>
  );
}
