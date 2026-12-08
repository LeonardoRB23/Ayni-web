import React, {useState} from 'react';
import OperationModal from './OperationModal';
import {api} from '../services/api';

export default function RegisterProduct({maestros, depot, onSaved}) {
  const [busy,setBusy] = useState(false);
  const [feedback,setFeedback] = useState(null);
  const [close,setClose] = useState(0);

  async function save(event) {
    event.preventDefault();
    event.stopPropagation();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setFeedback(null);
    try {
      const {id_insumo} = await api.post('/transactions/insumos', {
        modo:'producto', id_acopio:depot, nombre:fields.get('nombre'), presentacion:fields.get('presentacion'),
        id_categoria:Number(fields.get('categoria')), id_unidad:Number(fields.get('unidad')),
        volumen_m3:Number(fields.get('volumen')), stock_max_def:Number(fields.get('maximo')),
        es_perecible:Number(fields.has('perecible')), apto_olla_comun:Number(fields.has('olla'))
      });
      await onSaved(id_insumo);
      form.reset();
      setClose(value=>value+1);
    } catch(error) {
      setFeedback({type:'error',title:'Revisa el producto',message:error.message});
    } finally {
      setBusy(false);
    }
  }

  return <OperationModal title="Registrar producto nuevo" busy={busy} closeSignal={close} feedback={feedback}
    onOpen={()=>setFeedback(null)}>
    <form onSubmit={save}>
      <p>Agrega un producto al catálogo para usarlo en este lote y en futuras donaciones.</p>
      <label>Nombre del producto<input name="nombre" required maxLength={150} placeholder="Ej. Fresa"/></label>
      <label>Tipo de insumo<select name="categoria" defaultValue="" required>
        <option value="" disabled>Elige una categoría</option>
        {maestros.categorias?.map(c=><option key={c.id_categoria} value={c.id_categoria}>{c.nombre}</option>)}
      </select></label>
      <label>Presentación<input name="presentacion" required maxLength={80} placeholder="Ej. A granel o bolsa de 1 kg"/></label>
      <label>¿Cómo se cuenta en el inventario?<select name="unidad" defaultValue="" required>
        <option value="" disabled>Elige una unidad</option>
        {maestros.unidades?.map(u=><option key={u.id_unidad} value={u.id_unidad}>{u.nombre} ({u.factor_peso_kg} kg)</option>)}
      </select></label>
      <label><input name="perecible" type="checkbox"/> Requiere fecha de vencimiento en cada lote</label>
      <label><input name="olla" type="checkbox"/> Se puede usar en la olla común</label>
      <fieldset><legend>Almacenamiento</legend>
        <label>Volumen que ocupa una unidad (m³)<input name="volumen" type="number" min="0.0001" max="9999.9999" step="0.0001" required/></label>
        <label>Stock máximo de referencia (en la unidad elegida)<input name="maximo" type="number" min="0.01" max="9999999999.99" step="0.01" required/></label>
      </fieldset>
      <button className="btn btn-primary" disabled={busy}>Guardar y usar en este lote</button>
    </form>
  </OperationModal>;
}
