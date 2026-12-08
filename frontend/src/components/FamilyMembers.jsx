import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import CatalogSelect from './CatalogSelect';
import { InfoTip } from './Tooltip';

export const blankMember = (head = false) => ({
  tipo_documento: 'DNI',
  num_documento: '',
  nombres: '',
  apellidos: '',
  fecha_nacimiento: '',
  nacionalidad: 'PE',
  sexo: 'F',
  parentesco: head ? 'JEFE' : 'HIJO',
  es_jefe: head ? 1 : 0,
  es_receptor_autorizado: head ? 1 : 0,
  es_gestante: 0,
  tiene_discapacidad: 0,
  enfermedad_cronica: 0,
  necesidades_especiales: ''
});

export default function FamilyMembers({ members, onChange, nacionalidades }) {
  const update = (index, field, value) =>
    onChange(members.map((m, i) => (i === index ? { ...m, [field]: value } : m)));

  return (
    <section className="family-members">
      {members.map((member, index) => (
        <fieldset key={index}>
          <legend>
            Persona {index + 1}
            {member.es_jefe ? ' · Jefe de familia' : ''}
          </legend>
          <div className="form-grid">
            <label>
              <span className="field-label-row">Documento</span>
              <select
                value={member.tipo_documento}
                onChange={(e) =>
                  onChange(
                    members.map((m, i) =>
                      i === index
                        ? {
                            ...m,
                            tipo_documento: e.target.value,
                            num_documento: e.target.value === 'INDOCUMENTADO_TEMP' ? null : ''
                          }
                        : m
                    )
                  )
                }
              >
                {['DNI', 'CE', 'PASAPORTE', 'CUI_MENOR', 'INDOCUMENTADO_TEMP'].map((type) => (
                  <option key={type} value={type}>
                    {type === 'INDOCUMENTADO_TEMP' ? 'Sin documento por el momento' : type}
                  </option>
                ))}
              </select>
            </label>

            <label>
              <span className="field-label-row">Número de documento</span>
              <input
                required
                disabled={member.tipo_documento === 'INDOCUMENTADO_TEMP'}
                placeholder={
                  member.tipo_documento === 'INDOCUMENTADO_TEMP'
                    ? 'No requerido temporalmente'
                    : member.tipo_documento === 'DNI'
                    ? 'Ej. 74281930'
                    : 'Ej. 001234567'
                }
                value={member.num_documento || ''}
                pattern={member.tipo_documento === 'DNI' ? '[0-9]{8}' : undefined}
                maxLength={member.tipo_documento === 'DNI' ? 8 : 25}
                onChange={(e) => update(index, 'num_documento', e.target.value)}
              />
            </label>

            <label>
              <span className="field-label-row">Nombres</span>
              <input
                required
                maxLength={100}
                placeholder="Ej. Rosa María"
                value={member.nombres}
                onChange={(e) => update(index, 'nombres', e.target.value)}
              />
            </label>

            <label>
              <span className="field-label-row">Apellidos</span>
              <input
                required
                maxLength={100}
                placeholder="Ej. Quispe Flores"
                value={member.apellidos}
                onChange={(e) => update(index, 'apellidos', e.target.value)}
              />
            </label>

            <label>
              <span className="field-label-row">Fecha de nacimiento</span>
              <input
                required
                type="date"
                max={new Date().toISOString().slice(0, 10)}
                value={member.fecha_nacimiento}
                onChange={(e) => update(index, 'fecha_nacimiento', e.target.value)}
              />
            </label>

            <div className="form-group">
              <span className="field-label-row">Nacionalidad</span>
              <CatalogSelect
                label="Nacionalidad"
                placeholder="Buscar país…"
                searchCode
                required
                value={member.nacionalidad}
                onChange={(e) => update(index, 'nacionalidad', e.target.value)}
              >
                {nacionalidades.map((pais) => (
                  <option key={pais.codigo} value={pais.codigo}>
                    {pais.nombre}
                  </option>
                ))}
              </CatalogSelect>
            </div>

            <label>
              <span className="field-label-row">Sexo</span>
              <select
                value={member.sexo}
                onChange={(e) =>
                  onChange(
                    members.map((m, i) =>
                      i === index ? { ...m, sexo: e.target.value, es_gestante: 0 } : m
                    )
                  )
                }
              >
                <option value="F">Femenino</option>
                <option value="M">Masculino</option>
              </select>
            </label>

            <label>
              <span className="field-label-row">Parentesco</span>
              <select
                value={member.parentesco}
                disabled={!!member.es_jefe}
                onChange={(e) => update(index, 'parentesco', e.target.value)}
              >
                {['JEFE', 'CONYUGE', 'HIJO', 'PADRE', 'MADRE', 'HERMANO', 'OTRO'].map((value) => (
                  <option key={value} value={value}>
                    {value}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="member-flags">
            <label>
              <input
                type="radio"
                name="family-head"
                checked={!!member.es_jefe}
                onChange={() =>
                  onChange(
                    members.map((m, i) => ({
                      ...m,
                      es_jefe: i === index ? 1 : 0,
                      parentesco:
                        i === index ? 'JEFE' : m.parentesco === 'JEFE' ? 'OTRO' : m.parentesco,
                      es_receptor_autorizado: i === index ? 1 : m.es_receptor_autorizado
                    }))
                  )
                }
              />
              <span>Jefe de familia</span>
            </label>

            {[
              ['es_receptor_autorizado', 'Puede recibir ayuda'],
              ['tiene_discapacidad', 'Discapacidad'],
              ['enfermedad_cronica', 'Enfermedad crónica'],
              ...(member.sexo === 'F' ? [['es_gestante', 'Gestante']] : [])
            ].map(([field, label]) => (
              <label key={field}>
                <input
                  type="checkbox"
                  checked={!!member[field]}
                  disabled={field === 'es_receptor_autorizado' && !!member.es_jefe}
                  onChange={(e) => update(index, field, e.target.checked ? 1 : 0)}
                />
                <span>{label}</span>
              </label>
            ))}
            <InfoTip text="Estas condiciones suman puntaje automático en la cola de prioridad de atención." />
          </div>

          <label>
            <span className="field-label-row">Necesidades especiales u observaciones (opcional)</span>
            <textarea
              rows={2}
              maxLength={255}
              placeholder="Ej. Requiere leche infantil, medicamentos para hipertensión o silla de ruedas…"
              value={member.necesidades_especiales}
              onChange={(e) => update(index, 'necesidades_especiales', e.target.value)}
            />
          </label>

          <button
            type="button"
            className="btn btn-secondary"
            disabled={members.length === 1 || !!member.es_jefe}
            onClick={() => onChange(members.filter((_, i) => i !== index))}
          >
            <Trash2 size={15} /> Quitar persona
          </button>
        </fieldset>
      ))}

      <button
        type="button"
        className="btn btn-secondary"
        onClick={() => onChange([...members, blankMember()])}
      >
        <Plus size={15} /> Añadir integrante
      </button>
    </section>
  );
}
