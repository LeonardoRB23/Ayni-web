# -*- coding: utf-8 -*-
"""
Generador del informe en HTML/CSS listo para exportar a PDF de alta calidad:
'Flujos_Operativos_Ayni_5_Casos.pdf'
Incluye:
- Panorama general desde que ocurre el desastre
- 5 Flujos distintos y detallados (Casos de uso reales extremo a extremo)
- Diagramas visuales sencillos de entender incrustados en Base64
- Tablas detalladas de pantallas de la App, acciones del operador, procedimientos PL/SQL y candados de BD.
"""
import os
import base64

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
IMG_DIR = os.path.join(BASE_DIR, "_assets_flujos_pdf")
HTML_OUT = os.path.join(BASE_DIR, "Flujos_Operativos_Ayni_5_Casos.html")

def img_to_b64(filename):
    path = os.path.join(IMG_DIR, filename)
    with open(path, "rb") as f:
        return "data:image/png;base64," + base64.b64encode(f.read()).decode("utf-8")

def build_html():
    b64_0 = img_to_b64("flujo_0_panorama.png")
    b64_1 = img_to_b64("flujo_1_empadronamiento.png")
    b64_2 = img_to_b64("flujo_2_reunificacion.png")
    b64_3 = img_to_b64("flujo_3_logistica_fefo.png")
    b64_4 = img_to_b64("flujo_4_olla_antifraude.png")
    b64_5 = img_to_b64("flujo_5_directa_auditoria.png")

    html = f"""<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<title>Ayni-web — 5 Flujos Operativos de Ejemplo desde el Desastre</title>
<style>
  @page {{
    size: A4 portrait;
    margin: 12mm 13mm 12mm 13mm;
  }}
  * {{
    box-sizing: border-box;
    margin: 0;
    padding: 0;
  }}
  body {{
    font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, sans-serif;
    color: #0F172A;
    background: #FFFFFF;
    line-height: 1.42;
    font-size: 9.4pt;
  }}
  .page {{
    page-break-after: always;
    position: relative;
    padding-bottom: 4mm;
  }}
  .page:last-child {{
    page-break-after: auto;
  }}
  .topbar-doc {{
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-bottom: 2px solid #E2E8F0;
    padding-bottom: 5px;
    margin-bottom: 10px;
    font-size: 8pt;
    color: #64748B;
  }}
  .topbar-doc strong {{
    color: #1E3A8A;
  }}
  /* Cover Header */
  .hero-banner {{
    background: linear-gradient(135deg, #0F172A 0%, #1E3A8A 65%, #0D9488 100%);
    color: #FFFFFF;
    padding: 18px 22px;
    border-radius: 12px;
    margin-bottom: 12px;
  }}
  .hero-tag {{
    display: inline-block;
    background: rgba(255, 255, 255, 0.16);
    color: #99F6E4;
    font-weight: 700;
    font-size: 7.8pt;
    padding: 3px 10px;
    border-radius: 999px;
    letter-spacing: 0.6px;
    text-transform: uppercase;
    margin-bottom: 6px;
  }}
  .hero-title {{
    font-size: 18.5pt;
    font-weight: 800;
    line-height: 1.18;
    margin-bottom: 6px;
  }}
  .hero-sub {{
    font-size: 9.6pt;
    color: #E2E8F0;
    line-height: 1.38;
  }}
  /* Section Headings */
  .case-header {{
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 14px;
    border-radius: 10px;
    margin-bottom: 9px;
    border-left: 6px solid #1E3A8A;
    background: #EFF6FF;
  }}
  .case-badge {{
    background: #1E3A8A;
    color: #FFFFFF;
    font-weight: 800;
    font-size: 9pt;
    padding: 5px 11px;
    border-radius: 8px;
    white-space: nowrap;
  }}
  .case-header-text h2 {{
    font-size: 13pt;
    font-weight: 800;
    color: #0F172A;
    line-height: 1.2;
  }}
  .case-header-text p {{
    font-size: 8.7pt;
    color: #475569;
    margin-top: 2px;
  }}
  /* Context Grid */
  .context-grid {{
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
    margin-bottom: 9px;
  }}
  .ctx-box {{
    background: #F8FAFC;
    border: 1px solid #CBD5E1;
    border-radius: 8px;
    padding: 7px 10px;
  }}
  .ctx-label {{
    font-size: 7.3pt;
    font-weight: 700;
    text-transform: uppercase;
    color: #64748B;
    letter-spacing: 0.4px;
  }}
  .ctx-val {{
    font-size: 8.8pt;
    font-weight: 700;
    color: #0F172A;
    margin-top: 2px;
  }}
  /* Diagram container */
  .diagram-box {{
    border: 1.5px solid #CBD5E1;
    border-radius: 10px;
    padding: 6px;
    background: #F8FAFC;
    margin-bottom: 9px;
    text-align: center;
  }}
  .diagram-box img {{
    width: 100%;
    height: auto;
    display: block;
    border-radius: 6px;
  }}
  .diagram-caption {{
    font-size: 7.8pt;
    color: #475569;
    font-style: italic;
    margin-top: 4px;
  }}
  /* Step Table */
  table.flow-table {{
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 9px;
    font-size: 8.5pt;
  }}
  table.flow-table th {{
    background: #1E3A8A;
    color: #FFFFFF;
    text-align: left;
    padding: 6px 8px;
    font-weight: 700;
    font-size: 8.2pt;
  }}
  table.flow-table td {{
    padding: 6px 8px;
    border-bottom: 1px solid #E2E8F0;
    vertical-align: top;
  }}
  table.flow-table tr:nth-child(even) td {{
    background: #F8FAFC;
  }}
  .step-pill {{
    display: inline-block;
    background: #1E3A8A;
    color: #FFFFFF;
    font-weight: 800;
    font-size: 7.5pt;
    padding: 2px 7px;
    border-radius: 99px;
    margin-bottom: 3px;
  }}
  .mono {{
    font-family: 'Consolas', 'Courier New', monospace;
    font-size: 8pt;
    background: #F1F5F9;
    padding: 1px 4px;
    border-radius: 4px;
    color: #0F172A;
  }}
  /* Two-column bottom cards */
  .two-col {{
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    margin-bottom: 6px;
  }}
  .info-card {{
    background: #F8FAFC;
    border: 1px solid #CBD5E1;
    border-left: 4px solid #0D9488;
    border-radius: 8px;
    padding: 8px 11px;
  }}
  .info-card h4 {{
    font-size: 9pt;
    font-weight: 800;
    color: #0F172A;
    margin-bottom: 4px;
  }}
  .info-card ul {{
    padding-left: 15px;
    font-size: 8.3pt;
    color: #334155;
  }}
  .info-card li {{
    margin-bottom: 2.5px;
  }}
  /* Summary Table on Page 1 */
  table.summary-table {{
    width: 100%;
    border-collapse: collapse;
    margin-top: 6px;
    margin-bottom: 10px;
    font-size: 8.6pt;
  }}
  table.summary-table th {{
    background: #0F172A;
    color: #FFFFFF;
    padding: 6px 9px;
    text-align: left;
  }}
  table.summary-table td {{
    padding: 6px 9px;
    border-bottom: 1px solid #CBD5E1;
    vertical-align: top;
  }}
  table.summary-table tr:nth-child(even) td {{
    background: #F8FAFC;
  }}
</style>
</head>
<body>

<!-- ======================================================================= -->
<!-- PÁGINA 1: PORTADA, ARQUITECTURA OPERATIVA Y PANORAMA DE LOS 5 FLUJOS     -->
<!-- ======================================================================= -->
<div class="page">
  <div class="topbar-doc">
    <span><strong>AYNI-WEB</strong> • Plataforma de Logística Humanitaria, Trazabilidad FEFO y Auditoría Forense</span>
    <span>Oracle AI Database 26ai (FREEPDB1) • Guía de Flujos Operativos</span>
  </div>

  <div class="hero-banner">
    <div class="hero-tag">Manual Operativo con Diagramas Paso a Paso</div>
    <div class="hero-title">¿Cómo Funciona Ayni-web? 5 Flujos Reales Desde que Sucede el Desastre</div>
    <div class="hero-sub">
      Recorrido detallado extremo a extremo por los 4 módulos de la aplicación web (<strong>Dashboard COEN</strong>, <strong>Logística Macro → Micro</strong>, <strong>Atención &amp; Reunificación</strong> y <strong>Kardex &amp; Auditoría Forense JSON</strong>) mostrando qué hace el operador en pantalla y cómo responde el motor Oracle 26ai por detrás.
    </div>
  </div>

  <div class="diagram-box">
    <img src="{b64_0}" alt="Panorama General Ayni-web">
    <div class="diagram-caption">Figura 0: Panorama general de los 5 eslabones operativos de Ayni-web desde que ocurre la catástrofe natural hasta la auditoría forense.</div>
  </div>

  <h3 style="font-size: 10.5pt; color: #1E3A8A; margin-bottom: 4px; font-weight: 800;">
    1. El Escenario del Desastre y la Respuesta en Tiempo Real
  </h3>
  <p style="font-size: 8.9pt; color: #334155; margin-bottom: 7px;">
    En temporada de lluvias intensas en la <strong>Cuenca Media y Alta del Río Rímac (Lurigancho-Chosica, Chaclacayo y Huarochirí)</strong>, se activa la quebrada Quirio provocando un huaico de gran magnitud. En cuestión de minutos, decenas de viviendas quedan destruidas o inhabitables, las carreteras sufren bloqueos parciales y cientos de familias buscan refugio en los albergues habilitados por <strong>INDECI</strong> y la <strong>Municipalidad</strong>. Ayni-web coordina toda la operación evitando los 4 grandes colapsos de las emergencias tradicionales: <em>rechazo de damnificados sin DNI, separación familiar, vencimiento de comida en almacenes y robo o doble cobro de ayuda</em>.
  </p>

  <h3 style="font-size: 10.5pt; color: #1E3A8A; margin-bottom: 4px; font-weight: 800;">
    2. Matriz Resumen de los 5 Casos Operativos Incluidos en este Documento
  </h3>
  <table class="summary-table">
    <thead>
      <tr>
        <th style="width: 11%;">Caso</th>
        <th style="width: 24%;">Situación Real post-Desastre</th>
        <th style="width: 22%;">Módulo en Ayni-web (UI)</th>
        <th style="width: 23%;">Motor PL/SQL &amp; Vistas Oracle</th>
        <th style="width: 20%;">Problema Crítico Resuelto</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><strong>FLUJO 1</strong><br><span style="color:#2563EB; font-weight:700;">Censo &amp; Triaje</span></td>
        <td>Familia evacúa con casa destruida, madre gestante y un niño de 3 años que <strong>perdió su DNI en el lodo</strong>.</td>
        <td><strong>Atención &amp; Reunificación</strong><br>(Empadronar Familia + Cola Priorizada)</td>
        <td><span class="mono">sp_empadronar_familia</span><br><span class="mono">fn_calcular_puntaje_vulnerabilidad</span></td>
        <td>Admite <span class="mono">INDOCUMENTADO_TEMP</span> sin colisión de unicidad y prioriza a la familia con 80/100 pts.</td>
      </tr>
      <tr>
        <td><strong>FLUJO 2</strong><br><span style="color:#7C3AED; font-weight:700;">Reunificación</span></td>
        <td>Abuelos y padres son rescatados por separado en la noche, se empadronan en 2 fichas y <strong>se reencuentran al día siguiente</strong>.</td>
        <td><strong>Atención &amp; Reunificación</strong><br>(Reunificación Familiar Diferida)</td>
        <td><span class="mono">sp_fusionar_familias</span><br><span class="mono">SET CONSTRAINTS ALL DEFERRED</span></td>
        <td>Une a los integrantes en una sola carpa sin borrar ni romper las actas de ayuda del día anterior.</td>
      </tr>
      <tr>
        <td><strong>FLUJO 3</strong><br><span style="color:#D97706; font-weight:700;">Convoy FEFO</span></td>
        <td>Albergue cae en <strong>Semáforo ROJO</strong>. Acopio Central recibe donación, despacha por vencimiento (FEFO) y <strong>2 latas se dañan en ruta</strong>.</td>
        <td><strong>Logística Macro → Micro</strong><br>(Acta Donación + Guía FEFO + Recepción)</td>
        <td><span class="mono">sp_registrar_donacion_acta</span><br><span class="mono">sp_despachar_guia_albergue</span><br><span class="mono">sp_confirmar_recepcion_albergue</span></td>
        <td>Despacha primero el lote que vence antes y cuadra el stock real descontando la merma de viaje.</td>
      </tr>
      <tr>
        <td><strong>FLUJO 4</strong><br><span style="color:#0D9488; font-weight:700;">Olla &amp; Fraude</span></td>
        <td>Se cocina almuerzo en <strong>Olla Común</strong>, se entregan canastas, <strong>alguien intenta cobrar doble ración</strong> y se revierte un error.</td>
        <td><strong>Atención &amp; Reunificación</strong><br>(Entrega Familiar + Olla Común + Anulación)</td>
        <td><span class="mono">sp_registrar_consumo_olla_comun</span><br><span class="mono">sp_registrar_entrega_familiar</span><br><span class="mono">sp_anular_entrega</span></td>
        <td>Bloquea el doble beneficio (<span class="mono">ORA-20003</span>), graba el intento en <span class="mono">log_error</span> y revierte con contra-asiento (+1).</td>
      </tr>
      <tr>
        <td><strong>FLUJO 5</strong><br><span style="color:#0F172A; font-weight:700;">Vía Bloqueada &amp; Contraloría</span></td>
        <td>Carretera central bloqueada: donante entrega <strong>200 frazadas directo al albergue</strong> y Contraloría audita el Kardex.</td>
        <td><strong>Dashboard COEN</strong> + <strong>Kardex &amp; Auditoría JSON</strong></td>
        <td><span class="mono">DIRECTA_ALBERGUE</span><br><span class="mono">vw_trazabilidad_donacion_fefo</span><br><span class="mono">trg_bud_kardex_inmutable</span></td>
        <td>Ingreso legal directo sin pasar por acopio físico y blindaje inmutable contra borrado (<span class="mono">ORA-20010</span>).</td>
      </tr>
    </tbody>
  </table>

  <div class="two-col">
    <div class="info-card" style="border-left-color: #1E3A8A;">
      <h4>Roles Operativos que Interactúan en la App</h4>
      <ul>
        <li><strong>COORDINADOR (`coord.chosica@ayni.pe`):</strong> Monitorea el Dashboard COEN, semáforos y autoriza fusiones familiares.</li>
        <li><strong>PROMOTOR (`promotor.campo1@ayni.pe`):</strong> Recibe y censa en carpa a las familias recién evacuadas del desastre.</li>
        <li><strong>ALMACENERO (`almacen.central@ayni.pe`):</strong> Registra actas de donación en Huachipa y despacha camiones con cursor FEFO.</li>
      </ul>
    </div>
    <div class="info-card" style="border-left-color: #0D9488;">
      <h4>Roles de Albergue y Control Forense</h4>
      <ul>
        <li><strong>ENCARGADO (`encargado.sanpedro@ayni.pe`):</strong> Confirma llegada de camiones en el albergue, gestiona Olla Común y entrega kits.</li>
        <li><strong>AUDITOR (`auditor.contraloria@ayni.pe`):</strong> Fiscaliza el Libro Mayor Kardex, instantáneas JSON (`antes`/`después`) y bitácora de fraude.</li>
        <li><strong>CIUDADANÍA / DONANTES:</strong> Consultan en el Portal de Transparencia el destino exacto de cada lote donado por código de acta.</li>
      </ul>
    </div>
  </div>
</div>

<!-- ======================================================================= -->
<!-- PÁGINA 2: FLUJO CASO 1 — IMPACTO DEL DESASTRE Y EMPADRONAMIENTO         -->
<!-- ======================================================================= -->
<div class="page">
  <div class="topbar-doc">
    <span><strong>FLUJO CASO 1</strong> • Impacto del Desastre, Empadronamiento con Indocumentados y Triaje Automático</span>
    <span>Módulo: Atención &amp; Reunificación</span>
  </div>

  <div class="case-header" style="border-left-color: #2563EB; background: #EFF6FF;">
    <div class="case-badge" style="background: #2563EB;">FLUJO CASO 1</div>
    <div class="case-header-text">
      <h2>Impacto del Huaico y Empadronamiento de Familia con Menor Indocumentado</h2>
      <p>Desde que suena la alarma del desastre en la quebrada hasta que la familia queda alojada en carpa y priorizada #1 en la cola de ayuda.</p>
    </div>
  </div>

  <div class="context-grid">
    <div class="ctx-box">
      <div class="ctx-label">Evento Desencadenante</div>
      <div class="ctx-val">Huaico Quebrada Quirio (SINPAD-2026-001)</div>
    </div>
    <div class="ctx-box">
      <div class="ctx-label">Albergue Destino</div>
      <div class="ctx-val">#1 Estadio Solís García (Chosica • 150118)</div>
    </div>
    <div class="ctx-box">
      <div class="ctx-label">Operador en la App</div>
      <div class="ctx-val">Ana Gutiérrez (PROMOTOR • ID #11)</div>
    </div>
    <div class="ctx-box">
      <div class="ctx-label">Caso Borde Resuelto</div>
      <div class="ctx-val">Niño sin DNI (<span class="mono">INDOCUMENTADO_TEMP</span>)</div>
    </div>
  </div>

  <div class="diagram-box">
    <img src="{b64_1}" alt="Diagrama Flujo Caso 1">
    <div class="diagram-caption">Figura 1: Flujo paso a paso del Caso 1 — Evacuación, empadronamiento sin bloqueo por falta de DNI, cálculo de vulnerabilidad y ajuste de aforo.</div>
  </div>

  <h3 style="font-size: 10pt; color: #1E3A8A; margin-bottom: 5px; font-weight: 800;">
    Recorrido Detallado Paso a Paso (En la Aplicación Web y en Oracle 26ai)
  </h3>

  <table class="flow-table">
    <thead>
      <tr>
        <th style="width: 13%;">Etapa</th>
        <th style="width: 28%;">¿Qué sucede en la realidad y en la Pantalla?</th>
        <th style="width: 32%;">¿Qué ejecuta el Backend / Motor Oracle 26ai?</th>
        <th style="width: 27%;">Candados e Impacto en Datos</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><span class="step-pill" style="background:#1E3A8A;">PASO 1</span><br><strong>Sucede el Desastre</strong></td>
        <td>Cae el huaico en Lurigancho-Chosica. El COEN registra la emergencia oficial vinculada al Ubigeo INEI <span class="mono">150118</span> y habilita el <strong>Albergue Estadio Solís García</strong> con capacidad máxima para 250 personas y olla común activa.</td>
        <td>Tablas maestras activas:<br>• <span class="mono">emergencia</span> (<span class="mono">id_emergencia = 1</span>, estado <span class="mono">'ACTIVA'</span>)<br>• <span class="mono">albergue</span> (<span class="mono">id_albergue = 1</span>, estado <span class="mono">'ABIERTO'</span>, <span class="mono">aforo_actual = 185</span>, <span class="mono">capacidad_maxima = 250</span>).</td>
        <td>• <span class="mono">ck_dist_cod</span>: Valida Ubigeo oficial INEI de 6 dígitos.<br>• <span class="mono">ck_alb_aforo</span>: Garantiza que <span class="mono">0 &lt;= aforo_actual &lt;= capacidad_maxima</span>.</td>
      </tr>
      <tr>
        <td><span class="step-pill" style="background:#2563EB;">PASO 2</span><br><strong>Llegada y Registro en Carpa</strong></td>
        <td>Arriba la Sra. <strong>Lucía Huamán Quispe</strong> (gestante, con DNI <span class="mono">45891234</span>) junto a su hijo <strong>Mateo</strong> (3 años), quien perdió su DNI al escapar del lodo. La promotora abre la pestaña <strong>Atención &amp; Reunificación → Card 3: Empadronar Familia</strong>, selecciona vivienda <span class="mono">DESTRUIDA</span> y marca a Mateo como <span class="mono">INDOCUMENTADO_TEMP</span> (dejando el N° documento vacío).</td>
        <td>El frontend envía <span class="mono">POST /api/transactions/damnificados/empadronar</span>.<br>Se invoca el procedimiento:<br><span class="mono">pkg_damnificados_reunificacion.sp_empadronar_familia</span> recibiendo la colección tipada <span class="mono">t_fichas_integrantes_in</span> en una sola transacción atómica.</td>
        <td>• Índice funcional <span class="mono">uq_int_documento</span>: Solo exige unicidad cuando <span class="mono">num_documento IS NOT NULL</span>. Permite registrar cientos de niños o ancianos sin DNI sin error de clave duplicada.<br>• <span class="mono">uq_int_jefe_familia</span>: Valida que exista exactamente 1 jefe activo.</td>
      </tr>
      <tr>
        <td><span class="step-pill" style="background:#4F46E5;">PASO 3</span><br><strong>Triaje Matemático</strong></td>
        <td>Al pulsar <strong>«Empadronar Familia y Recalcular Aforo»</strong>, la aplicación no pide al operador que adivine qué tan urgente es la familia; el motor calcula el puntaje objetivo de vulnerabilidad de 0 a 100.</td>
        <td>El procedimiento invoca la función PL/SQL:<br><span class="mono">fn_calcular_puntaje_vulnerabilidad(p_id_familia)</span>:<br>• Vivienda <span class="mono">DESTRUIDA</span>: <strong>+40 pts</strong><br>• Integrante gestante (<span class="mono">es_gestante=1</span>): <strong>+15 pts</strong><br>• Menor de 5 años (3 años): <strong>+15 pts</strong><br>• Indocumentado temporal: <strong>+10 pts</strong><br><strong>Total calculado = 80 / 100 puntos</strong>.</td>
        <td>• <span class="mono">ck_fam_vuln</span>: Restringe el puntaje entre <span class="mono">0</span> y <span class="mono">100</span>.<br>• Evita favoritismos o errores subjetivos en el triaje humanitario.</td>
      </tr>
      <tr>
        <td><span class="step-pill" style="background:#0D9488;">PASO 4</span><br><strong>Escalamiento de Aforo y Stock</strong></td>
        <td>Con los 2 nuevos integrantes alojados en la <span class="mono">Carpa-45</span>, el albergue tiene más bocas que alimentar. El sistema incrementa el aforo y eleva automáticamente los niveles mínimos de comida y agua requeridos en ese albergue.</td>
        <td>Se disparan 2 triggers encadenados:<br>1. <span class="mono">trg_air_int_escala_umbrales</span>: Sube <span class="mono">aforo_actual</span> a <span class="mono">187</span> y recalcula <span class="mono">stock_minimo</span> y <span class="mono">stock_critico</span> en <span class="mono">stock_albergue</span>.<br>2. <span class="mono">trg_comp_stock_semaforo</span> (Compound Trigger): Evalúa si el stock actual cayó debajo del nuevo umbral.</td>
        <td>• <span class="mono">uq_empad_familia_activo</span>: Impide que la misma familia se empadrone en dos albergues a la vez en la misma emergencia.<br>• Auditoría JSON grabada en <span class="mono">auditoria_cambio</span>.</td>
      </tr>
      <tr>
        <td><span class="step-pill" style="background:#059669;">PASO 5</span><br><strong>Ubicación en Cola Priorizada</strong></td>
        <td>En la tabla <strong>Cola Priorizada de Atención Humanitaria</strong> (centro de la pantalla), la familia de Lucía aparece inmediatamente en los primeros lugares con insignia roja <span class="mono">80 / 100 pts</span> y estado <span class="mono">PENDIENTE</span>.</td>
        <td>La vista analítica <span class="mono">vw_cola_prioridad_atencion</span> ejecuta:<br><span class="mono">DENSE_RANK() OVER (PARTITION BY id_albergue ORDER BY CASE estado_ayuda WHEN 'PENDIENTE' THEN 1 ... END, puntaje_vulnerabilidad DESC)</span>.</td>
        <td>• El encargado del albergue hace clic en <strong>«Seleccionar para Entrega»</strong> y el formulario de entrega se autocompleta con el empadronamiento y receptor autorizado.</td>
      </tr>
    </tbody>
  </table>

  <div class="two-col">
    <div class="info-card" style="border-left-color: #2563EB;">
      <h4>¿Qué ve el usuario como respuesta en la interfaz?</h4>
      <ul>
        <li>Banner verde de confirmación: <em>«Familia FAM-2026-XXXXX Empadronada (Puntaje Vulnerabilidad = 80/100). Puntaje, aforo y umbrales recalculados»</em>.</li>
        <li>En el <strong>Dashboard COEN</strong>, el contador global de <em>Personas Albergadas</em> sube inmediatamente en +2.</li>
      </ul>
    </div>
    <div class="info-card" style="border-left-color: #4F46E5;">
      <h4>¿Qué pasa si el albergue ya estaba lleno (250/250)?</h4>
      <ul>
        <li>El procedimiento verifica el cupo antes de insertar. Si <span class="mono">aforo_actual + nuevos_integrantes &gt; capacidad_maxima</span>, lanza <span class="mono">ORA-20001</span>.</li>
        <li>La pantalla muestra una alerta indicando derivar a la familia al siguiente albergue abierto más cercano (ej. <em>Complejo Quirio</em>).</li>
      </ul>
    </div>
  </div>
</div>

<!-- ======================================================================= -->
<!-- PÁGINA 3: FLUJO CASO 2 — REUNIFICACIÓN FAMILIAR DIFERIDA                -->
<!-- ======================================================================= -->
<div class="page">
  <div class="topbar-doc">
    <span><strong>FLUJO CASO 2</strong> • Evacuación Separada y Reunificación Familiar con Restricciones Diferibles</span>
    <span>Módulo: Atención &amp; Reunificación</span>
  </div>

  <div class="case-header" style="border-left-color: #7C3AED; background: #F5F3FF;">
    <div class="case-badge" style="background: #7C3AED;">FLUJO CASO 2</div>
    <div class="case-header-text">
      <h2>Reunificación de Familias Separadas Durante la Evacuación del Desastre</h2>
      <p>Cómo el sistema fusiona dos núcleos familiares cuando los parientes se reencuentran en el albergue, sin perder trazabilidad histórica.</p>
    </div>
  </div>

  <div class="context-grid">
    <div class="ctx-box">
      <div class="ctx-label">Situación Inicial</div>
      <div class="ctx-val">Abuelos y padres evacuados en distintos camiones</div>
    </div>
    <div class="ctx-box">
      <div class="ctx-label">Familias a Unir</div>
      <div class="ctx-val">Origen #150 (Provisional) → Destino #2 (Consolidada)</div>
    </div>
    <div class="ctx-box">
      <div class="ctx-label">Operador en la App</div>
      <div class="ctx-val">Patricia Rojas (COORDINADOR • ID #2)</div>
    </div>
    <div class="ctx-box">
      <div class="ctx-label">Mecanismo Oracle 26ai</div>
      <div class="ctx-val"><span class="mono">DEFERRABLE INITIALLY DEFERRED</span></div>
    </div>
  </div>

  <div class="diagram-box">
    <img src="{b64_2}" alt="Diagrama Flujo Caso 2">
    <div class="diagram-caption">Figura 2: Flujo paso a paso del Caso 2 — Separación en el rescate, doble registro inicial, reencuentro en albergue y fusión transaccional diferida.</div>
  </div>

  <h3 style="font-size: 10pt; color: #1E3A8A; margin-bottom: 5px; font-weight: 800;">
    Recorrido Detallado Paso a Paso (En la Aplicación Web y en Oracle 26ai)
  </h3>

  <table class="flow-table">
    <thead>
      <tr>
        <th style="width: 13%;">Etapa</th>
        <th style="width: 28%;">¿Qué sucede en la realidad y en la Pantalla?</th>
        <th style="width: 32%;">¿Qué ejecuta el Backend / Motor Oracle 26ai?</th>
        <th style="width: 27%;">Candados e Impacto en Datos</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><span class="step-pill" style="background:#6D28D9;">PASO 1</span><br><strong>Caos en la Evacuación</strong></td>
        <td>Durante la madrugada del huaico, una patrulla rescata a los abuelos paternos y los lleva al albergue; dos horas después, otra brigada rescata a los padres y nietos. Sin batería en los celulares, ninguno sabe que el otro grupo ya está a salvo.</td>
        <td>Ambos grupos son censados por separado:<br>• <strong>Familia Origen (#150)</strong>: Estado <span class="mono">'PROVISIONAL'</span>.<br>• <strong>Familia Destino (#2)</strong>: Estado <span class="mono">'CONSOLIDADA'</span>.<br>Cada una ocupa un empadronamiento activo independiente.</td>
        <td>• Durante el primer día, la Familia #150 recibe frazadas de emergencia registradas bajo su propio <span class="mono">id_empadronamiento</span>.</td>
      </tr>
      <tr>
        <td><span class="step-pill" style="background:#7C3AED;">PASO 2</span><br><strong>Reencuentro en el Albergue</strong></td>
        <td>Al día siguiente, los abuelos y sus hijos se reencuentran en el comedor del albergue. Acuden a la mesa de coordinación para solicitar vivir juntos en una misma carpa familiar y unificar su ficha de atención.</td>
        <td>La coordinadora ingresa al módulo <strong>Atención &amp; Reunificación → Card 4: Reunificación Familiar Diferida (`sp_fusionar_familias`)</strong>.<br>Ingresa <span class="mono">ID Familia Origen = 150</span>, <span class="mono">ID Familia Destino = 2</span> y el motivo del reencuentro.</td>
        <td>• Si se borrara la Familia #150 con un <span class="mono">DELETE</span> tradicional, se romperían las actas de entrega de frazadas del día anterior (violación de llave foránea).</td>
      </tr>
      <tr>
        <td><span class="step-pill" style="background:#9333EA;">PASO 3</span><br><strong>Resolución de FK Circular</strong></td>
        <td>La coordinadora hace clic en <strong>«Ejecutar Fusión Diferida (`DEFERRED`)»</strong>. El sistema debe crear el acta de fusión y al mismo tiempo actualizar la familia absorbida, las cuales se referencian mutuamente.</td>
        <td>El backend invoca <span class="mono">POST /api/transactions/damnificados/fusionar-familias</span>.<br>Dentro de <span class="mono">sp_fusionar_familias</span>, Oracle ejecuta:<br><span class="mono">EXECUTE IMMEDIATE 'SET CONSTRAINTS ALL DEFERRED';</span> postergando la verificación de la FK <span class="mono">fk_fam_fus_par</span> hasta el <span class="mono">COMMIT</span>.</td>
        <td>• <span class="mono">ck_fus_distintas</span>: Impide fusionar una familia consigo misma (<span class="mono">id_familia_origen != id_familia_destino</span>).<br>• Bloquea con <span class="mono">FOR UPDATE</span> ambas familias para evitar condiciones de carrera.</td>
      </tr>
      <tr>
        <td><span class="step-pill" style="background:#C026D3;">PASO 4</span><br><strong>Traslado de Integrantes</strong></td>
        <td>Todos los miembros activos de la Familia #150 pasan automáticamente a formar parte de la Familia #2. El antiguo jefe de la familia absorbida pasa a tener rol de pariente (<span class="mono">ABUELO/OTRO</span>) para respetar la regla de un solo jefe activo.</td>
        <td>El procedimiento:<br>1. Inserta en <span class="mono">fusion_familia</span>.<br>2. Registra cada persona movida en la bitácora <span class="mono">integrante_familia_hist</span>.<br>3. Mueve los integrantes a <span class="mono">id_familia = 2</span>.<br>4. Marca la Familia #150 como <span class="mono">estado_familia = 'FUSIONADA'</span> y cierra su empadronamiento previo.</td>
        <td>• <span class="mono">ck_fam_fusion_coherencia</span>: Exige que una familia en estado <span class="mono">'FUSIONADA'</span> tenga obligatoriamente su <span class="mono">id_fusion</span> y <span class="mono">id_familia_destino</span> llenos.<br>• <span class="mono">uq_int_jefe_familia</span>: Se mantiene 1 único jefe activo en la familia destino.</td>
      </tr>
      <tr>
        <td><span class="step-pill" style="background:#059669;">PASO 5</span><br><strong>Recálculo y Padrón Final</strong></td>
        <td>En la parte inferior de la tarjeta, la tabla <strong>Padrón de Reunificaciones</strong> muestra inmediatamente el nuevo registro con los nombres de los integrantes trasladados y el nuevo puntaje de la familia unificada.</td>
        <td>Antes del <span class="mono">COMMIT</span>, el motor vuelve a ejecutar <span class="mono">fn_calcular_puntaje_vulnerabilidad(2)</span> sumando la vulnerabilidad de los abuelos recién integrados, y la vista <span class="mono">vw_padron_reunificacion_familiar</span> refresca la UI.</td>
        <td>• Las entregas que recibió la Familia #150 el día 1 siguen existiendo intactas en el Kardex histórico.<br>• A partir de hoy, toda nueva canasta se entrega al núcleo unificado #2.</td>
      </tr>
    </tbody>
  </table>

  <div class="two-col">
    <div class="info-card" style="border-left-color: #7C3AED;">
      <h4>¿Por qué es tan importante `SET CONSTRAINTS ALL DEFERRED`?</h4>
      <ul>
        <li>La tabla <span class="mono">familia</span> exige que si <span class="mono">estado_familia = 'FUSIONADA'</span>, apunte a un registro válido en <span class="mono">fusion_familia</span>; pero <span class="mono">fusion_familia</span> también referencia a <span class="mono">familia</span>.</li>
        <li>Con restricciones diferibles en Oracle 26ai, ambos pasos se completan limpiamente y se validan juntos en el instante exacto del <span class="mono">COMMIT</span>.</li>
      </ul>
    </div>
    <div class="info-card" style="border-left-color: #059669;">
      <h4>Auditoría del Traslado Nominal</h4>
      <ul>
        <li>La tabla <span class="mono">integrante_familia_hist</span> es un registro <em>append-only</em> que guarda <span class="mono">id_familia_anterior</span>, <span class="mono">id_familia_nueva</span>, fecha exacta, usuario que autorizó y motivo.</li>
        <li>Si UNICEF o el Ministerio de la Mujer consulta dónde está un menor o adulto mayor evacuado, su rastro completo aparece en 1 clic.</li>
      </ul>
    </div>
  </div>
</div>

<!-- ======================================================================= -->
<!-- PÁGINA 4: FLUJO CASO 3 — LOGÍSTICA MACRO->MICRO, CURSOR FEFO Y MERMA    -->
<!-- ======================================================================= -->
<div class="page">
  <div class="topbar-doc">
    <span><strong>FLUJO CASO 3</strong> • Semáforo Crítico, Recepción de Donación, Despacho por Cursor FEFO y Merma en Ruta</span>
    <span>Módulo: Logística Macro → Micro</span>
  </div>

  <div class="case-header" style="border-left-color: #D97706; background: #FFFBEB;">
    <div class="case-badge" style="background: #D97706;">FLUJO CASO 3</div>
    <div class="case-header-text">
      <h2>Abastecimiento Macro→Micro con Selección Automática FEFO y Merma en Transporte</h2>
      <p>Desde que un albergue entra en alerta ROJA de stock hasta que el camión llega desde el Acopio Central y se sincera la merma del viaje.</p>
    </div>
  </div>

  <div class="context-grid">
    <div class="ctx-box">
      <div class="ctx-label">Alerta Inicial</div>
      <div class="ctx-val">Semáforo ROJO en Albergue #1 (Falta Atún y Arroz)</div>
    </div>
    <div class="ctx-box">
      <div class="ctx-label">Ruta Logística</div>
      <div class="ctx-val">Acopio Central Huachipa (#1) → Albergue Solís García (#1)</div>
    </div>
    <div class="ctx-box">
      <div class="ctx-label">Operadores en la App</div>
      <div class="ctx-val">Roberto Morales (ALMACENERO) y Manuel Chávez (ENCARGADO)</div>
    </div>
    <div class="ctx-box">
      <div class="ctx-label">Inteligencia de BD</div>
      <div class="ctx-val">Cursor Explícito FEFO <span class="mono">FOR UPDATE WAIT 3</span></div>
    </div>
  </div>

  <div class="diagram-box">
    <img src="{b64_3}" alt="Diagrama Flujo Caso 3">
    <div class="diagram-caption">Figura 3: Flujo paso a paso del Caso 3 — Detección de alerta en Semáforo, ingreso de donación, partición automática por vencimiento (FEFO) y recepción con merma.</div>
  </div>

  <h3 style="font-size: 10pt; color: #1E3A8A; margin-bottom: 5px; font-weight: 800;">
    Recorrido Detallado Paso a Paso (En la Aplicación Web y en Oracle 26ai)
  </h3>

  <table class="flow-table">
    <thead>
      <tr>
        <th style="width: 13%;">Etapa</th>
        <th style="width: 28%;">¿Qué sucede en la realidad y en la Pantalla?</th>
        <th style="width: 32%;">¿Qué ejecuta el Backend / Motor Oracle 26ai?</th>
        <th style="width: 27%;">Candados e Impacto en Datos</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><span class="step-pill" style="background:#DC2626;">PASO 1</span><br><strong>Semáforo en ROJO</strong></td>
        <td>En el <strong>Dashboard COEN</strong>, el coordinador filtra el <em>Tablero Semáforo de Albergues en Vivo</em> por nivel <span class="mono">ROJO</span>. Observa que el Albergue #1 tiene stock crítico de Conservas de Atún y Arroz debido al incremento de familias damnificadas.</td>
        <td>La vista <span class="mono">vw_tablero_semaforo_albergue</span> cruza 8 tablas y expone <span class="mono">nivel_semaforo = 'ROJO'</span>, mostrando además cuántos kilogramos (<span class="mono">capacidad_libre_kg</span>) y metros cúbicos (<span class="mono">capacidad_libre_m3</span>) libres tiene la bodega del albergue.</td>
        <td>• Permite saber exactamente cuánta carga puede recibir físicamente el albergue antes de despachar un camión.</td>
      </tr>
      <tr>
        <td><span class="step-pill" style="background:#0D9488;">PASO 2</span><br><strong>Ingreso de Donación al Acopio</strong></td>
        <td>Llega un camión de Alicorp al <strong>Acopio Central Huachipa</strong>. El almacenero abre <strong>Logística Macro → Micro → Card 1: Registrar Acta de Donación</strong>. Ingresa el acta <span class="mono">ACT-2026-4812</span> con dos lotes: 150 kg de Arroz (vence Jun-2027) y 120 latas de Atún (vence <strong>01-Dic-2026</strong>, próximo a expirar).</td>
        <td>Invoca <span class="mono">pkg_logistica_macro.sp_registrar_donacion_acta</span>:<br>1. Verifica clave de idempotencia (<span class="mono">solicitud_operacion</span>).<br>2. Valida que el peso/volumen quepa en Huachipa con <span class="mono">fn_disponibilidad_fisica_almacen</span>.<br>3. Inserta los lotes en <span class="mono">detalle_donacion</span> y suma a <span class="mono">stock_acopio</span>.</td>
        <td>• Se inserta asiento <span class="mono">+1 INGRESO_ACOPIO</span> en <span class="mono">movimiento_inventario</span> (Kardex).<br>• El lote que vence en pocos días aparece en la bandeja inferior <span class="mono">vw_alertas_vencimiento_fefo</span>.</td>
      </tr>
      <tr>
        <td><span class="step-pill" style="background:#D97706;">PASO 3</span><br><strong>Despacho con Cursor FEFO</strong></td>
        <td>En la <strong>Card 2: Despachar Guía a Albergue</strong>, el almacenero crea la guía <span class="mono">GUI-2026-7710</span> en el camión placa <span class="mono">F4E-912</span> hacia el Albergue #1. Solo indica que necesita enviar <strong>40 kg de Arroz y 35 latas de Atún</strong> (no elige lotes a mano). Pulsa <strong>«Ejecutar Cursor FEFO y Despachar»</strong>.</td>
        <td><span class="mono">sp_despachar_guia_albergue</span> abre el cursor explícito <span class="mono">c_lotes_acopio_fefo</span> ordenado por <span class="mono">fecha_vencimiento ASC NULLS LAST</span> con bloqueo <span class="mono">FOR UPDATE WAIT 3</span>.<br>Si un lote que vence pronto solo tiene 15 unidades, toma esas 15 y completa las 20 restantes del siguiente lote más próximo a vencer.</td>
        <td>• Descuenta de <span class="mono">detalle_donacion</span> y <span class="mono">stock_acopio</span>.<br>• Inserta en bloque (<span class="mono">FORALL</span>) en <span class="mono">detalle_asignacion</span> y registra <span class="mono">-1 SALIDA_ACOPIO</span> en el Kardex.<br>• La UI muestra en pantalla qué lotes exactos eligió Oracle.</td>
      </tr>
      <tr>
        <td><span class="step-pill" style="background:#EA580C;">PASO 4</span><br><strong>Llegada y Merma en Ruta</strong></td>
        <td>El camión llega al Albergue #1 tras cruzar tramos con piedras y lodo. Al descargar, el encargado cuenta las cajas y descubre que <strong>2 unidades se aplastaron en el trayecto</strong>. En la <strong>Card 3: Guías de Remisión</strong>, ubica la guía <span class="mono">EN_TRANSITO</span> y hace clic en <strong>«Recibir con Merma (-2u)»</strong>.</td>
        <td>Se ejecuta <span class="mono">sp_confirmar_recepcion_albergue</span>.<br>Por cada lote, compara <span class="mono">cantidad_enviada</span> (35) vs <span class="mono">cantidad_recibida</span> (33).<br>Detecta la diferencia de 2 unidades y cambia el estado de la guía a <span class="mono">'RECIBIDA_CON_MERMA'</span>.</td>
        <td>• <span class="mono">ck_dasig_cant</span>: Valida que <span class="mono">cantidad_recibida &lt;= cantidad_enviada</span>.<br>• Si el almacenero no hubiera tenido espacio libre en el albergue, la recepción se protege validando capacidad física.</td>
      </tr>
      <tr>
        <td><span class="step-pill" style="background:#059669;">PASO 5</span><br><strong>Doble Asiento y Luz Verde</strong></td>
        <td>El stock del albergue sube únicamente por las 33 unidades buenas recibidas, mientras que las 2 unidades rotas quedan justificadas contablemente. El semáforo del albergue pasa automáticamente a <strong>VERDE</strong>.</td>
        <td>Oracle genera <strong>dos asientos en el Kardex</strong>:<br>1. <span class="mono">+1 ENTRADA_ALBERGUE</span> por las 33 unidades sanas.<br>2. <span class="mono">-1 MERMA</span> (más registro en <span class="mono">consumo_interno</span> tipo <span class="mono">'MERMA'</span>) por las 2 dañadas.<br>El compound trigger actualiza <span class="mono">semaforo_insumo</span>.</td>
        <td>• El saldo físico del albergue es 100% real (no se infla con latas rotas) y nadie puede robar insumos fingiendo que nunca salieron del acopio.</td>
      </tr>
    </tbody>
  </table>

  <div class="two-col">
    <div class="info-card" style="border-left-color: #D97706;">
      <h4>¿Cómo funciona el algoritmo FEFO cuando hay varios lotes?</h4>
      <ul>
        <li>Apoyado en el índice B-Tree <span class="mono">ix_ddon_fefo</span>, el motor escanea únicamente los lotes con <span class="mono">cantidad_disponible &gt; 0</span> ordenados por fecha de expiración ascendente.</li>
        <li>Esto garantiza rotación perfecta: ningún alimento se queda olvidado al fondo del almacén central hasta pudrirse.</li>
      </ul>
    </div>
    <div class="info-card" style="border-left-color: #059669;">
      <h4>Protección contra Doble Clic (Idempotencia Nativa)</h4>
      <ul>
        <li>En zonas de desastre la señal 3G/4G es inestable y los operadores suelen pulsar dos veces el botón «Despachar».</li>
        <li>La tabla <span class="mono">solicitud_operacion</span> (<span class="mono">uq_sol_idempot</span>) intercepta la clave <span class="mono">IDEMP-GUI-...</span> y bloquea cualquier ejecución duplicada.</li>
      </ul>
    </div>
  </div>
</div>

<!-- ======================================================================= -->
<!-- PÁGINA 5: FLUJO CASO 4 — OLLA COMÚN, ENTREGA, BLOQUEO FRAUDE Y ANULACIÓN-->
<!-- ======================================================================= -->
<div class="page">
  <div class="topbar-doc">
    <span><strong>FLUJO CASO 4</strong> • Olla Común, Entrega de Canastas, Bloqueo Antifraude (ORA-20003) y Reversión con SAVEPOINT</span>
    <span>Módulo: Atención &amp; Reunificación</span>
  </div>

  <div class="case-header" style="border-left-color: #0D9488; background: #F0FDF4;">
    <div class="case-badge" style="background: #0D9488;">FLUJO CASO 4</div>
    <div class="case-header-text">
      <h2>Distribución en Albergue: Olla Común, Canastas, Candado Antifraude y Anulación</h2>
      <p>Cómo se alimenta a los albergados por vía colectiva e individual, cómo se frena el doble cobro en el acto y cómo se corrige un error humano.</p>
    </div>
  </div>

  <div class="context-grid">
    <div class="ctx-box">
      <div class="ctx-label">Albergue Operativo</div>
      <div class="ctx-val">#1 Estadio Solís García (<span class="mono">tiene_olla_comun = 1</span>)</div>
    </div>
    <div class="ctx-box">
      <div class="ctx-label">Dos Canales de Salida</div>
      <div class="ctx-val">Vía A: Canasta Familiar • Vía B: Olla Común</div>
    </div>
    <div class="ctx-box">
      <div class="ctx-label">Candado Antifraude</div>
      <div class="ctx-val"><span class="mono">beneficio_persona</span> + <span class="mono">fn_verificar_elegibilidad</span></div>
    </div>
    <div class="ctx-box">
      <div class="ctx-label">Trazabilidad de Fallo</div>
      <div class="ctx-val"><span class="mono">PRAGMA AUTONOMOUS_TRANSACTION</span></div>
    </div>
  </div>

  <div class="diagram-box">
    <img src="{b64_4}" alt="Diagrama Flujo Caso 4">
    <div class="diagram-caption">Figura 4: Flujo paso a paso del Caso 4 — Preparación de Olla Común, entrega de kit familiar, bloqueo automático de doble cobro y reversión contable.</div>
  </div>

  <h3 style="font-size: 10pt; color: #1E3A8A; margin-bottom: 5px; font-weight: 800;">
    Recorrido Detallado Paso a Paso (En la Aplicación Web y en Oracle 26ai)
  </h3>

  <table class="flow-table">
    <thead>
      <tr>
        <th style="width: 13%;">Etapa</th>
        <th style="width: 28%;">¿Qué sucede en la realidad y en la Pantalla?</th>
        <th style="width: 32%;">¿Qué ejecuta el Backend / Motor Oracle 26ai?</th>
        <th style="width: 27%;">Candados e Impacto en Datos</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><span class="step-pill" style="background:#D97706;">PASO 1</span><br><strong>Cocina de Olla Común</strong></td>
        <td>A las 11:00 a.m., el equipo de cocina del Albergue #1 prepara <strong>150 raciones de almuerzo</strong>. En <strong>Atención &amp; Reunificación → Card 2: Consumo de Olla Común</strong>, el encargado selecciona turno <span class="mono">ALMUERZO</span>, Ciclo #4, e ingresa 10 kg de Arroz y 15 latas de Atún.</td>
        <td>Invoca <span class="mono">pkg_distribucion_humanitaria.sp_registrar_consumo_olla_comun</span>:<br>1. Verifica que el albergue tenga <span class="mono">tiene_olla_comun = 1</span>.<br>2. Comprueba que cada ingrediente tenga <span class="mono">apto_olla_comun = 1</span> (impide cocinar frazadas o jabón).<br>3. Descuenta de los lotes locales del albergue por orden FEFO.</td>
        <td>• Registra en <span class="mono">consumo_interno</span>, <span class="mono">detalle_consumo</span> y <span class="mono">distribucion_lote</span>.<br>• Asienta <span class="mono">-1 SALIDA_OLLA</span> en el Kardex.</td>
      </tr>
      <tr>
        <td><span class="step-pill" style="background:#0D9488;">PASO 2</span><br><strong>Entrega de Canasta Familiar</strong></td>
        <td>Por la tarde se reparten kits familiares. El encargado selecciona una familia de la <em>Cola Priorizada</em> y en la <strong>Card 1: Entrega Familiar FEFO</strong> registra la entrega al receptor autorizado (Jefe de familia con DNI validado).</td>
        <td>Invoca <span class="mono">sp_registrar_entrega_familiar</span>:<br>1. Valida que el receptor tenga <span class="mono">es_receptor_autorizado = 1</span>.<br>2. Consume los lotes más próximos a vencer en el albergue (<span class="mono">c_lotes_albergue_fefo</span>).<br>3. Ejecuta un <span class="mono">FORALL INSERT</span> en <span class="mono">beneficio_persona</span> marcando a <strong>todos los integrantes activos</strong> de esa familia como atendidos en ese ciclo.</td>
        <td>• <span class="mono">ck_dl_xor</span>: Garantiza en <span class="mono">distribucion_lote</span> que cada tramo FEFO pertenezca a una entrega familiar XOR a un consumo interno.<br>• Cambia <span class="mono">estado_ayuda</span> de la familia a <span class="mono">'ATENDIDO'</span>.</td>
      </tr>
      <tr>
        <td><span class="step-pill" style="background:#DC2626;">PASO 3</span><br><strong>Bloqueo de Doble Cobro</strong></td>
        <td>Minutos después, otro miembro o la misma familia intenta volver a cobrar en el mismo ciclo operativo (se puede probar en vivo con el botón rojo <strong>«Simular Fraude (`ORA-20003`)»</strong> en la Card 1).</td>
        <td>Antes de tocar una sola lata del inventario, el procedimiento evalúa:<br><span class="mono">fn_verificar_elegibilidad_ciclo(id_familia, id_ciclo)</span> y el índice único funcional <span class="mono">uq_ben_int_ciclo</span>.<br>Al detectar que ya existe un beneficio <span class="mono">'VIGENTE'</span> en ese ciclo, aborta la transacción con <span class="mono">ORA-20003</span>.</td>
        <td>• Además, el índice <span class="mono">uq_entrega_familia_dia</span> bloquea a nivel de motor que una familia reciba dos entregas válidas del mismo tipo en el mismo día calendario.</td>
      </tr>
      <tr>
        <td><span class="step-pill" style="background:#991B1B;">PASO 4</span><br><strong>Bitácora Autónoma de Fraude</strong></td>
        <td>La pantalla muestra una alerta roja con el código <span class="mono">[ORA-20003]</span> rechazando la entrega duplicada. Pero el intento no pasa desapercibido: queda grabado para los auditores.</td>
        <td>En el bloque <span class="mono">EXCEPTION</span> de <span class="mono">sp_registrar_entrega_familiar</span>, antes de hacer <span class="mono">RAISE</span> (que provoca el <span class="mono">ROLLBACK</span> de la entrega), se invoca a <span class="mono">pkg_auditoria_soporte.sp_registrar_log_error</span> declarado con <span class="mono">PRAGMA AUTONOMOUS_TRANSACTION</span>.</td>
        <td>• La transacción autónoma hace su propio <span class="mono">COMMIT</span> independiente en la tabla <span class="mono">log_error</span>.<br>• El intento de fraude sobrevive al rollback y es visible en el módulo de Auditoría.</td>
      </tr>
      <tr>
        <td><span class="step-pill" style="background:#4F46E5;">PASO 5</span><br><strong>Anulación con Contra-Asiento</strong></td>
        <td>¿Qué pasa si el operador se equivocó de familia al registrar una entrega válida? En la Card 1 aparece el botón <strong>«Anular Entrega #ID»</strong>. Al pulsarlo, el sistema revierte toda la operación de forma contable y segura.</td>
        <td><span class="mono">sp_anular_entrega</span> establece <span class="mono">SAVEPOINT sv_antes_anulacion</span>:<br>1. Marca la entrega como <span class="mono">'ANULADA'</span>.<br>2. Libera los candados en <span class="mono">beneficio_persona</span> (<span class="mono">'ANULADO'</span>).<br>3. Restituye las cantidades exactas a los lotes FEFO originales (<span class="mono">detalle_asignacion</span>) y a <span class="mono">stock_albergue</span>.</td>
        <td>• Como el Kardex prohíbe borrar filas, el procedimiento inserta un <strong>contra-asiento compensatorio</strong> con <span class="mono">tipo_mov = 'AJUSTE'</span> y <span class="mono">signo = +1</span>.<br>• Trazabilidad contable perfecta.</td>
      </tr>
    </tbody>
  </table>

  <div class="two-col">
    <div class="info-card" style="border-left-color: #DC2626;">
      <h4>¿Por qué se bloquea a toda la familia con `FORALL`?</h4>
      <ul>
        <li>Si una familia tiene 4 integrantes y la madre retira la canasta familiar en el Ciclo #1, el <span class="mono">FORALL</span> inserta 4 filas en <span class="mono">beneficio_persona</span> (una por cada miembro).</li>
        <li>Así, si el padre o el hijo mayor intenta hacer otra fila en la misma jornada con su propio DNI, el motor detecta que ya fue beneficiado.</li>
      </ul>
    </div>
    <div class="info-card" style="border-left-color: #4F46E5;">
      <h4>Contabilidad Bancaria en el Inventario Humanitario</h4>
      <ul>
        <li>Al igual que en un banco, un error nunca se corrige borrando el movimiento original con <span class="mono">DELETE</span>.</li>
        <li>La salida original (<span class="mono">-1 SALIDA_ENTREGA</span>) y su reversión (<span class="mono">+1 AJUSTE</span>) quedan registradas con usuario, hora exacta y motivo de anulación.</li>
      </ul>
    </div>
  </div>
</div>

<!-- ======================================================================= -->
<!-- PÁGINA 6: FLUJO CASO 5 — DONACIÓN DIRECTA Y AUDITORÍA FORENSE           -->
<!-- ======================================================================= -->
<div class="page">
  <div class="topbar-doc">
    <span><strong>FLUJO CASO 5</strong> • Carretera Bloqueada (Donación Directa a Albergue), Transparencia y Auditoría Forense JSON</span>
    <span>Módulos: Dashboard COEN + Kardex &amp; Auditoría JSON</span>
  </div>

  <div class="case-header" style="border-left-color: #0F172A; background: #F1F5F9;">
    <div class="case-badge" style="background: #0F172A;">FLUJO CASO 5</div>
    <div class="case-header-text">
      <h2>Donación Directa por Bloqueo de Carretera y Fiscalización Forense de Contraloría</h2>
      <p>Cómo ingresa ayuda urgente directo a la puerta del albergue cuando el acopio central está incomunicado y cómo se audita cada movimiento.</p>
    </div>
  </div>

  <div class="context-grid">
    <div class="ctx-box">
      <div class="ctx-label">Contingencia Vial</div>
      <div class="ctx-val">Carretera Central bloqueada hacia Acopio Huachipa</div>
    </div>
    <div class="ctx-box">
      <div class="ctx-label">Modalidad Especial</div>
      <div class="ctx-val"><span class="mono">DIRECTA_ALBERGUE</span> (Actas ACT-2026-0013..15)</div>
    </div>
    <div class="ctx-box">
      <div class="ctx-label">Operador Auditor</div>
      <div class="ctx-val">Gustavo Silva (AUDITOR Contraloría • ID #14)</div>
    </div>
    <div class="ctx-box">
      <div class="ctx-label">Blindaje de Motor</div>
      <div class="ctx-val"><span class="mono">trg_bud_kardex_inmutable</span> + JSON <span class="mono">IS JSON</span></div>
    </div>
  </div>

  <div class="diagram-box">
    <img src="{b64_5}" alt="Diagrama Flujo Caso 5">
    <div class="diagram-caption">Figura 5: Flujo paso a paso del Caso 5 — Recepción directa en puerta de albergue, seguimiento en Portal de Transparencia y auditoría forense inmutable.</div>
  </div>

  <h3 style="font-size: 10pt; color: #1E3A8A; margin-bottom: 5px; font-weight: 800;">
    Recorrido Detallado Paso a Paso (En la Aplicación Web y en Oracle 26ai)
  </h3>

  <table class="flow-table">
    <thead>
      <tr>
        <th style="width: 13%;">Etapa</th>
        <th style="width: 28%;">¿Qué sucede en la realidad y en la Pantalla?</th>
        <th style="width: 32%;">¿Qué ejecuta el Backend / Motor Oracle 26ai?</th>
        <th style="width: 27%;">Candados e Impacto en Datos</th>
      </tr>
    </thead>
    <tbody>
      <tr>
        <td><span class="step-pill" style="background:#1E3A8A;">PASO 1</span><br><strong>Vía Bloqueada y Urgencia</strong></td>
        <td>Un nuevo deslizamiento bloquea el paso entre Huachipa y Chosica. La temperatura baja en la noche y un donante local lleva una camioneta con <strong>200 frazadas térmicas directamente a la puerta del Albergue #1</strong>. No puede ir hasta el acopio central.</td>
        <td>Si el sistema obligara a pasar físicamente por un acopio central, las frazadas se repartirían «por fuera del sistema» sin control. Ayni-web contempla la modalidad oficial <span class="mono">modalidad_entrega = 'DIRECTA_ALBERGUE'</span> en la tabla <span class="mono">donacion</span>.</td>
        <td>• Evita la burocracia en plena emergencia sin sacrificar la formalidad legal del acta de donación.</td>
      </tr>
      <tr>
        <td><span class="step-pill" style="background:#0D9488;">PASO 2</span><br><strong>Acta Directa a Albergue</strong></td>
        <td>Se registra el acta <span class="mono">ACT-2026-0013</span> indicando <span class="mono">modalidad_entrega = 'DIRECTA_ALBERGUE'</span>, vinculando directamente al <strong>Albergue #1 (Estadio Solís García)</strong> y a la <strong>Emergencia #1</strong>, bajo la supervisión administrativa del Acopio Local de Chosica.</td>
        <td>El procedimiento <span class="mono">sp_registrar_donacion_acta</span> valida la operación y el motor verifica dos candados declarativos:<br>1. <span class="mono">ck_dnc_directa_alb</span>: Exige que <span class="mono">id_albergue_destino</span> e <span class="mono">id_emergencia_destino</span> sean <span class="mono">NOT NULL</span>.<br>2. <span class="mono">fk_dnc_alb_emerg</span>: Llave foránea compuesta que comprueba que el albergue pertenezca a esa emergencia activa.</td>
        <td>• Los lotes (<span class="mono">L-FRA-2026-13</span>) quedan registrados con su acta legal y asiento contable inmediato.</td>
      </tr>
      <tr>
        <td><span class="step-pill" style="background:#2563EB;">PASO 3</span><br><strong>Portal de Transparencia</strong></td>
        <td>Días después, el donante o cualquier ciudadano abre el <strong>Dashboard COEN → Portal de Transparencia: Trazabilidad FEFO Extremo a Extremo</strong>, escribe <span class="mono">ACT-2026-0013</span> (o <span class="mono">ACT-2026-0001</span>) en el buscador y pulsa <strong>«Filtrar»</strong>.</td>
        <td>La vista <span class="mono">vw_trazabilidad_donacion_fefo</span> (que une 10 tablas en cadena desde <span class="mono">donante</span> hasta <span class="mono">familia</span> y <span class="mono">consumo_interno</span>) devuelve cada tramo del lote: cuánto se donó, cuánto sigue en almacén, en qué guía viajó y qué código de familia (<span class="mono">FAM-2026-...</span>) u olla común lo recibió.</td>
        <td>• Transparencia total ante empresas donantes, ONGs internacionales y ciudadanía.</td>
      </tr>
      <tr>
        <td><span class="step-pill" style="background:#DC2626;">PASO 4</span><br><strong>Inmutabilidad del Kardex</strong></td>
        <td>Si un mal operador con acceso a base de datos intentara ejecutar un <span class="mono">UPDATE</span> o <span class="mono">DELETE</span> sobre la tabla <span class="mono">movimiento_inventario</span> para borrar una salida o alterar una cantidad y ocultar un robo de víveres, el motor lo detiene en seco.</td>
        <td>El trigger <span class="mono">trg_bud_kardex_inmutable</span> (<span class="mono">BEFORE UPDATE OR DELETE ON movimiento_inventario</span>) intercepta la instrucción, graba el intento en la bitácora autónoma y aborta con error:<br><span class="mono">ORA-20010: Prohibido alterar o eliminar movimientos del Kardex inmutable</span>.</td>
        <td>• Además, las llaves foráneas ternarias (<span class="mono">fk_mov_dasig_alb_ins</span>) impiden registrar un movimiento en el Kardex con un insumo o albergue que no coincida con su lote real.</td>
      </tr>
      <tr>
        <td><span class="step-pill" style="background:#0F172A;">PASO 5</span><br><strong>Inspección Forense JSON</strong></td>
        <td>El auditor de Contraloría ingresa al cuarto módulo: <strong>Kardex &amp; Auditoría JSON</strong>. Allí inspecciona 3 paneles en tiempo real: el <em>Libro Mayor Kardex</em>, la <em>Auditoría Forense JSON</em> y la <em>Bitácora Autónoma de Excepciones &amp; Fraude</em>.</td>
        <td>Los triggers <span class="mono">trg_aiud_auditoria_stock_albergue</span>, <span class="mono">_entrega</span> y <span class="mono">_familia</span> construyen con <span class="mono">JSON_OBJECT(...)</span> la foto exacta del registro <strong>antes</strong> (<span class="mono">valor_antes</span>) y <strong>después</strong> (<span class="mono">valor_despues</span>) de cada cambio, capturando <span class="mono">SYS_CONTEXT('USERENV', 'IP_ADDRESS')</span> y usuario de sesión.</td>
        <td>• Las columnas CLOB están protegidas con la restricción nativa <span class="mono">IS JSON</span> de Oracle 26ai.<br>• Cualquier discrepancia queda resuelta con evidencia forense irrefutable.</td>
      </tr>
    </tbody>
  </table>

  <div class="two-col">
    <div class="info-card" style="border-left-color: #0F172A;">
      <h4>Resumen de Garantías de Ayni-web frente a Auditorías</h4>
      <ul>
        <li><strong>Cero Cajas Negras:</strong> Cada gramo de comida o abrigo se rastrea desde el RUC/DNI del donante hasta el código de la familia beneficiaria.</li>
        <li><strong>Defensa en Profundidad:</strong> 36 tablas en 3FN/BCNF, 80 llaves foráneas, 17 índices estratégicos/funcionales, triggers compuestos y paquetes PL/SQL.</li>
      </ul>
    </div>
    <div class="info-card" style="border-left-color: #1E3A8A;">
      <h4>Verificación Rápida en la Aplicación</h4>
      <ul>
        <li>Puedes probar cualquiera de estos 5 flujos iniciando sesión en <span class="mono">http://localhost:5173</span> con la contraseña unificada <span class="mono">Ayni2026!</span> y cambiando entre los 4 módulos de la barra lateral izquierda.</li>
      </ul>
    </div>
  </div>
</div>

</body>
</html>
"""
    with open(HTML_OUT, "w", encoding="utf-8") as f:
        f.write(html)
    print("HTML generado exitosamente en:", HTML_OUT)

if __name__ == "__main__":
    build_html()
