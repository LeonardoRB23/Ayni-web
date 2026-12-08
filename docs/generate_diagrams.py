# -*- coding: utf-8 -*-
"""
Generador de diagramas visuales en PNG de alta resolución para la Guía de Base de Datos de Ayni.
Utiliza Pillow para renderizar diagramas con calidad visual (estética moderna y tipografía legible).
"""
import os
import math
from PIL import Image, ImageDraw, ImageFont

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ASSETS_DIR = os.path.join(BASE_DIR, "_assets_diagrams")
os.makedirs(ASSETS_DIR, exist_ok=True)

FONT_REG = "C:/Windows/Fonts/segoeui.ttf"
FONT_BOLD = "C:/Windows/Fonts/segoeuib.ttf"
FONT_SEMI = "C:/Windows/Fonts/segoeuisl.ttf"

def get_font(path, size):
    try:
        return ImageFont.truetype(path, size)
    except:
        return ImageFont.load_default()

def draw_rounded_card(draw, box, radius=12, fill="#FFFFFF", outline="#CBD5E1", width=2, shadow=True):
    x0, y0, x1, y1 = box
    if shadow:
        draw.rounded_rectangle([x0+3, y0+3, x1+3, y1+3], radius=radius, fill="#E2E8F0")
    draw.rounded_rectangle([x0, y0, x1, y1], radius=radius, fill=fill, outline=outline, width=width)

def draw_pill(draw, box, fill="#3B82F6", text="", font=None, text_color="#FFFFFF"):
    x0, y0, x1, y1 = box
    r = (y1 - y0) // 2
    draw.rounded_rectangle([x0, y0, x1, y1], radius=r, fill=fill)
    if text and font:
        bbox = font.getbbox(text)
        tw = bbox[2] - bbox[0]
        th = bbox[3] - bbox[1]
        tx = x0 + (x1 - x0 - tw) // 2
        ty = y0 + (y1 - y0 - th) // 2 - 1
        draw.text((tx, ty), text, font=font, fill=text_color)

def draw_arrow(draw, start, end, color="#64748B", width=3, arrow_size=10):
    x0, y0 = start
    x1, y1 = end
    draw.line([start, end], fill=color, width=width)
    angle = math.atan2(y1 - y0, x1 - x0)
    p1 = (x1 - arrow_size * math.cos(angle - math.pi / 6), y1 - arrow_size * math.sin(angle - math.pi / 6))
    p2 = (x1 - arrow_size * math.cos(angle + math.pi / 6), y1 - arrow_size * math.sin(angle + math.pi / 6))
    draw.polygon([end, p1, p2], fill=color)

# ==============================================================================
# DIAGRAMA 1: EL VIAJE COMPLETO DE LA AYUDA
# ==============================================================================
def generate_diagram_1():
    W, H = 1600, 920
    im = Image.new("RGBA", (W, H), "#F8FAFC")
    draw = ImageDraw.Draw(im)

    f_title = get_font(FONT_BOLD, 32)
    f_subtitle = get_font(FONT_REG, 18)
    f_col_title = get_font(FONT_BOLD, 17)
    f_card_title = get_font(FONT_BOLD, 16)
    f_card_sub = get_font(FONT_REG, 13)
    f_pill = get_font(FONT_BOLD, 12)
    f_tag = get_font(FONT_BOLD, 12)

    # Header
    draw.text((60, 35), "Diagrama 1: El Viaje Completo de la Ayuda Humanitaria en Ayni", font=f_title, fill="#1E3A8A")
    draw.text((60, 80), "Flujo integral desde la alerta de desastre hasta la entrega final a las familias damnificadas", font=f_subtitle, fill="#475569")
    draw.line([(60, 118), (1540, 118)], fill="#CBD5E1", width=2)

    # 5 Etapas / Columnas
    cols = [
        {"num": "1", "title": "Emergencia & Territorio", "color": "#1E3A8A", "bg": "#EFF6FF", "x": 60, "w": 265},
        {"num": "2", "title": "Acopio Central", "color": "#0D9488", "bg": "#F0FDF4", "x": 360, "w": 265},
        {"num": "3", "title": "Despacho a Zona", "color": "#D97706", "bg": "#FFFBEB", "x": 660, "w": 265},
        {"num": "4", "title": "Acogida en Albergue", "color": "#4F46E5", "bg": "#EEF2FF", "x": 960, "w": 265},
        {"num": "5", "title": "Entrega Final y Olla", "color": "#BE185D", "bg": "#FDF2F8", "x": 1260, "w": 280},
    ]

    for c in cols:
        x, w = c["x"], c["w"]
        draw_rounded_card(draw, (x, 140, x + w, 860), radius=14, fill=c["bg"], outline=c["color"], width=2)
        draw_pill(draw, (x + 12, 155, x + 65, 185), fill=c["color"], text=f"Paso {c['num']}", font=f_pill)
        draw.text((x + 72, 160), c["title"], font=f_col_title, fill=c["color"])
        draw.line([(x + 12, 195), (x + w - 12, 195)], fill="#CBD5E1", width=1)

    # Cards Col 1
    draw_rounded_card(draw, (75, 215, 310, 325), fill="#FFFFFF", outline="#93C5FD")
    draw.text((90, 225), "distrito / provincia", font=f_card_title, fill="#1E3A8A")
    draw.text((90, 250), "Ubigeo Oficial INEI (6 dígitos)\nAltitud y riesgo histórico", font=f_card_sub, fill="#475569")
    draw_pill(draw, (90, 292, 230, 314), fill="#DBEAFE", text="Catálogo Maestro", font=f_tag, text_color="#1E40AF")

    draw_rounded_card(draw, (75, 345, 310, 470), fill="#FFFFFF", outline="#93C5FD")
    draw.text((90, 355), "emergencia", font=f_card_title, fill="#1E3A8A")
    draw.text((90, 380), "Código SINPAD oficial\nTipo: Huaico / Terremoto\nFecha inicio y control cierre", font=f_card_sub, fill="#475569")
    draw_pill(draw, (90, 438, 250, 460), fill="#BFDBFE", text="Evento Desencadenante", font=f_tag, text_color="#1D4ED8")

    draw_rounded_card(draw, (75, 490, 310, 620), fill="#FFFFFF", outline="#93C5FD")
    draw.text((90, 500), "albergue", font=f_card_title, fill="#1E3A8A")
    draw.text((90, 525), "Aforo físico máximo\nControl de almacén m3/kg\nBandera tiene_olla_comun", font=f_card_sub, fill="#475569")
    draw_pill(draw, (90, 588, 250, 610), fill="#DBEAFE", text="Refugio y Base Local", font=f_tag, text_color="#1E40AF")

    # Cards Col 2
    draw_rounded_card(draw, (375, 215, 610, 325), fill="#FFFFFF", outline="#86EFAC")
    draw.text((390, 225), "donante", font=f_card_title, fill="#0D9488")
    draw.text((390, 250), "Persona, Empresa, ONG\nDNI / RUC normalizado\nBorrado lógico seguro", font=f_card_sub, fill="#475569")
    draw_pill(draw, (390, 292, 510, 314), fill="#DCFCE7", text="Actor Solidario", font=f_tag, text_color="#166534")

    draw_rounded_card(draw, (375, 345, 610, 470), fill="#FFFFFF", outline="#86EFAC")
    draw.text((390, 355), "donacion", font=f_card_title, fill="#0D9488")
    draw.text((390, 380), "Acta legal de ingreso\nAcopio central de recepción\nSoporta DIRECTA_ALBERGUE", font=f_card_sub, fill="#475569")
    draw_pill(draw, (390, 438, 540, 460), fill="#BBF7D0", text="Acta de Recepción", font=f_tag, text_color="#15803D")

    draw_rounded_card(draw, (375, 490, 610, 630), fill="#FFFFFF", outline="#86EFAC")
    draw.text((390, 500), "detalle_donacion", font=f_card_title, fill="#0D9488")
    draw.text((390, 525), "Lote físico y caducidad\nInsumo y presentación\nCantidad disponible inicial\nBase del algoritmo FEFO", font=f_card_sub, fill="#475569")
    draw_pill(draw, (390, 598, 540, 620), fill="#DCFCE7", text="Lote de Origen FEFO", font=f_tag, text_color="#166534")

    # Cards Col 3
    draw_rounded_card(draw, (675, 245, 910, 385), fill="#FFFFFF", outline="#FDE68A")
    draw.text((690, 255), "asignacion_albergue", font=f_card_title, fill="#D97706")
    draw.text((690, 280), "Guía de remisión oficial\nVehículo y conductor\nDespachado vs Recibido\nFecha salida y llegada", font=f_card_sub, fill="#475569")
    draw_pill(draw, (690, 355, 835, 377), fill="#FEF3C7", text="Guía de Remisión", font=f_tag, text_color="#92400E")

    draw_rounded_card(draw, (675, 405, 910, 545), fill="#FFFFFF", outline="#FDE68A")
    draw.text((690, 415), "detalle_asignacion", font=f_card_title, fill="#D97706")
    draw.text((690, 440), "Lotes en tránsito y llegada\nCant. enviada vs recibida\nStock local disponible\nCursor FEFO en albergue", font=f_card_sub, fill="#475569")
    draw_pill(draw, (690, 515, 845, 537), fill="#FDE68A", text="Lote en Albergue", font=f_tag, text_color="#78350F")

    draw_rounded_card(draw, (675, 565, 910, 685), fill="#FFFFFF", outline="#FDE68A")
    draw.text((690, 575), "semaforo_insumo", font=f_card_title, fill="#D97706")
    draw.text((690, 600), "Alerta VERDE / NARANJA / ROJO\nCálculo según damnificados\nDispara reabastecimiento", font=f_card_sub, fill="#475569")
    draw_pill(draw, (690, 655, 840, 677), fill="#FEF3C7", text="Semáforo de Stock", font=f_tag, text_color="#92400E")

    # Cards Col 4
    draw_rounded_card(draw, (975, 215, 1210, 340), fill="#FFFFFF", outline="#C7D2FE")
    draw.text((990, 225), "familia", font=f_card_title, fill="#4F46E5")
    draw.text((990, 250), "Código único de familia\nPuntaje de vulnerabilidad\nEstado: PROV / CONSOLIDADA\nSoporta fusión diferible", font=f_card_sub, fill="#475569")
    draw_pill(draw, (990, 312, 1140, 334), fill="#EEF2FF", text="Núcleo Familiar", font=f_tag, text_color="#3730A3")

    draw_rounded_card(draw, (975, 360, 1210, 495), fill="#FFFFFF", outline="#C7D2FE")
    draw.text((990, 370), "integrante", font=f_card_title, fill="#4F46E5")
    draw.text((990, 395), "DNI o INDOCUMENTADO_TEMP\nCondición (gestante / edad)\nJefe de familia único activo\nReceptor de ayuda validado", font=f_card_sub, fill="#475569")
    draw_pill(draw, (990, 467, 1150, 489), fill="#E0E7FF", text="Damnificado Nominal", font=f_tag, text_color="#312E81")

    draw_rounded_card(draw, (975, 515, 1210, 640), fill="#FFFFFF", outline="#C7D2FE")
    draw.text((990, 525), "empadronamiento", font=f_card_title, fill="#4F46E5")
    draw.text((990, 550), "Vínculo Familia ↔ Albergue\nSolo 1 albergue activo por vez\nFecha de ingreso y salida\nControl de prioridad de ayuda", font=f_card_sub, fill="#475569")
    draw_pill(draw, (990, 612, 1155, 634), fill="#EEF2FF", text="Cama & Registro Local", font=f_tag, text_color="#3730A3")

    # Cards Col 5
    draw_rounded_card(draw, (1275, 215, 1525, 355), fill="#FFFFFF", outline="#FBCFE8")
    draw.text((1290, 225), "entrega / detalle", font=f_card_title, fill="#BE185D")
    draw.text((1290, 250), "Canasta familiar con acta\nCiclo de ayuda obligatorio\nCandado: 1 entrega/día válida\nReceptor autorizado con DNI", font=f_card_sub, fill="#475569")
    draw_pill(draw, (1290, 327, 1475, 349), fill="#FCE7F3", text="Canasta Familiar", font=f_tag, text_color="#9D174D")

    draw_rounded_card(draw, (1275, 375, 1525, 515), fill="#FFFFFF", outline="#FBCFE8")
    draw.text((1290, 385), "consumo_interno", font=f_card_title, fill="#BE185D")
    draw.text((1290, 410), "Olla Común: raciones y turno\nEnfermería o Merma justificada\nLote FEFO descargado\nControl estricto de mermas", font=f_card_sub, fill="#475569")
    draw_pill(draw, (1290, 487, 1475, 509), fill="#FDF2F8", text="Olla Común / Merma", font=f_tag, text_color="#9D174D")

    draw_rounded_card(draw, (1275, 535, 1525, 665), fill="#FFFFFF", outline="#FBCFE8")
    draw.text((1290, 545), "beneficio_persona", font=f_card_title, fill="#BE185D")
    draw.text((1290, 570), "Candado nominal antifraude\n1 beneficio por ciclo operativo\nEvita cobrar almuerzo y kit\nen el mismo turno de ayuda", font=f_card_sub, fill="#475569")
    draw_pill(draw, (1290, 637, 1475, 659), fill="#FCE7F3", text="Candado Antifraude", font=f_tag, text_color="#9D174D")

    draw_rounded_card(draw, (1275, 685, 1525, 830), fill="#FFFFFF", outline="#94A3B8")
    draw.text((1290, 695), "movimiento_inventario", font=f_card_title, fill="#0F172A")
    draw.text((1290, 720), "Kardex inmutable (+1 / -1)\nFecha, usuario e IP de sesión\nCoherencia exacta de insumo\nAuditoría forense completa", font=f_card_sub, fill="#475569")
    draw_pill(draw, (1290, 800, 1475, 822), fill="#F1F5F9", text="Kardex Inmutable", font=f_tag, text_color="#0F172A")

    # Connectors between columns
    draw_arrow(draw, (310, 405), (375, 405), color="#0D9488", width=3)
    draw_arrow(draw, (610, 470), (675, 470), color="#D97706", width=3)
    draw_arrow(draw, (910, 475), (975, 575), color="#4F46E5", width=3)
    draw_arrow(draw, (1210, 575), (1275, 285), color="#BE185D", width=3)
    draw_arrow(draw, (1210, 585), (1275, 445), color="#BE185D", width=3)

    # Footer note
    draw.text((60, 880), "* Cada flecha representa una transición validada por llaves foráneas compuestas e invariantes declarativos en Oracle 26ai.", font=get_font(FONT_REG, 13), fill="#64748B")

    output_path = os.path.join(ASSETS_DIR, "diagrama_1_viaje_ayuda.png")
    im.save(output_path, "PNG")
    print(f"Diagrama 1 guardado en: {output_path}")

# ==============================================================================
# DIAGRAMA 2: MAPA DE RELACIONES CLAVE
# ==============================================================================
def generate_diagram_2():
    W, H = 1600, 960
    im = Image.new("RGBA", (W, H), "#F8FAFC")
    draw = ImageDraw.Draw(im)

    f_title = get_font(FONT_BOLD, 32)
    f_subtitle = get_font(FONT_REG, 18)
    f_quad_title = get_font(FONT_BOLD, 21)
    f_card_title = get_font(FONT_BOLD, 16)
    f_card_sub = get_font(FONT_REG, 13)
    f_pill = get_font(FONT_BOLD, 12)

    # Header
    draw.text((60, 35), "Diagrama 2: Mapa de Relaciones Clave del Modelo Ayni", font=f_title, fill="#1E3A8A")
    draw.text((60, 80), "Estructura modular de los 4 grandes núcleos sin marearse con 400 columnas", font=f_subtitle, fill="#475569")
    draw.line([(60, 118), (1540, 118)], fill="#CBD5E1", width=2)

    # 4 Quadrants
    # Q1: Núcleo Social (Top Left)
    draw_rounded_card(draw, (60, 140, 780, 520), radius=14, fill="#EFF6FF", outline="#2563EB", width=2)
    draw.text((85, 155), "NÚCLEO 1: PERSONAS Y FAMILIAS DAMNIFICADAS", font=f_quad_title, fill="#1E40AF")
    draw_pill(draw, (650, 155, 755, 182), fill="#1E40AF", text="5 Tablas", font=f_pill)

    # Q2: Núcleo Físico & Albergues (Top Right)
    draw_rounded_card(draw, (820, 140, 1540, 520), radius=14, fill="#F0FDF4", outline="#16A34A", width=2)
    draw.text((845, 155), "NÚCLEO 2: RED FÍSICA DE ALBERGUES Y ACOPIOS", font=f_quad_title, fill="#15803D")
    draw_pill(draw, (1410, 155, 1515, 182), fill="#15803D", text="7 Tablas", font=f_pill)

    # Q3: Núcleo Logística & Lotes (Bottom Left)
    draw_rounded_card(draw, (60, 545, 780, 915), radius=14, fill="#FFFBEB", outline="#D97706", width=2)
    draw.text((85, 560), "NÚCLEO 3: SUMINISTROS, DONACIONES Y LOTES", font=f_quad_title, fill="#B45309")
    draw_pill(draw, (640, 560, 755, 587), fill="#B45309", text="10 Tablas", font=f_pill)

    # Q4: Núcleo Distribución & Auditoría (Bottom Right)
    draw_rounded_card(draw, (820, 545, 1540, 915), radius=14, fill="#FDF2F8", outline="#DB2777", width=2)
    draw.text((845, 560), "NÚCLEO 4: DISTRIBUCIÓN, FEFO Y KARDEX", font=f_quad_title, fill="#9D174D")
    draw_pill(draw, (1400, 560, 1515, 587), fill="#9D174D", text="14 Tablas", font=f_pill)

    # Elements in Q1 (Social)
    draw_rounded_card(draw, (85, 205, 385, 335), fill="#FFFFFF", outline="#93C5FD")
    draw.text((100, 215), "familia", font=f_card_title, fill="#1E3A8A")
    draw.text((100, 240), "PK: id_familia | cod_familia\nestado: PROVISIONAL / CONSOLIDADA\npuntaje_vulnerabilidad (0..100)\nFK diferible hacia fusion_familia", font=f_card_sub, fill="#475569")

    draw_rounded_card(draw, (455, 205, 755, 335), fill="#FFFFFF", outline="#93C5FD")
    draw.text((470, 215), "integrante", font=f_card_title, fill="#1E3A8A")
    draw.text((470, 240), "PK: id_integrante | FK: id_familia\nDNI único si activo / Temp si huérfano\nBandera es_jefe (único activo por fam)\nes_gestante / lactante / discapacidad", font=f_card_sub, fill="#475569")

    draw_rounded_card(draw, (85, 365, 385, 495), fill="#FFFFFF", outline="#93C5FD")
    draw.text((100, 375), "empadronamiento", font=f_card_title, fill="#1E3A8A")
    draw.text((100, 400), "PK: id_empadronamiento\nFK: id_familia, (id_albergue, id_emerg)\nCondición: 1 albergue activo a la vez\nFecha ingreso, salida y estado_ayuda", font=f_card_sub, fill="#475569")

    draw_rounded_card(draw, (455, 365, 755, 495), fill="#FFFFFF", outline="#93C5FD")
    draw.text((470, 375), "fusion_familia", font=f_card_title, fill="#1E3A8A")
    draw.text((470, 400), "PK: id_fusion\nFK: id_familia_origen → destino\nPermite reunificación familiar sin\nborrar historial ni perder entregas", font=f_card_sub, fill="#475569")

    # Links Q1
    draw_arrow(draw, (385, 270), (455, 270), color="#2563EB", width=2)
    draw_arrow(draw, (235, 335), (235, 365), color="#2563EB", width=2)
    draw_arrow(draw, (385, 430), (455, 430), color="#2563EB", width=2)

    # Elements in Q2 (Físico)
    draw_rounded_card(draw, (845, 205, 1145, 335), fill="#FFFFFF", outline="#86EFAC")
    draw.text((860, 215), "emergencia (SINPAD)", font=f_card_title, fill="#15803D")
    draw.text((860, 240), "PK: id_emergencia | cod_sinpad\nFK: id_distrito (Ubigeo INEI)\nTipo desastre, estado, fecha cierre\nContexto global de todas las ayudas", font=f_card_sub, fill="#475569")

    draw_rounded_card(draw, (1215, 205, 1515, 335), fill="#FFFFFF", outline="#86EFAC")
    draw.text((1230, 215), "albergue", font=f_card_title, fill="#15803D")
    draw.text((1230, 240), "PK: id_albergue | FK: id_emergencia\naforo_actual <= capacidad_maxima\nvolumen_actual_m3 / peso_actual_kg\ntiene_olla_comun / version optimista", font=f_card_sub, fill="#475569")

    draw_rounded_card(draw, (845, 365, 1145, 495), fill="#FFFFFF", outline="#86EFAC")
    draw.text((860, 375), "punto_acopio", font=f_card_title, fill="#15803D")
    draw.text((860, 400), "PK: id_acopio | FK: id_organizacion\nTipo: CENTRAL, LOCAL, MUNICIPAL\nCapacidad física m3 y peso kg\nAlmacén macro de donaciones masivas", font=f_card_sub, fill="#475569")

    draw_rounded_card(draw, (1215, 365, 1515, 495), fill="#FFFFFF", outline="#86EFAC")
    draw.text((1230, 375), "asignacion_operador", font=f_card_title, fill="#15803D")
    draw.text((1230, 400), "PK: id_asig_operador\nFK: id_usuario → albergue XOR acopio\nVigencia temporal con fecha_fin\nControl de roles y turnos en terreno", font=f_card_sub, fill="#475569")

    # Links Q2
    draw_arrow(draw, (1145, 270), (1215, 270), color="#16A34A", width=2)
    draw_arrow(draw, (1045, 430), (1215, 430), color="#16A34A", width=2)

    # Cross-link Q1 <-> Q2: Empadronamiento a Albergue
    draw_arrow(draw, (385, 450), (845, 450), color="#0284C7", width=3)
    draw.text((430, 455), "fk_emp_alb_emerg: Familia asignada formalmente a albergue", font=get_font(FONT_BOLD, 12), fill="#0284C7")

    # Elements in Q3 (Logística)
    draw_rounded_card(draw, (85, 610, 385, 740), fill="#FFFFFF", outline="#FDE68A")
    draw.text((100, 620), "donacion / donante", font=f_card_title, fill="#B45309")
    draw.text((100, 645), "PK: id_donacion | codigo_acta\nFK: id_donante, id_acopio\nSoporte: DIRECTA_ALBERGUE\nResponsable de recepción", font=f_card_sub, fill="#475569")

    draw_rounded_card(draw, (455, 610, 755, 740), fill="#FFFFFF", outline="#FDE68A")
    draw.text((470, 620), "detalle_donacion (Lote)", font=f_card_title, fill="#B45309")
    draw.text((470, 645), "PK: id_det_donacion | nro_lote\nFK: id_insumo, id_donacion\nfecha_vencimiento (para FEFO)\ncantidad_disponible en acopio", font=f_card_sub, fill="#475569")

    draw_rounded_card(draw, (85, 765, 385, 895), fill="#FFFFFF", outline="#FDE68A")
    draw.text((100, 775), "asignacion_albergue", font=f_card_title, fill="#B45309")
    draw.text((100, 800), "PK: id_asignacion | numero_guia\nFK: id_acopio → id_albergue\nFecha envío y fecha recepción\nVehículo, conductor y candado", font=f_card_sub, fill="#475569")

    draw_rounded_card(draw, (455, 765, 755, 895), fill="#FFFFFF", outline="#FDE68A")
    draw.text((470, 775), "detalle_asignacion (Lote Alb)", font=f_card_title, fill="#B45309")
    draw.text((470, 800), "PK: id_det_asignacion\nFK: id_det_donacion, id_asignacion\nLote físico recibido en albergue\nAlimenta stock_albergue y semáforo", font=f_card_sub, fill="#475569")

    # Links Q3
    draw_arrow(draw, (385, 675), (455, 675), color="#D97706", width=2)
    draw_arrow(draw, (235, 740), (235, 765), color="#D97706", width=2)
    draw_arrow(draw, (385, 830), (455, 830), color="#D97706", width=2)
    draw_arrow(draw, (605, 740), (605, 765), color="#D97706", width=2)

    # Elements in Q4 (Distribución & Control)
    draw_rounded_card(draw, (845, 610, 1145, 740), fill="#FFFFFF", outline="#FBCFE8")
    draw.text((860, 620), "distribucion_lote (FEFO)", font=f_card_title, fill="#9D174D")
    draw.text((860, 645), "PK: id_dist_lote\nFK compuesta: detalle_asignacion\nConexión XOR: entrega O consumo\nGarantiza albergue e insumo idénticos", font=f_card_sub, fill="#475569")

    draw_rounded_card(draw, (1215, 610, 1515, 740), fill="#FFFFFF", outline="#FBCFE8")
    draw.text((1230, 620), "entrega / consumo_interno", font=f_card_title, fill="#9D174D")
    draw.text((1230, 645), "Salida Familiar vs Salida Olla Común\nCiclo de ayuda y turno de olla\nCandado: 1 entrega válida / día / fam\nValidación receptores autorizados", font=f_card_sub, fill="#475569")

    draw_rounded_card(draw, (845, 765, 1145, 895), fill="#FFFFFF", outline="#FBCFE8")
    draw.text((860, 775), "beneficio_persona", font=f_card_title, fill="#9D174D")
    draw.text((860, 800), "PK: id_beneficio | FK: id_integrante\nÍndice FBI: 1 beneficio por ciclo\nCandado antifraude nominativo:\nBloquea doble ración en misma jornada", font=f_card_sub, fill="#475569")

    draw_rounded_card(draw, (1215, 765, 1515, 895), fill="#FFFFFF", outline="#94A3B8")
    draw.text((1230, 775), "movimiento_inventario (Kardex)", font=f_card_title, fill="#0F172A")
    draw.text((1230, 800), "PK: id_movimiento | Signo +1 / -1\nFKs ternarias: lote, ubicación, insumo\nInmutable: no se borra ni se edita\nSaldo físico siempre auditable", font=f_card_sub, fill="#475569")

    # Links Q4
    draw_arrow(draw, (1145, 675), (1215, 675), color="#DB2777", width=2)
    draw_arrow(draw, (1045, 740), (1045, 765), color="#DB2777", width=2)
    draw_arrow(draw, (1365, 740), (1365, 765), color="#475569", width=2)

    # Cross Link Q3 -> Q4 (detalle_asignacion -> distribucion_lote)
    draw_arrow(draw, (755, 830), (845, 675), color="#D97706", width=3)
    draw.text((740, 735), "FEFO albergue", font=get_font(FONT_BOLD, 12), fill="#D97706")

    # Cross Link Q1 -> Q4 (integrante -> beneficio_persona)
    draw_arrow(draw, (605, 335), (845, 800), color="#9D174D", width=2)

    output_path = os.path.join(ASSETS_DIR, "diagrama_2_relaciones_clave.png")
    im.save(output_path, "PNG")
    print(f"Diagrama 2 guardado en: {output_path}")

# ==============================================================================
# DIAGRAMA 3: LA TUBERÍA FEFO Y EL CONTROL DE MERMAS
# ==============================================================================
def generate_diagram_3():
    W, H = 1600, 920
    im = Image.new("RGBA", (W, H), "#F8FAFC")
    draw = ImageDraw.Draw(im)

    f_title = get_font(FONT_BOLD, 32)
    f_subtitle = get_font(FONT_REG, 18)
    f_step_title = get_font(FONT_BOLD, 15)
    f_card_title = get_font(FONT_BOLD, 16)
    f_card_sub = get_font(FONT_REG, 13)
    f_pill = get_font(FONT_BOLD, 12)
    f_mono = get_font(FONT_BOLD, 13)

    # Header
    draw.text((60, 35), "Diagrama 3: La Tubería FEFO y el Tratamiento de Mermas", font=f_title, fill="#1E3A8A")
    draw.text((60, 80), "Priorización automática por fecha de caducidad e impacto contable inalterable en el Kardex", font=f_subtitle, fill="#475569")
    draw.line([(60, 118), (1540, 118)], fill="#CBD5E1", width=2)

    # 4 Pasos Horizontales
    steps = [
        {"num": "1", "title": "Recepción de Lotes con Vencimiento", "x": 60, "w": 335, "color": "#0D9488", "bg": "#F0FDF4"},
        {"num": "2", "title": "Cursor FEFO Inteligente (Índice)", "x": 420, "w": 335, "color": "#2563EB", "bg": "#EFF6FF"},
        {"num": "3", "title": "Bifurcación: Consumo vs Merma", "x": 780, "w": 365, "color": "#D97706", "bg": "#FFFBEB"},
        {"num": "4", "title": "Cierre Inmutable en Kardex", "x": 1170, "w": 370, "color": "#0F172A", "bg": "#F1F5F9"}
    ]

    for s in steps:
        x, w = s["x"], s["w"]
        draw_rounded_card(draw, (x, 140, x + w, 860), radius=14, fill=s["bg"], outline=s["color"], width=2)
        draw_pill(draw, (x + 12, 155, x + 68, 182), fill=s["color"], text=f"Fase {s['num']}", font=f_pill)
        draw.text((x + 75, 160), s["title"], font=f_step_title, fill=s["color"])
        draw.line([(x + 12, 195), (x + w - 12, 195)], fill="#CBD5E1", width=1)

    # Step 1 Cards (Lotes ingresados)
    # Lote A
    draw_rounded_card(draw, (75, 215, 380, 345), fill="#FFFFFF", outline="#EF4444", width=2)
    draw_pill(draw, (85, 225, 215, 250), fill="#FEE2E2", text="URGENTE (15 días)", font=f_pill, text_color="#B91C1C")
    draw.text((85, 260), "Lote L-2026-08 (Atún)", font=f_card_title, fill="#1E3A8A")
    draw.text((85, 285), "Vence: 30-NOV-2026\nCantidad inicial: 200 latas\nDisponible actual: 80 latas", font=f_card_sub, fill="#475569")

    # Lote B
    draw_rounded_card(draw, (75, 365, 380, 495), fill="#FFFFFF", outline="#F59E0B", width=2)
    draw_pill(draw, (85, 375, 225, 400), fill="#FEF3C7", text="ATENCIÓN (60 días)", font=f_pill, text_color="#B45309")
    draw.text((85, 410), "Lote L-2026-14 (Atún)", font=f_card_title, fill="#1E3A8A")
    draw.text((85, 435), "Vence: 15-ENE-2027\nCantidad inicial: 500 latas\nDisponible actual: 500 latas", font=f_card_sub, fill="#475569")

    # Lote C
    draw_rounded_card(draw, (75, 515, 380, 645), fill="#FFFFFF", outline="#10B981", width=2)
    draw_pill(draw, (85, 525, 205, 550), fill="#D1FAE5", text="ÓPTIMO (180 días)", font=f_pill, text_color="#047857")
    draw.text((85, 560), "Lote L-2026-22 (Atún)", font=f_card_title, fill="#1E3A8A")
    draw.text((85, 585), "Vence: 30-MAY-2027\nCantidad inicial: 1,000 latas\nDisponible actual: 1,000 latas", font=f_card_sub, fill="#475569")

    # Explanation box Step 1
    draw_rounded_card(draw, (75, 675, 380, 835), fill="#FFFFFF", outline="#0D9488")
    draw.text((85, 685), "Candados Declarativos:", font=f_card_title, fill="#0D9488")
    draw.text((85, 715), "- ck_ddon_cant_disp:\n  0 <= cant_disponible <= cantidad\n- ck_ddon_fec_venc:\n  fecha_vencimiento >= fecha_donacion\n- No se permite stock negativo.", font=f_card_sub, fill="#334155")

    # Step 2 Cards (Index & Cursor FEFO)
    draw_rounded_card(draw, (435, 215, 740, 455), fill="#FFFFFF", outline="#3B82F6", width=2)
    draw.text((450, 225), "Índice B-Tree Estratégico", font=f_card_title, fill="#1D4ED8")
    draw.text((450, 255), "ix_dasig_fefo en Oracle 26ai:\n(id_albergue, id_insumo,\n cantidad_disponible,\n id_det_donacion, id_det_asignacion)", font=f_mono, fill="#1E40AF")
    draw.line([(450, 340), (725, 340)], fill="#E2E8F0", width=1)
    draw.text((450, 350), "¿Cómo actúa el motor?\n1. Filtra insumo y albergue\n2. Descarta lotes agotados (disp = 0)\n3. Devuelve los lotes ordenados por\n   fecha de vencimiento más próxima\n   mediante INDEX RANGE SCAN directo.", font=f_card_sub, fill="#475569")

    draw_rounded_card(draw, (435, 485, 740, 835), fill="#FFFFFF", outline="#3B82F6")
    draw.text((450, 495), "Orden de Atención del Despacho", font=f_card_title, fill="#1D4ED8")
    draw.text((450, 525), "El sistema despacha automáticamente:\n\n1o. Consume Lote A (Vence 30-NOV)\n    Hasta agotar las 80 latas restantes.\n\n2o. Consume Lote B (Vence 15-ENE)\n    Solo cuando el Lote A llega a 0.\n\n3o. Consume Lote C (Vence 30-MAY)\n    Permanece intacto en reserva.\n\nEvita que los alimentos se pudran\nen el fondo del almacén por negligencia.", font=f_card_sub, fill="#334155")

    # Step 3 Cards (Bifurcación: Consumo vs Merma)
    # Vía 1: Entrega Familiar
    draw_rounded_card(draw, (795, 215, 1130, 385), fill="#FFFFFF", outline="#10B981", width=2)
    draw_pill(draw, (805, 225, 965, 250), fill="#D1FAE5", text="VÍA HUMANITARIA A", font=f_pill, text_color="#065F46")
    draw.text((805, 260), "detalle_entrega (Canasta)", font=f_card_title, fill="#047857")
    draw.text((805, 285), "- Salida a familia empadronada\n- Vinculada a acta y ciclo de ayuda\n- Conecta a distribucion_lote\n- Reduce cant_disponible del Lote A", font=f_card_sub, fill="#475569")

    # Vía 2: Olla Común
    draw_rounded_card(draw, (795, 415, 1130, 585), fill="#FFFFFF", outline="#3B82F6", width=2)
    draw_pill(draw, (805, 425, 965, 450), fill="#DBEAFE", text="VÍA HUMANITARIA B", font=f_pill, text_color="#1E40AF")
    draw.text((805, 460), "consumo_interno (Olla)", font=f_card_title, fill="#1D4ED8")
    draw.text((805, 485), "- tipo_consumo = 'OLLA_COMUN'\n- Exige turno_olla y raciones > 0\n- Conecta a distribucion_lote\n- Se cocina para el almuerzo del día", font=f_card_sub, fill="#475569")

    # Vía 3: Merma / Deterioro
    draw_rounded_card(draw, (795, 615, 1130, 835), fill="#FFFFFF", outline="#EF4444", width=2)
    draw_pill(draw, (805, 625, 965, 650), fill="#FEE2E2", text="VÍA DE EXCEPCIÓN", font=f_pill, text_color="#991B1B")
    draw.text((805, 660), "consumo_interno (MERMA)", font=f_card_title, fill="#B91C1C")
    draw.text((805, 685), "¿Qué pasa si 10 latas se oxidan\no son dañadas por inundación?\n- tipo_consumo = 'MERMA'\n- Exige id_ciclo IS NULL y motivo\n- Vinculado al lote exacto\n- Evita mermas fantasma para robo", font=f_card_sub, fill="#475569")

    # Step 4 Cards (Kardex)
    draw_rounded_card(draw, (1185, 215, 1525, 535), fill="#FFFFFF", outline="#0F172A", width=2)
    draw.text((1200, 225), "movimiento_inventario", font=f_card_title, fill="#0F172A")
    draw.text((1200, 255), "El Kardex Inmutable (Libro Mayor):\n- Inserta registro con signo = -1\n- Valida FKs ternarias cruzadas:\n  (id_det_asignacion, id_albergue, id_insumo)\n- Registra id_usuario ejecutor\n- Registra SYSTIMESTAMP exacto\n- Imposible de borrar (sin DELETE)\n- Si hubo error, se aplica ajuste (+1)", font=f_card_sub, fill="#334155")
    draw_pill(draw, (1200, 485, 1420, 510), fill="#F1F5F9", text="Auditoría Forense Cero Fraude", font=get_font(FONT_BOLD, 12), text_color="#0F172A")

    draw_rounded_card(draw, (1185, 565, 1525, 835), fill="#FFFFFF", outline="#0F172A")
    draw.text((1200, 575), "Sincronización de Saldo Físico", font=f_card_title, fill="#0F172A")
    draw.text((1200, 605), "Actualización en stock_albergue:\n\nStock Anterior:       200 latas\n(-) Salida Entrega:   -50 latas\n(-) Salida Merma:     -10 latas\n--------------------------------\nStock Resultante:     140 latas\n\nCandado ck_stalb_umbrales:\nstock_actual >= 0\nDispara alerta en semaforo_insumo.", font=f_card_sub, fill="#334155")

    # Connectors
    draw_arrow(draw, (380, 280), (435, 335), color="#2563EB", width=3)
    draw_arrow(draw, (740, 335), (795, 300), color="#10B981", width=3)
    draw_arrow(draw, (740, 550), (795, 500), color="#3B82F6", width=3)
    draw_arrow(draw, (740, 660), (795, 725), color="#EF4444", width=3)
    draw_arrow(draw, (1130, 300), (1185, 375), color="#0F172A", width=3)
    draw_arrow(draw, (1130, 500), (1185, 375), color="#0F172A", width=3)
    draw_arrow(draw, (1130, 725), (1185, 415), color="#0F172A", width=3)

    output_path = os.path.join(ASSETS_DIR, "diagrama_3_fefo_mermas.png")
    im.save(output_path, "PNG")
    print(f"Diagrama 3 guardado en: {output_path}")

if __name__ == "__main__":
    generate_diagram_1()
    generate_diagram_2()
    generate_diagram_3()
    print("Todos los diagramas fueron generados satisfactoriamente.")
