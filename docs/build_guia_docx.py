# -*- coding: utf-8 -*-
"""
Script generador del documento Word 'Guia_Base_Datos_Ayni.docx'.
Maqueta un documento técnico, visual y narrativo con python-docx.
"""
import os
import docx
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn

DOCS_DIR = os.path.dirname(os.path.abspath(__file__))
DIAGRAMS_DIR = os.path.join(DOCS_DIR, "_assets_diagrams")
OUTPUT_FILE = os.path.join(DOCS_DIR, "Guia_Base_Datos_Ayni.docx")

# Colores de la paleta
COLOR_NAVY = RGBColor(0x1E, 0x3A, 0x8A)      # #1E3A8A
COLOR_TEAL = RGBColor(0x0D, 0x94, 0x88)      # #0D9488
COLOR_AMBER = RGBColor(0xD9, 0x77, 0x06)     # #D97706
COLOR_SLATE = RGBColor(0x33, 0x41, 0x55)     # #334155
COLOR_DARK = RGBColor(0x0F, 0x17, 0x2A)      # #0F172A
COLOR_MUTED = RGBColor(0x64, 0x74, 0x8B)     # #64748B

HEX_NAVY = "1E3A8A"
HEX_TEAL = "0D9488"
HEX_AMBER = "D97706"
HEX_BG_LIGHT = "F8FAFC"
HEX_BG_ALT = "F1F5F9"
HEX_BORDER = "CBD5E1"

def set_cell_background(cell, hex_color):
    shading_elm = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{hex_color}"/>')
    cell._tc.get_or_add_tcPr().append(shading_elm)

def set_cell_margins(cell, top=140, bottom=140, left=180, right=180):
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = parse_xml(f'<w:tcMar {nsdecls("w")}><w:top w:w="{top}" w:type="dxa"/><w:bottom w:w="{bottom}" w:type="dxa"/><w:left w:w="{left}" w:type="dxa"/><w:right w:w="{right}" w:type="dxa"/></w:tcMar>')
    tcPr.append(tcMar)

def set_cell_left_border(cell, color_hex="1E3A8A", sz="36"):
    tcPr = cell._tc.get_or_add_tcPr()
    borders = parse_xml(f'<w:tcBorders {nsdecls("w")}><w:top w:val="none"/><w:left w:val="single" w:sz="{sz}" w:space="0" w:color="{color_hex}"/><w:bottom w:val="none"/><w:right w:val="none"/></w:tcBorders>')
    tcPr.append(borders)

def set_table_borders(table, border_color="CBD5E1"):
    tblPr = table._tbl.tblPr
    borders = parse_xml(f'''
        <w:tblBorders {nsdecls("w")}>
            <w:top w:val="single" w:sz="4" w:space="0" w:color="{border_color}"/>
            <w:bottom w:val="single" w:sz="6" w:space="0" w:color="{border_color}"/>
            <w:left w:val="none"/>
            <w:right w:val="none"/>
            <w:insideH w:val="single" w:sz="4" w:space="0" w:color="{border_color}"/>
            <w:insideV w:val="none"/>
        </w:tblBorders>
    ''')
    tblPr.append(borders)

def add_callout(doc, title, text, callout_type="info"):
    colors = {
        "info": (HEX_NAVY, "💡"),
        "real": (HEX_TEAL, "⚠️"),
        "lock": (HEX_AMBER, "🔒")
    }
    hex_color, icon = colors.get(callout_type, (HEX_NAVY, "📌"))
    
    table = doc.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    
    cell = table.cell(0, 0)
    cell.width = Inches(6.5)
    set_cell_background(cell, HEX_BG_LIGHT)
    set_cell_left_border(cell, hex_color, sz="36")
    set_cell_margins(cell, top=140, bottom=140, left=200, right=200)
    
    p = cell.paragraphs[0]
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(3)
    p.paragraph_format.line_spacing = 1.15
    run_t = p.add_run(f"{icon} {title}\n")
    run_t.bold = True
    run_t.font.name = "Segoe UI"
    run_t.font.size = Pt(10.5)
    if callout_type == "info":
        run_t.font.color.rgb = COLOR_NAVY
    elif callout_type == "real":
        run_t.font.color.rgb = COLOR_TEAL
    else:
        run_t.font.color.rgb = COLOR_AMBER
        
    run_b = p.add_run(text)
    run_b.font.name = "Segoe UI"
    run_b.font.size = Pt(9.5)
    run_b.font.color.rgb = COLOR_DARK
    
    # Espacio después de la tabla
    p_spacer = doc.add_paragraph()
    p_spacer.paragraph_format.space_before = Pt(0)
    p_spacer.paragraph_format.space_after = Pt(4)

def add_heading_1(doc, text):
    h = doc.add_paragraph()
    h.paragraph_format.space_before = Pt(16)
    h.paragraph_format.space_after = Pt(6)
    h.paragraph_format.keep_with_next = True
    r = h.add_run(text)
    r.font.name = "Segoe UI"
    r.font.size = Pt(17)
    r.bold = True
    r.font.color.rgb = COLOR_NAVY
    return h

def add_heading_2(doc, text):
    h = doc.add_paragraph()
    h.paragraph_format.space_before = Pt(12)
    h.paragraph_format.space_after = Pt(4)
    h.paragraph_format.keep_with_next = True
    r = h.add_run(text)
    r.font.name = "Segoe UI"
    r.font.size = Pt(13)
    r.bold = True
    r.font.color.rgb = COLOR_TEAL
    return h

def add_heading_3(doc, text):
    h = doc.add_paragraph()
    h.paragraph_format.space_before = Pt(8)
    h.paragraph_format.space_after = Pt(2)
    h.paragraph_format.keep_with_next = True
    r = h.add_run(text)
    r.font.name = "Segoe UI"
    r.font.size = Pt(11)
    r.bold = True
    r.font.color.rgb = COLOR_SLATE
    return h

def add_body_p(doc, text, bold_prefix="", italic=False):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.line_spacing = 1.15
    if bold_prefix:
        rb = p.add_run(bold_prefix)
        rb.bold = True
        rb.font.name = "Segoe UI"
        rb.font.size = Pt(10)
        rb.font.color.rgb = COLOR_DARK
    r = p.add_run(text)
    r.italic = italic
    r.font.name = "Segoe UI"
    r.font.size = Pt(10)
    r.font.color.rgb = COLOR_DARK
    return p

def add_bullet_p(doc, text, bold_prefix=""):
    p = doc.add_paragraph(style='List Bullet')
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(2)
    p.paragraph_format.line_spacing = 1.15
    if bold_prefix:
        rb = p.add_run(bold_prefix)
        rb.bold = True
        rb.font.name = "Segoe UI"
        rb.font.size = Pt(10)
        rb.font.color.rgb = COLOR_DARK
    r = p.add_run(text)
    r.font.name = "Segoe UI"
    r.font.size = Pt(10)
    r.font.color.rgb = COLOR_DARK
    return p

def add_image_figure(doc, img_path, caption):
    if os.path.exists(img_path):
        p_img = doc.add_paragraph()
        p_img.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p_img.paragraph_format.space_before = Pt(8)
        p_img.paragraph_format.space_after = Pt(2)
        run_img = p_img.add_run()
        run_img.add_picture(img_path, width=Inches(6.4))
        
        p_cap = doc.add_paragraph()
        p_cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p_cap.paragraph_format.space_before = Pt(2)
        p_cap.paragraph_format.space_after = Pt(8)
        run_cap = p_cap.add_run(caption)
        run_cap.italic = True
        run_cap.font.name = "Segoe UI"
        run_cap.font.size = Pt(9)
        run_cap.font.color.rgb = COLOR_MUTED

def style_table(table, col_widths, col_names):
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    set_table_borders(table)
    
    # Header row
    hdr_cells = table.rows[0].cells
    for i, name in enumerate(col_names):
        hdr_cells[i].width = Inches(col_widths[i])
        set_cell_background(hdr_cells[i], HEX_NAVY)
        set_cell_margins(hdr_cells[i], top=100, bottom=100, left=120, right=120)
        p = hdr_cells[i].paragraphs[0]
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(0)
        p.alignment = WD_ALIGN_PARAGRAPH.LEFT
        run = p.add_run(name)
        run.bold = True
        run.font.name = "Segoe UI"
        run.font.size = Pt(9)
        run.font.color.rgb = RGBColor(0xFF, 0xFF, 0xFF)
        
    # Data rows
    for r_idx, row in enumerate(table.rows[1:]):
        bg = HEX_BG_LIGHT if r_idx % 2 == 0 else "FFFFFF"
        for c_idx, cell in enumerate(row.cells):
            cell.width = Inches(col_widths[c_idx])
            set_cell_background(cell, bg)
            set_cell_margins(cell, top=80, bottom=80, left=120, right=120)
            p = cell.paragraphs[0]
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(0)
            p.paragraph_format.line_spacing = 1.1
            for r in p.runs:
                r.font.name = "Segoe UI"
                r.font.size = Pt(8.5)
                r.font.color.rgb = COLOR_DARK

def build_document():
    doc = Document()
    
    # Márgenes de página (0.8 pulgadas / ~2 cm)
    for section in doc.sections:
        section.top_margin = Inches(0.8)
        section.bottom_margin = Inches(0.8)
        section.left_margin = Inches(0.8)
        section.right_margin = Inches(0.8)
        
        # Header y Footer
        header = section.header
        hp = header.paragraphs[0]
        hp.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        hrun = hp.add_run("Ayni-web • Guía Visual y Didáctica de la Base de Datos  |  Oracle 26ai")
        hrun.font.name = "Segoe UI"
        hrun.font.size = Pt(8.5)
        hrun.font.color.rgb = COLOR_MUTED
        
        footer = section.footer
        fp = footer.paragraphs[0]
        fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
        frun = fp.add_run("Ayni-web • Sistema Humanitario de Gestión de Emergencias  —  Uso Técnico Operativo")
        frun.font.name = "Segoe UI"
        frun.font.size = Pt(8.5)
        frun.font.color.rgb = COLOR_MUTED

    # --------------------------------------------------------------------------
    # PORTADA / TÍTULO PRINCIPAL
    # --------------------------------------------------------------------------
    p_meta = doc.add_paragraph()
    p_meta.paragraph_format.space_before = Pt(20)
    p_meta.paragraph_format.space_after = Pt(4)
    run_tag = p_meta.add_run("DOCUMENTO TÉCNICO DE ARQUITECTURA  •  AYNI-WEB")
    run_tag.bold = True
    run_tag.font.name = "Segoe UI"
    run_tag.font.size = Pt(10)
    run_tag.font.color.rgb = COLOR_TEAL

    p_main = doc.add_paragraph()
    p_main.paragraph_format.space_before = Pt(0)
    p_main.paragraph_format.space_after = Pt(6)
    r_title = p_main.add_run("Guía Visual y Didáctica de la Base de Datos")
    r_title.bold = True
    r_title.font.name = "Segoe UI"
    r_title.font.size = Pt(24)
    r_title.font.color.rgb = COLOR_NAVY

    p_sub = doc.add_paragraph()
    p_sub.paragraph_format.space_before = Pt(0)
    p_sub.paragraph_format.space_after = Pt(14)
    r_sub = p_sub.add_run("Cómo funciona por dentro el motor de datos humanitario, por qué cada pieza existe y cómo responde de forma anticipada a los casos borde de una emergencia real.")
    r_sub.font.name = "Segoe UI"
    r_sub.font.size = Pt(12)
    r_sub.font.color.rgb = COLOR_SLATE

    # Caja informativa inicial
    add_callout(doc, "Propósito de esta Guía", 
                "Esta guía fue redactada expresamente para desarrolladores frontend, backend, arquitectos y voluntarios técnicos que NO participaron en el diseño original del esquema. Aquí no encontrarás listas infinitas de código SQL sin contexto: cada tabla, restricción y campo se explica conectando el problema humano real en una catástrofe con su solución matemática en la base de datos.", 
                callout_type="info")

    # --------------------------------------------------------------------------
    # SECCIÓN 1: ¿QUÉ ES AYNI Y POR QUÉ LA BD ESTÁ ARMADA ASÍ?
    # --------------------------------------------------------------------------
    add_heading_1(doc, "1. ¿Qué es Ayni y por qué la base de datos está armada así?")
    
    add_heading_2(doc, "1.1. El caos de una emergencia humanitaria")
    add_body_p(doc, "Cuando ocurre un huaico en Chosica, un terremoto en el sur o inundaciones por el Fenómeno de El Niño, la realidad en el terreno es caótica. Cientos de personas llegan a un campamento improvisado empapadas, asustadas y muchas veces habiendo perdido todo, incluidos sus documentos de identidad. Al mismo tiempo, camiones de donaciones arriban con sacos de arroz, cajas de atún y agua embotellada; algunos víveres están por vencer en 15 días, otros resisten un año. Voluntarios de buena fe atienden turnos agotadores de 14 horas con mala conexión a internet y teléfonos con poca batería.")
    add_body_p(doc, "En ese ambiente, los errores humanos no son una excepción: son inevitables. Si el sistema informático depende de que el usuario recuerde marcar una casilla, de que no se equivoque al digitar un número o de que el frontend valide que no se entregue dos veces comida a la misma persona, el sistema fallará. Y cuando un sistema humanitario falla, las consecuencias son graves: comida que se pudre en el almacén por falta de rotación, familias que se quedan sin ración mientras otras acaparan, o albergues hacinados que sobrepasan su aforo físico provocando riesgos sanitarios.")

    add_heading_2(doc, "1.2. La filosofía del 'Esquema Blindado'")
    add_body_p(doc, "Ayni-web se construyó bajo una premisa inquebrantable: ", bold_prefix="La regla de oro: ")
    add_body_p(doc, "«La base de datos es la última línea de defensa de la dignidad de las personas. Jamás debe permitir que un dato inconsistente, injusto o físicamente imposible se escriba en el disco duro, sin importar qué clic se haya hecho en la pantalla».", italic=True)
    add_body_p(doc, "Tener un esquema 'blindado' significa que la integridad del negocio no recae únicamente en validaciones de JavaScript o Python que cualquiera puede eludir por un bug o una pérdida de conexión. En Ayni, las reglas físicas de la realidad están selladas a nivel de motor mediante 599 restricciones declarativas (CHECK, NOT NULL, FK compuestas e índices funcionales únicos).")

    add_bullet_p(doc, " Si un albergue tiene capacidad máxima para 200 personas, la base de datos rechaza matemáticamente cualquier intento de empadronar a la persona 201 en estado activo.", bold_prefix="Física real en los datos:")
    add_bullet_p(doc, " Si un saco de arroz tiene fecha de vencimiento hoy, el motor prioriza su salida antes que el saco que vence el próximo año (algoritmo FEFO).", bold_prefix="Rotación garantizada:")
    add_bullet_p(doc, " Si una persona ya recibió su canasta familiar o su ración en la olla común en el ciclo actual, el candado de unicidad bloquea un segundo beneficio antes de que se imprima la orden.", bold_prefix="Justicia distributiva:")

    add_heading_2(doc, "1.3. ¿Por qué Oracle AI Database 26ai Free?")
    add_body_p(doc, "El proyecto eligió Oracle AI Database 26ai Free (contenedor FREEPDB1) aprovechando capacidades empresariales avanzadas disponibles sin costo:")
    add_bullet_p(doc, "Permiten crear índices que solo aplican cuando se cumple una condición lógica (ej. validar correo único solo para usuarios activos `eliminado = 0`, o validar DNI único solo si el damnificado tiene documento).", bold_prefix="Índices Únicos Basados en Funciones (FBI):")
    add_bullet_p(doc, "Las tablas operativas cuentan con una columna `version NUMBER DEFAULT 1 NOT NULL`. Cuando dos voluntarios intentan actualizar el mismo registro simultáneamente, el motor detecta la colisión sin bloquear la tabla completa con cerrojos pesados.", bold_prefix="Concurrencia Optimista (version):")
    add_bullet_p(doc, "Permite postergar la validación de una llave foránea hasta el final de la transacción (`COMMIT`). Esto hace posible procesos complejos como la fusión de familias y la reubicación de integrantes sin quedar atrapados en el dilema del 'huevo y la gallina'.", bold_prefix="Llaves Foráneas Diferibles (DEFERRABLE INITIALLY DEFERRED):")
    add_bullet_p(doc, "La tabla de auditoría forense (`auditoria_cambio`) guarda instantáneas de los registros antes y después de cada cambio en formato JSON verificado mediante la restricción declarativa `IS JSON`.", bold_prefix="Soporte JSON Nativo Validado:")

    add_callout(doc, "El Mito del Frontend Infalible", 
                "Muchos sistemas fallan porque confían ciegamente en que el frontend o la API backend harán todas las comprobaciones. En Ayni, si un atacante intenta inyectar una petición maliciosa con cURL, o si dos pestañas del navegador mandan el formulario a la vez, Oracle 26ai responde: «ORA-02290: check constraint violated» y la base de datos se mantiene impecable.", 
                callout_type="lock")

    # --------------------------------------------------------------------------
    # SECCIÓN 2: MAPA GENERAL (36 TABLAS EN 6 BLOQUES)
    # --------------------------------------------------------------------------
    add_heading_1(doc, "2. Mapa General: Las 36 tablas explicadas en bloques simples")
    add_body_p(doc, "Para no marearte con un mar de 36 tablas y 442 columnas, hemos dividido el esquema en 6 bloques funcionales que reflejan el orden natural de las cosas en la vida real.")

    # Bloque 1
    add_heading_2(doc, "Bloque 1: El Territorio (Ubigeo Oficial INEI — 3 Tablas)")
    add_body_p(doc, "Antes de atender una emergencia, necesitamos saber con exactitud matemática en qué lugar del Perú estamos parados. Este bloque implementa la codificación oficial de 6 dígitos del Instituto Nacional de Estadística e Informática (INEI).")
    
    table_b1 = doc.add_table(rows=4, cols=3)
    style_table(table_b1, [1.5, 1.8, 3.2], ["Tabla", "Identificador (PK)", "¿Para qué sirve en la App?"])
    b1_data = [
        ("departamento", "cod_departamento (CHAR(2))", "Guarda los 25 departamentos y el Callao ('01' al '25'), clasificados por macro regiones (COSTA, SIERRA, SELVA, LIMA_METROPOLITANA)."),
        ("provincia", "cod_provincia (CHAR(4))", "Guarda las provincias del país. Sus 2 primeros dígitos deben coincidir exactamente con el departamento (candado de jerarquía)."),
        ("distrito", "id_distrito (CHAR(6))", "Nivel distrital donde ocurren los hechos. Almacena la altitud (msnm) y el nivel de riesgo histórico (BAJO, MEDIO, ALTO, MUY_ALTO) para priorizar recursos.")
    ]
    for row_idx, data in enumerate(b1_data):
        row_cells = table_b1.rows[row_idx + 1].cells
        for col_idx, text in enumerate(data):
            row_cells[col_idx].paragraphs[0].text = text

    add_callout(doc, "¿Por qué importa esto en la app?", 
                "El frontend nunca permite teclear nombres libres como 'Lurigancho' o 'SJ Lurigancho'. Se usan selectores en cascada vinculados al código INEI. Esto evita que una emergencia quede huérfana o duplicada por errores tipográficos.", 
                callout_type="info")

    # Bloque 2
    add_heading_2(doc, "Bloque 2: Actores, Organizaciones y Seguridad Operativa (3 Tablas)")
    add_body_p(doc, "Controla quién es quién en el ecosistema de ayuda: las entidades benéficas, los operadores con acceso al sistema y los donantes solidarios.")

    table_b2 = doc.add_table(rows=4, cols=3)
    style_table(table_b2, [1.5, 1.8, 3.2], ["Tabla", "Identificador (PK)", "¿Para qué sirve en la App?"])
    b2_data = [
        ("organizacion", "id_organizacion (NUMBER(10))", "Instituciones públicas o privadas que gestionan ayuda (INDECI, Municipalidades, Cáritas, Cruz Roja, Iglesias, etc.). Exige RUC peruano válido de 11 dígitos iniciado en 10 o 20."),
        ("usuario", "id_usuario (NUMBER(10))", "Operadores del sistema con roles definidos: ADMIN, COORDINADOR, PROMOTOR, ENCARGADO, ALMACENERO, AUDITOR. Almacena contraseñas con hash criptográfico y banderas de estado."),
        ("donante", "id_donante (NUMBER(10))", "Personas o empresas que entregan recursos. Admite DNI, RUC, Pasaporte o Carnet de Extranjería. Guarda su historial para reconocimiento y transparencia tributaria.")
    ]
    for row_idx, data in enumerate(b2_data):
        row_cells = table_b2.rows[row_idx + 1].cells
        for col_idx, text in enumerate(data):
            row_cells[col_idx].paragraphs[0].text = text

    # Bloque 3
    add_heading_2(doc, "Bloque 3: Emergencias, Albergues y Puntos de Acopio (4 Tablas)")
    add_body_p(doc, "Este bloque representa la infraestructura física donde se refugian las personas y se almacenan los suministros.")

    table_b3 = doc.add_table(rows=5, cols=3)
    style_table(table_b3, [1.5, 1.8, 3.2], ["Tabla", "Identificador (PK)", "¿Para qué sirve en la App?"])
    b3_data = [
        ("emergencia", "id_emergencia (NUMBER(10))", "El evento de desastre. Se vincula al código oficial SINPAD de Defensa Civil. Controla el estado del evento (ACTIVA, CONTROLADA, CERRADA)."),
        ("albergue", "id_albergue (NUMBER(10))", "El núcleo operativo de refugio. Registra coordenadas GPS, aforo físico (capacidad_maxima y aforo_actual), capacidad de almacén en m3 y kg, y si cuenta con olla común."),
        ("punto_acopio", "id_acopio (NUMBER(10))", "Almacenes macro (CENTRAL, LOCAL, HUB) donde se reciben donaciones masivas antes de ser despachadas a los albergues. Controla límites de volumen y peso."),
        ("asignacion_operador", "id_asig_operador (NUMBER(10))", "Asigna a un usuario para operar en un albergue O en un punto de acopio con exclusión mutua estricta (XOR) y período de vigencia (fecha_inicio / fecha_fin).")
    ]
    for row_idx, data in enumerate(b3_data):
        row_cells = table_b3.rows[row_idx + 1].cells
        for col_idx, text in enumerate(data):
            row_cells[col_idx].paragraphs[0].text = text

    # Bloque 4
    add_heading_2(doc, "Bloque 4: Damnificados, Dispersión y Reunificación Familiar (5 Tablas)")
    add_body_p(doc, "El corazón humano de Ayni. Una persona damnificada no se trata como un número aislado, sino como parte de un núcleo familiar con necesidades específicas (embarazadas, lactantes, adultos mayores).")

    table_b4 = doc.add_table(rows=6, cols=3)
    style_table(table_b4, [1.5, 1.8, 3.2], ["Tabla", "Identificador (PK)", "¿Para qué sirve en la App?"])
    b4_data = [
        ("familia", "id_familia (NUMBER(10))", "Unidad receptora de ayuda. Registra condición de vivienda (DESTRUIDA, INHABITABLE, AFECTADA), puntaje de vulnerabilidad (0 a 100) y estado (PROVISIONAL, CONSOLIDADA, FUSIONADA)."),
        ("integrante", "id_integrante (NUMBER(10))", "Cada persona individual. Registra parentesco, condiciones médicas/vulnerables y admite indocumentados temporales sin romper la base de datos. Exige a lo sumo un jefe de familia activo."),
        ("empadronamiento", "id_empadronamiento (NUMBER(10))", "Vínculo formal entre una familia y un albergue en una emergencia dada. La base de datos impide que una misma familia esté registrada como activa en dos albergues a la vez."),
        ("integrante_familia_hist", "id_hist (NUMBER(12))", "Libro de bitácora append-only. Si un menor de edad o un abuelo es transferido de un núcleo familiar a otro, aquí queda registrado quién lo autorizó y por qué motivo."),
        ("fusion_familia", "id_fusion (NUMBER(12))", "Registro formal de reunificación. Si dos familias provisionales descubren que son parientes y se unen, esta tabla sella la unión sin alterar las actas de ayuda pasadas.")
    ]
    for row_idx, data in enumerate(b4_data):
        row_cells = table_b4.rows[row_idx + 1].cells
        for col_idx, text in enumerate(data):
            row_cells[col_idx].paragraphs[0].text = text

    # Bloque 5
    add_heading_2(doc, "Bloque 5: Catálogo Maestro, Logística Macro→Micro y Stock (10 Tablas)")
    add_body_p(doc, "Controla los víveres y materiales desde que salen del donante hasta que están físicamente acomodados en los anaqueles del albergue.")

    table_b5 = doc.add_table(rows=11, cols=3)
    style_table(table_b5, [1.5, 1.8, 3.2], ["Tabla", "Identificador (PK)", "¿Para qué sirve en la App?"])
    b5_data = [
        ("unidad_medida", "id_unidad", "Unidades normalizadas (KILOGRAMO, LITRO, LATA, PAQUETE, etc.) con factor de peso y bandera de si admite fracciones."),
        ("categoria_insumo", "id_categoria", "Clasificación (ALIMENTOS, AGUA, ABRIGO, HIGIENE, MEDICINAS) con prioridad base de abastecimiento del 1 al 10."),
        ("insumo", "id_insumo", "Catálogo maestro (ej. 'Arroz Costeño Bolsa 1kg'). Contiene SKU único, banderas de perecible, apto para olla común y umbrales por cada 100 personas."),
        ("donacion", "id_donacion", "Acta oficial de recepción de donación. Registra código de acta legal, donante, punto de acopio y soporta modalidad DIRECTA_ALBERGUE."),
        ("detalle_donacion", "id_det_donacion", "El lote físico ingresado. Almacena número de lote, fecha de vencimiento, cantidad recibida y cantidad disponible. Es la raíz de la cadena FEFO."),
        ("stock_acopio", "(id_acopio, id_insumo)", "Saldo físico consolidado en el centro de acopio. Protegido por stock_maximo y versión de concurrencia optimista."),
        ("asignacion_albergue", "id_asignacion", "Guía de remisión y despacho de un camión de suministros desde el acopio hacia un albergue (vehículo, conductor, fecha salida y llegada)."),
        ("detalle_asignacion", "id_det_asignacion", "Lote específico que viaja en el camión y se recibe en el albergue. Hereda la fecha de vencimiento original y controla la cantidad disponible en el albergue."),
        ("stock_albergue", "(id_albergue, id_insumo)", "Inventario disponible en el albergue. Define umbrales escalonados: stock_critico < stock_minimo <= stock_maximo."),
        ("semaforo_insumo", "id_semaforo", "Tablero de alerta logística visual (VERDE, NARANJA, ROJO). Se calcula automáticamente según la cantidad de damnificados o se fija manualmente por el encargado.")
    ]
    for row_idx, data in enumerate(b5_data):
        row_cells = table_b5.rows[row_idx + 1].cells
        for col_idx, text in enumerate(data):
            row_cells[col_idx].paragraphs[0].text = text

    # Bloque 6
    add_heading_2(doc, "Bloque 6: Distribución, Olla Común, Trazabilidad FEFO y Auditoría Forense (11 Tablas)")
    add_body_p(doc, "El último tramo donde la ayuda se entrega a las manos de los damnificados, junto con los candados de seguridad e historial inmutable.")

    table_b6 = doc.add_table(rows=12, cols=3)
    style_table(table_b6, [1.5, 1.8, 3.2], ["Tabla", "Identificador (PK)", "¿Para qué sirve en la App?"])
    b6_data = [
        ("ciclo_ayuda", "id_ciclo", "Jornada operativa (ej. 'Día 3 - Almuerzo' o 'Semana 1 - Canastas') para agrupar entregas y evitar dobles reclamos."),
        ("entrega", "id_entrega", "Acta de entrega directa de un kit familiar. Exige receptor autorizado con DNI y fecha. Bloquea 2 entregas válidas del mismo tipo a la misma familia el mismo día."),
        ("detalle_entrega", "id_det_entrega", "Artículos y cantidades exactas que componen la canasta entregada a la familia."),
        ("consumo_interno", "id_consumo", "Salidas colectivas de insumos: OLLA_COMUN (con turno y raciones preparadas > 0), ENFERMERIA o MERMA justificada."),
        ("detalle_consumo", "id_det_consumo", "Artículos y cantidades cocinados en la olla o dados de baja por merma."),
        ("distribucion_lote", "id_dist_lote", "Tabla puente FEFO: conecta el lote recibido con la entrega familiar O con el consumo de olla, obligando a que provengan del mismo albergue e insumo."),
        ("beneficio_persona", "id_beneficio", "Candado antifraude nominativo por persona. Impide que un integrante almuerce en la olla común y luego cobre kit familiar en la misma jornada."),
        ("movimiento_inventario", "id_movimiento", "El Kardex inmutable. Toda entrada (+1) o salida (-1) se registra aquí con fecha, usuario, IP y llaves foráneas exactas. No se permite DELETE."),
        ("solicitud_operacion", "id_solicitud", "Control de idempotencia: evita que peticiones repetidas por doble clic en la web ejecuten dos veces la misma transacción crítica."),
        ("auditoria_cambio", "id_aud", "Bitácora forense de auditoría. Guarda instantáneas JSON del registro antes y después de cualquier INSERT, UPDATE o DELETE."),
        ("log_error", "id_log", "Bitácora de fallos en procedimientos PL/SQL ejecutada mediante transacciones autónomas para no perder el rastro del error.")
    ]
    for row_idx, data in enumerate(b6_data):
        row_cells = table_b6.rows[row_idx + 1].cells
        for col_idx, text in enumerate(data):
            row_cells[col_idx].paragraphs[0].text = text

    # --------------------------------------------------------------------------
    # SECCIÓN 3: DIAGRAMAS VISUALES CLAROS
    # --------------------------------------------------------------------------
    add_heading_1(doc, "3. Diagramas Visuales Claros")
    add_body_p(doc, "A continuación se presentan los tres diagramas arquitectónicos de alta definición. Cada gráfico sintetiza un flujo operativo crítico del sistema.")

    add_heading_2(doc, "3.1. Diagrama 1: El viaje completo de la ayuda humanitaria")
    add_body_p(doc, "Este diagrama ilustra las 5 etapas consecutivas que recorre la ayuda desde que Defensa Civil emite una alerta SINPAD hasta que un plato caliente o una canasta de víveres llega a las manos de un damnificado.")
    
    img1_path = os.path.join(DIAGRAMS_DIR, "diagrama_1_viaje_ayuda.png")
    add_image_figure(doc, img1_path, "Figura 1: El Viaje Completo de la Ayuda Humanitaria en Ayni (Flujo Macro → Micro)")

    add_body_p(doc, "Puntos clave a observar en el Diagrama 1:", bold_prefix="Análisis del flujo: ")
    add_bullet_p(doc, "Una emergencia (Paso 1) activa los albergues de la zona. Simultáneamente, los donantes entregan víveres en el acopio central (Paso 2), donde cada insumo se registra con su número de lote y fecha de vencimiento.", bold_prefix="Cadena desacoplada:")
    add_bullet_p(doc, "El transporte de víveres (Paso 3) no es un movimiento informal; viaja bajo una guía de remisión formal (`asignacion_albergue`) que garantiza que los lotes no se desvíen en la carretera.", bold_prefix="Custodia segura:")
    add_bullet_p(doc, "Cuando la familia es acogida en el albergue (Paso 4), sus integrantes quedan censados. Esto alimenta la demanda real del albergue y actualiza el semáforo de abastecimiento.", bold_prefix="Censo en tiempo real:")
    add_bullet_p(doc, "La entrega física (Paso 5) se bifurca en dos canales: entrega directa de canastas familiares o preparación colectiva en olla común. Ambos canales impactan en el mismo Kardex inmutable.", bold_prefix="Doble canal con cierre común:")

    add_heading_2(doc, "3.2. Diagrama 2: Mapa de relaciones clave")
    add_body_p(doc, "Para entender cómo se conectan las tablas sin abrumarse con cientos de campos, el Diagrama 2 organiza el sistema en 4 grandes cuadrantes modulares.")
    
    img2_path = os.path.join(DIAGRAMS_DIR, "diagrama_2_relaciones_clave.png")
    add_image_figure(doc, img2_path, "Figura 2: Mapa de Relaciones Clave del Modelo Ayni (4 Cuadrantes Modulares)")

    add_body_p(doc, "Cómo dialogan los cuadrantes:", bold_prefix="Arquitectura de los 4 núcleos: ")
    add_bullet_p(doc, "El Núcleo Social (`familia` / `integrante`) se conecta con el Núcleo Físico mediante la tabla `empadronamiento`. Una familia solo puede tener un empadronamiento activo por emergencia.", bold_prefix="Puente Social-Físico:")
    add_bullet_p(doc, "El Núcleo de Suministros conecta el centro de acopio con el albergue mediante llaves foráneas compuestas que garantizan que el insumo despachado en la guía sea el mismo que ingresa al almacén local.", bold_prefix="Puente Logístico:")
    add_bullet_p(doc, "La tabla `distribucion_lote` une el lote que está físicamente en el albergue con la salida a familias o a ollas comunes, garantizando que no se puedan despachar ítems de otros albergues.", bold_prefix="Garantía de Ubicación:")

    add_heading_2(doc, "3.3. Diagrama 3: La tubería FEFO y el control de mermas")
    add_body_p(doc, "FEFO (First Expired, First Out / Primero en Vencer, Primero en Salir) es el corazón de la eficiencia alimentaria en Ayni. Este diagrama detalla la lógica algorítmica y el tratamiento contable de mermas.")
    
    img3_path = os.path.join(DIAGRAMS_DIR, "diagrama_3_fefo_mermas.png")
    add_image_figure(doc, img3_path, "Figura 3: La Tubería FEFO y el Tratamiento de Mermas en Inventario")

    add_body_p(doc, "Por qué este diseño salva vidas y recursos:", bold_prefix="Mecanismo FEFO: ")
    add_bullet_p(doc, "El índice compuesto `ix_dasig_fefo` ordena en memoria los lotes por `fecha_vencimiento ASC` saltándose los lotes agotados (`cantidad_disponible > 0`). El sistema siempre consume primero el lote que expira antes.", bold_prefix="Cero desperdicio:")
    add_bullet_p(doc, "Si un saco de arroz o lata de atún se daña por humedad, se registra un `consumo_interno` de tipo `'MERMA'` indicando obligatoriamente el lote específico y el motivo. No se permiten bajas fantasma sin justificación.", bold_prefix="Mermas transparentes:")
    add_bullet_p(doc, "Tanto el consumo humano como la merma generan una fila en `movimiento_inventario` con `signo = -1`. El Kardex siempre cuadra con el stock físico.", bold_prefix="Cuadre perfecto:")

    # --------------------------------------------------------------------------
    # SECCIÓN 4: PREGUNTAS QUE TE HARÁS AL LEER ESTO (FAQ DE CASOS BORDE)
    # --------------------------------------------------------------------------
    add_heading_1(doc, "4. «Preguntas que te harás al leer esto» (FAQ de Casos Borde Resueltos)")
    add_body_p(doc, "Cuando un desarrollador lee un modelo de datos por primera vez, inmediatamente surgen preguntas del tipo: «¿Y qué pasa si ocurre tal problema en la vida real?». Esta sección responde anticipadamente a todas esas inquietudes, demostrando que en el esquema de Ayni no existen vacíos.")

    add_heading_2(doc, "4.1. ¿Qué pasa si llega un damnificado que perdió su DNI en el huaico o terremoto?")
    add_body_p(doc, "En una catástrofe, exigir un DNI como condición obligatoria es inhumano; muchas familias escapan de sus casas solo con lo puesto. En sistemas tradicionales con restricciones `UNIQUE(num_documento)`, los operadores suelen colocar valores ficticios como '00000000' o '99999999', lo que provoca que la base de datos explote al registrar al segundo indocumentado por violación de unicidad.")
    add_body_p(doc, "En Ayni, la columna `tipo_documento` admite el valor `'INDOCUMENTADO_TEMP'` y permite que `num_documento` sea `NULL`. Para evitar fraudes sin perjudicar a los damnificados, el esquema implementa el índice único basado en funciones `uq_int_documento`:", bold_prefix="Solución en Ayni: ")
    add_body_p(doc, "CASE WHEN estado = 'ACTIVO' AND num_documento IS NOT NULL THEN tipo_documento END,\nCASE WHEN estado = 'ACTIVO' AND num_documento IS NOT NULL THEN UPPER(TRIM(num_documento)) END", italic=True)
    add_body_p(doc, "Gracias a esta regla, pueden existir cientos de personas indocumentadas temporales registradas en el sistema sin colisión alguna. Cuando RENIEC instala una carpa móvil en el campamento y emite el documento oficial, el operador actualiza el registro con el DNI definitivo sin perder el historial previo ni duplicar al usuario.")

    add_heading_2(doc, "4.2. ¿Qué pasa si dos familias separadas se reencuentran en un albergue y se unen?")
    add_body_p(doc, "Durante una evacuación apresurada, los abuelos pueden ser rescatados por una patrulla y empadronados como la Familia A, mientras que los padres y nietos llegan horas más tarde y se registran como la Familia B. Al día siguiente se reencuentran y desean compartir la misma carpa y recibir las canastas juntos.")
    add_body_p(doc, "En bases de datos mal diseñadas, cambiar a los integrantes a la Familia B provoca que las actas de entrega del día anterior queden con inconsistencias o violen llaves foráneas. En Ayni, el proceso está formalizado con la tabla `fusion_familia`:", bold_prefix="Solución en Ayni: ")
    add_bullet_p(doc, "La familia absorbida (`id_familia_origen`) cambia su estado a `'FUSIONADA'` y apunta a `id_familia_destino`.", bold_prefix="1. Estado formal:")
    add_bullet_p(doc, "La llave foránea `fk_fam_fus_par` está declarada como `DEFERRABLE INITIALLY DEFERRED`, permitiendo que la transacción actualice ambas tablas sin bloqueos cruzados circulares.", bold_prefix="2. Integridad diferible:")
    add_bullet_p(doc, "Las actas de entrega previas conservan intacto el `id_familia` que existía en el momento en que se entregó el bien. El historial es 100% verídico y auditable.", bold_prefix="3. Preservación histórica:")

    add_heading_2(doc, "4.3. ¿Qué pasa si se elimina por error un usuario o donante y luego hay que volver a registrarlo con el mismo correo o RUC?")
    add_body_p(doc, "Por razones de auditoría y cumplimiento legal, en Ayni no se ejecuta `DELETE` físico sobre usuarios, donantes u organizaciones; se utiliza borrado lógico (`eliminado = 1`). En un diseño ingenuo con un índice único clásico sobre el correo, si borras a un voluntario 'juan@ayni.org' y luego intentas crearlo de nuevo con ese mismo correo, la base de datos arroja un error de clave duplicada.")
    add_body_p(doc, "Ayni resolvió este dilema mediante índices funcionales únicos condicionales:", bold_prefix="Solución en Ayni: ")
    add_bullet_p(doc, "uq_usu_email_activo: CASE WHEN eliminado = 0 THEN LOWER(TRIM(email)) END", bold_prefix="En usuarios:")
    add_bullet_p(doc, "uq_org_ruc_activo: CASE WHEN eliminado = 0 THEN ruc END", bold_prefix="En organizaciones:")
    add_bullet_p(doc, "uq_dnt_doc_activo: CASE WHEN eliminado = 0 THEN tipo_documento END / UPPER(TRIM(num_documento))", bold_prefix="En donantes:")
    add_body_p(doc, "Si un registro tiene `eliminado = 1`, la expresión `CASE` evalúa a `NULL`. En las bases de datos relacionales (y en Oracle en particular), los valores nulos no colisionan en un índice único. Por lo tanto, el sistema permite volver a registrar el mismo correo o RUC de inmediato sin ningún conflicto.")

    add_heading_2(doc, "4.4. ¿Qué pasa si un donante lleva víveres directo a un albergue en vez de pasar por un centro de acopio?")
    add_body_p(doc, "Ocurre con frecuencia: un empresario local contrata un camión cisterna con agua o compra 200 frazadas y las lleva directamente a la puerta del albergue porque la carretera hacia el centro de acopio principal está bloqueada por lodo. Si el sistema obligara a que todo pase primero por un acopio macro, los operadores tendrían que falsear guías o la ayuda entraría de manera clandestina sin registrarse.")
    add_body_p(doc, "La tabla `donacion` incluye la columna `modalidad_entrega`, que acepta el valor `'DIRECTA_ALBERGUE'`. Cuando se selecciona esta modalidad:", bold_prefix="Solución en Ayni: ")
    add_bullet_p(doc, "La restricción declarativa `ck_dnc_directa_alb` exige que `id_albergue_destino` y `id_emergencia_destino` no sean nulos.", bold_prefix="Validación estricta:")
    add_bullet_p(doc, "La llave foránea compuesta `fk_dnc_alb_emerg` comprueba que el albergue pertenezca a la emergencia activa.", bold_prefix="Pertenencia:")
    add_bullet_p(doc, "El campo `id_acopio` almacena el acopio que supervisa administrativamente el acta, permitiendo que la ayuda entre formalmente al albergue con plena validez contable.", bold_prefix="Supervisión sin trabas:")

    add_heading_2(doc, "4.5. ¿Qué pasa si dos voluntarios intentan asignar el último cupo o el último saco de arroz al mismo tiempo?")
    add_body_p(doc, "Imagina que en un albergue con capacidad para 100 personas hay 99 damnificados registrados. En ese instante, dos promotores en carpas distintas empadronan a una persona cada uno y hacen clic en «Guardar» en el mismo segundo.")
    add_body_p(doc, "Ayni implementa una doble barrera inexpugnable:", bold_prefix="Solución en Ayni: ")
    add_bullet_p(doc, "Todas las tablas de saldos físicos (`albergue`, `punto_acopio`, `stock_albergue`, `stock_acopio`) tienen la columna `version NUMBER DEFAULT 1 NOT NULL`. Cuando la app va a actualizar, ejecuta `UPDATE ... WHERE version = :v_antigua`. La primera petición incrementa la versión a 2; la segunda transacción falla de inmediato porque la versión ya cambió.", bold_prefix="1. Concurrencia optimista:")
    add_bullet_p(doc, "Incluso si alguien saltara la versión mediante un script manual, Oracle aplica la restricción declarativa `CHECK (aforo_actual <= capacidad_maxima)` y `CHECK (stock_actual <= stock_maximo)`. Es físicamente imposible que el saldo sea negativo o que el aforo se desborde.", bold_prefix="2. Candado físico CHECK:")

    add_heading_2(doc, "4.6. ¿Cómo sabemos con certeza matemática quién tocó qué si surge una discrepancia o auditoría?")
    add_body_p(doc, "En situaciones de emergencia se manejan fondos públicos y donaciones millonarias. Si la Contraloría General de la República o una ONG internacional audita el albergue, el sistema debe responder quién, cuándo y desde qué terminal se realizó cada modificación.")
    add_body_p(doc, "Ayni divide la trazabilidad en 3 capas complementarias:", bold_prefix="Solución en Ayni: ")
    add_bullet_p(doc, "Todas las tablas tienen `created_at`, `created_by` y `updated_at` actualizados automáticamente por triggers.", bold_prefix="1. Trazabilidad en línea:")
    add_bullet_p(doc, "La tabla `movimiento_inventario` es un libro mayor append-only. Ningún usuario puede borrar o modificar una fila del Kardex. Toda entrada o salida está sellada con su usuario ejecutor e IP.", bold_prefix="2. Kardex Inmutable:")
    add_bullet_p(doc, "La tabla `auditoria_cambio` captura el estado exacto del registro antes y después de la operación mediante columnas CLOB formateadas en JSON (`valor_antes` y `valor_despues`) junto con `SYS_CONTEXT('USERENV', 'IP_ADDRESS')` y el usuario del sistema operativo.", bold_prefix="3. Bitácora Forense JSON:")

    add_heading_2(doc, "4.7. ¿Cómo se evita que una persona almuerce en la olla común y luego cobre una canasta familiar en el mismo turno?")
    add_body_p(doc, "En albergues grandes ocurre el riesgo de 'doble cobro': un integrante de la familia hace la fila en el comedor comunitario para recibir 4 raciones de almuerzo, y media hora más tarde el jefe de familia acude al almacén a retirar un kit de víveres crudos para la semana, desabasteciendo a los demás.")
    add_body_p(doc, "La tabla `beneficio_persona` actúa como el candado nominal central de la ayuda. Cuenta con el índice único funcional:", bold_prefix="Solución en Ayni: ")
    add_body_p(doc, "uq_ben_int_ciclo: CASE WHEN estado = 'VIGENTE' THEN id_integrante END, CASE WHEN estado = 'VIGENTE' THEN id_ciclo END", italic=True)
    add_body_p(doc, "Dado que tanto la entrega de canastas como el servicio de olla común se asocian obligatoriamente a un `id_ciclo` (jornada u horario operativo), si la app intenta registrar un beneficio para una persona que ya tiene uno vigente en ese mismo ciclo, la base de datos levanta una violación de unicidad y la pantalla muestra de inmediato una alerta en rojo: «Beneficiario ya atendido en esta jornada».")

    # --------------------------------------------------------------------------
    # SECCIÓN 5: HISTORIAS REALES PASO A PASO (3 RECORRIDOS COMPLETOS)
    # --------------------------------------------------------------------------
    add_heading_1(doc, "5. Historias Reales Paso a Paso (3 Recorridos Completos)")
    add_body_p(doc, "Para ver cómo encajan todas las piezas, acompáñanos a recorrer 3 escenarios cotidianos de uso en la aplicación web, observando qué sucede en la pantalla y qué tablas se mueven por detrás.")

    # Historia 1
    add_heading_2(doc, "Historia 1: Llega la familia Quispe al Albergue «San Juan»")
    add_body_p(doc, "A las 18:30 horas, tras el desborde del río en Lurigancho, llega al Albergue «San Juan» la señora María Quispe (38 años) acompañada de su suegro don Pedro (74 años) y de su hijo Thiago (9 años). Han perdido su vivienda de adobe y Thiago perdió su mochila con sus pertenencias y su DNI escolar.")
    
    add_body_p(doc, "El promotor humanitario abre su tablet y hace clic en «Nuevo Empadronamiento Familiar».", bold_prefix="Paso 1 en Pantalla: ")
    add_bullet_p(doc, "Se crea un registro en la tabla `familia` con `condicion_vivienda = 'DESTRUIDA'` y estado inicial `'CONSOLIDADA'`. Se genera el código único `FAM-2026-00412`.", bold_prefix="Detrás de escena en BD:")
    
    add_body_p(doc, "El promotor añade a los 3 miembros del hogar.", bold_prefix="Paso 2 en Pantalla: ")
    add_bullet_p(doc, "En `integrante`, se registra a María con DNI peruano y la bandera `es_jefe = 1` y `es_receptor_autorizado = 1`. A don Pedro se le marca `es_adulto_mayor = 1`. Para el pequeño Thiago, el sistema selecciona `tipo_documento = 'INDOCUMENTADO_TEMP'`, dejando `num_documento` en blanco sin ningún error de validación.", bold_prefix="Detrás de escena en BD:")
    
    add_body_p(doc, "El sistema asigna la carpa N° 14 del Albergue San Juan y finaliza el registro.", bold_prefix="Paso 3 en Pantalla: ")
    add_bullet_p(doc, "Se inserta una fila en `empadronamiento` vinculando `(id_familia, id_albergue, id_emergencia)`. El trigger de auditoría y la base de datos incrementan `aforo_actual` de 142 a 145 en la tabla `albergue`, verificando que 145 no supere `capacidad_maxima = 200`. La familia queda lista para recibir asistencia.", bold_prefix="Detrás de escena en BD:")

    # Historia 2
    add_heading_2(doc, "Historia 2: Recepción de 500 latas de atún y despacho por FEFO")
    add_body_p(doc, "A las 09:00 horas, la empresa «Alimentos del Pacífico S.A.» llega al Centro de Acopio Regional con una donación de 500 latas de atún en posta.")
    
    add_body_p(doc, "El almacenero registra el ingreso de la donación.", bold_prefix="Paso 1 en Pantalla: ")
    add_bullet_p(doc, "Se inserta la cabecera en `donacion` con el código de acta `ACT-2026-089` y se crea una fila en `detalle_donacion` con `nro_lote = 'L-ATUN-99'`, `cantidad = 500`, `cantidad_disponible = 500` y `fecha_vencimiento = '15-MAR-2027'`. La tabla `stock_acopio` suma 500 latas al saldo consolidado.", bold_prefix="Detrás de escena en BD:")

    add_body_p(doc, "El Albergue San Juan reporta en su panel de control que su semáforo de proteínas está en ROJO. El coordinador autoriza el despacho de 100 latas hacia el albergue.", bold_prefix="Paso 2 en Pantalla: ")
    add_bullet_p(doc, "Se emite la guía `asignacion_albergue` (N° `GUI-2026-034`) y en `detalle_asignacion` se reservan 100 latas del lote `L-ATUN-99`. En `detalle_donacion` la `cantidad_disponible` se descuenta de 500 a 400 latas.", bold_prefix="Detrás de escena en BD:")

    add_body_p(doc, "El camión llega al albergue; el encargado cuenta las cajas y presiona «Confirmar Recepción».", bold_prefix="Paso 3 en Pantalla: ")
    add_bullet_p(doc, "En `detalle_asignacion`, la columna `cantidad_recibida` se establece en 100 y `cantidad_disponible` en 100. La tabla `stock_albergue` aumenta su inventario y `semaforo_insumo` cambia automáticamente de ROJO a VERDE.", bold_prefix="Detrás de escena en BD:")

    add_body_p(doc, "Por la tarde, la señora María Quispe acude al almacén a retirar su kit de víveres familiar.", bold_prefix="Paso 4 en Pantalla: ")
    add_bullet_p(doc, "El sistema genera una `entrega` y en `detalle_entrega` incluye 3 latas de atún. Por detrás, la base de datos consulta el cursor FEFO (`ix_dasig_fefo`), toma las 3 latas del lote con vencimiento más próximo, crea el registro en `distribucion_lote`, descuenta el disponible a 97 latas e inserta un movimiento en el Kardex (`movimiento_inventario`) con `signo = -1`.", bold_prefix="Detrás de escena en BD:")

    # Historia 3
    add_heading_2(doc, "Historia 3: Olla Común del mediodía y cierre de jornada con mermas")
    add_body_p(doc, "El Albergue San Juan cuenta con comedor comunitario (`tiene_olla_comun = 1`). A las 11:00 AM las cocineras voluntarias inician la preparación del almuerzo para 120 personas.")

    add_body_p(doc, "El encargado de cocina registra el retiro de ingredientes en la aplicación.", bold_prefix="Paso 1 en Pantalla: ")
    add_bullet_p(doc, "Se crea un registro en `consumo_interno` con `tipo_consumo = 'OLLA_COMUN'`, `turno_olla = 'ALMUERZO'`, `raciones_preparadas = 120` y vinculado al `id_ciclo` de la jornada. En `detalle_consumo` se registran 20 kg de arroz y 30 latas de atún, que se descuentan de sus respectivos lotes en `detalle_asignacion` mediante `distribucion_lote`.", bold_prefix="Detrás de escena en BD:")

    add_body_p(doc, "A las 12:30 PM los damnificados hacen fila en el comedor. El promotor escanea o digita el DNI de don Pedro Quispe.", bold_prefix="Paso 2 en Pantalla: ")
    add_bullet_p(doc, "El sistema inserta una fila en `beneficio_persona` vinculando a don Pedro con el `id_ciclo`. Si don Pedro o su nuera intentaran volver a pedir raciones en el mismo turno con el mismo nombre, el índice único `uq_ben_int_ciclo` bloquearía la operación.", bold_prefix="Detrás de escena en BD:")

    add_body_p(doc, "A las 17:00 horas, durante la limpieza del almacén, se detecta que 2 latas de atún cayeron de una tarima y quedaron abolladas y con fisuras, inutilizables para consumo humano.", bold_prefix="Paso 3 en Pantalla: ")
    add_bullet_p(doc, "El encargado no puede simplemente 'hacerlas desaparecer' o ajustar números a mano. Ingresa a «Registrar Merma» y crea un `consumo_interno` con `tipo_consumo = 'MERMA'`, seleccionando el lote exacto y adjuntando la fotografía. La base de datos descuenta 2 unidades en `detalle_asignacion` y genera un movimiento en `movimiento_inventario` con `tipo_mov = 'MERMA'` y `signo = -1`.", bold_prefix="Detrás de escena en BD:")

    add_body_p(doc, "A las 20:00 horas, el supervisor emite el reporte de cierre del día.", bold_prefix="Paso 4 en Pantalla: ")
    add_bullet_p(doc, "El reporte suma las entradas del día menos las entregas familiares, el consumo de olla y la merma justificada. La cifra coincide exactamente con las latas que reposan en los estantes. Cero descuadres, cero pérdidas sin justificar.", bold_prefix="Detrás de escena en BD:")

    # --------------------------------------------------------------------------
    # SECCIÓN 6: GLOSARIO RÁPIDO PARA DESARROLLADORES
    # --------------------------------------------------------------------------
    add_heading_1(doc, "6. Glosario Rápido para Desarrolladores")
    add_body_p(doc, "Una referencia rápida con los términos técnicos que encontrarás en el código y en las conversaciones del equipo:")

    add_bullet_p(doc, "Libro mayor inalterable donde cada ingreso o egreso de mercancía se registra como una fila nueva con signo (+1 o -1). En Ayni nunca se modifica un saldo directamente sin que exista su contraparte en el Kardex.", bold_prefix="Kardex Inmutable:")
    add_bullet_p(doc, "First Expired, First Out (Primero en Vencer, Primero en Salir). Regla logística obligatoria en ayuda humanitaria que garantiza que los alimentos donados no caduquen en bodega.", bold_prefix="FEFO:")
    add_bullet_p(doc, "Propiedad que garantiza que enviar la misma petición dos veces (por ejemplo, por mala conexión móvil o doble clic ansioso del usuario) no duplica el registro ni descuenta dos veces el inventario.", bold_prefix="Idempotencia:")
    add_bullet_p(doc, "Técnica donde los registros nunca se borran físicamente (`DELETE`), sino que se marcan con una bandera (`eliminado = 1`). Permite recuperar información y mantener intacta la cadena de auditoría forense.", bold_prefix="Borrado Lógico (Soft Delete):")
    add_bullet_p(doc, "Function-Based Index. Índice en Oracle que indexa el resultado de una expresión lógica o función (ej. `LOWER(TRIM(email))`), permitiendo búsquedas ultrarrápidas y reglas de unicidad condicionales.", bold_prefix="Índice Funcional (FBI):")
    add_bullet_p(doc, "Restricción de llave foránea cuya validación se posterga hasta el momento del `COMMIT` de la transacción. Indispensable para operaciones complejas como fusiones familiares sin violar dependencias cíclicas.", bold_prefix="Clave Diferible (DEFERRABLE):")
    add_bullet_p(doc, "Mecanismo mediante una columna `version NUMBER` que detecta si otro usuario modificó el registro mientras tú lo tenías en pantalla, impidiendo sobreescrituras accidentales.", bold_prefix="Bloqueo Optimista:")

    # Guardar documento
    doc.save(OUTPUT_FILE)
    print(f"Documento generado exitosamente en: {OUTPUT_FILE}")

if __name__ == "__main__":
    build_document()
