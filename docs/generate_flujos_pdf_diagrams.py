# -*- coding: utf-8 -*-
"""
Generador de diagramas visuales sencillos y claros para el PDF:
'5 Flujos Operativos de Ejemplo en Ayni-web (Desde que sucede el desastre)'.
Produce 6 diagramas PNG de alta resolución usando Pillow.
"""
import os
import math
from PIL import Image, ImageDraw, ImageFont

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
OUT_DIR = os.path.join(BASE_DIR, "_assets_flujos_pdf")
os.makedirs(OUT_DIR, exist_ok=True)

FONT_REG = "C:/Windows/Fonts/segoeui.ttf"
FONT_BOLD = "C:/Windows/Fonts/segoeuib.ttf"
FONT_MONO = "C:/Windows/Fonts/consolab.ttf"

def get_font(path, size):
    try:
        return ImageFont.truetype(path, size)
    except Exception:
        return ImageFont.load_default()

def draw_card(draw, box, radius=14, fill="#FFFFFF", outline="#CBD5E1", width=2, shadow=True):
    x0, y0, x1, y1 = box
    if shadow:
        draw.rounded_rectangle([x0 + 4, y0 + 4, x1 + 4, y1 + 4], radius=radius, fill="#E2E8F0")
    draw.rounded_rectangle([x0, y0, x1, y1], radius=radius, fill=fill, outline=outline, width=width)

def draw_badge(draw, x, y, text, bg="#1E3A8A", fg="#FFFFFF", font=None, pad_x=14, pad_y=6):
    if font is None:
        font = get_font(FONT_BOLD, 13)
    bbox = font.getbbox(text)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    w = tw + pad_x * 2
    h = th + pad_y * 2
    draw.rounded_rectangle([x, y, x + w, y + h], radius=h // 2, fill=bg)
    draw.text((x + pad_x, y + pad_y - 2), text, font=font, fill=fg)
    return w, h

def draw_arrow(draw, start, end, color="#475569", width=4, arrow_size=12):
    x0, y0 = start
    x1, y1 = end
    draw.line([start, end], fill=color, width=width)
    angle = math.atan2(y1 - y0, x1 - x0)
    p1 = (x1 - arrow_size * math.cos(angle - math.pi / 6), y1 - arrow_size * math.sin(angle - math.pi / 6))
    p2 = (x1 - arrow_size * math.cos(angle + math.pi / 6), y1 - arrow_size * math.sin(angle + math.pi / 6))
    draw.polygon([end, p1, p2], fill=color)

def draw_step_flow(filename, title, subtitle, accent_color, light_bg, steps, bottom_note):
    """
    Dibuja un diagrama horizontal de 5 pasos sencillo y muy visual.
    steps = list of dicts: {
        "step": "PASO 1",
        "actor": "Rol / Actor",
        "title": "Título corto",
        "desc": "Línea 1\nLínea 2\nLínea 3",
        "tech": "Objeto BD / Vista / SP",
        "color": "#HEX",
        "bg": "#HEX"
    }
    """
    W, H = 1600, 620
    im = Image.new("RGBA", (W, H), "#F8FAFC")
    draw = ImageDraw.Draw(im)

    f_title = get_font(FONT_BOLD, 28)
    f_sub = get_font(FONT_REG, 17)
    f_step = get_font(FONT_BOLD, 13)
    f_actor = get_font(FONT_BOLD, 13)
    f_card_title = get_font(FONT_BOLD, 17)
    f_desc = get_font(FONT_REG, 14)
    f_tech = get_font(FONT_MONO, 12)
    f_note = get_font(FONT_BOLD, 14)

    # Top banner bar
    draw.rounded_rectangle([30, 20, W - 30, 110], radius=12, fill=light_bg, outline=accent_color, width=2)
    draw.text((55, 32), title, font=f_title, fill=accent_color)
    draw.text((55, 70), subtitle, font=f_sub, fill="#334155")

    n = len(steps)
    margin_x = 35
    gap = 32
    total_w = W - 2 * margin_x - (n - 1) * gap
    card_w = total_w // n
    y_top = 135
    y_bot = 530

    for i, s in enumerate(steps):
        x0 = margin_x + i * (card_w + gap)
        x1 = x0 + card_w
        c_col = s.get("color", accent_color)
        c_bg = s.get("bg", "#FFFFFF")

        draw_card(draw, (x0, y_top, x1, y_bot), radius=14, fill="#FFFFFF", outline=c_col, width=3)
        # Header band inside card
        draw.rounded_rectangle([x0 + 3, y_top + 3, x1 - 3, y_top + 78], radius=11, fill=c_bg)
        draw_badge(draw, x0 + 14, y_top + 14, s["step"], bg=c_col, fg="#FFFFFF", font=f_step, pad_x=12, pad_y=5)
        draw.text((x0 + 14, y_top + 50), f"Actor: {s['actor']}", font=f_actor, fill=c_col)

        # Title
        draw.text((x0 + 16, y_top + 95), s["title"], font=f_card_title, fill="#0F172A")
        draw.line([(x0 + 16, y_top + 124), (x1 - 16, y_top + 124)], fill="#E2E8F0", width=2)

        # Description lines
        y_text = y_top + 138
        for line in s["desc"].split("\n"):
            draw.text((x0 + 16, y_text), line, font=f_desc, fill="#334155")
            y_text += 24

        # Bottom tech pill box
        draw.rounded_rectangle([x0 + 12, y_bot - 82, x1 - 12, y_bot - 14], radius=8, fill="#F1F5F9", outline="#CBD5E1", width=1)
        draw.text((x0 + 20, y_bot - 74), "Motor Oracle 26ai / App:", font=get_font(FONT_BOLD, 12), fill="#475569")
        y_t = y_bot - 54
        for tline in s["tech"].split("\n"):
            draw.text((x0 + 20, y_t), tline, font=f_tech, fill=c_col)
            y_t += 17

        # Arrow to next card
        if i < n - 1:
            ax0 = x1 + 3
            ax1 = x1 + gap - 3
            ay = (y_top + y_bot) // 2
            draw_arrow(draw, (ax0, ay), (ax1, ay), color=c_col, width=4, arrow_size=11)

    # Bottom summary bar
    draw.rounded_rectangle([35, 550, W - 35, 598], radius=10, fill="#0F172A")
    draw.text((55, 564), f"RESULTADO Y GARANTÍA DE INTEGRIDAD:  {bottom_note}", font=f_note, fill="#F8FAFC")

    out_path = os.path.join(OUT_DIR, filename)
    im.save(out_path, "PNG")
    print("Saved:", out_path)

def generate_all():
    # 0. Diagrama Panorámico General
    draw_step_flow(
        "flujo_0_panorama.png",
        "Panorama General: ¿Cómo responde Ayni-web desde que ocurre el desastre?",
        "Arquitectura operativa en 5 eslabones conectados en tiempo real sobre Oracle AI Database 26ai",
        "#1E3A8A", "#EFF6FF",
        [
            {
                "step": "FASE 1 • DESASTRE",
                "actor": "INDECI / COEN",
                "title": "Alerta SINPAD y Albergues",
                "desc": "• Ocurre el huaico o sismo.\n• Se registra código SINPAD\n  y distrito INEI (6 dígitos).\n• Se abren albergues con\n  aforo y almacén (kg/m3).",
                "tech": "emergencia + albergue\nUbigeo INEI (150118)",
                "color": "#1E3A8A", "bg": "#DBEAFE"
            },
            {
                "step": "FASE 2 • FAMILIAS",
                "actor": "Promotor de Campo",
                "title": "Censo y Reunificación",
                "desc": "• Empadrona familias con\n  o sin DNI (Indocumentados).\n• Calcula vulnerabilidad.\n• Reúne familias separadas\n  en la evacuación.",
                "tech": "sp_empadronar_familia\nsp_fusionar_familias",
                "color": "#4F46E5", "bg": "#E0E7FF"
            },
            {
                "step": "FASE 3 • ACOPIO",
                "actor": "Almacenero Central",
                "title": "Donaciones y Lotes FEFO",
                "desc": "• Empresas y ONGs donan.\n• Se valida peso y volumen\n  libre del almacén.\n• Cada lote registra fecha\n  de caducidad exacta.",
                "tech": "sp_registrar_donacion_acta\nKardex +1 INGRESO_ACOPIO",
                "color": "#0D9488", "bg": "#CCFBF1"
            },
            {
                "step": "FASE 4 • CONVOY",
                "actor": "Coordinador / Chofer",
                "title": "Despacho FEFO y Merma",
                "desc": "• Semáforo detecta ROJO.\n• Cursor FEFO elige lotes\n  próximos a vencer.\n• Albergue recibe camión\n  y reporta si hubo merma.",
                "tech": "sp_despachar_guia_albergue\nsp_confirmar_recepcion",
                "color": "#D97706", "bg": "#FEF3C7"
            },
            {
                "step": "FASE 5 • ENTREGA",
                "actor": "Encargado / Auditor",
                "title": "Ayuda, Olla y Auditoría",
                "desc": "• Entrega canasta familiar\n  o cocina en Olla Común.\n• Bloquea doble beneficio.\n• Todo queda sellado en\n  Kardex y JSON forense.",
                "tech": "sp_registrar_entrega_fam\nvw_kardex_auditable",
                "color": "#BE185D", "bg": "#FCE7F3"
            }
        ],
        "Desde el minuto 1 del desastre hasta el plato de comida, ninguna operación puede falsificarse ni perder trazabilidad."
    )

    # FLUJO 1: Empadronamiento de Emergencia con Indocumentados y Cálculo de Vulnerabilidad
    draw_step_flow(
        "flujo_1_empadronamiento.png",
        "Flujo Caso 1: Impacto del Huaico y Empadronamiento con Menor Indocumentado",
        "Caso real: Familia evacúa de la Quebrada Quirio con vivienda destruida, madre gestante y niño que perdió su DNI en el lodo",
        "#2563EB", "#EFF6FF",
        [
            {
                "step": "1. SUCEDE EL DESASTRE",
                "actor": "COEN / INDECI",
                "title": "Huaico en Chosica",
                "desc": "• Desborde en Quebrada\n  Quirio (Ubigeo 150118).\n• Se activa emergencia\n  SINPAD-2026-001.\n• Abre Albergue Estadio\n  Solís García (Cap: 250).",
                "tech": "emergencia (ACTIVA)\nalbergue #1 (ABIERTO)",
                "color": "#1E3A8A", "bg": "#DBEAFE"
            },
            {
                "step": "2. LLEGADA A CARPA",
                "actor": "Promotor de Campo",
                "title": "Registro Sin Bloqueo DNI",
                "desc": "• Llega Lucía Huamán (Jefa,\n  gestante, con DNI) y su\n  hijo Mateo (3 años, sin DNI).\n• Se registra a Mateo como\n  INDOCUMENTADO_TEMP.\n• No colisiona en base datos.",
                "tech": "uq_int_documento (FBI)\nPermite múltiples NULL",
                "color": "#2563EB", "bg": "#DBEAFE"
            },
            {
                "step": "3. MOTOR PL/SQL",
                "actor": "Oracle 26ai Automático",
                "title": "Cálculo de Vulnerabilidad",
                "desc": "• Vivienda DESTRUIDA: +40\n• Madre Gestante: +15\n• Menor < 5 años: +15\n• Indocumentado: +10\n• Puntaje total = 80/100\n  (Prioridad Alta).",
                "tech": "fn_calcular_puntaje_\nvulnerabilidad() -> 80",
                "color": "#4F46E5", "bg": "#E0E7FF"
            },
            {
                "step": "4. AFORO Y SEMÁFORO",
                "actor": "Triggers Reactivos",
                "title": "Ajuste de Stock Mínimo",
                "desc": "• Sube aforo_actual (+2).\n• Verifica que no supere\n  capacidad_maxima (250).\n• Recalcula umbrales de\n  agua y comida del albergue\n  según nuevo aforo.",
                "tech": "trg_air_int_escala_umbrales\ntrg_comp_stock_semaforo",
                "color": "#0D9488", "bg": "#CCFBF1"
            },
            {
                "step": "5. COLA DE ATENCIÓN",
                "actor": "Encargado de Albergue",
                "title": "Prioridad #1 en Pantalla",
                "desc": "• La familia aparece en\n  Módulo Atención con 80 pts.\n• Vista ordena con ranking\n  DENSE_RANK() ubicándola\n  al inicio de la fila para\n  recibir ayuda inmediata.",
                "tech": "vw_cola_prioridad_atencion\nestado_ayuda = PENDIENTE",
                "color": "#059669", "bg": "#D1FAE5"
            }
        ],
        "Ningún damnificado es rechazado por perder su DNI en el desastre y las familias más vulnerables pasan automáticamente al frente de la cola."
    )

    # FLUJO 2: Reunificación Familiar Diferida (Familias separadas en el caos)
    draw_step_flow(
        "flujo_2_reunificacion.png",
        "Flujo Caso 2: Evacuación Caótica y Reunificación de Familias Separadas",
        "Caso real: Los abuelos y la madre con sus hijos llegan en camiones distintos, se empadronan por separado y al día siguiente se reencuentran",
        "#7C3AED", "#F5F3FF",
        [
            {
                "step": "1. CAOS EN EVACUACIÓN",
                "actor": "Brigadas de Rescate",
                "title": "Separación Involuntaria",
                "desc": "• Durante la noche del\n  huaico, los abuelos son\n  rescatados hacia la zona A\n  y los padres con hijos\n  hacia la zona B.\n• Pierden contacto telefónico.",
                "tech": "2 núcleos registrados:\nFam #156 y Fam #1",
                "color": "#6D28D9", "bg": "#EDE9FE"
            },
            {
                "step": "2. REGISTRO PROVISIONAL",
                "actor": "Promotores Distintos",
                "title": "Dos Fichas Creadas",
                "desc": "• Familia #156 (Provisional):\n  Abuelo registrado como\n  jefe temporal.\n• Familia #1 (Consolidada):\n  María Quispe como jefa.\n• Ambas reciben abrigo día 1.",
                "tech": "empadronamiento activo\npara ambas familias",
                "color": "#7C3AED", "bg": "#EDE9FE"
            },
            {
                "step": "3. REENCUENTRO EN CARPA",
                "actor": "Coordinador Social",
                "title": "Solicitud de Fusión",
                "desc": "• Se reencuentran en el\n  Albergue Solís García.\n• Piden unirse en la Carpa 12\n  para no duplicar carpas\n  ni fragmentar sus raciones\n  familiares.",
                "tech": "UI: Atención & Reunificación\nBotón Fusionar Familias",
                "color": "#9333EA", "bg": "#F3E8FF"
            },
            {
                "step": "4. TRANSACCIÓN DIFERIDA",
                "actor": "Motor Oracle 26ai",
                "title": "Fusión Sin Romper FKs",
                "desc": "• Activa SET CONSTRAINTS\n  ALL DEFERRED.\n• Crea acta fusion_familia.\n• Transfiere integrantes a\n  Familia #1 y pasa #156\n  a estado FUSIONADA.",
                "tech": "sp_fusionar_familias\nfk_fam_fus_par (DEFERRED)",
                "color": "#C026D3", "bg": "#FAE8FF"
            },
            {
                "step": "5. HISTORIAL INTACTO",
                "actor": "Auditor / Coordinador",
                "title": "Bitácora y Nuevo Puntaje",
                "desc": "• Se graba el traslado en\n  integrante_familia_hist.\n• Se recalcula vulnerabilidad\n  sumando a los abuelos.\n• Las entregas del día 1\n  conservan su acta original.",
                "tech": "vw_padron_reunificacion\nJSON en auditoria_cambio",
                "color": "#059669", "bg": "#D1FAE5"
            }
        ],
        "La reunificación une a la familia bajo un solo techo y recalcula su prioridad sin borrar ni corromper las actas de ayuda entregadas antes del reencuentro."
    )

    # FLUJO 3: Abastecimiento Macro->Micro con Cursor FEFO y Merma en Transporte
    draw_step_flow(
        "flujo_3_logistica_fefo.png",
        "Flujo Caso 3: Alerta Roja de Stock, Despacho Macro→Micro FEFO y Merma en Ruta",
        "Caso real: Albergue entra en Semáforo ROJO, Acopio Central recibe donación, despacha camión priorizando caducidad y 2 unidades se dañan en el camino",
        "#D97706", "#FFFBEB",
        [
            {
                "step": "1. ALERTA EN ALBERGUE",
                "actor": "Dashboard COEN",
                "title": "Semáforo Pasa a ROJO",
                "desc": "• Por el ingreso de nuevas\n  familias, el stock de Atún\n  y Arroz en Albergue #1\n  cae debajo del umbral.\n• Tablero COEN enciende\n  alerta crítica ROJO.",
                "tech": "vw_tablero_semaforo\nnivel_semaforo = ROJO",
                "color": "#DC2626", "bg": "#FEE2E2"
            },
            {
                "step": "2. INGRESA DONACIÓN",
                "actor": "Almacenero Central",
                "title": "Recepción en Huachipa",
                "desc": "• Empresa dona lotes de\n  Arroz y Atún con distintas\n  fechas de vencimiento.\n• Se valida capacidad libre\n  (kg y m3) del acopio y\n  se firma Acta Oficial.",
                "tech": "sp_registrar_donacion_acta\nKardex: +1 INGRESO_ACOPIO",
                "color": "#0D9488", "bg": "#CCFBF1"
            },
            {
                "step": "3. CURSOR FEFO ACTÚA",
                "actor": "Motor PL/SQL (Acopio)",
                "title": "Partición por Vencimiento",
                "desc": "• Se pide enviar 35 latas.\n• El cursor explícito FEFO\n  bloquea filas (FOR UPDATE)\n  y selecciona automático\n  el lote que vence primero\n  (01-DIC-2026).",
                "tech": "sp_despachar_guia_albergue\nKardex: -1 SALIDA_ACOPIO",
                "color": "#D97706", "bg": "#FEF3C7"
            },
            {
                "step": "4. VIAJE Y MERMA EN RUTA",
                "actor": "Encargado de Albergue",
                "title": "Recepción con 2 Dañadas",
                "desc": "• Camión F4E-912 llega a\n  Chosica tras cruzar lodo.\n• De 35 enviadas, 33 llegan\n  sanas y 2 latas rotas.\n• Encargado pulsa botón\n  'Recibir con Merma (-2u)'.",
                "tech": "sp_confirmar_recepcion\nEstado: RECIBIDA_CON_MERMA",
                "color": "#EA580C", "bg": "#FFEDD5"
            },
            {
                "step": "5. CUADRE Y SEMÁFORO",
                "actor": "Kardex & Triggers",
                "title": "Doble Asiento y Luz Verde",
                "desc": "• Entra saldo real (+33) a\n  stock_albergue.\n• Las 2 dañadas se asientan\n  como MERMA justificada.\n• El semáforo del albergue\n  cambia de ROJO a VERDE.",
                "tech": "+1 ENTRADA_ALBERGUE (33)\n-1 MERMA (2) en Kardex",
                "color": "#059669", "bg": "#D1FAE5"
            }
        ],
        "El algoritmo FEFO evita que los víveres venzan en el almacén central y la recepción con merma sincera el stock real sin descuadrar la contabilidad."
    )

    # FLUJO 4: Olla Común vs Canasta Familiar y Bloqueo de Doble Beneficio + Anulación
    draw_step_flow(
        "flujo_4_olla_antifraude.png",
        "Flujo Caso 4: Olla Común, Entrega de Canasta, Bloqueo Antifraude y Reversión",
        "Caso real: Se cocina almuerzo comunitario, se entregan kits familiares, el sistema frena un intento de doble cobro y permite revertir un error con SAVEPOINT",
        "#0D9488", "#F0FDF4",
        [
            {
                "step": "1. COCINA OLLA COMÚN",
                "actor": "Encargado / Cocina",
                "title": "150 Raciones de Almuerzo",
                "desc": "• Turno ALMUERZO (Ciclo 4).\n• Retira 10 kg Arroz y 15\n  de Atún del almacén local.\n• Sistema verifica bandera\n  apto_olla_comun = 1 y\n  consume el lote más viejo.",
                "tech": "sp_registrar_consumo_olla\nKardex: -1 SALIDA_OLLA",
                "color": "#D97706", "bg": "#FEF3C7"
            },
            {
                "step": "2. ENTREGA DE CANASTA",
                "actor": "Encargado de Albergue",
                "title": "Kit a Receptor Autorizado",
                "desc": "• Selecciona Familia #1 de\n  la cola priorizada.\n• Verifica que María Quispe\n  sea receptor autorizado.\n• Descuenta lotes FEFO y\n  sella beneficio a toda la fam.",
                "tech": "sp_registrar_entrega_fam\nFORALL beneficio_persona",
                "color": "#0D9488", "bg": "#CCFBF1"
            },
            {
                "step": "3. INTENTO DOBLE COBRO",
                "actor": "Candado Antifraude",
                "title": "Bloqueo ORA-20003",
                "desc": "• Otro integrante de la\n  misma Familia #1 intenta\n  reclamar una segunda\n  ración en el mismo Ciclo.\n• El motor detecta beneficio\n  VIGENTE y aborta el envío.",
                "tech": "fn_verificar_elegibilidad\nuq_ben_int_ciclo (ORA-20003)",
                "color": "#DC2626", "bg": "#FEE2E2"
            },
            {
                "step": "4. BITÁCORA AUTÓNOMA",
                "actor": "Auditoría de Excepciones",
                "title": "El Intento Queda Grabado",
                "desc": "• Aunque la entrega ilegal\n  hace ROLLBACK completo,\n  una transacción autónoma\n  guarda en log_error quién,\n  cuándo y qué familia\n  intentó duplicar ayuda.",
                "tech": "PRAGMA AUTONOMOUS_\nTRANSACTION -> log_error",
                "color": "#991B1B", "bg": "#FEE2E2"
            },
            {
                "step": "5. ANULACIÓN SEGURA",
                "actor": "Encargado / Supervisor",
                "title": "Reversión con Contra-Asiento",
                "desc": "• Si el operador se equivocó\n  de kit, pulsa 'Anular'.\n• Como el Kardex prohíbe\n  DELETE, devuelve el stock\n  al lote FEFO e inserta un\n  contra-asiento AJUSTE (+1).",
                "tech": "sp_anular_entrega (SAVEPOINT)\nKardex: +1 AJUSTE",
                "color": "#4F46E5", "bg": "#E0E7FF"
            }
        ],
        "Nadie puede cobrar doble ayuda en la misma jornada, todo intento fallido queda registrado para auditoría y las anulaciones dejan huella contable (+1)."
    )

    # FLUJO 5: Donación Directa en Puerta de Albergue y Fiscalización Forense Extremo a Extremo
    draw_step_flow(
        "flujo_5_directa_auditoria.png",
        "Flujo Caso 5: Carretera Bloqueada (Donación Directa) y Auditoría Forense Contraloría",
        "Caso real: Un donante lleva 200 frazadas directo al albergue por bloqueo de vía central, y Contraloría fiscaliza la trazabilidad completa e inmutabilidad",
        "#0F172A", "#F1F5F9",
        [
            {
                "step": "1. VÍA CENTRAL CERRADA",
                "actor": "Donante Solidario",
                "title": "Camión en Puerta Albergue",
                "desc": "• El lodo bloquea la vía al\n  Acopio Central Huachipa.\n• Donante llega directo al\n  Albergue Solís García con\n  200 frazadas térmicas\n  urgentes para la noche.",
                "tech": "Modalidad especial:\nDIRECTA_ALBERGUE",
                "color": "#1E3A8A", "bg": "#DBEAFE"
            },
            {
                "step": "2. REGISTRO DIRECTO",
                "actor": "Encargado / Almacenero",
                "title": "Acta Vinculada a Albergue",
                "desc": "• Se registra Acta Oficial\n  ACT-2026-0013 indicando\n  id_albergue_destino = 1 y\n  id_emergencia_destino = 1.\n• Candado CHECK valida que\n  el albergue esté activo.",
                "tech": "ck_dnc_directa_alb\nfk_dnc_alb_emerg",
                "color": "#0D9488", "bg": "#CCFBF1"
            },
            {
                "step": "3. PORTAL TRANSPARENCIA",
                "actor": "Ciudadanía / Donante",
                "title": "Trazabilidad del Lote",
                "desc": "• El donante ingresa el\n  código ACT-2026-0013 en\n  el Dashboard COEN.\n• Ve en tiempo real cuántas\n  frazadas siguen en stock\n  y qué familias las recibieron.",
                "tech": "vw_trazabilidad_\ndonacion_fefo",
                "color": "#2563EB", "bg": "#DBEAFE"
            },
            {
                "step": "4. BLINDAJE DE KARDEX",
                "actor": "Trigger Inmutable",
                "title": "Prohibido Borrar Historial",
                "desc": "• Si alguien intenta hacer\n  UPDATE o DELETE en el\n  Kardex para ocultar un\n  faltante, el trigger lanza\n  ORA-20010 y bloquea la\n  alteración de inmediato.",
                "tech": "trg_bud_kardex_inmutable\nBloqueo ORA-20010",
                "color": "#DC2626", "bg": "#FEE2E2"
            },
            {
                "step": "5. INSPECCIÓN FORENSE",
                "actor": "Auditor Contraloría",
                "title": "JSON Antes y Después",
                "desc": "• El auditor abre el Módulo\n  Kardex & Auditoría JSON.\n• Revisa auditoria_cambio:\n  ve el JSON exacto antes y\n  después de cada cambio,\n  con usuario, fecha e IP.",
                "tech": "auditoria_cambio (IS JSON)\nvw_kardex_auditable",
                "color": "#0F172A", "bg": "#E2E8F0"
            }
        ],
        "Incluso ante carreteras bloqueadas, la ayuda ingresa legalmente sin burocracia y cada unidad queda blindada con auditoría forense JSON e inmutabilidad."
    )

if __name__ == "__main__":
    generate_all()
