import React, { Children, useState } from 'react';
import Select from 'react-select';

function normalize(text) {
  return String(text).normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('es').trim();
}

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

export default function CatalogSelect({
  children,
  value,
  onChange,
  disabled,
  required,
  name,
  label,
  placeholder,
  searchCode = false
}) {
  const [text, setText] = useState('');
  const options = Children.toArray(children)
    .filter(React.isValidElement)
    .map(({ props }) => ({
      value: String(props.value),
      label: Children.toArray(props.children).join('').trim()
    }));

  const selected = options.find((option) => option.value === String(value ?? ''));
  const query = normalize(text);
  const choices = options.filter((option) => !required || option.value !== '');

  const matches = query
    ? choices
        .filter((option) => {
          const norm = normalize(option.label);
          const words = norm.split(/[^\p{L}\p{N}]+/u);
          return (
            norm.startsWith(query) ||
            words.some((word) => word.startsWith(query)) ||
            norm.includes(query) ||
            (searchCode && normalize(option.value).includes(query))
          );
        })
        .sort((a, b) => {
          const aStarts = normalize(a.label).startsWith(query) ? 0 : 1;
          const bStarts = normalize(b.label).startsWith(query) ? 0 : 1;
          return aStarts - bStarts;
        })
    : choices;

  const resolvedPlaceholder =
    placeholder ||
    (selected?.value === '' ? selected.label : 'Buscar y seleccionar…');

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
        options={matches}
        value={selected?.value || (!required && selected) ? selected : null}
        name={name}
        isDisabled={disabled}
        required={required}
        inputValue={text}
        placeholder={resolvedPlaceholder}
        filterOption={null}
        onInputChange={setText}
        menuPlacement="auto"
        menuPosition="fixed"
        menuShouldScrollIntoView={false}
        maxMenuHeight={260}
        styles={selectStyles}
        noOptionsMessage={() => 'Sin coincidencias. Prueba con otro nombre.'}
        onChange={(option) => {
          if (option) onChange({ target: { name, value: option.value } });
        }}
      />
    </div>
  );
}
