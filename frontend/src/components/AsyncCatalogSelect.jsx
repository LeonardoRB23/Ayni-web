import React from 'react';
import Select from 'react-select';

const selectStyles = {
  menu: (base) => ({
    ...base,
    zIndex: 9999,
    minWidth: '100%'
  }),
  menuPortal: (base) => ({
    ...base,
    zIndex: 9999
  })
};

export default function AsyncCatalogSelect({
  label,
  name,
  options = [],
  value = null,
  inputValue,
  onInputChange,
  onChange,
  onMenuOpen,
  onMenuClose,
  isDisabled = false,
  isLoading = false,
  isClearable = true,
  required = false,
  placeholder = 'Buscar y seleccionar…',
  noOptionsMessage,
  loadingMessage = () => 'Buscando…',
  formatOptionLabel
}) {
  return (
    <div
      className="catalog-select-wrap"
      onClick={(e) => {
        e.preventDefault();
      }}
    >
      <Select
        className="catalog-select"
        classNamePrefix="catalog"
        aria-label={label}
        name={name}
        options={options}
        value={value}
        inputValue={inputValue}
        onInputChange={(val, meta) => {
          if (
            meta.action === 'input-change' ||
            meta.action === 'set-value' ||
            meta.action === 'menu-close'
          ) {
            onInputChange?.(val, meta);
          }
        }}
        onChange={onChange}
        onMenuOpen={onMenuOpen}
        onMenuClose={onMenuClose}
        isDisabled={isDisabled}
        isLoading={isLoading}
        isClearable={isClearable}
        required={required}
        filterOption={null}
        placeholder={placeholder}
        menuPlacement="auto"
        menuPosition="fixed"
        menuShouldScrollIntoView={false}
        maxMenuHeight={260}
        styles={selectStyles}
        loadingMessage={loadingMessage}
        noOptionsMessage={
          noOptionsMessage || (() => 'Sin coincidencias. Prueba con otro nombre.')
        }
        formatOptionLabel={formatOptionLabel}
      />
    </div>
  );
}
