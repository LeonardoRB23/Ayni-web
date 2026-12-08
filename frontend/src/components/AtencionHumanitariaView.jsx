import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Boxes,
  ClipboardCheck,
  GitMerge,
  HeartHandshake,
  Megaphone,
  RefreshCw,
  UserPlus,
  Users,
  Utensils
} from 'lucide-react';
import Campaigns, { campaignName } from './Campaigns';
import CatalogSelect from './CatalogSelect';
import ConfirmationModal from './ConfirmationModal';
import DeliveryHistory from './DeliveryHistory';
import FamilyDirectory, { FamilySearch } from './FamilyDirectory';
import FamilyMembers, { blankMember } from './FamilyMembers';
import InventoryLines, { InventoryTable, useInventory } from './InventoryLines';
import ModuleTabs from './ModuleTabs';
import OperationModal from './OperationModal';
import UbigeoCascade from './UbigeoCascade';
import { TableSkeleton } from './Skeleton';
import Tooltip, { InfoTip } from './Tooltip';
import { permissions } from '../services/permissions';
import { api } from '../services/api';
import { formatInteger, formatNumber } from '../utils/format';

export default function AtencionHumanitariaView({ maestros, user, onGlobalRefresh }) {
  const access = permissions(user);
  const [tab, setTab] = useState(() =>
    user.rol === 'EMPADRONADOR'
      ? 'empadronar'
      : access.distribute
      ? 'cola'
      : access.register
      ? 'empadronar'
      : access.campaigns
      ? 'campanas'
      : access.merge
      ? 'reunificacion'
      : 'familias'
  );
  const [campaigns, setCampaigns] = useState([]);
  const [today, setToday] = useState('');
  const [campaignError, setCampaignError] = useState('');

  async function loadCampaigns() {
    if (!access.distribute && !access.campaigns) return;
    try {
      const r = await api.get('/operaciones/campanas');
      setCampaigns(r.data);
      setToday(r.hoy);
      setCampaignError('');
    } catch (e) {
      setCampaignError(e.message);
    }
  }

  useEffect(() => {
    loadCampaigns();
  }, []);

  const [recipients, setRecipients] = useState([]);
  const [deliveryOpen, setDeliveryOpen] = useState(0);
  const [deliveryClose, setDeliveryClose] = useState(0);
  const [mergeClose, setMergeClose] = useState(0);
  const [familyRevision, setFamilyRevision] = useState(0);
  const [albergueSel, setAlbergueSel] = useState(maestros?.albergues?.[0]?.id_albergue || '');
  const [cola, setCola] = useState([]);
  const [loadingCola, setLoadingCola] = useState(true);
  const [reunificaciones, setReunificaciones] = useState([]);
  const [feedback, setFeedback] = useState(null);
  const [loading, setLoading] = useState(false);
  const [lastEntregaId, setLastEntregaId] = useState(null);
  const [confirmModal, setConfirmModal] = useState(null);

  const [entForm, setEntForm] = useState({
    id_empadronamiento: 0,
    id_ciclo: '',
    id_integrante_receptor: 0,
    tipo_entrega: 'RACION_DIARIA',
    observacion: 'Entrega humanitaria priorizada por vulnerabilidad'
  });
  const [itemsEnt, setItemsEnt] = useState([{ id_insumo: '', cantidad: '' }]);

  const [ollaForm, setOllaForm] = useState({
    id_albergue: maestros?.albergues?.[0]?.id_albergue || 1,
    turno_olla: 'ALMUERZO',
    raciones_preparadas: 150,
    observacion: 'Preparación de olla común del turno'
  });
  const [itemsOlla, setItemsOlla] = useState([{ id_insumo: '', cantidad: '' }]);
  const [stockRevision, setStockRevision] = useState(0);

  const deliverySite =
    cola.find((f) => f.id_empadronamiento === entForm.id_empadronamiento)?.id_albergue ||
    albergueSel;
  const deliveryStock = useInventory('albergue', access.distribute ? deliverySite : null, stockRevision);
  const mealStock = useInventory('albergue', access.distribute ? ollaForm.id_albergue : null, stockRevision);

  useEffect(() => {
    setItemsEnt([{ id_insumo: '', cantidad: '' }]);
    setEntForm((f) => ({ ...f, id_ciclo: '', tipo_entrega: 'RACION_DIARIA' }));
  }, [deliverySite]);

  useEffect(() => {
    setItemsOlla([{ id_insumo: '', cantidad: '' }]);
  }, [ollaForm.id_albergue]);

  const [empForm, setEmpForm] = useState({
    codigo_familia: 'Se asignará al guardar',
    id_distrito_origen: '',
    direccion_origen: '',
    condicion_vivienda: 'DESTRUIDA',
    telefono: '',
    estado_familia: 'CONSOLIDADA',
    id_albergue: maestros?.albergues?.[0]?.id_albergue || '',
    tipo_registro: 'FAMILIAR',
    numero_carpa: ''
  });

  useEffect(() => {
    const shelters = (maestros?.albergues || []).filter((a) => a.estado !== 'CERRADO');
    if (
      shelters.length > 0 &&
      !shelters.some((a) => Number(a.id_albergue) === Number(empForm.id_albergue))
    ) {
      setEmpForm((prev) => ({ ...prev, id_albergue: shelters[0].id_albergue }));
    }
    if (
      shelters.length > 0 &&
      !shelters.some((a) => Number(a.id_albergue) === Number(albergueSel))
    ) {
      setAlbergueSel(shelters[0].id_albergue);
    }
  }, [maestros?.albergues]);
  const [integrantesEmp, setIntegrantesEmp] = useState([blankMember(true)]);

  const [fusForm, setFusForm] = useState({
    id_familia_origen: 0,
    id_familia_destino: 0,
    motivo: ''
  });

  const cargarColaYReunificaciones = async () => {
    setLoadingCola(true);
    try {
      const [resCola, resReun] = await Promise.all([
        albergueSel
          ? api.get(`/views/cola-prioridad?id_albergue=${albergueSel}`)
          : Promise.resolve({ data: [] }),
        access.merge ? api.get('/views/padron-reunificacion') : Promise.resolve({ data: [] })
      ]);
      const rows = resCola.data || [];
      setCola(rows);
      setReunificaciones(resReun.data || []);

      if (rows.length > 0) {
        const first = rows[0];
        setEntForm((prev) => ({
          ...prev,
          id_empadronamiento: first.id_empadronamiento,
          id_integrante_receptor: first.id_jefe_familia || 0
        }));
      } else {
        setEntForm((prev) => ({ ...prev, id_empadronamiento: 0, id_integrante_receptor: 0 }));
      }
    } catch (_) {
    } finally {
      setLoadingCola(false);
    }
  };

  useEffect(() => {
    cargarColaYReunificaciones();
  }, [albergueSel]);

  useEffect(() => {
    let active = true;
    const family = cola.find((f) => f.id_empadronamiento === entForm.id_empadronamiento);
    setRecipients([]);
    if (family) {
      api
        .get('/catalogs/familias/' + family.id_familia + '/integrantes')
        .then((result) => {
          if (!active) return;
          const authorized = result.integrantes.filter(
            (i) => i.es_receptor_autorizado === 1 && i.estado === 'ACTIVO'
          );
          setRecipients(authorized);
          setEntForm((current) => ({
            ...current,
            id_integrante_receptor: authorized[0]?.id_integrante || 0
          }));
        })
        .catch(() => {
          if (active) setRecipients([]);
        });
    }
    return () => {
      active = false;
    };
  }, [cola, entForm.id_empadronamiento]);

  const handleSeleccionarFamiliaEnCola = (row) => {
    setEntForm({
      ...entForm,
      id_empadronamiento: row.id_empadronamiento,
      id_integrante_receptor: row.id_jefe_familia || 0
    });
  };

  const handleRegistrarEntrega = async (e) => {
    e.preventDefault();
    setLoading(true);
    setFeedback(null);
    const familiaObj = cola.find((f) => f.id_empadronamiento === entForm.id_empadronamiento);
    const receptorObj = recipients.find(
      (r) => Number(r.id_integrante) === Number(entForm.id_integrante_receptor)
    );
    const totalUnidades = itemsEnt.reduce((s, it) => s + Number(it.cantidad || 0), 0);

    try {
      const res = await api.post('/transactions/distribucion/entregas-familiares', {
        ...entForm,
        id_usuario: user?.id_usuario || 5,
        items: itemsEnt
      });
      setLastEntregaId(res.id_entrega);
      setStockRevision((v) => v + 1);
      setItemsEnt([{ id_insumo: '', cantidad: '' }]);
      setDeliveryClose((v) => v + 1);
      setConfirmModal({
        title: 'Entrega familiar registrada',
        detail: `Entrega #${formatInteger(res.id_entrega)}`,
        message: 'Se descontaron los productos del inventario y se registró el beneficio de la familia.',
        details: [
          { label: 'Familia beneficiaria', value: familiaObj?.codigo_familia || 'Registrada', mono: true },
          {
            label: 'Receptor autorizado',
            value: receptorObj ? `${receptorObj.nombres} ${receptorObj.apellidos}` : 'Confirmado'
          },
          { label: 'Tipo de ayuda', value: entForm.tipo_entrega.replaceAll('_', ' ') },
          { label: 'Insumos entregados', value: `${formatInteger(itemsEnt.length)} líneas (${formatNumber(totalUnidades)} u.)` }
        ]
      });
      await cargarColaYReunificaciones();
      if (onGlobalRefresh) onGlobalRefresh();
    } catch (err) {
      setFeedback({
        type: 'error',
        oraCode: err.oraCode,
        domainCode: err.domainCode,
        title: err.title || 'No se pudo registrar la entrega',
        message: `${err.message}`
      });
    } finally {
      setLoading(false);
    }
  };

  const handleRegistrarOllaComun = async (e) => {
    e.preventDefault();
    setLoading(true);
    setFeedback(null);
    const albergueObj = (maestros?.albergues || []).find(
      (a) => Number(a.id_albergue) === Number(ollaForm.id_albergue)
    );
    const totalIngredientes = itemsOlla.reduce((s, it) => s + Number(it.cantidad || 0), 0);

    try {
      const res = await api.post('/transactions/distribucion/olla-comun', {
        ...ollaForm,
        id_usuario: user?.id_usuario || 5,
        items: itemsOlla
      });
      setStockRevision((v) => v + 1);
      setItemsOlla([{ id_insumo: '', cantidad: '' }]);
      setConfirmModal({
        title: 'Consumo de olla común registrado',
        detail: `Consumo #${formatInteger(res.id_consumo)}`,
        message: 'Se descontaron los ingredientes utilizados del almacén del albergue.',
        details: [
          { label: 'Albergue', value: albergueObj?.nombre || '' },
          { label: 'Turno', value: ollaForm.turno_olla },
          { label: 'Raciones preparadas', value: `${formatInteger(ollaForm.raciones_preparadas)} porciones` },
          { label: 'Ingredientes usados', value: `${formatInteger(itemsOlla.length)} insumos (${formatNumber(totalIngredientes)} u.)` }
        ]
      });
      if (onGlobalRefresh) onGlobalRefresh();
    } catch (err) {
      setFeedback({
        type: 'error',
        oraCode: err.oraCode,
        domainCode: err.domainCode,
        title: err.title || 'No se pudo registrar el consumo',
        message: err.message
      });
    } finally {
      setLoading(false);
    }
  };

  const handleEmpadronarFamilia = async (e) => {
    e.preventDefault();
    if (!empForm.id_albergue) {
      setFeedback({
        type: 'error',
        title: 'Albergue requerido',
        message: 'No hay un albergue activo disponible para registrar la familia. Solicita a tu organización habilitar o asignarte un albergue.'
      });
      return;
    }
    setLoading(true);
    setFeedback(null);
    const albergueObj = (maestros?.albergues || []).find(
      (a) => Number(a.id_albergue) === Number(empForm.id_albergue)
    );
    const cantIntegrantes = integrantesEmp.length;

    try {
      const res = await api.post('/transactions/damnificados/empadronar', {
        ...empForm,
        id_promotor: user?.id_usuario || 11,
        integrantes: integrantesEmp
      });
      setConfirmModal({
        title: 'Familia empadronada',
        detail: res.familia?.codigo_familia || 'Registro confirmado',
        message: 'La familia y todos sus integrantes quedaron ingresados en la cola de prioridad.',
        details: [
          { label: 'Código familiar', value: res.familia?.codigo_familia, mono: true },
          {
            label: 'Puntaje de prioridad',
            value: `${formatInteger(res.familia?.puntaje_vulnerabilidad)} / 100 pts`
          },
          { label: 'Albergue asignado', value: albergueObj?.nombre || '' },
          { label: 'Carpa', value: empForm.numero_carpa || 'Por asignar' },
          { label: 'Integrantes registrados', value: `${formatInteger(cantIntegrantes)} personas` }
        ]
      });
      setIntegrantesEmp([blankMember(true)]);
      setEmpForm({
        ...empForm,
        codigo_familia: 'Se asignará al guardar',
        direccion_origen: '',
        telefono: '',
        numero_carpa: ''
      });
      setFamilyRevision((v) => v + 1);
      await cargarColaYReunificaciones();
      if (onGlobalRefresh) await onGlobalRefresh();
    } catch (err) {
      setFeedback({
        type: 'error',
        oraCode: err.oraCode,
        domainCode: err.domainCode,
        title: err.title || 'No se pudo empadronar la familia',
        message: err.message
      });
    } finally {
      setLoading(false);
    }
  };

  const handleFusionarFamilias = async (e) => {
    e.preventDefault();
    setLoading(true);
    setFeedback(null);
    const motivo = fusForm.motivo;
    try {
      const res = await api.post('/transactions/damnificados/fusionar-familias', {
        ...fusForm,
        id_usuario: user?.id_usuario || 2
      });
      setMergeClose((v) => v + 1);
      setFusForm({ id_familia_origen: 0, id_familia_destino: 0, motivo: '' });
      setFamilyRevision((v) => v + 1);
      await cargarColaYReunificaciones();
      if (onGlobalRefresh) await onGlobalRefresh();
      setConfirmModal({
        title: 'Reunificación familiar confirmada',
        detail: `Fusión #${formatInteger(res.id_fusion)}`,
        message: 'Los integrantes del registro provisional ahora pertenecen al núcleo consolidado.',
        details: [
          { label: 'ID de fusión', value: `#${formatInteger(res.id_fusion)}`, mono: true },
          { label: 'Motivo', value: motivo }
        ]
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        oraCode: err.oraCode,
        domainCode: err.domainCode,
        title: err.title || 'No se pudo reunificar',
        message: err.message
      });
    } finally {
      setLoading(false);
    }
  };

  const pendingFamiliesCount = cola.filter((r) => r.estado_ayuda === 'PENDIENTE').length;

  // Empadronador: registrar y consultar familias.
  // Jefe de albergue: entregar (cola + entregas del día), olla común y stock.
  // Admin de organización: campañas de ayuda y unión de familias separadas.
  const tabs = [
    access.register && {
      id: 'empadronar',
      label: 'Empadronar familia',
      icon: UserPlus
    },
    access.distribute && {
      id: 'cola',
      sections: ['cola', 'entregas'],
      label: 'Entregar ayuda',
      icon: HeartHandshake,
      badge: pendingFamiliesCount ? formatInteger(pendingFamiliesCount) : undefined,
      badgeTone: pendingFamiliesCount ? 'warning' : ''
    },
    access.distribute && {
      id: 'olla',
      label: 'Olla común',
      icon: Utensils
    },
    access.distribute && {
      id: 'suministros',
      label: 'Stock del albergue',
      icon: Boxes
    },
    access.campaigns && {
      id: 'campanas',
      label: 'Campañas',
      icon: Megaphone
    },
    access.merge && {
      id: 'reunificacion',
      sections: ['reunificacion', 'familias'],
      label: 'Familias',
      icon: GitMerge,
      badge: reunificaciones.length ? formatInteger(reunificaciones.length) : undefined
    },
    access.register && {
      id: 'familias',
      label: 'Familias registradas',
      icon: Users
    }
  ];

  const feedbackBanner = feedback && (
    <div
      className="alert-banner alert-error"
      style={{ flexShrink: 0, marginBottom: '0.75rem' }}
      role="alert"
    >
      <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start' }}>
        <AlertTriangle size={20} />
        <div>
          <div style={{ fontWeight: 700 }}>
            {feedback.oraCode && <span className="mono">[{feedback.oraCode}] </span>}
            {feedback.title}
          </div>
          <div style={{ fontSize: '0.84rem', marginTop: '0.15rem' }}>{feedback.message}</div>
        </div>
      </div>
      <button
        className="btn btn-secondary"
        onClick={() => setFeedback(null)}
        style={{ padding: '0.25rem 0.6rem' }}
      >
        Cerrar
      </button>
    </div>
  );

  return (
    <>
      <ModuleTabs
        tabs={tabs}
        activeTab={tab}
        onChange={(next) => {
          setFeedback(null);
          setTab(next);
          if (next === 'olla') mealStock.reload();
          if (next === 'suministros' || next === 'cola') deliveryStock.reload();
        }}
      >
        {(current) => {
          if (current === 'empadronar' && access.register) {
            return (
              <section className="card admin-form-card">
                <div className="card-header">
                  <div>
                    <div className="card-title">
                      <UserPlus size={18} color="var(--accent)" />
                      Empadronar familia damnificada
                    </div>
                    <div className="card-subtitle">
                      Registra la ficha del hogar, su ubicación en el albergue y cada integrante para calcular su prioridad.
                    </div>
                  </div>
                </div>

                <div className="admin-form-body">
                  {feedbackBanner}

                  <form onSubmit={handleEmpadronarFamilia} className="inline-form">
                    <div className="form-section">
                      <div className="form-section-title">
                        <span className="form-step-badge">1</span>
                        <span>Datos de vivienda y origen</span>
                      </div>
                      <div className="form-grid" style={{ marginBottom: 0 }}>
                        <div className="form-group">
                          <label className="field-label-row">
                            <span>Código de la familia</span>
                            <InfoTip text="Código único generado automáticamente al guardar." />
                          </label>
                          <input
                            type="text"
                            value={maestros?.codes?.codigo_familia || empForm.codigo_familia}
                            readOnly
                            required
                          />
                        </div>

                        <div className="form-group">
                          <label className="field-label-row">
                            <span>Estado de la vivienda</span>
                            <InfoTip text="Aporta puntaje directo al índice de vulnerabilidad (0 a 100 pts)." />
                          </label>
                          <select
                            value={empForm.condicion_vivienda}
                            onChange={(e) =>
                              setEmpForm({ ...empForm, condicion_vivienda: e.target.value })
                            }
                          >
                            <option value="DESTRUIDA">DESTRUIDA (+40 pts)</option>
                            <option value="INHABITABLE">INHABITABLE (+30 pts)</option>
                            <option value="AFECTADA">AFECTADA (+15 pts)</option>
                            <option value="SIN_DANO">SIN DAÑO (+5 pts)</option>
                          </select>
                        </div>

                        <div className="form-group form-field-wide">
                          <UbigeoCascade
                            departamentosSeed={maestros?.departamentos}
                            inline
                            value={empForm.id_distrito_origen}
                            onChange={(id_distrito_origen) =>
                              setEmpForm((prev) => ({ ...prev, id_distrito_origen }))
                            }
                          />
                        </div>

                        <div className="form-group">
                          <label className="field-label-row">Dirección de origen</label>
                          <input
                            required
                            placeholder="Ej. Jr. Los Pinos 340, A.H. San Antonio"
                            value={empForm.direccion_origen}
                            onChange={(e) =>
                              setEmpForm({ ...empForm, direccion_origen: e.target.value })
                            }
                          />
                        </div>

                        <div className="form-group">
                          <label className="field-label-row">Teléfono de contacto (opcional)</label>
                          <input
                            placeholder="Ej. 987 654 321"
                            value={empForm.telefono}
                            onChange={(e) => setEmpForm({ ...empForm, telefono: e.target.value })}
                          />
                        </div>
                      </div>
                    </div>

                    <div className="form-section">
                      <div className="form-section-title">
                        <span className="form-step-badge">2</span>
                        <span>Alojamiento en albergue</span>
                      </div>
                      <div className="form-grid" style={{ marginBottom: 0 }}>
                        <div className="form-group form-field-wide">
                          <label className="field-label-row">Albergue donde se aloja</label>
                          <CatalogSelect
                            label="Albergue"
                            placeholder="Seleccionar albergue…"
                            disabled={(maestros?.albergues || []).filter((a) => a.estado !== 'CERRADO').length <= 1}
                            value={empForm.id_albergue}
                            onChange={(e) =>
                              setEmpForm({ ...empForm, id_albergue: Number(e.target.value) })
                            }
                          >
                            {(maestros?.albergues || [])
                              .filter((a) => a.estado !== 'CERRADO')
                              .map((a) => (
                                <option key={a.id_albergue} value={a.id_albergue}>
                                  {a.nombre}
                                </option>
                              ))}
                          </CatalogSelect>
                        </div>

                        <div className="form-group">
                          <label className="field-label-row">Carpa o módulo asignado</label>
                          <input
                            placeholder="Ej. Carpa C-14"
                            value={empForm.numero_carpa}
                            onChange={(e) =>
                              setEmpForm({ ...empForm, numero_carpa: e.target.value })
                            }
                          />
                        </div>

                        <div className="form-group">
                          <label className="field-label-row">
                            <span>Tipo de registro</span>
                            <InfoTip text="Elige provisional si registras a una persona separada que luego será reunificada con su familia." />
                          </label>
                          <select
                            value={empForm.tipo_registro}
                            onChange={(e) =>
                              setEmpForm({ ...empForm, tipo_registro: e.target.value })
                            }
                          >
                            <option value="FAMILIAR">Familia consolidada</option>
                            <option value="INDIVIDUAL_PROVISIONAL">Una persona, registro provisional</option>
                          </select>
                        </div>
                      </div>
                    </div>

                    <div className="form-section">
                      <div className="form-section-title">
                        <span className="form-step-badge">3</span>
                        <span>Integrantes a empadronar ({formatInteger(integrantesEmp.length)} personas)</span>
                      </div>
                      <FamilyMembers
                        nacionalidades={maestros.nacionalidades}
                        members={integrantesEmp}
                        onChange={setIntegrantesEmp}
                      />
                    </div>

                    <div className="form-footer-actions">
                      <button type="submit" className="btn btn-primary" disabled={loading}>
                        <UserPlus size={16} />
                        {loading ? 'Guardando…' : 'Guardar familia e integrantes'}
                      </button>
                    </div>
                  </form>
                </div>
              </section>
            );
          }

          if (current === 'cola' && access.distribute) {
            return (
              <div className="card panel-card">
                <div className="card-header">
                  <div>
                    <div className="card-title">
                      <HeartHandshake size={18} color="#166b50" />
                      Familias pendientes de atención
                      <InfoTip text="Ordenadas automáticamente según puntaje de vulnerabilidad y estado de atención diaria." />
                    </div>
                    <div className="card-subtitle">
                      Selecciona «Entregar ayuda» en cualquier fila para registrar el kit o ración del día.
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
                    <div style={{ minWidth: 230 }}>
                      <CatalogSelect
                        label="Albergue"
                        placeholder="Filtrar por albergue…"
                        value={albergueSel}
                        onChange={(e) => setAlbergueSel(Number(e.target.value))}
                      >
                        {(maestros?.albergues || [])
                          .filter((a) => a.estado !== 'CERRADO')
                          .map((a) => (
                            <option key={a.id_albergue} value={a.id_albergue}>
                              {a.nombre}
                            </option>
                          ))}
                      </CatalogSelect>
                    </div>

                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => {
                        setFeedback(null);
                        deliveryStock.reload();
                        loadCampaigns();
                        setDeliveryOpen((v) => v + 1);
                      }}
                    >
                      <HeartHandshake size={16} /> Registrar entrega
                    </button>
                  </div>
                </div>

                {campaignError && <p role="alert">{campaignError}</p>}
                {feedbackBanner}

                {loadingCola ? (
                  <TableSkeleton rows={6} cols={8} />
                ) : (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Orden</th>
                          <th>Código de familia</th>
                          <th>Prioridad</th>
                          <th>Vivienda</th>
                          <th>Representante</th>
                          <th>Carpa</th>
                          <th>Estado</th>
                          <th>Hoy</th>
                          <th>Acción</th>
                        </tr>
                      </thead>
                      <tbody>
                        {cola.map((row) => (
                          <tr key={row.id_empadronamiento}>
                            <td className="mono" style={{ fontWeight: 800, color: 'var(--accent)' }}>
                              #{formatInteger(row.posicion_cola_albergue)}
                            </td>
                            <td>
                              <span className="mono" style={{ fontWeight: 700 }}>
                                {row.codigo_familia}
                              </span>
                              <div style={{ fontSize: '0.71rem', color: 'var(--text-secondary)' }}>
                                Empad. #{formatInteger(row.id_empadronamiento)} ({row.estado_familia})
                              </div>
                            </td>
                            <td>
                              <Tooltip
                                text={
                                  row.puntaje_vulnerabilidad >= 70
                                    ? 'Vulnerabilidad alta (prioridad máxima)'
                                    : row.puntaje_vulnerabilidad >= 45
                                    ? 'Vulnerabilidad media'
                                    : 'Vulnerabilidad estándar'
                                }
                              >
                                <span
                                  className={`badge ${
                                    row.puntaje_vulnerabilidad >= 70
                                      ? 'badge-rojo'
                                      : row.puntaje_vulnerabilidad >= 45
                                      ? 'badge-naranja'
                                      : 'badge-verde'
                                  }`}
                                >
                                  {formatInteger(row.puntaje_vulnerabilidad)} / 100 pts
                                </span>
                              </Tooltip>
                            </td>
                            <td className="mono" style={{ fontSize: '0.77rem' }}>
                              {row.condicion_vivienda}
                            </td>
                            <td>
                              <div style={{ fontWeight: 600 }}>{row.nombre_jefe_familia}</div>
                              <div
                                className="mono"
                                style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}
                              >
                                {row.doc_tipo_jefe}: {row.doc_num_jefe} (ID #{formatInteger(row.id_jefe_familia)})
                              </div>
                            </td>
                            <td className="mono">{row.numero_carpa || '—'}</td>
                            <td>
                              <span
                                className={`badge ${
                                  row.estado_ayuda === 'PENDIENTE'
                                    ? 'badge-rojo'
                                    : row.estado_ayuda === 'EN_ATENCION'
                                    ? 'badge-naranja'
                                    : 'badge-verde'
                                }`}
                              >
                                {row.estado_ayuda.replaceAll('_', ' ')}
                              </span>
                            </td>
                            <td className="mono">{formatInteger(row.entregas_validas_hoy)}</td>
                            <td>
                              <button
                                disabled={!access.distribute}
                                className="btn btn-secondary"
                                style={{ padding: '0.3rem 0.65rem', fontSize: '0.78rem' }}
                                onClick={() => {
                                  handleSeleccionarFamiliaEnCola(row);
                                  setFeedback(null);
                                  deliveryStock.reload();
                                  loadCampaigns();
                                  setDeliveryOpen((value) => value + 1);
                                }}
                              >
                                Entregar ayuda
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          }

          if (current === 'olla' && access.distribute) {
            return (
              <section className="card admin-form-card">
                <div className="card-header">
                  <div>
                    <div className="card-title">
                      <Utensils size={18} color="#915600" />
                      Consumo de olla común
                    </div>
                    <div className="card-subtitle">
                      Registra las raciones preparadas del turno y descuenta ingredientes aptos del almacén.
                    </div>
                  </div>
                </div>

                <div className="admin-form-body">
                  {feedbackBanner}

                  <form onSubmit={handleRegistrarOllaComun}>
                    <div className="admin-split-form">
                      <div className="form-section" style={{ marginBottom: 0 }}>
                        <div className="form-section-title">
                          <span className="form-step-badge">1</span>
                          <span>Datos del turno de cocina</span>
                        </div>
                        <div className="form-grid" style={{ marginBottom: 0 }}>
                          <div className="form-group form-field-wide">
                            <label className="field-label-row">Albergue donde se cocina</label>
                            <CatalogSelect
                              label="Albergue"
                              placeholder="Seleccionar albergue con olla común…"
                              disabled={!access.all}
                              value={ollaForm.id_albergue}
                              onChange={(e) =>
                                setOllaForm({ ...ollaForm, id_albergue: Number(e.target.value) })
                              }
                            >
                              {(maestros?.albergues || [])
                                .filter((a) => a.tiene_olla_comun === 1 && a.estado !== 'CERRADO')
                                .map((a) => (
                                  <option key={a.id_albergue} value={a.id_albergue}>
                                    {a.nombre}
                                  </option>
                                ))}
                            </CatalogSelect>
                          </div>

                          <div className="form-group">
                            <label className="field-label-row">
                              <span>Fecha operativa</span>
                              <InfoTip text="El consumo se registra automáticamente con la fecha de hoy." />
                            </label>
                            <input type="date" readOnly value={today} />
                          </div>

                          <div className="form-group">
                            <label className="field-label-row">Turno de comida</label>
                            <select
                              value={ollaForm.turno_olla}
                              onChange={(e) =>
                                setOllaForm({ ...ollaForm, turno_olla: e.target.value })
                              }
                            >
                              <option value="DESAYUNO">Desayuno</option>
                              <option value="ALMUERZO">Almuerzo</option>
                              <option value="CENA">Cena</option>
                              <option value="SUPLEMENTO">Suplemento</option>
                            </select>
                          </div>

                          <div className="form-group">
                            <label className="field-label-row">Porciones preparadas</label>
                            <input
                              type="number"
                              min="1"
                              placeholder="Ej. 150"
                              value={ollaForm.raciones_preparadas}
                              onChange={(e) =>
                                setOllaForm({
                                  ...ollaForm,
                                  raciones_preparadas: Number(e.target.value)
                                })
                              }
                            />
                          </div>

                          <div className="form-group form-field-wide">
                            <label className="field-label-row">Observación (opcional)</label>
                            <textarea
                              rows={2}
                              placeholder="Ej. Almuerzo: arroz con lentejas y conserva de pescado…"
                              value={ollaForm.observacion}
                              onChange={(e) =>
                                setOllaForm({ ...ollaForm, observacion: e.target.value })
                              }
                            />
                          </div>
                        </div>
                      </div>

                      <div className="form-section" style={{ marginBottom: 0 }}>
                        <div className="form-section-title">
                          <span className="form-step-badge">2</span>
                          <span>Ingredientes utilizados</span>
                        </div>

                        <InventoryLines
                          inventory={mealStock}
                          items={itemsOlla}
                          onChange={setItemsOlla}
                          meal
                        />
                      </div>
                    </div>

                    <div className="form-footer-actions">
                      <button
                        type="submit"
                        className="btn btn-primary"
                        disabled={
                          loading ||
                          mealStock.loading ||
                          !mealStock.data.some((i) => i.apto_olla_comun === 1) ||
                          !itemsOlla.length
                        }
                      >
                        <Utensils size={16} />
                        {loading ? 'Registrando…' : 'Registrar consumo de olla común'}
                      </button>
                    </div>
                  </form>
                </div>
              </section>
            );
          }

          if (current === 'entregas' && access.distribute) {
            return (
              <DeliveryHistory
                refreshKey={lastEntregaId}
                onSuccess={() => {
                  setStockRevision((v) => v + 1);
                  cargarColaYReunificaciones();
                  onGlobalRefresh?.();
                }}
              />
            );
          }

          if (current === 'suministros' && access.distribute) {
            return (
              <section className="card panel-card">
                <div className="card-header">
                  <div>
                    <div className="card-title">
                      <Boxes size={18} color="var(--accent)" />
                      Suministros disponibles del albergue
                    </div>
                    <div className="card-subtitle">
                      Cantidades aptas y no vencidas disponibles para reparto.
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: '0.6rem', alignItems: 'center', flexWrap: 'wrap' }}>
                    <div style={{ minWidth: 230 }}>
                      <CatalogSelect
                        label="Albergue"
                        placeholder="Seleccionar albergue…"
                        value={albergueSel}
                        onChange={(e) => setAlbergueSel(Number(e.target.value))}
                      >
                        {(maestros?.albergues || [])
                          .filter((a) => a.estado !== 'CERRADO')
                          .map((a) => (
                            <option key={a.id_albergue} value={a.id_albergue}>
                              {a.nombre}
                            </option>
                          ))}
                      </CatalogSelect>
                    </div>
                    <Tooltip text="Recargar existencias del albergue">
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={deliveryStock.reload}
                        disabled={deliveryStock.loading}
                      >
                        <RefreshCw size={15} /> Actualizar
                      </button>
                    </Tooltip>
                  </div>
                </div>

                {deliveryStock.loading ? (
                  <TableSkeleton rows={6} cols={3} />
                ) : deliveryStock.error ? (
                  <p role="alert" className="alert-banner alert-error">
                    {deliveryStock.error}
                  </p>
                ) : (
                  <InventoryTable items={deliveryStock.data} />
                )}
              </section>
            );
          }

          if (current === 'campanas' && access.campaigns) {
            return <Campaigns data={campaigns} maestros={maestros} onChange={loadCampaigns} />;
          }

          if (current === 'reunificacion' && access.merge) {
            return (
              <div className="card panel-card">
                <div className="card-header">
                  <div>
                    <div className="card-title">
                      <GitMerge size={18} color="#75509b" />
                      Reunificación familiar
                      <InfoTip text="Transfiere integrantes de un registro provisional hacia su familia consolidada recalculando el puntaje." />
                    </div>
                    <div className="card-subtitle">
                      Une registros provisionales con su núcleo familiar consolidado.
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-secondary"
                      onClick={() => {
                        setFamilyRevision((v) => v + 1);
                        cargarColaYReunificaciones();
                      }}
                      disabled={loadingCola}
                    >
                      <RefreshCw size={15} /> Actualizar
                    </button>
                    <OperationModal
                      onOpen={() => setFeedback(null)}
                      closeSignal={mergeClose}
                      title="Reunificar familias"
                      feedback={feedback}
                      busy={loading}
                    >
                      <form onSubmit={handleFusionarFamilias}>
                        <div className="form-section">
                          <div className="form-section-title">
                            <span className="form-step-badge">1</span>
                            <span>Seleccionar registros a unir</span>
                          </div>
                          <div className="form-grid" style={{ marginBottom: 0 }}>
                            <div className="form-group">
                              <FamilySearch
                                key={`orig-${familyRevision}`}
                                label="Registro provisional (origen)"
                                state="PROVISIONAL"
                                onSelect={(id) => setFusForm({ ...fusForm, id_familia_origen: id })}
                              />
                            </div>

                            <div className="form-group">
                              <FamilySearch
                                key={`dest-${familyRevision}`}
                                label="Familia consolidada (destino)"
                                state="CONSOLIDADA"
                                onSelect={(id) => setFusForm({ ...fusForm, id_familia_destino: id })}
                              />
                            </div>
                          </div>
                        </div>

                        <div className="form-section">
                          <div className="form-section-title">
                            <span className="form-step-badge">2</span>
                            <span>Sustento de reunificación</span>
                          </div>
                          <div className="form-group" style={{ marginBottom: 0 }}>
                            <label className="field-label-row">¿Por qué se unen estos registros?</label>
                            <input
                              type="text"
                              placeholder="Ej. Reunificación de núcleo familiar separado durante evacuación…"
                              value={fusForm.motivo}
                              onChange={(e) => setFusForm({ ...fusForm, motivo: e.target.value })}
                              required
                            />
                          </div>
                        </div>

                        <div className="form-footer-actions">
                          <button type="submit" className="btn btn-primary" disabled={loading}>
                            <GitMerge size={16} />
                            {loading ? 'Reunificando…' : 'Confirmar reunificación'}
                          </button>
                        </div>
                      </form>
                    </OperationModal>
                  </div>
                </div>

                {feedbackBanner}

                {loadingCola ? (
                  <TableSkeleton rows={5} cols={4} />
                ) : !reunificaciones.length ? (
                  <div className="inline-note" style={{ textAlign: 'center', padding: '1.25rem' }}>
                    Aún no hay reunificaciones familiares registradas en esta sede.
                  </div>
                ) : (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>Reunificación</th>
                          <th>Origen → Destino</th>
                          <th>Persona incorporada</th>
                          <th>Nuevo Puntaje</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reunificaciones.map((r, idx) => (
                          <tr key={`${r.id_fusion}-${r.id_historial_traslado || idx}`}>
                            <td className="mono">#{formatInteger(r.id_fusion)}</td>
                            <td className="mono" style={{ fontSize: '0.78rem' }}>
                              {r.codigo_familia_origen} →{' '}
                              <strong style={{ color: '#166b50' }}>{r.codigo_familia_destino}</strong>
                            </td>
                            <td>
                              <div style={{ fontWeight: 600 }}>
                                {r.nombre_integrante_trasladado || 'Núcleo vinculado'}
                              </div>
                              <div
                                className="mono"
                                style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}
                              >
                                {r.tipo_documento}: {r.num_documento}
                              </div>
                            </td>
                            <td>
                              <span className="badge badge-purple">
                                {formatInteger(r.puntaje_vulnerabilidad_actual)} pts
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          }

          return <FamilyDirectory key={familyRevision} />;
        }}
      </ModuleTabs>

      {access.distribute && (
        <OperationModal
          trigger={false}
          onOpen={() => {
            setFeedback(null);
            deliveryStock.reload();
            loadCampaigns();
          }}
          title="Registrar entrega familiar"
          openSignal={deliveryOpen}
          closeSignal={deliveryClose}
          feedback={feedback}
          busy={loading}
        >
          <form onSubmit={handleRegistrarEntrega}>
            <div className="form-section">
              <div className="form-section-title">
                <span className="form-step-badge">1</span>
                <span>Beneficiario y tipo de ayuda</span>
              </div>
              <div className="form-grid" style={{ marginBottom: 0 }}>
                <div className="form-group">
                  <label className="field-label-row">Familia seleccionada</label>
                  <input
                    type="text"
                    value={
                      cola.find((f) => f.id_empadronamiento === entForm.id_empadronamiento)
                        ?.codigo_familia || 'Seleccione una familia en la lista'
                    }
                    readOnly
                    required
                  />
                </div>

                <div className="form-group">
                  <label className="field-label-row">
                    <span>Persona autorizada</span>
                    <InfoTip text="Solo aparecen integrantes activos marcados como receptores autorizados." />
                  </label>
                  <CatalogSelect
                    label="Persona autorizada"
                    placeholder="Elige quién recoge la ayuda…"
                    required
                    value={entForm.id_integrante_receptor || ''}
                    onChange={(e) =>
                      setEntForm({ ...entForm, id_integrante_receptor: Number(e.target.value) })
                    }
                  >
                    <option value="">Elige quién recoge la ayuda</option>
                    {recipients.map((i) => (
                      <option key={i.id_integrante} value={i.id_integrante}>
                        {i.nombres} {i.apellidos} · {i.num_documento}
                      </option>
                    ))}
                  </CatalogSelect>
                </div>

                <div className="form-group form-field-wide">
                  <label className="field-label-row">
                    <span>Ayuda o campaña</span>
                    <InfoTip text="El sistema impide automáticamente entregas duplicadas en el mismo día o ciclo de ayuda." />
                  </label>
                  <select
                    required
                    value={
                      entForm.tipo_entrega === 'RACION_DIARIA' ? 'diaria' : String(entForm.id_ciclo)
                    }
                    onChange={(e) => {
                      const c = campaigns.find((item) => String(item.id_ciclo) === e.target.value);
                      setEntForm({
                        ...entForm,
                        id_ciclo: c?.id_ciclo || '',
                        tipo_entrega: c?.tipo_ayuda || 'RACION_DIARIA'
                      });
                    }}
                  >
                    <option value="diaria">Ración Diaria (Hoy · {today || '…'})</option>
                    {campaigns
                      .filter(
                        (c) =>
                          c.estado === 'ABIERTO' &&
                          c.dia_operativo <= today &&
                          c.id_emergencia ===
                            maestros.albergues.find((a) => a.id_albergue === deliverySite)
                              ?.id_emergencia
                      )
                      .map((c) => (
                        <option key={c.id_ciclo} value={c.id_ciclo}>
                          {campaignName(c)}
                        </option>
                      ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="form-section">
              <div className="form-section-title">
                <span className="form-step-badge">2</span>
                <span>Insumos a entregar</span>
              </div>
              <InventoryLines inventory={deliveryStock} items={itemsEnt} onChange={setItemsEnt} />
            </div>

            <div className="form-footer-actions">
              <button
                type="submit"
                className="btn btn-success"
                disabled={
                  loading ||
                  deliveryStock.loading ||
                  !deliveryStock.data.length ||
                  !itemsEnt.length
                }
              >
                <HeartHandshake size={16} />
                {loading ? 'Registrando…' : 'Registrar Entrega Familiar'}
              </button>
            </div>
          </form>
        </OperationModal>
      )}

      <ConfirmationModal
        open={Boolean(confirmModal)}
        title={confirmModal?.title}
        detail={confirmModal?.detail}
        message={confirmModal?.message}
        details={confirmModal?.details}
        duration={confirmModal?.duration ?? 4000}
        onClose={() => setConfirmModal(null)}
      />
    </>
  );
}
