# -*- coding: utf-8 -*-
"""
Generador del documento Word (.docx) y exportación directa a PDF (.pdf)
para: 'Flujos_Operativos_Ayni_5_Casos.pdf' (y .docx).
Presenta un flujo general de cómo funciona Ayni-web desde que ocurre el desastre
y 5 flujos detallados de casos distintos con diagramas visuales sencillos.
"""
import os
import win32com.client
import docx
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import parse_xml
from docx.oxml.ns import nsdecls

DOCS_DIR = os.path.dirname(os.path.abspath(__file__))
IMG_DIR = os.path.join(DOCS_DIR, "_assets_flujos_pdf")
DOCX_OUT = os.path.join(DOCS_DIR, "Flujos_Operativos_Ayni_5_Casos.docx")
PDF_OUT = os.path.join(DOCS_DIR, "Flujos_Operativos_Ayni_5_Casos.pdf")

COLOR_NAVY = RGBColor(0x1E, 0x3A, 0x8A)
COLOR_BLUE = RGBColor(0x25, 0x63, 0xEB)
COLOR_PURPLE = RGBColor(0x7C, 0x3A, 0xED)
COLOR_AMBER = RGBColor(0xD9, 0x77, 0x06)
COLOR_TEAL = RGBColor(0x0D, 0x94, 0x88)
COLOR_DARK = RGBColor(0x0F, 0x17, 0x2A)
COLOR_SLATE = RGBColor(0x33, 0x41, 0x55)
COLOR_MUTED = RGBColor(0x64, 0x74, 0x8B)
COLOR_WHITE = RGBColor(0xFF, 0xFF, 0xFF)

def set_cell_bg(cell, hex_color):
    shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{hex_color}"/>')
    cell._tc.get_or_add_tcPr().append(shd)

def set_cell_margins(cell, top=100, bottom=100, left=140, right=140):
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = parse_xml(
        f'<w:tcMar {nsdecls("w")}>'
        f'<w:top w:w="{top}" w:type="dxa"/>'
        f'<w:bottom w:w="{bottom}" w:type="dxa"/>'
        f'<w:left w:w="{left}" w:type="dxa"/>'
        f'<w:right w:w="{right}" w:type="dxa"/>'
        f'</w:tcMar>'
    )
    tcPr.append(tcMar)

def set_cell_left_border(cell, hex_color="1E3A8A", sz="36"):
    tcPr = cell._tc.get_or_add_tcPr()
    borders = parse_xml(
        f'<w:tcBorders {nsdecls("w")}>'
        f'<w:top w:val="none"/>'
        f'<w:left w:val="single" w:sz="{sz}" w:space="0" w:color="{hex_color}"/>'
        f'<w:bottom w:val="none"/>'
        f'<w:right w:val="none"/>'
        f'</w:tcBorders>'
    )
    tcPr.append(borders)

def set_table_borders(table, border_color="CBD5E1"):
    tblPr = table._tbl.tblPr
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        f'<w:top w:val="single" w:sz="6" w:space="0" w:color="{border_color}"/>'
        f'<w:bottom w:val="single" w:sz="8" w:space="0" w:color="{border_color}"/>'
        f'<w:left w:val="none"/>'
        f'<w:right w:val="none"/>'
        f'<w:insideH w:val="single" w:sz="4" w:space="0" w:color="{border_color}"/>'
        f'<w:insideV w:val="none"/>'
        f'</w:tblBorders>'
    )
    tblPr.append(borders)

def add_banner_title(doc, tag_text, title_text, sub_text, bg_hex="1E3A8A"):
    tbl = doc.add_table(rows=1, cols=1)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl.autofit = False
    cell = tbl.cell(0, 0)
    cell.width = Inches(7.1)
    set_cell_bg(cell, bg_hex)
    set_cell_margins(cell, top=180, bottom=180, left=220, right=220)

    p = cell.paragraphs[0]
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(4)
    r_tag = p.add_run(tag_text + "\n")
    r_tag.bold = True
    r_tag.font.name = "Segoe UI"
    r_tag.font.size = Pt(8.5)
    r_tag.font.color.rgb = RGBColor(0x99, 0xF6, 0xE4)

    r_title = p.add_run(title_text + "\n")
    r_title.bold = True
    r_title.font.name = "Segoe UI"
    r_title.font.size = Pt(17)
    r_title.font.color.rgb = COLOR_WHITE

    r_sub = p.add_run(sub_text)
    r_sub.font.name = "Segoe UI"
    r_sub.font.size = Pt(9.5)
    r_sub.font.color.rgb = RGBColor(0xE2, 0xE8, 0xF0)

    sp = doc.add_paragraph()
    sp.paragraph_format.space_before = Pt(0)
    sp.paragraph_format.space_after = Pt(4)

def add_case_header(doc, badge_label, title_text, subtitle_text, border_hex, bg_hex, title_rgb):
    tbl = doc.add_table(rows=1, cols=1)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl.autofit = False
    cell = tbl.cell(0, 0)
    cell.width = Inches(7.1)
    set_cell_bg(cell, bg_hex)
    set_cell_left_border(cell, border_hex, sz="48")
    set_cell_margins(cell, top=120, bottom=120, left=180, right=180)

    p = cell.paragraphs[0]
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(2)

    r_b = p.add_run(f"[{badge_label}]  ")
    r_b.bold = True
    r_b.font.name = "Segoe UI"
    r_b.font.size = Pt(11)
    r_b.font.color.rgb = title_rgb

    r_t = p.add_run(title_text + "\n")
    r_t.bold = True
    r_t.font.name = "Segoe UI"
    r_t.font.size = Pt(13)
    r_t.font.color.rgb = COLOR_DARK

    r_s = p.add_run(subtitle_text)
    r_s.font.name = "Segoe UI"
    r_s.font.size = Pt(9)
    r_s.font.color.rgb = COLOR_SLATE

    sp = doc.add_paragraph()
    sp.paragraph_format.space_before = Pt(0)
    sp.paragraph_format.space_after = Pt(3)

def add_context_bar(doc, items, header_hex="0F172A"):
    """items = list of 4 tuples (label, value)"""
    tbl = doc.add_table(rows=1, cols=4)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl.autofit = False
    set_table_borders(tbl, "CBD5E1")
    widths = [1.77, 1.77, 1.78, 1.78]
    for i, (lbl, val) in enumerate(items):
        c = tbl.cell(0, i)
        c.width = Inches(widths[i])
        set_cell_bg(c, "F8FAFC")
        set_cell_margins(c, top=70, bottom=70, left=100, right=100)
        p = c.paragraphs[0]
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(0)
        rl = p.add_run(lbl.upper() + "\n")
        rl.bold = True
        rl.font.name = "Segoe UI"
        rl.font.size = Pt(7.5)
        rl.font.color.rgb = COLOR_MUTED
        rv = p.add_run(val)
        rv.bold = True
        rv.font.name = "Segoe UI"
        rv.font.size = Pt(8.5)
        rv.font.color.rgb = COLOR_DARK

    sp = doc.add_paragraph()
    sp.paragraph_format.space_before = Pt(0)
    sp.paragraph_format.space_after = Pt(3)

def add_diagram(doc, img_filename, caption_text):
    img_path = os.path.join(IMG_DIR, img_filename)
    if os.path.exists(img_path):
        p = doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_before = Pt(2)
        p.paragraph_format.space_after = Pt(2)
        r = p.add_run()
        r.add_picture(img_path, width=Inches(7.05))

        pc = doc.add_paragraph()
        pc.alignment = WD_ALIGN_PARAGRAPH.CENTER
        pc.paragraph_format.space_before = Pt(0)
        pc.paragraph_format.space_after = Pt(6)
        rc = pc.add_run(caption_text)
        rc.italic = True
        rc.font.name = "Segoe UI"
        rc.font.size = Pt(8.2)
        rc.font.color.rgb = COLOR_MUTED

def add_step_table(doc, headers, rows_data, header_hex="1E3A8A", col_widths=(1.05, 2.15, 2.05, 1.85)):
    tbl = doc.add_table(rows=len(rows_data) + 1, cols=len(headers))
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl.autofit = False
    set_table_borders(tbl, "CBD5E1")

    # Header
    for i, htext in enumerate(headers):
        c = tbl.rows[0].cells[i]
        c.width = Inches(col_widths[i])
        set_cell_bg(c, header_hex)
        set_cell_margins(c, top=80, bottom=80, left=100, right=100)
        p = c.paragraphs[0]
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(0)
        r = p.add_run(htext)
        r.bold = True
        r.font.name = "Segoe UI"
        r.font.size = Pt(8.5)
        r.font.color.rgb = COLOR_WHITE

    for r_idx, rdata in enumerate(rows_data):
        bg = "F8FAFC" if r_idx % 2 == 0 else "FFFFFF"
        for c_idx, val in enumerate(rdata):
            c = tbl.rows[r_idx + 1].cells[c_idx]
            c.width = Inches(col_widths[c_idx])
            set_cell_bg(c, bg)
            set_cell_margins(c, top=70, bottom=70, left=100, right=100)
            p = c.paragraphs[0]
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.12
            if c_idx == 0:
                lines = val.split("\n", 1)
                r0 = p.add_run(lines[0] + ("\n" if len(lines) > 1 else ""))
                r0.bold = True
                r0.font.name = "Segoe UI"
                r0.font.size = Pt(8.5)
                r0.font.color.rgb = COLOR_NAVY
                if len(lines) > 1:
                    r1 = p.add_run(lines[1])
                    r1.bold = True
                    r1.font.name = "Segoe UI"
                    r1.font.size = Pt(8.2)
                    r1.font.color.rgb = COLOR_DARK
            else:
                r = p.add_run(val)
                r.font.name = "Segoe UI"
                r.font.size = Pt(8.3)
                r.font.color.rgb = COLOR_DARK

    sp = doc.add_paragraph()
    sp.paragraph_format.space_before = Pt(0)
    sp.paragraph_format.space_after = Pt(4)

def add_takeaway_box(doc, title1, text1, title2, text2, border_hex="0D9488"):
    tbl = doc.add_table(rows=1, cols=2)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    tbl.autofit = False
    widths = [3.52, 3.52]
    for i, (t, txt) in enumerate([(title1, text1), (title2, text2)]):
        c = tbl.cell(0, i)
        c.width = Inches(widths[i])
        set_cell_bg(c, "F8FAFC")
        set_cell_left_border(c, border_hex, sz="32")
        set_cell_margins(c, top=90, bottom=90, left=130, right=130)
        p = c.paragraphs[0]
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(0)
        p.paragraph_format.line_spacing = 1.12
        rt = p.add_run(t + "\n")
        rt.bold = True
        rt.font.name = "Segoe UI"
        rt.font.size = Pt(8.8)
        rt.font.color.rgb = COLOR_NAVY
        rb = p.add_run(txt)
        rb.font.name = "Segoe UI"
        rb.font.size = Pt(8.2)
        rb.font.color.rgb = COLOR_SLATE

def build_docx():
    doc = Document()
    for s in doc.sections:
        s.top_margin = Inches(0.48)
        s.bottom_margin = Inches(0.48)
        s.left_margin = Inches(0.58)
        s.right_margin = Inches(0.58)

        hdr = s.header.paragraphs[0]
        hdr.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        rh = hdr.add_run("AYNI-WEB • 5 Flujos Operativos de Ejemplo Desde el Desastre  |  Oracle AI Database 26ai")
        rh.font.name = "Segoe UI"
        rh.font.size = Pt(8)
        rh.font.color.rgb = COLOR_MUTED

        ftr = s.footer.paragraphs[0]
        ftr.alignment = WD_ALIGN_PARAGRAPH.CENTER
        rf = ftr.add_run("Ayni-web • Plataforma de Logística Humanitaria, Algoritmo FEFO y Auditoría Forense")
        rf.font.name = "Segoe UI"
        rf.font.size = Pt(8)
        rf.font.color.rgb = COLOR_MUTED

    # =========================================================================
    # PÁGINA 1: PORTADA Y PANORAMA GENERAL DESDE QUE OCURRE EL DESASTRE
    # =========================================================================
    add_banner_title(
        doc,
        "MANUAL OPERATIVO CON DIAGRAMAS PASO A PASO • AYNI-WEB",
        "¿Cómo Funciona la App Ayni-web? 5 Flujos Reales Desde que Sucede el Desastre",
        "Recorrido detallado extremo a extremo por los 4 módulos de la aplicación (Dashboard COEN, Logística Macro→Micro, Atención & Reunificación y Kardex & Auditoría Forense JSON) mostrando qué hace el operador en pantalla y qué ejecuta Oracle 26ai.",
        bg_hex="1E3A8A"
    )

    add_diagram(
        doc,
        "flujo_0_panorama.png",
        "Figura 0: Panorama general de los 5 eslabones operativos de Ayni-web desde que ocurre la catástrofe natural hasta la auditoría forense."
    )

    p_intro = doc.add_paragraph()
    p_intro.paragraph_format.space_before = Pt(2)
    p_intro.paragraph_format.space_after = Pt(4)
    r_i1 = p_intro.add_run("El Escenario Real del Desastre: ")
    r_i1.bold = True
    r_i1.font.name = "Segoe UI"
    r_i1.font.size = Pt(9.2)
    r_i1.font.color.rgb = COLOR_NAVY
    r_i2 = p_intro.add_run(
        "Ante lluvias torrenciales en la Cuenca del Río Rímac (Lurigancho-Chosica, Chaclacayo y Huarochirí), se activa la quebrada Quirio provocando un huaico severo. Decenas de casas quedan destruidas, las carreteras sufren bloqueos y cientos de familias llegan a los albergues de INDECI. Ayni-web articula toda la respuesta evitando los 4 grandes fallos de las emergencias tradicionales: rechazo de damnificados sin DNI, familias fragmentadas, comida vencida en almacenes y doble cobro o desvío de ayuda."
    )
    r_i2.font.name = "Segoe UI"
    r_i2.font.size = Pt(8.8)
    r_i2.font.color.rgb = COLOR_SLATE

    add_step_table(
        doc,
        ["Flujo / Caso", "Situación Real post-Desastre", "Módulo en Ayni-web (UI)", "Motor PL/SQL yProblema Resuelto"],
        [
            (
                "FLUJO CASO 1\nCenso y Triaje",
                "Familia evacúa con vivienda destruida, madre gestante y niño de 3 años que perdió su DNI en el lodo.",
                "Atención & Reunificación\n(Card 3: Empadronar Familia + Cola Priorizada)",
                "sp_empadronar_familia + fn_calcular_puntaje_vulnerabilidad. Admite INDOCUMENTADO_TEMP sin choque de DNI y prioriza con 80/100 pts."
            ),
            (
                "FLUJO CASO 2\nReunificación",
                "Abuelos y padres son rescatados en camiones distintos en la noche, se empadronan en 2 fichas y se reencuentran al día siguiente.",
                "Atención & Reunificación\n(Card 4: Reunificación Familiar Diferida)",
                "sp_fusionar_familias (SET CONSTRAINTS ALL DEFERRED). Une a la familia en una sola carpa sin borrar las actas de ayuda del día 1."
            ),
            (
                "FLUJO CASO 3\nConvoy FEFO",
                "Albergue cae en Semáforo ROJO. Acopio Central recibe donación, despacha camión por vencimiento (FEFO) y 2 latas se dañan en ruta.",
                "Logística Macro → Micro\n(Cards 1, 2 y 3: Donación, Guía FEFO y Recepción)",
                "sp_registrar_donacion_acta + sp_despachar_guia_albergue + sp_confirmar_recepcion. Elige el lote próximo a vencer y sincera la merma (-2u)."
            ),
            (
                "FLUJO CASO 4\nOlla y Antifraude",
                "Se cocina almuerzo en Olla Común, se entregan canastas, alguien intenta cobrar doble ración en el mismo ciclo y se revierte un error.",
                "Atención & Reunificación\n(Cards 1 y 2: Entrega Familiar, Olla Común y Anulación)",
                "sp_registrar_consumo_olla_comun + sp_registrar_entrega_familiar + sp_anular_entrega. Frena fraude (ORA-20003) y revierte con ajuste (+1)."
            ),
            (
                "FLUJO CASO 5\nDirecta y Auditoría",
                "Carretera al acopio central bloqueada: donante entrega 200 frazadas directo al albergue y Contraloría audita el Kardex y JSON.",
                "Dashboard COEN +\nKardex & Auditoría JSON",
                "Modalidad DIRECTA_ALBERGUE + vw_trazabilidad_donacion_fefo + trg_bud_kardex_inmutable. Ingreso directo legal y Kardex inmutable (ORA-20010)."
            )
        ],
        header_hex="0F172A",
        col_widths=(1.1, 2.0, 1.75, 2.25)
    )

    add_takeaway_box(
        doc,
        "Roles que Operan en Terreno y Almacén",
        "• PROMOTOR (promotor.campo1@ayni.pe): Censa familias evacuadas en carpa.\n• ALMACENERO (almacen.central@ayni.pe): Recibe donaciones y despacha camiones.\n• ENCARGADO (encargado.sanpedro@ayni.pe): Recibe guías, gestiona olla común y kits.",
        "Roles de Comando y Fiscalización",
        "• COORDINADOR (coord.chosica@ayni.pe): Monitorea semáforos COEN y autoriza fusiones.\n• AUDITOR (auditor.contraloria@ayni.pe): Fiscaliza Kardex inmutable, JSON antes/después y log_error.\n• Contraseña unificada de prueba en la App: Ayni2026!",
        border_hex="1E3A8A"
    )

    doc.add_page_break()

    # =========================================================================
    # PÁGINA 2: FLUJO CASO 1 — IMPACTO DEL DESASTRE Y EMPADRONAMIENTO
    # =========================================================================
    add_case_header(
        doc,
        "FLUJO CASO 1",
        "Impacto del Huaico y Empadronamiento de Familia con Menor Indocumentado",
        "Desde que se activa la emergencia SINPAD hasta que la familia evacuada queda alojada en carpa y ubicada #1 en la cola de prioridad.",
        border_hex="2563EB", bg_hex="EFF6FF", title_rgb=COLOR_BLUE
    )

    add_context_bar(doc, [
        ("Evento Desencadenante", "Huaico Quebrada Quirio (SINPAD-2026-001)"),
        ("Albergue Receptor", "#1 Estadio Solís García (Chosica • 150118)"),
        ("Operador en la App", "Ana Gutiérrez (PROMOTOR • ID #11)"),
        ("Caso Borde Resuelto", "Niño sin DNI (INDOCUMENTADO_TEMP)")
    ])

    add_diagram(
        doc,
        "flujo_1_empadronamiento.png",
        "Figura 1: Flujo visual del Caso 1 — Alerta de desastre, registro sin bloqueo por DNI extraviado, cálculo automático de vulnerabilidad y ajuste de aforo."
    )

    add_step_table(
        doc,
        ["Paso del Flujo", "¿Qué sucede en la realidad y en la Pantalla?", "¿Qué ejecuta el Backend / Motor Oracle 26ai?", "Candados e Impacto en Datos"],
        [
            (
                "PASO 1\nSucede el Desastre",
                "Se desborda la quebrada Quirio en Chosica. El COEN registra la emergencia oficial en el Ubigeo INEI 150118 y abre el Albergue Estadio Solís García (capacidad máxima: 250 personas, con olla común habilitada).",
                "Registros base activos en Oracle 26ai:\n• Tabla emergencia (id_emergencia=1, estado='ACTIVA').\n• Tabla albergue (id_albergue=1, estado='ABIERTO', aforo_actual=185, capacidad_maxima=250).",
                "• ck_dist_cod: Valida Ubigeo oficial INEI de 6 dígitos.\n• ck_alb_aforo: Garantiza que 0 <= aforo_actual <= capacidad_maxima."
            ),
            (
                "PASO 2\nLlegada a Carpa Sin DNI",
                "Llega Lucía Huamán (madre gestante, con DNI) y su hijo Mateo (3 años), quien perdió su DNI en el lodo. En Atención & Reunificación → Card 3: Empadronar Familia, la promotora selecciona vivienda DESTRUIDA y registra a Mateo como INDOCUMENTADO_TEMP (sin N° documento).",
                "El frontend envía POST /api/transactions/damnificados/empadronar.\nInvoca pkg_damnificados_reunificacion.sp_empadronar_familia pasando la colección t_fichas_integrantes_in en una transacción atómica.",
                "• Índice funcional uq_int_documento: Solo exige unicidad si num_documento IS NOT NULL. Permite registrar cientos de damnificados sin DNI sin choque de unicidad.\n• uq_int_jefe_familia: Valida 1 único jefe activo."
            ),
            (
                "PASO 3\nCálculo de Vulnerabilidad",
                "Al pulsar «Empadronar Familia y Recalcular Aforo», el operador no asigna la prioridad a ojo; el motor calcula matemáticamente el puntaje de vulnerabilidad de 0 a 100.",
                "Se ejecuta fn_calcular_puntaje_vulnerabilidad(id_familia):\n• Vivienda DESTRUIDA: +40 pts\n• Madre Gestante (es_gestante=1): +15 pts\n• Menor < 5 años (3 años): +15 pts\n• Indocumentado temporal: +10 pts\nPuntaje total resultante = 80 / 100 puntos.",
                "• ck_fam_vuln: Restringe el puntaje entre 0 y 100.\n• Garantiza equidad humanitaria: las familias más vulnerables reciben atención primero."
            ),
            (
                "PASO 4\nAforo y Umbrales Reactivos",
                "Al ingresar 2 nuevas personas a la Carpa-45, aumenta la demanda diaria de comida y agua del albergue. El sistema incrementa el aforo y eleva los umbrales de stock automáticamente.",
                "Se disparan 2 triggers reactivos:\n1. trg_air_int_escala_umbrales: Sube aforo_actual a 187 y recalcula stock_minimo y stock_critico en stock_albergue.\n2. trg_comp_stock_semaforo: Evalúa si algún insumo cayó en alerta NARANJA o ROJO.",
                "• uq_empad_familia_activo: Impide que la misma familia se empadrone en dos albergues a la vez.\n• Foto JSON grabada en auditoria_cambio."
            ),
            (
                "PASO 5\nPrioridad #1 en la Cola",
                "En la tabla central Cola Priorizada de Atención Humanitaria, la familia aparece de inmediato al inicio de la fila con insignia roja (80 / 100 pts) y estado PENDIENTE.",
                "La vista vw_cola_prioridad_atencion ordena en vivo con DENSE_RANK() OVER (PARTITION BY id_albergue ORDER BY estado_ayuda, puntaje_vulnerabilidad DESC).",
                "• El encargado pulsa «Seleccionar para Entrega» y el formulario de entrega familiar se autocompleta al instante."
            )
        ],
        header_hex="2563EB"
    )

    add_takeaway_box(
        doc,
        "¿Qué ve el operador en pantalla al terminar?",
        "Un banner verde confirma: «Familia FAM-2026-XXXXX Empadronada (Puntaje Vulnerabilidad = 80/100). Puntaje, aforo y umbrales del albergue recalculados». En el Dashboard COEN, el KPI de Personas Albergadas sube en +2.",
        "¿Qué pasa si el albergue supera su capacidad (250/250)?",
        "El procedimiento verifica el aforo libre antes de insertar. Si no hay cupo para todos los miembros de la familia, aborta con ORA-20001 para evitar hacinamiento sanitario e indica derivar al siguiente albergue abierto.",
        border_hex="2563EB"
    )

    doc.add_page_break()

    # =========================================================================
    # PÁGINA 3: FLUJO CASO 2 — REUNIFICACIÓN FAMILIAR DIFERIDA
    # =========================================================================
    add_case_header(
        doc,
        "FLUJO CASO 2",
        "Evacuación Caótica y Reunificación de Familias Separadas (Fusión Diferida)",
        "Cómo Ayni-web une a dos núcleos familiares cuando los parientes separados en el rescate se reencuentran en el albergue.",
        border_hex="7C3AED", bg_hex="F5F3FF", title_rgb=COLOR_PURPLE
    )

    add_context_bar(doc, [
        ("Situación del Caso", "Abuelos y padres evacuados en distintos camiones"),
        ("Familias a Unificar", "Origen #150 (Provisional) → Destino #2 (Consolidada)"),
        ("Operador en la App", "Patricia Rojas (COORDINADOR • ID #2)"),
        ("Mecanismo Oracle 26ai", "DEFERRABLE INITIALLY DEFERRED")
    ])

    add_diagram(
        doc,
        "flujo_2_reunificacion.png",
        "Figura 2: Flujo visual del Caso 2 — Separación durante el rescate nocturno, doble registro inicial, reencuentro en albergue y fusión transaccional diferida."
    )

    add_step_table(
        doc,
        ["Paso del Flujo", "¿Qué sucede en la realidad y en la Pantalla?", "¿Qué ejecuta el Backend / Motor Oracle 26ai?", "Candados e Impacto en Datos"],
        [
            (
                "PASO 1\nSeparación en el Rescate",
                "En la noche del huaico, una brigada rescata a los abuelos paternos hacia un sector y otra patrulla evacúa a los padres e hijos horas después. Sin señal celular, cada grupo cree estar solo.",
                "Se crean dos registros separados en la base de datos:\n• Familia Origen (#150): Estado 'PROVISIONAL'.\n• Familia Destino (#2): Estado 'CONSOLIDADA'.\nCada una tiene su propio empadronamiento activo.",
                "• En su primera noche, la Familia #150 recibe un kit de abrigo registrado legalmente bajo su id_empadronamiento original."
            ),
            (
                "PASO 2\nReencuentro en Albergue",
                "A la mañana siguiente, los abuelos y sus hijos se encuentran en el patio del albergue. Piden a la coordinadora vivir juntos en una sola carpa y unificar su ficha familiar para recibir raciones completas.",
                "La coordinadora abre Atención & Reunificación → Card 4: Reunificación Familiar Diferida (sp_fusionar_familias).\nIngresa ID Familia Origen = 150, ID Familia Destino = 2 y el motivo del reencuentro.",
                "• Si el sistema hiciera un DELETE de la Familia #150, se destruiría la integridad referencial de las actas de abrigo entregadas la noche anterior."
            ),
            (
                "PASO 3\nActivación Diferida (DEFERRED)",
                "La coordinadora pulsa «Ejecutar Fusión Diferida (DEFERRED)». El motor necesita insertar el acta de fusión y actualizar la familia origen, las cuales tienen una referencia cruzada circular.",
                "El backend llama a POST /api/transactions/damnificados/fusionar-familias.\nDentro de sp_fusionar_familias se ejecuta:\nEXECUTE IMMEDIATE 'SET CONSTRAINTS ALL DEFERRED'; postergando la validación de fk_fam_fus_par hasta el COMMIT.",
                "• ck_fus_distintas: Impide fusionar una familia consigo misma (origen != destino).\n• Bloquea ambas filas con FOR UPDATE para evitar colisiones concurrentes."
            ),
            (
                "PASO 4\nTraslado y Bitácora",
                "Los integrantes activos de la Familia #150 pasan a pertenecer a la Familia #2. El abuelo que figuraba como jefe temporal pasa a parentesco de familiar (es_jefe = 0) para mantener un único jefe activo.",
                "El procedimiento ejecuta en orden:\n1. Inserta el acta en fusion_familia.\n2. Graba cada traslado en integrante_familia_hist.\n3. Reasigna los integrantes hacia id_familia = 2.\n4. Cambia Familia #150 a estado 'FUSIONADA' y cierra su empadronamiento.",
                "• ck_fam_fusion_coherencia: Exige que toda familia 'FUSIONADA' tenga id_fusion e id_familia_destino no nulos.\n• uq_int_jefe_familia: Se preserva 1 solo jefe activo en la familia destino."
            ),
            (
                "PASO 5\nNuevo Puntaje y Padrón",
                "En la tabla inferior Padrón de Reunificaciones aparece al instante el traslado auditado, indicando quiénes se movieron y el nuevo puntaje consolidado de la Familia #2.",
                "Antes del COMMIT, Oracle recalcula fn_calcular_puntaje_vulnerabilidad(2) sumando la vulnerabilidad de los adultos mayores integrados, y valida todas las FKs diferidas.",
                "• Las actas de ayuda entregadas a la Familia #150 antes de la unión siguen intactas para auditoría.\n• Toda ayuda futura se entrega al núcleo unificado #2."
            )
        ],
        header_hex="7C3AED"
    )

    add_takeaway_box(
        doc,
        "¿Por qué es clave la FK Diferible (DEFERRABLE) en este flujo?",
        "Porque la restricción ck_fam_fusion_coherencia obliga a que una familia en estado 'FUSIONADA' apunte a un id_fusion existente en fusion_familia, mientras que fusion_familia apunta a familia. Postergar el chequeo al COMMIT resuelve el ciclo limpiamente.",
        "Trazabilidad de Menores y Adultos Mayores",
        "La tabla integrante_familia_hist es append-only: registra de qué familia salió cada persona, a cuál entró, qué coordinador lo autorizó y el motivo exacto, garantizando protección legal ante INABIF / MIMP.",
        border_hex="7C3AED"
    )

    doc.add_page_break()

    # =========================================================================
    # PÁGINA 4: FLUJO CASO 3 — LOGÍSTICA MACRO->MICRO, CURSOR FEFO Y MERMA
    # =========================================================================
    add_case_header(
        doc,
        "FLUJO CASO 3",
        "Alerta Roja de Stock, Despacho Macro→Micro con Cursor FEFO y Merma en Ruta",
        "Desde que el semáforo de un albergue se pone en ROJO hasta que el camión llega desde el Acopio Central y se sincera la merma del viaje.",
        border_hex="D97706", bg_hex="FFFBEB", title_rgb=COLOR_AMBER
    )

    add_context_bar(doc, [
        ("Alerta Detectada", "Semáforo ROJO en Albergue #1 (Falta Atún y Arroz)"),
        ("Ruta del Convoy", "Acopio Central Huachipa (#1) → Albergue Solís García (#1)"),
        ("Operadores en la App", "Roberto Morales (ALMACENERO) y Manuel Chávez (ENCARGADO)"),
        ("Algoritmo en Motor", "Cursor Explícito FEFO (FOR UPDATE WAIT 3)")
    ])

    add_diagram(
        doc,
        "flujo_3_logistica_fefo.png",
        "Figura 3: Flujo visual del Caso 3 — Alerta en Tablero Semáforo, ingreso de donación, partición automática por fecha de caducidad (FEFO) y recepción con merma."
    )

    add_step_table(
        doc,
        ["Paso del Flujo", "¿Qué sucede en la realidad y en la Pantalla?", "¿Qué ejecuta el Backend / Motor Oracle 26ai?", "Candados e Impacto en Datos"],
        [
            (
                "PASO 1\nSemáforo Pasa a ROJO",
                "En el Dashboard COEN, el coordinador filtra el Tablero Semáforo de Albergues en Vivo por nivel ROJO. Detecta que el Albergue #1 está en nivel crítico de Conservas de Atún y Arroz tras recibir nuevas familias.",
                "La vista vw_tablero_semaforo_albergue (JOIN de 8 tablas) muestra nivel_semaforo = 'ROJO' y calcula en vivo la capacidad libre de almacén del albergue en kg (capacidad_libre_kg) y volumen (capacidad_libre_m3).",
                "• Evita enviar un camión cuya carga supere el espacio físico disponible en la bodega del albergue."
            ),
            (
                "PASO 2\nDonación en Acopio Central",
                "Un donante corporativo entrega víveres en el Acopio Central Huachipa. En Logística Macro→Micro → Card 1: Registrar Acta de Donación, el almacenero registra el acta ACT-2026-4812 con 150 kg de Arroz (vence Jun-2027) y 120 latas de Atún (vence 01-Dic-2026).",
                "Invoca pkg_logistica_macro.sp_registrar_donacion_acta:\n1. Verifica idempotencia en solicitud_operacion.\n2. Comprueba espacio físico en Huachipa con fn_disponibilidad_fisica_almacen.\n3. Inserta lotes en detalle_donacion y actualiza stock_acopio.",
                "• Registra asiento +1 INGRESO_ACOPIO en movimiento_inventario (Kardex).\n• El lote próximo a vencer aparece en la bandeja inferior vw_alertas_vencimiento_fefo."
            ),
            (
                "PASO 3\nCursor FEFO Particiona Lotes",
                "En la Card 2: Despachar Guía a Albergue, el almacenero crea la guía GUI-2026-7710 en el camión F4E-912 hacia el Albergue #1. Solo solicita «40 kg de Arroz y 35 latas de Atún» sin elegir lotes manualmente y pulsa «Ejecutar Cursor FEFO y Despachar».",
                "sp_despachar_guia_albergue abre el cursor explícito c_lotes_acopio_fefo ordenado por fecha_vencimiento ASC NULLS LAST con FOR UPDATE WAIT 3.\nExtrae automáticamente primero de los lotes que vencen antes, particionando en varios tramos si un lote se agota.",
                "• Descuenta de detalle_donacion y stock_acopio.\n• Inserta en bloque (FORALL) en detalle_asignacion y asienta -1 SALIDA_ACOPIO en Kardex.\n• La pantalla muestra los lotes exactos asignados."
            ),
            (
                "PASO 4\nRecepción con Merma (-2u)",
                "El camión llega a Chosica tras cruzar lodo. Al descargar, el encargado nota que 2 unidades se golpearon y rompieron en el viaje (33 sanas de 35 enviadas). En la Card 3: Guías de Remisión, pulsa el botón «Recibir con Merma (-2u)».",
                "Se ejecuta sp_confirmar_recepcion_albergue.\nCompara cantidad_enviada (35) vs cantidad_recibida (33).\nCalcula la merma de transporte (2 u.) y actualiza la guía a estado = 'RECIBIDA_CON_MERMA'.",
                "• ck_dasig_cant: Impide recibir más cantidad de la que fue enviada en la guía.\n• Sincroniza el peso y volumen físico ocupado en el albergue."
            ),
            (
                "PASO 5\nDoble Asiento y Luz Verde",
                "El inventario disponible del albergue sube exactamente en 33 unidades buenas, las 2 dañadas quedan justificadas como merma y el semáforo del albergue cambia automáticamente de ROJO a VERDE.",
                "Oracle inserta dos asientos en el Kardex:\n1. +1 ENTRADA_ALBERGUE por las 33 unidades buenas.\n2. -1 MERMA (y fila en consumo_interno tipo 'MERMA') por las 2 dañadas.\nEl compound trigger recalcula semaforo_insumo.",
                "• Cuadre contable exacto: no se infla el stock del albergue con latas rotas ni quedan unidades desaparecidas en el camino."
            )
        ],
        header_hex="D97706"
    )

    add_takeaway_box(
        doc,
        "¿Qué evita el algoritmo FEFO automático?",
        "En emergencias reales, los voluntarios suelen apilar las cajas nuevas delante de las antiguas (LIFO), provocando que las primeras donaciones venzan al fondo del almacén. Con el cursor FEFO de Oracle 26ai, siempre sale primero lo que vence antes.",
        "Protección contra Doble Clic en Conexiones Inestables",
        "Cada registro de acta o guía envía una clave única clave_idempot (ej. IDEMP-GUI-2026-7710). Si el operador hace doble clic por lentitud de red, solicitud_operacion frena el segundo envío evitando duplicar el despacho.",
        border_hex="D97706"
    )

    doc.add_page_break()

    # =========================================================================
    # PÁGINA 5: FLUJO CASO 4 — OLLA COMÚN, ENTREGA, BLOQUEO FRAUDE Y ANULACIÓN
    # =========================================================================
    add_case_header(
        doc,
        "FLUJO CASO 4",
        "Olla Común, Entrega de Canastas, Bloqueo Antifraude (ORA-20003) y Reversión",
        "Cómo el albergue alimenta a las familias por olla común o kit individual, bloquea el doble cobro en el acto y permite revertir errores con SAVEPOINT.",
        border_hex="0D9488", bg_hex="F0FDF4", title_rgb=COLOR_TEAL
    )

    add_context_bar(doc, [
        ("Albergue Operativo", "#1 Estadio Solís García (tiene_olla_comun = 1)"),
        ("Canales de Atención", "Vía A: Canasta Familiar • Vía B: Olla Común"),
        ("Candado Nominal", "beneficio_persona + fn_verificar_elegibilidad_ciclo"),
        ("Persistencia de Fraude", "PRAGMA AUTONOMOUS_TRANSACTION -> log_error")
    ])

    add_diagram(
        doc,
        "flujo_4_olla_antifraude.png",
        "Figura 4: Flujo visual del Caso 4 — Salida para Olla Común, entrega de kit familiar, bloqueo automático de doble beneficio y anulación con contra-asiento (+1)."
    )

    add_step_table(
        doc,
        ["Paso del Flujo", "¿Qué sucede en la realidad y en la Pantalla?", "¿Qué ejecuta el Backend / Motor Oracle 26ai?", "Candados e Impacto en Datos"],
        [
            (
                "PASO 1\nCocina de Olla Común",
                "Al mediodía se cocinan 150 raciones de almuerzo en el Albergue #1. En Atención & Reunificación → Card 2: Consumo de Olla Común, el encargado elige turno ALMUERZO (Ciclo #4) y retira 10 kg de Arroz y 15 latas de Atún.",
                "sp_registrar_consumo_olla_comun valida:\n1. Que el albergue tenga tiene_olla_comun = 1.\n2. Que cada insumo tenga apto_olla_comun = 1 (impide descargar frazadas o pañales para cocina).\n3. Descuenta lotes locales por orden FEFO.",
                "• Inserta en consumo_interno, detalle_consumo y distribucion_lote.\n• Registra asiento -1 SALIDA_OLLA en movimiento_inventario (Kardex)."
            ),
            (
                "PASO 2\nEntrega de Canasta Familiar",
                "En la Card 1: Entrega Familiar FEFO, el encargado selecciona una familia de la Cola Priorizada, verifica al receptor autorizado (Jefe de familia) y entrega su kit de víveres/abrigo del ciclo.",
                "sp_registrar_entrega_familiar:\n1. Comprueba es_receptor_autorizado = 1.\n2. Descuenta lotes del albergue con c_lotes_albergue_fefo.\n3. Ejecuta FORALL INSERT en beneficio_persona sellando a todos los integrantes activos de la familia en ese ciclo.",
                "• ck_dl_xor: Garantiza en distribucion_lote que la salida pertenezca a una entrega familiar XOR a un consumo interno.\n• Actualiza estado_ayuda a 'ATENDIDO'."
            ),
            (
                "PASO 3\nIntento de Doble Cobro",
                "Poco después, otro integrante de la misma familia intenta cobrar un segundo kit en el mismo ciclo operativo (se puede probar con el botón rojo «Simular Fraude (ORA-20003)» en la Card 1).",
                "Antes de descontar stock, el motor ejecuta fn_verificar_elegibilidad_ciclo(id_familia, id_ciclo) y verifica el índice uq_ben_int_ciclo.\nDetecta beneficio 'VIGENTE' y aborta con ORA-20003: Doble beneficio detectado.",
                "• Adicionalmente, el índice uq_entrega_familia_dia impide dos entregas válidas del mismo tipo a la misma familia en el mismo día."
            ),
            (
                "PASO 4\nBitácora Autónoma (log_error)",
                "La interfaz muestra un banner rojo con el código [ORA-20003] bloqueando el despacho. Aunque la transacción hace ROLLBACK, el intento de fraude queda grabado para los auditores.",
                "En el bloque EXCEPTION del procedimiento, antes de relanzar el error (RAISE), se invoca sp_registrar_log_error con PRAGMA AUTONOMOUS_TRANSACTION, que hace su propio COMMIT independiente en log_error.",
                "• El registro en log_error sobrevive al rollback de la entrega y exhibe hora, usuario, módulo PL/SQL y familia implicada."
            ),
            (
                "PASO 5\nAnulación con Contra-Asiento",
                "Si el operador se equivocó al digitar una entrega válida, pulsa el botón «Anular Entrega #ID» que aparece en la Card 1. El sistema restituye el stock y libera a la familia.",
                "sp_anular_entrega crea SAVEPOINT sv_antes_anulacion:\n1. Cambia la entrega a estado = 'ANULADA'.\n2. Pasa los registros de beneficio_persona a 'ANULADO'.\n3. Devuelve las unidades exactas a sus lotes FEFO en detalle_asignacion y a stock_albergue.",
                "• Como el Kardex es inmutable (prohibido DELETE), inserta un contra-asiento tipo_mov = 'AJUSTE' con signo = +1."
            )
        ],
        header_hex="0D9488"
    )

    add_takeaway_box(
        doc,
        "¿Por qué el candado se aplica a cada integrante con FORALL?",
        "Porque si el candado solo bloqueara al jefe de familia, el cónyuge o un hijo adulto podría acercarse a otra ventanilla con su propio DNI a pedir otra canasta para la misma carpa. Al sellar a todos los miembros en beneficio_persona, el bloqueo es hermético.",
        "¿Por qué usar Transacciones Autónomas para Errores?",
        "En una base de datos relacional normal, cuando ocurre un error y se ejecuta ROLLBACK, se deshace todo, incluyendo cualquier INSERT en una tabla de logs. Con PRAGMA AUTONOMOUS_TRANSACTION, la evidencia del intento de fraude jamás se pierde.",
        border_hex="0D9488"
    )

    doc.add_page_break()

    # =========================================================================
    # PÁGINA 6: FLUJO CASO 5 — DONACIÓN DIRECTA Y AUDITORÍA FORENSE
    # =========================================================================
    add_case_header(
        doc,
        "FLUJO CASO 5",
        "Carretera Bloqueada (Donación Directa a Albergue) y Auditoría Forense Contraloría",
        "Cómo ingresa una donación urgente directo a la puerta del albergue sin pasar por el acopio central y cómo Contraloría audita cada movimiento.",
        border_hex="0F172A", bg_hex="F1F5F9", title_rgb=COLOR_DARK
    )

    add_context_bar(doc, [
        ("Contingencia en Terreno", "Vía bloqueada hacia Acopio Central Huachipa"),
        ("Modalidad en Sistema", "DIRECTA_ALBERGUE (Actas ACT-2026-0013..15)"),
        ("Operador Auditor", "Gustavo Silva (AUDITOR Contraloría • ID #14)"),
        ("Blindaje Forense", "trg_bud_kardex_inmutable + JSON (IS JSON)")
    ])

    add_diagram(
        doc,
        "flujo_5_directa_auditoria.png",
        "Figura 5: Flujo visual del Caso 5 — Recepción directa en albergue por bloqueo vial, consulta pública en Portal de Transparencia y auditoría forense inmutable."
    )

    add_step_table(
        doc,
        ["Paso del Flujo", "¿Qué sucede en la realidad y en la Pantalla?", "¿Qué ejecuta el Backend / Motor Oracle 26ai?", "Candados e Impacto en Datos"],
        [
            (
                "PASO 1\nCarretera Central Cerrada",
                "Un derrumbe corta la Carretera Central hacia el Acopio Huachipa. Cae la noche en Chosica y un ciudadano solidario llega directo a la puerta del Albergue #1 con 200 frazadas térmicas urgentes.",
                "En lugar de rechazar la ayuda o repartirla informalmente sin registro, Ayni-web habilita en la tabla donacion la modalidad modalidad_entrega = 'DIRECTA_ALBERGUE'.",
                "• Adapta el sistema a la realidad física de un desastre sin perder la trazabilidad legal del acta."
            ),
            (
                "PASO 2\nActa Directa Vinculada",
                "Se registra el acta oficial ACT-2026-0013 bajo modalidad DIRECTA_ALBERGUE, apuntando directamente a id_albergue_destino = 1 e id_emergencia_destino = 1, con supervisión administrativa del Acopio Local Chosica.",
                "El motor aplica dos restricciones declarativas:\n1. ck_dnc_directa_alb: Exige que si es DIRECTA_ALBERGUE, tanto el albergue como la emergencia destino sean NOT NULL.\n2. fk_dnc_alb_emerg: Valida que el albergue pertenezca a esa emergencia.",
                "• Los lotes de frazadas quedan registrados formalmente con número de acta, lote y asiento en el Kardex."
            ),
            (
                "PASO 3\nPortal de Transparencia",
                "Cualquier ciudadano o empresa donante entra al Dashboard COEN → Portal de Transparencia: Trazabilidad FEFO Extremo a Extremo, escribe el código de acta (ej. ACT-2026-0001 o ACT-2026-0013) y pulsa «Filtrar».",
                "La vista vw_trazabilidad_donacion_fefo une 10 tablas en cadena (desde donante y donacion hasta guia, albergue, entrega, familia y consumo_interno) mostrando el viaje completo de cada unidad donada.",
                "• Muestra cuánto se donó, cuánto queda en acopio, en qué camión viajó y qué código de familia u olla común lo recibió."
            ),
            (
                "PASO 4\nBlindaje contra Borrado",
                "Si alguien con credenciales técnicas intentara ejecutar un UPDATE o DELETE directo sobre movimiento_inventario para ocultar un faltante o alterar un número del Kardex, la base de datos bloquea la acción.",
                "El trigger trg_bud_kardex_inmutable (BEFORE UPDATE OR DELETE ON movimiento_inventario) intercepta el comando, registra el incidente en log_error y lanza ORA-20010: El Kardex es estrictamente inmutable.",
                "• Además, las FKs compuestas ternarias (fk_mov_dasig_alb_ins) garantizan coherencia exacta entre lote, ubicación e insumo."
            ),
            (
                "PASO 5\nInspección Forense JSON",
                "El auditor de Contraloría abre el módulo Kardex & Auditoría JSON. En pantalla revisa el Libro Mayor Kardex, la tabla de Auditoría Forense JSON y la Bitácora Autónoma de Excepciones.",
                "Los triggers trg_aiud_auditoria_* capturan automáticamente en auditoria_cambio el estado anterior (valor_antes) y posterior (valor_despues) serializados con JSON_OBJECT(...), junto con IP, usuario de BD y SO.",
                "• ck_aud_json_ant y ck_aud_json_des validan que las instantáneas cumplan formato estricto IS JSON en Oracle 26ai."
            )
        ],
        header_hex="0F172A"
    )

    add_takeaway_box(
        doc,
        "Transparencia Total de Punta a Punta",
        "Gracias a la combinación de cursores FEFO, candados declarativos e inmutabilidad en el Kardex, cada unidad donada tiene una cadena de custodia ininterrumpida desde que entra al sistema hasta que llega a manos de una familia damnificada.",
        "Cómo Explorar estos 5 Flujos en Vivo",
        "Todos los casos descritos están precargados y operativos en la base de datos FREEPDB1 (esquema AYNI_WEB) y pueden ejecutarse interactivamente desde los 4 módulos de la interfaz web de Ayni-web.",
        border_hex="0F172A"
    )

    doc.save(DOCX_OUT)
    print("DOCX guardado en:", DOCX_OUT)

def convert_to_pdf():
    print("Convirtiendo DOCX a PDF mediante Microsoft Word COM...")
    word = win32com.client.DispatchEx("Word.Application")
    word.Visible = False
    word.DisplayAlerts = 0
    try:
        doc = word.Documents.Open(os.path.abspath(DOCX_OUT), ReadOnly=True)
        # wdFormatPDF = 17
        doc.SaveAs(os.path.abspath(PDF_OUT), FileFormat=17)
        doc.Close(False)
        print("PDF generado exitosamente en:", PDF_OUT)
    finally:
        word.Quit()

if __name__ == "__main__":
    build_docx()
    convert_to_pdf()
