# -*- coding: utf-8 -*-
"""
Generador del script de datos de prueba reales para Ayni-web (Oracle AI Database 26ai Free).
Crea 'database/02_seed_data.sql' con 36 tablas pobladas, volumen medio (160 familias, 520 integrantes,
15 albergues, 4 acopios, donaciones, FEFO, olla común, mermas y Kardex inmutable).
Cumple al 100% con todas las llaves foraneas compuestas y restricciones declarativas.
"""
import os
import random
from datetime import datetime, timedelta

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
OUTPUT_SQL = os.path.join(BASE_DIR, "02_seed_data.sql")

random.seed(2026)

def generate_all():
    lines = []
    def add(cmd=""):
        lines.append(cmd)

    add("-- =============================================================================")
    add("-- PROYECTO AYNI-WEB - DATOS REALES DE PRUEBA Y CARGA OPERATIVA")
    add("-- Motor: Oracle AI Database 26ai Free (FREEPDB1) / Esquema AYNI_WEB")
    add("-- Escenario: Cuenca del Río Rímac (Lurigancho-Chosica, Chaclacayo, Huarochirí)")
    add("-- Volumen: 5 Emergencias, 15 Albergues, 4 Acopios, 160 Familias, 520+ Integrantes")
    add("-- Casos Borde: INDOCUMENTADO_TEMP, Fusión de Familias, DIRECTA_ALBERGUE, Mermas, FEFO")
    add("-- Credenciales unificadas: Email según rol / Password: 'Ayni2026!'")
    add("-- =============================================================================")
    add("WHENEVER SQLERROR EXIT SQL.SQLCODE ROLLBACK;")
    add("SET DEFINE OFF;")
    add("SET SERVEROUTPUT ON;")
    add("")
    add("ALTER SESSION SET NLS_DATE_FORMAT = 'YYYY-MM-DD';")
    add("ALTER SESSION SET NLS_TIMESTAMP_FORMAT = 'YYYY-MM-DD HH24:MI:SS';")
    add("")

    # 1. DEPARTAMENTO
    add("-- 1. DEPARTAMENTO")
    departamentos = [
        ('15', 'LIMA', 'LIMA_METROPOLITANA'),
        ('07', 'CALLAO', 'COSTA'),
        ('11', 'ICA', 'COSTA'),
        ('02', 'ANCASH', 'SIERRA'),
        ('16', 'LORETO', 'SELVA')
    ]
    for cod, nom, reg in departamentos:
        add(f"INSERT INTO departamento (cod_departamento, nombre, macro_region) VALUES ('{cod}', '{nom}', '{reg}');")
    add("")

    # 2. PROVINCIA
    add("-- 2. PROVINCIA")
    provincias = [
        ('1501', '15', 'LIMA'),
        ('1507', '15', 'HUAROCHIRI'),
        ('0701', '07', 'CALLAO'),
        ('1101', '11', 'ICA'),
        ('0201', '02', 'HUARAZ'),
        ('1601', '16', 'MAYNAS')
    ]
    for cod_p, cod_d, nom in provincias:
        add(f"INSERT INTO provincia (cod_provincia, cod_departamento, nombre) VALUES ('{cod_p}', '{cod_d}', '{nom}');")
    add("")

    # 3. DISTRITO
    add("-- 3. DISTRITO")
    distritos = [
        ('150118', '1501', 'LURIGANCHO-CHOSICA', 850, 'MUY_ALTO'),
        ('150108', '1501', 'CHACLACAYO', 647, 'ALTO'),
        ('150103', '1501', 'ATE', 355, 'MEDIO'),
        ('150132', '1501', 'SAN JUAN DE LURIGANCHO', 220, 'ALTO'),
        ('150111', '1501', 'EL AGUSTINO', 195, 'MEDIO'),
        ('150101', '1501', 'LIMA CERCADO', 161, 'BAJO'),
        ('150711', '1507', 'RICARDO PALMA', 960, 'MUY_ALTO'),
        ('150714', '1507', 'SANTA EULALIA', 1039, 'MUY_ALTO'),
        ('150701', '1507', 'MATUCANA', 2378, 'ALTO'),
        ('070101', '0701', 'CALLAO', 7, 'ALTO')
    ]
    for id_dist, cod_p, nom, alt, riesg in distritos:
        add(f"INSERT INTO distrito (id_distrito, cod_provincia, nombre, altitud_msnm, nivel_riesgo_historico) VALUES ('{id_dist}', '{cod_p}', '{nom}', {alt}, '{riesg}');")
    add("")

    # 4. ORGANIZACION
    add("-- 4. ORGANIZACION")
    organizaciones = [
        (1, '20131372990', 'INSTITUTO NACIONAL DE DEFENSA CIVIL - INDECI', 'DEFENSA_CIVIL', '012259898', 'contacto@indeci.gob.pe', 'PREMIUM'),
        (2, '20131369930', 'MUNICIPALIDAD DISTRITAL DE LURIGANCHO-CHOSICA', 'MUNICIPALIDAD', '013603075', 'alcaldia@munichosica.gob.pe', 'ESTANDAR'),
        (3, '20131368880', 'MUNICIPALIDAD DISTRITAL DE CHACLACAYO', 'MUNICIPALIDAD', '015147800', 'mesadepartes@munichaclacayo.gob.pe', 'ESTANDAR'),
        (4, '20100140220', 'CARITAS DEL PERU - VICARIA LIMA ESTE', 'ONG', '016135200', 'emergencias@caritas.org.pe', 'PREMIUM'),
        (5, '20131388560', 'CRUZ ROJA PERUANA - FILIAL LIMA ESTE', 'ONG', '012688105', 'limaeste@cruzroja.org.pe', 'PREMIUM'),
        (6, '20150987650', 'ARZOBISPADO DE LIMA - PARROQUIA SANTO TORIBIO', 'IGLESIA', '013600120', 'parroquia.chosica@arzobispadodelima.org', 'BASICO'),
        (7, '20254896320', 'ASOCIACION CIVIL SOLIDARIDAD EN ACCION', 'PRIVADA', '014456789', 'ayuda@solidaridad.org.pe', 'ESTANDAR'),
        (8, '20489632140', 'GOBIERNO REGIONAL DE LIMA - GERENCIA DE RECURSOS NATURALES', 'GOBIERNO_CENTRAL', '014145530', 'grds@regionlima.gob.pe', 'PREMIUM')
    ]
    for org in organizaciones:
        add(f"INSERT INTO organizacion (id_organizacion, ruc, nombre, tipo, telefono, email, plan_servicio) VALUES ({org[0]}, '{org[1]}', '{org[2]}', '{org[3]}', '{org[4]}', '{org[5]}', '{org[6]}');")
    add("")

    # 5. USUARIO
    PASS_HASH = "$2b$10$NAHW1SCon0cUIURoabf3fe/y.lJoVDSnOOtwOrpxUwxrjE4Ixt546"
    add("-- 5. USUARIO (Password para todos: 'Ayni2026!')")
    usuarios = [
        (1, 1, 'DNI', '08451278', 'Carlos Alberto', 'Mendoza Valles', 'admin.general@ayni.pe', 'ADMIN'),
        (2, 2, 'DNI', '10234589', 'Patricia Elena', 'Rojas Benitez', 'coord.chosica@ayni.pe', 'COORDINADOR'),
        (3, 3, 'DNI', '40567812', 'Jorge Luis', 'Paredes Gomez', 'coord.chaclacayo@ayni.pe', 'COORDINADOR'),
        (4, 1, 'DNI', '41238945', 'Lucia Maria', 'Castro Huaman', 'coord.indeci@ayni.pe', 'COORDINADOR'),
        (5, 2, 'DNI', '42345678', 'Manuel Antonio', 'Chavez Soto', 'encargado.sanpedro@ayni.pe', 'ENCARGADO'),
        (6, 2, 'DNI', '43456789', 'Rosa Herminia', 'Vilchez Quispe', 'encargado.carossio@ayni.pe', 'ENCARGADO'),
        (7, 2, 'DNI', '44567890', 'Fernando Jose', 'Tello Alarcon', 'encargado.huachipa@ayni.pe', 'ENCARGADO'),
        (8, 3, 'DNI', '45678901', 'Carmen Beatriz', 'Navarro Ortiz', 'encargado.chaclacayo@ayni.pe', 'ENCARGADO'),
        (9, 1, 'DNI', '46789012', 'Roberto Daniel', 'Morales Farfan', 'almacen.central@ayni.pe', 'ALMACENERO'),
        (10, 2, 'DNI', '47890123', 'Walter David', 'Guillen Cordova', 'almacen.chosica@ayni.pe', 'ALMACENERO'),
        (11, 2, 'DNI', '70123456', 'Ana Sofia', 'Gutierrez Miranda', 'promotor.campo1@ayni.pe', 'PROMOTOR'),
        (12, 3, 'DNI', '71234567', 'Diego Alonso', 'Vargas Salazar', 'promotor.campo2@ayni.pe', 'PROMOTOR'),
        (13, 4, 'DNI', '72345678', 'Valeria Nicole', 'Peña Castillo', 'promotor.campo3@ayni.pe', 'PROMOTOR'),
        (14, 1, 'DNI', '09876543', 'Gustavo Adolfo', 'Silva Barreto', 'auditor.contraloria@ayni.pe', 'AUDITOR'),
        (15, 4, 'DNI', '18765432', 'Milagros Esther', 'Cordova Lozano', 'auditor.general@ayni.pe', 'AUDITOR'),
        (16, 2, 'DNI', '73456789', 'Esteban Mateo', 'Zambrano Rios', 'promotor.campo4@ayni.pe', 'PROMOTOR'),
        (17, 3, 'DNI', '74567890', 'Elena Maria', 'Sarmiento Paz', 'almacen.chaclacayo@ayni.pe', 'ALMACENERO'),
        (18, 5, 'DNI', '75678901', 'Gabriel Andres', 'Bustamante Soto', 'encargado.cruzroja@ayni.pe', 'ENCARGADO')
    ]
    for u in usuarios:
        add(f"INSERT INTO usuario (id_usuario, id_organizacion, tipo_documento, num_documento, nombres, apellidos, email, password_hash, rol) VALUES ({u[0]}, {u[1]}, '{u[2]}', '{u[3]}', '{u[4]}', '{u[5]}', '{u[6]}', '{PASS_HASH}', '{u[7]}');")
    add("")

    # 6. DONANTE
    add("-- 6. DONANTE")
    donantes = [
        (1, 'EMPRESA', 'RUC', '20100010724', 'ALICORP S.A.A.', '013150800', 'donaciones@alicorp.com.pe'),
        (2, 'EMPRESA', 'RUC', '20100190797', 'LECHE GLORIA S.A.', '014707170', 'responsabilidad.social@gloria.com.pe'),
        (3, 'EMPRESA', 'RUC', '20100154363', 'SAN FERNANDO S.A.', '012135300', 'donaciones@san-fernando.com.pe'),
        (4, 'EMPRESA', 'RUC', '20100113610', 'UNION DE CERVECERIAS PERUANAS BACKUS Y JOHNSTON S.A.A.', '013113000', 'agua.solidaria@backus.com.pe'),
        (5, 'EMPRESA', 'RUC', '20100070970', 'SUPERMERCADOS PERUANOS S.A. (PLAZA VEA)', '016188000', 'ayuda@spsa.pe'),
        (6, 'ONG', 'RUC', '20111223344', 'CARITAS DEL PERU SEDE NACIONAL', '016135200', 'contacto@caritasperu.org'),
        (7, 'COOPERACION_INT', 'CODIGO_INT', 'JICA-PERU-2026', 'AGENCIA DE COOPERACION INTERNACIONAL DEL JAPON - JICA', '012212414', 'peru@jica.go.jp'),
        (8, 'ESTADO', 'RUC', '20131370640', 'PROGRAMA NACIONAL CUNA MAS - MIDIS', '017482000', 'donaciones@cunamas.gob.pe'),
        (9, 'PERSONA', 'DNI', '08765432', 'Alfonso Eduardo Benavides Miro-Quesada', '998765432', 'alfonso.benavides@gmail.com'),
        (10, 'PERSONA', 'DNI', '41890234', 'Maria Cecilia Prado Graña', '987654321', 'cecilia.prado@outlook.com'),
        (11, 'PERSONA', 'DNI', '43123456', 'Juan Guillermo Villanueva Castro', '976543210', 'jvillanueva@empresa.pe'),
        (12, 'EMPRESA', 'RUC', '20501234567', 'DISTRIBUIDORA ALIMENTARIA LIMA ESTE S.A.C.', '013621450', 'gerencia@distrialimentos.pe')
    ]
    for d in donantes:
        add(f"INSERT INTO donante (id_donante, tipo_donante, tipo_documento, num_documento, nombre, telefono, email, password_hash) VALUES ({d[0]}, '{d[1]}', '{d[2]}', '{d[3]}', '{d[4]}', '{d[5]}', '{d[6]}', '{PASS_HASH}');")
    add("")

    # 7. EMERGENCIA
    add("-- 7. EMERGENCIA (5 Emergencias oficiales en Cuenca del Rímac)")
    emergencias = [
        (1, 'SINPAD-2026-00124', 'Desborde y Huaicos Cuenca Media Rio Rimac - Chosica', 'HUAYCO', '150118', '2026-02-15', None, 'CRITICO', 'ACTIVA', 1),
        (2, 'SINPAD-2026-00145', 'Huaico e Inundacion Quebradas Carossio y Quirio - Chosica', 'DESLIZAMIENTO', '150118', '2026-02-18', None, 'SEVERO', 'ACTIVA', 2),
        (3, 'SINPAD-2026-00160', 'Desborde Rio Huaycoloro y Carretera Central - Chaclacayo', 'INUNDACION', '150108', '2026-02-22', None, 'SEVERO', 'ACTIVA', 3),
        (4, 'SINPAD-2026-00098', 'Deslizamiento Quebrada Huaycoloro - Campoy SJL', 'DESLIZAMIENTO', '150132', '2026-02-10', None, 'MODERADO', 'CONTROLADA', 4),
        (5, 'SINPAD-2026-00055', 'Aluvion Valle Santa Eulalia y Ricardo Palma', 'HUAYCO', '150711', '2026-01-20', '2026-02-28', 'LEVE', 'CERRADA', 1)
    ]
    for e in emergencias:
        ffin = f"DATE '{e[6]}'" if e[6] else "NULL"
        add(f"INSERT INTO emergencia (id_emergencia, codigo_sinpad, nombre, tipo_fenomeno, id_distrito, fecha_inicio, fecha_fin, nivel_afectacion, estado, id_usuario_crea) VALUES ({e[0]}, '{e[1]}', '{e[2]}', '{e[3]}', '{e[4]}', DATE '{e[5]}', {ffin}, '{e[7]}', '{e[8]}', {e[9]});")
    add("")

    # 8. ALBERGUE (15 Albergues)
    add("-- 8. ALBERGUE (15 Albergues con aforo y capacidad de almacen)")
    albergues = [
        # Chosica (Emergencia 1)
        (1, 1, 2, 5, '150118', 'Albergue Estadio Solis Garcia - Chosica', 'Av. Enrique Guzman y Valle s/n, Chosica', -11.9382000, -76.7025000, 250, 165, 120.0, 45.5, 8000.0, 3200.0, 1, 'ABIERTO'),
        (2, 1, 2, 6, '150118', 'Albergue I.E. Pablo Patron - Chosica Centro', 'Jr. Trujillo 450, Chosica', -11.9415000, -76.6980000, 180, 120, 80.0, 28.0, 5000.0, 1950.0, 1, 'ABIERTO'),
        (3, 1, 2, 5, '150118', 'Albergue Polideportivo La Trinchera', 'Av. 28 de Julio s/n, Chosica', -11.9440000, -76.7050000, 150, 85, 60.0, 15.0, 4000.0, 1100.0, 0, 'ABIERTO'),
        # Quirio / Carossio (Emergencia 2)
        (4, 2, 2, 6, '150118', 'Albergue Complejo Deportivo Quirio', 'Calle Las Rosas s/n, Quebrada Quirio', -11.9320000, -76.7110000, 200, 145, 90.0, 35.0, 6000.0, 2400.0, 1, 'ABIERTO'),
        (5, 2, 2, 6, '150118', 'Albergue Local Comunal Quebrada Carossio', 'Sector 3 Mz. D Lote 12, Carossio', -11.9305000, -76.7140000, 120, 85, 50.0, 20.0, 3500.0, 1400.0, 1, 'ABIERTO'),
        (6, 2, 6, 5, '150118', 'Albergue Parroquia Santo Toribio - Moyopampa', 'Calle Los Jazmines 210, Moyopampa', -11.9480000, -76.6910000, 140, 75, 55.0, 18.0, 3800.0, 1250.0, 0, 'ABIERTO'),
        # Chaclacayo (Emergencia 3)
        (7, 3, 3, 8, '150108', 'Albergue Estadio Municipal Paco Yunque', 'Av. Nicolas Ayllon km 24, Chaclacayo', -11.9750000, -76.7680000, 220, 150, 100.0, 40.0, 7000.0, 2800.0, 1, 'ABIERTO'),
        (8, 3, 3, 8, '150108', 'Albergue I.E. Felipe Santiago Estenos', 'Av. El Rosario 320, Chaclacayo', -11.9720000, -76.7640000, 160, 95, 70.0, 22.0, 4500.0, 1500.0, 1, 'ABIERTO'),
        (9, 3, 5, 18, '150108', 'Albergue Centro Comunal Moron - Chaclacayo', 'Jr. Los Sauces 115, Urb. Moron', -11.9800000, -76.7720000, 130, 70, 45.0, 12.0, 3000.0, 850.0, 0, 'ABIERTO'),
        # Campoy / SJL (Emergencia 4)
        (10, 4, 1, 7, '150132', 'Albergue Campo Deportivo Campoy - SJL', 'Av. Malecon Checa km 5.5, Campoy', -12.0150000, -76.9750000, 200, 110, 85.0, 30.0, 5500.0, 2100.0, 1, 'ABIERTO'),
        (11, 4, 1, 7, '150132', 'Albergue I.E. 0086 Jose Maria Arguedas', 'Calle 14 Mz. K, Campoy, SJL', -12.0120000, -76.9720000, 150, 80, 60.0, 18.0, 4000.0, 1200.0, 0, 'ABIERTO'),
        (12, 4, 7, 7, '150132', 'Albergue Losa Deportiva Huaycoloro', 'Av. Piramide del Sol cdra 18, SJL', -12.0080000, -76.9680000, 100, 55, 40.0, 10.0, 2500.0, 700.0, 1, 'ABIERTO'),
        # Ricardo Palma / Santa Eulalia (Emergencia 5 - CERRADA)
        (13, 5, 8, 5, '150711', 'Albergue Complejo Deportivo Ricardo Palma', 'Carretera Central km 38, Ricardo Palma', -11.9180000, -76.6540000, 150, 0, 60.0, 0.0, 4000.0, 0.0, 0, 'CERRADO'),
        (14, 5, 8, 5, '150714', 'Albergue I.E. Santa Eulalia Centro', 'Av. San Martin 220, Santa Eulalia', -11.8950000, -76.6620000, 120, 0, 50.0, 0.0, 3000.0, 0.0, 0, 'CERRADO'),
        (15, 5, 8, 5, '150714', 'Albergue Cancha Municipal Huaringa', 'Jr. Huaringa s/n, Santa Eulalia', -11.8920000, -76.6580000, 80, 0, 30.0, 0.0, 2000.0, 0.0, 0, 'CERRADO')
    ]
    for a in albergues:
        add(f"INSERT INTO albergue (id_albergue, id_emergencia, id_organizacion, id_encargado, id_distrito, nombre, direccion, latitud, longitud, capacidad_maxima, aforo_actual, capacidad_almacen_m3, volumen_actual_m3, capacidad_almacen_kg, peso_actual_kg, tiene_olla_comun, estado) VALUES ({a[0]}, {a[1]}, {a[2]}, {a[3]}, '{a[4]}', '{a[5]}', '{a[6]}', {a[7]}, {a[8]}, {a[9]}, {a[10]}, {a[11]}, {a[12]}, {a[13]}, {a[14]}, {a[15]}, '{a[16]}');")
    add("")

    # 9. PUNTO_ACOPIO (4 Acopios)
    add("-- 9. PUNTO_ACOPIO (Centros de acopio macro y hubs municipales)")
    acopios = [
        (1, 1, '150103', 9, 'Centro de Acopio Macrorregional Huachipa - INDECI', 'Av. Las Torres 340, Huachipa, Ate', -12.0050000, -76.9230000, 'CENTRAL', 1500.0, 480.0, 100000.0, 32500.0, 'ABIERTO'),
        (2, 2, '150118', 10, 'Punto de Acopio Municipal Chosica - Estadio Solis Garcia', 'Av. Enrique Guzman y Valle s/n, Chosica', -11.9385000, -76.7020000, 'LOCAL', 400.0, 140.0, 30000.0, 9500.0, 'ABIERTO'),
        (3, 3, '150108', 17, 'Hub Logistico Parroquial Chaclacayo', 'Av. Nicolas Ayllon km 23.5, Chaclacayo', -11.9740000, -76.7670000, 'HUB_MUNICIPAL', 300.0, 95.0, 20000.0, 6800.0, 'ABIERTO'),
        (4, 8, '150701', 9, 'Punto de Acopio Provincial Huarochiri - Matucana', 'Jr. Lima 320, Plaza de Armas, Matucana', -11.8450000, -76.3850000, 'LOCAL', 250.0, 60.0, 15000.0, 4200.0, 'ABIERTO')
    ]
    for aco in acopios:
        add(f"INSERT INTO punto_acopio (id_acopio, id_organizacion, id_distrito, id_responsable, nombre, direccion, latitud, longitud, tipo_punto, capacidad_m3, volumen_actual_m3, capacidad_max_kg, peso_actual_kg, estado) VALUES ({aco[0]}, {aco[1]}, '{aco[2]}', {aco[3]}, '{aco[4]}', '{aco[5]}', {aco[6]}, {aco[7]}, '{aco[8]}', {aco[9]}, {aco[10]}, {aco[11]}, {aco[12]}, '{aco[13]}');")
    add("")

    # 10. ASIGNACION_OPERADOR
    add("-- 10. ASIGNACION_OPERADOR (Roles operativos activos)")
    asig_operadores = [
        (1, 2, 1, None, '2026-02-15', None, 1),
        (2, 5, 1, None, '2026-02-15', None, 1),
        (3, 6, 4, None, '2026-02-18', None, 1),
        (4, 8, 7, None, '2026-02-22', None, 1),
        (5, 7, 10, None, '2026-02-10', None, 1),
        (6, 18, 9, None, '2026-02-22', None, 1),
        (7, 9, None, 1, '2026-02-01', None, 1),
        (8, 10, None, 2, '2026-02-15', None, 1),
        (9, 17, None, 3, '2026-02-22', None, 1),
        (10, 11, 1, None, '2026-02-15', None, 1),
        (11, 12, 7, None, '2026-02-22', None, 1),
        (12, 13, 10, None, '2026-02-10', None, 1),
        (13, 16, 2, None, '2026-02-16', None, 1)
    ]
    for op in asig_operadores:
        alb_val = str(op[2]) if op[2] else "NULL"
        aco_val = str(op[3]) if op[3] else "NULL"
        add(f"INSERT INTO asignacion_operador (id_asig_operador, id_usuario, id_albergue, id_acopio, fecha_desde, fecha_hasta, activo) VALUES ({op[0]}, {op[1]}, {alb_val}, {aco_val}, DATE '{op[4]}', NULL, {op[6]});")
    add("")

    # 11. UNIDAD_MEDIDA
    add("-- 11. UNIDAD_MEDIDA")
    unidades = [
        (1, 'KG', 'KILOGRAMO', 'MASA', 1.0, 1),
        (2, 'LITRO', 'LITRO', 'VOLUMEN', 1.0, 1),
        (3, 'LATA', 'LATA CONSERVA', 'UNIDAD', 0.22, 0),
        (4, 'PAQUETE', 'PAQUETE / BOLSA', 'UNIDAD', 1.0, 0),
        (5, 'UNIDAD', 'UNIDAD INDIVIDUAL', 'UNIDAD', 0.5, 0),
        (6, 'CAJA', 'CAJA MASTER', 'EMPAQUE', 12.0, 0),
        (7, 'BIDON', 'BIDON 20L', 'VOLUMEN', 20.0, 0),
        (8, 'KIT', 'KIT FAMILIAR ENSAMBLADO', 'CONJUNTO', 15.0, 0)
    ]
    for u in unidades:
        add(f"INSERT INTO unidad_medida (id_unidad, codigo, nombre, tipo_logistico, factor_peso_kg, permite_fraccion) VALUES ({u[0]}, '{u[1]}', '{u[2]}', '{u[3]}', {u[4]}, {u[5]});")
    add("")

    # 12. CATEGORIA_INSUMO
    add("-- 12. CATEGORIA_INSUMO")
    categorias = [
        (1, 'ALIM', 'ALIMENTOS DE PRIMERA NECESIDAD', 'Viveres no perecibles y secos para canastas y ollas comunes', 10),
        (2, 'AGUA', 'AGUA Y SANEAMIENTO', 'Agua potable embotellada, bidones y pastillas purificadoras', 10),
        (3, 'ABRI', 'ABRIGO Y PERNOCTE', 'Frazadas, colchones, carpas y sabanas para damnificados', 9),
        (4, 'HIGI', 'HIGIENE Y ASEO PERSONAL', 'Kits de aseo, jabon, pasta dental, papel higienico y toallas', 8),
        (5, 'MEDS', 'SALUD Y PRIMEROS AUXILIOS', 'Botiquines basicos, alcohol, vendas y analgesicos esenciales', 9)
    ]
    for c in categorias:
        add(f"INSERT INTO categoria_insumo (id_categoria, codigo_cat, nombre, descripcion, prioridad_base) VALUES ({c[0]}, '{c[1]}', '{c[2]}', '{c[3]}', {c[4]});")
    add("")

    # 13. INSUMO (25 Insumos con SKU y datos realistas)
    add("-- 13. INSUMO")
    insumos = [
        (1, 'ALM-ARR-001', 1, 1, 'Arroz Extra Costeño Bolsa 1kg', 'Bolsa 1kg sellada', 0, 1, 0.0012, 100.0, 300.0, 1500.0),
        (2, 'ALM-ATU-001', 1, 3, 'Atun en Grated Campomar Lata 170g', 'Lata 170g abrefacil', 1, 1, 0.0003, 150.0, 450.0, 2000.0),
        (3, 'ALM-FID-001', 1, 4, 'Fideos Spaghetti Don Vittorio 500g', 'Paquete 500g', 0, 1, 0.0008, 80.0, 240.0, 1200.0),
        (4, 'ALM-MEN-001', 1, 1, 'Lentejas Criollas Bolsa 1kg', 'Bolsa 1kg granos seleccionados', 0, 1, 0.0011, 60.0, 180.0, 900.0),
        (5, 'ALM-ACE-001', 1, 2, 'Aceite Vegetal Primor Botella 900ml', 'Botella 900ml pet', 0, 1, 0.0010, 50.0, 150.0, 800.0),
        (6, 'ALM-LEC-001', 1, 3, 'Leche Evaporada Gloria Azul Lata 400g', 'Lata 400g etiqueta azul', 1, 0, 0.0005, 120.0, 360.0, 1800.0),
        (7, 'ALM-AVE-001', 1, 4, 'Avena en Hojuelas 3 Ositos 500g', 'Bolsa 500g precocida', 0, 1, 0.0009, 70.0, 210.0, 1000.0),
        (8, 'ALM-AZU-001', 1, 1, 'Azucar Rubia Domestica Bolsa 1kg', 'Bolsa 1kg papel', 0, 1, 0.0011, 60.0, 180.0, 900.0),
        (9, 'ALM-SAL-001', 1, 4, 'Sal Yodada Emsal Bolsa 1kg', 'Bolsa 1kg con fluor', 0, 1, 0.0009, 20.0, 60.0, 300.0),
        (10, 'ALM-GAL-001', 1, 6, 'Galletas de Soda San Jorge Caja 24 pqts', 'Caja display 24 paquetes', 0, 0, 0.0080, 30.0, 90.0, 500.0),
        (11, 'AGU-BOT-001', 2, 2, 'Agua Mineral Sin Gas San Mateo 2.5L', 'Botella pet 2.5L con asa', 0, 0, 0.0026, 200.0, 600.0, 3000.0),
        (12, 'AGU-BID-001', 2, 7, 'Bidon Agua Purificada Cristalina 20L', 'Bidon retorno 20L', 0, 1, 0.0220, 25.0, 75.0, 400.0),
        (13, 'AGU-PAS-001', 2, 4, 'Pastillas Purificadoras Aquatabs Blister x10', 'Blister 10 pastillas para 100L', 0, 0, 0.0001, 10.0, 30.0, 200.0),
        (14, 'ABR-FRA-001', 3, 5, 'Frazada Polar Doble Cara 2 Plazas', 'Frazada termica 200x220cm', 0, 0, 0.0150, 40.0, 120.0, 600.0),
        (15, 'ABR-COL-001', 3, 5, 'Colchon Espuma 1.5 Plazas 4 pulgadas', 'Colchon forrado en tela lavable', 0, 0, 0.0900, 20.0, 60.0, 300.0),
        (16, 'ABR-CAR-001', 3, 5, 'Carpa Familiar de Lona Impermeable 4 personas', 'Carpa domo con estructura aluminio', 0, 0, 0.0450, 10.0, 30.0, 150.0),
        (17, 'ABR-SAB-001', 3, 4, 'Juego de Sabanas Algodon 1.5 Plazas', 'Juego 3 piezas sabana y funda', 0, 0, 0.0050, 30.0, 90.0, 400.0),
        (18, 'HIG-KIT-001', 4, 8, 'Kit de Aseo Familiar Humanitario', 'Caja con jabon, pasta, cepillos, toallas y papel', 0, 0, 0.0120, 25.0, 75.0, 350.0),
        (19, 'HIG-JAB-001', 4, 5, 'Jabon de Tocador Antibacterial Camay 110g', 'Pastilla 110g envoltorio individual', 0, 0, 0.0002, 100.0, 300.0, 1500.0),
        (20, 'HIG-PAP-001', 4, 4, 'Papel Higienico Suave Paquete 4 rollos', 'Paquete termocontraible x4 rollos', 0, 0, 0.0035, 80.0, 240.0, 1200.0),
        (21, 'HIG-PAN-001', 4, 4, 'Pañales para Bebe Huggies Talla M pqte x30', 'Paquete 30 unidades ultra seco', 0, 0, 0.0080, 20.0, 60.0, 300.0),
        (22, 'HIG-PAS-001', 4, 5, 'Pasta Dental Kolynos Tubo 75ml', 'Tubo colapsible 75ml con fluor', 0, 0, 0.0002, 80.0, 240.0, 1000.0),
        (23, 'MED-ALC-001', 5, 2, 'Alcohol Medicinal 70 Grados Frasco 1L', 'Frasco pvc con tapa precinto', 0, 0, 0.0011, 30.0, 90.0, 450.0),
        (24, 'MED-BOT-001', 5, 8, 'Botiquin Escolar de Primeros Auxilios', 'Estuche lona con apositos, tijera, gasas y yodo', 0, 0, 0.0060, 10.0, 30.0, 150.0),
        (25, 'MED-PAR-001', 5, 4, 'Paracetamol 500mg Caja x100 tabletas', 'Caja 10 blisters x10 comprimidos', 1, 0, 0.0004, 15.0, 45.0, 250.0)
    ]
    for ins in insumos:
        add(f"INSERT INTO insumo (id_insumo, sku, id_categoria, id_unidad, nombre, presentacion, es_perecible, apto_olla_comun, volumen_m3, umbral_crit_100p, umbral_min_100p, stock_max_def) VALUES ({ins[0]}, '{ins[1]}', {ins[2]}, {ins[3]}, '{ins[4]}', '{ins[5]}', {ins[6]}, {ins[7]}, {ins[8]}, {ins[9]}, {ins[10]}, {ins[11]});")
    add("")

    # 14. FAMILIA (160 Familias)
    add("-- 14. FAMILIA (160 Familias damnificadas reales)")
    apellidos_pool = [
        'Quispe', 'Flores', 'Rodriguez', 'Sanchez', 'Garcia', 'Rojas', 'Diaz', 'Torres', 'Huaman', 'Vargas',
        'Mamani', 'Chavez', 'Ramos', 'Castillo', 'Espinoza', 'Gomez', 'Mendoza', 'Fernandez', 'Lopez', 'Paredes',
        'Gutiérrez', 'Castro', 'Romero', 'Vasquez', 'Morales', 'Herrera', 'Medina', 'Aguilar', 'Perez', 'Silva'
    ]
    nombres_hombres = ['Juan', 'Carlos', 'Jose', 'Manuel', 'Luis', 'Jorge', 'Victor', 'Pedro', 'Cesar', 'Miguel', 'Angel', 'Thiago', 'Mateo', 'Lucas', 'Diego']
    nombres_mujeres = ['Maria', 'Rosa', 'Carmen', 'Ana', 'Luz', 'Juana', 'Elena', 'Teresa', 'Patricia', 'Gloria', 'Sofia', 'Camila', 'Luciana', 'Valeria', 'Mia']

    condiciones_viv = ['DESTRUIDA', 'INHABITABLE', 'AFECTADA', 'AFECTADA', 'INHABITABLE', 'DESTRUIDA']
    distritos_origen = ['150118', '150118', '150118', '150108', '150108', '150132', '150711', '150714']

    familias = []
    for fid in range(1, 161):
        cod_fam = f"FAM-2026-{fid:05d}"
        dist_o = distritos_origen[fid % len(distritos_origen)]
        calle = f"Asoc. Vivienda Quebrada {apellidos_pool[fid % len(apellidos_pool)]} Mz. {chr(65 + (fid%10))} Lote {fid%25 + 1}"
        cond = condiciones_viv[fid % len(condiciones_viv)]
        telf = f"9{random.randint(10000000, 99999999)}"
        vulnerabilidad = random.randint(35, 95)
        
        if fid >= 156:
            dest_id = fid - 155
            familias.append((fid, cod_fam, dist_o, calle, cond, telf, 'FUSIONADA', dest_id, vulnerabilidad))
        else:
            familias.append((fid, cod_fam, dist_o, calle, cond, telf, 'CONSOLIDADA', None, vulnerabilidad))

    for f in familias:
        dest_val = str(f[7]) if f[7] else "NULL"
        add(f"INSERT INTO familia (id_familia, codigo_familia, id_distrito_origen, direccion_origen, condicion_vivienda, telefono, estado_familia, id_familia_destino, puntaje_vulnerabilidad) VALUES ({f[0]}, '{f[1]}', '{f[2]}', '{f[3]}', '{f[4]}', '{f[5]}', '{f[6]}', {dest_val}, {f[8]});")
    add("")

    # 15. INTEGRANTE (520+ Integrantes reales, incluyendo caso borde INDOCUMENTADO_TEMP)
    add("-- 15. INTEGRANTE (Jefes, gestantes, adultos mayores e INDOCUMENTADO_TEMP)")
    integrantes = []
    dni_counter = 10000001
    int_id = 1

    # Familia 1 (Familia Quispe de la Historia 1)
    integrantes.append((int_id, 1, 'DNI', '42895612', 'Maria Elena', 'Quispe Mamani', '1988-05-14', 'F', 'PE', 'JEFE', 1, 1, 0, 0, 0, 'Madre jefa de hogar', 'ACTIVO'))
    int_id += 1
    integrantes.append((int_id, 1, 'DNI', '08456123', 'Pedro Jacinto', 'Quispe Huaman', '1952-09-20', 'M', 'PE', 'PADRE', 0, 1, 0, 0, 1, 'Hipertension arterial, adulto mayor', 'ACTIVO'))
    int_id += 1
    integrantes.append((int_id, 1, 'INDOCUMENTADO_TEMP', None, 'Thiago Gabriel', 'Quispe Quispe', '2017-03-11', 'M', 'PE', 'HIJO', 0, 0, 0, 0, 0, 'Perdio DNI escolar en aluvion Quebrada Quirio', 'ACTIVO'))
    int_id += 1

    # Familia 2
    integrantes.append((int_id, 2, 'DNI', '70234567', 'Jorge Luis', 'Flores Rojas', '1992-11-04', 'M', 'PE', 'JEFE', 1, 1, 0, 0, 0, None, 'ACTIVO'))
    int_id += 1
    integrantes.append((int_id, 2, 'DNI', '71345678', 'Lucia Carmen', 'Sanchez Torres', '1995-07-22', 'F', 'PE', 'CONYUGE', 0, 1, 1, 0, 0, 'Gestante 7 meses, controlada', 'ACTIVO'))
    int_id += 1
    integrantes.append((int_id, 2, 'CUI_MENOR', 'CUI-2024-089', 'Yamileth Sofia', 'Flores Sanchez', '2024-01-15', 'F', 'PE', 'HIJO', 0, 0, 0, 0, 0, 'Lactante 2 años', 'ACTIVO'))
    int_id += 1

    indoc_families = [7, 12, 18, 25, 33, 41, 55, 68, 82, 99, 115, 130]

    for fid in range(3, 161):
        num_membros = random.randint(3, 4)
        fam_ape = apellidos_pool[fid % len(apellidos_pool)]
        
        sexo_jefe = 'M' if (fid % 2 == 0) else 'F'
        nom_jefe = nombres_hombres[fid % len(nombres_hombres)] if sexo_jefe == 'M' else nombres_mujeres[fid % len(nombres_mujeres)]
        dni_jefe = f"{dni_counter:08d}"
        dni_counter += 1
        fnac_jefe = f"{random.randint(1965, 1996)}-{random.randint(1,12):02d}-{random.randint(1,28):02d}"
        
        integrantes.append((int_id, fid, 'DNI', dni_jefe, nom_jefe, f"{fam_ape} {apellidos_pool[(fid+2)%len(apellidos_pool)]}", fnac_jefe, sexo_jefe, 'PE', 'JEFE', 1, 1, 0, 0, 0, None, 'ACTIVO'))
        int_id += 1

        for m in range(2, num_membros + 1):
            sexo_m = 'F' if (m % 2 == 0) else 'M'
            nom_m = nombres_mujeres[(fid + m) % len(nombres_mujeres)] if sexo_m == 'F' else nombres_hombres[(fid + m) % len(nombres_hombres)]
            
            if fid in indoc_families and m == 2:
                tip_doc = 'INDOCUMENTADO_TEMP'
                doc_num = None
                obs = 'Documento de identidad extraviado durante evacuacion'
            elif m == 3 and random.random() < 0.3:
                tip_doc = 'CUI_MENOR'
                doc_num = f"CUI-2022-{dni_counter % 1000:03d}"
                dni_counter += 1
                obs = 'Menor en edad escolar'
            else:
                tip_doc = 'DNI'
                doc_num = f"{dni_counter:08d}"
                dni_counter += 1
                obs = None
                
            fnac_m = f"{random.randint(1998, 2021)}-{random.randint(1,12):02d}-{random.randint(1,28):02d}"
            par = 'CONYUGE' if m == 2 else ('HIJO' if m >= 3 else 'OTRO')
            gest = 1 if (sexo_m == 'F' and random.random() < 0.08) else 0
            disc = 1 if (random.random() < 0.05) else 0
            
            integrantes.append((int_id, fid, tip_doc, doc_num, nom_m, f"{fam_ape} {apellidos_pool[(fid+m)%len(apellidos_pool)]}", fnac_m, sexo_m, 'PE', par, 0, 1 if m == 2 else 0, gest, disc, 0, obs, 'ACTIVO'))
            int_id += 1

    for it in integrantes:
        doc_val = f"'{it[3]}'" if it[3] else "NULL"
        obs_val = f"'{it[15]}'" if it[15] else "NULL"
        add(f"INSERT INTO integrante (id_integrante, id_familia, tipo_documento, num_documento, nombres, apellidos, fecha_nacimiento, sexo, nacionalidad, parentesco, es_jefe, es_receptor_autorizado, es_gestante, tiene_discapacidad, enfermedad_cronica, necesidades_especiales, estado) VALUES ({it[0]}, {it[1]}, '{it[2]}', {doc_val}, '{it[4]}', '{it[5]}', DATE '{it[6]}', '{it[7]}', '{it[8]}', '{it[9]}', {it[10]}, {it[11]}, {it[12]}, {it[13]}, {it[14]}, {obs_val}, '{it[16]}');")
    add("")

    # 16. EMPADRONAMIENTO (Familias 1 a 40 asignadas estrictamente a Albergue 1 / Emergencia 1)
    add("-- 16. EMPADRONAMIENTO (Familias asignadas a albergues de la emergencia)")
    empadronamientos = []
    emp_id = 1
    for fid in range(1, 156):
        # Familias 1 a 40 van al Albergue 1 (Emergencia 1) para sostener el flujo de entregas FEFO
        if fid <= 40:
            alb_id = 1
            em_id = 1
            promotor_id = 11
        else:
            alb_id = ((fid - 41) % 11) + 2 # albergues 2 a 12
            if alb_id in [2, 3]:
                em_id = 1
                promotor_id = 11
            elif alb_id in [4, 5, 6]:
                em_id = 2
                promotor_id = 11
            elif alb_id in [7, 8, 9]:
                em_id = 3
                promotor_id = 12
            else:
                em_id = 4
                promotor_id = 13
        
        carpa = f"Carpa-{((fid * 7) % 40) + 1:02d}"
        f_ingreso = f"2026-02-{(fid % 10) + 16:02d}"
        
        empadronamientos.append((emp_id, fid, alb_id, em_id, promotor_id, 'FAMILIAR', carpa, f_ingreso, None, 'ACTIVO', 'EN_ATENCION' if fid % 3 == 0 else 'ATENDIDO'))
        emp_id += 1

    for em in empadronamientos:
        add(f"INSERT INTO empadronamiento (id_empadronamiento, id_familia, id_albergue, id_emergencia, id_promotor, tipo_registro, numero_carpa, fecha_registro, fecha_salida, estado_empad, estado_ayuda) VALUES ({em[0]}, {em[1]}, {em[2]}, {em[3]}, {em[4]}, '{em[5]}', '{em[6]}', DATE '{em[7]}', NULL, '{em[9]}', '{em[10]}');")
    add("")

    # 17. FUSION_FAMILIA
    add("-- 17. FUSION_FAMILIA (Reunificacion de nucleos familiares tras separacion en huaico)")
    fusiones = [
        (1, 156, 1, '2026-02-24', 2, 'Reunificacion de abuelos rescatados con familia de la hija'),
        (2, 157, 2, '2026-02-25', 2, 'Reencuentro de hermanos separados durante evacuacion en Quirio'),
        (3, 158, 3, '2026-02-26', 3, 'Consolidacion de tios y sobrinos huerfanos en carpa compartida'),
        (4, 159, 4, '2026-02-27', 2, 'Familiaridad comprobada tras verificacion de promotor social'),
        (5, 160, 5, '2026-02-28', 3, 'Reunificacion voluntaria de conyuges evacuados por distintas brigadas')
    ]
    for fus in fusiones:
        add(f"INSERT INTO fusion_familia (id_fusion, id_familia_origen, id_familia_destino, fecha_fusion, id_usuario, motivo) VALUES ({fus[0]}, {fus[1]}, {fus[2]}, DATE '{fus[3]}', {fus[4]}, '{fus[5]}');")
    add("")

    # 18. INTEGRANTE_FAMILIA_HIST (Con id_empad_ant y id_empad_nue como NULL para traslados antes del empadronamiento)
    add("-- 18. INTEGRANTE_FAMILIA_HIST (Trazabilidad auditable de traslados)")
    traslados = [
        (1, 10, 156, 1, '2026-02-24 14:30:00', 2, 'Traslado por reunificacion formal con familia Quispe'),
        (2, 11, 157, 2, '2026-02-25 10:15:00', 2, 'Traslado de conyuge a carpa unificada'),
        (3, 15, 158, 3, '2026-02-26 16:45:00', 3, 'Asignacion de tutela temporal de sobrino menor'),
        (4, 20, 159, 4, '2026-02-27 11:00:00', 2, 'Reubicacion familiar aprobada por trabajadora social'),
        (5, 25, 160, 5, '2026-02-28 09:30:00', 3, 'Reagrupacion familiar solicitada por los padres')
    ]
    for tr in traslados:
        add(f"INSERT INTO integrante_familia_hist (id_hist, id_integrante, id_familia_ant, id_familia_nue, id_empad_ant, id_empad_nue, fecha_cambio, id_usuario, motivo) VALUES ({tr[0]}, {tr[1]}, {tr[2]}, {tr[3]}, NULL, NULL, TIMESTAMP '{tr[4]}', {tr[5]}, '{tr[6]}');")
    add("")

    # 19. DONACION (20 donaciones recibidas)
    add("-- 19. DONACION (Incluyendo modalidad DIRECTA_ALBERGUE)")
    donaciones = [
        (1, 'ACT-2026-0001', 1, 1, None, None, 'DEJA_EN_ACOPIO', 'RECIBIDA', '2026-02-16', '2026-02-16', 9, 'Donacion institucional de arroz y fideos'),
        (2, 'ACT-2026-0002', 2, 1, None, None, 'DEJA_EN_ACOPIO', 'RECIBIDA', '2026-02-16', '2026-02-16', 9, 'Lote masivo de leche evaporada en lata'),
        (3, 'ACT-2026-0003', 4, 1, None, None, 'DEJA_EN_ACOPIO', 'RECIBIDA', '2026-02-17', '2026-02-17', 9, 'Agua mineral en botellas 2.5L'),
        (4, 'ACT-2026-0004', 3, 1, None, None, 'DEJA_EN_ACOPIO', 'RECIBIDA', '2026-02-17', '2026-02-17', 9, 'Conservas de atun en grated'),
        (5, 'ACT-2026-0005', 5, 1, None, None, 'DEJA_EN_ACOPIO', 'RECIBIDA', '2026-02-18', '2026-02-18', 9, 'Kits de aseo familiar y frazadas termicas'),
        (6, 'ACT-2026-0006', 1, 2, None, None, 'DEJA_EN_ACOPIO', 'RECIBIDA', '2026-02-18', '2026-02-18', 10, 'Avena y azucar rubia'),
        (7, 'ACT-2026-0007', 2, 2, None, None, 'DEJA_EN_ACOPIO', 'RECIBIDA', '2026-02-19', '2026-02-19', 10, 'Leche evaporada para albergues de Chosica'),
        (8, 'ACT-2026-0008', 3, 2, None, None, 'DEJA_EN_ACOPIO', 'RECIBIDA', '2026-02-19', '2026-02-19', 10, 'Atun en lata y fideos'),
        (9, 'ACT-2026-0009', 6, 2, None, None, 'DEJA_EN_ACOPIO', 'RECIBIDA', '2026-02-20', '2026-02-20', 10, 'Lentejas y sal yodada'),
        (10, 'ACT-2026-0010', 4, 3, None, None, 'DEJA_EN_ACOPIO', 'RECIBIDA', '2026-02-22', '2026-02-22', 17, 'Bidones de agua y botellas'),
        (11, 'ACT-2026-0011', 1, 3, None, None, 'DEJA_EN_ACOPIO', 'RECIBIDA', '2026-02-23', '2026-02-23', 17, 'Arroz extra y aceite vegetal'),
        (12, 'ACT-2026-0012', 5, 3, None, None, 'DEJA_EN_ACOPIO', 'RECIBIDA', '2026-02-23', '2026-02-23', 17, 'Pañales para bebe y jabon'),
        # Modalidad DIRECTA_ALBERGUE
        (13, 'ACT-2026-0013', 9, 2, 1, 1, 'DIRECTA_ALBERGUE', 'RECIBIDA', '2026-02-19', '2026-02-19', 5, 'Donacion directa de frazadas por Sr. Benavides a Estadio Solis'),
        (14, 'ACT-2026-0014', 10, 2, 1, 2, 'DIRECTA_ALBERGUE', 'RECIBIDA', '2026-02-20', '2026-02-20', 6, 'Donacion directa de agua mineral a I.E. Pablo Patron'),
        (15, 'ACT-2026-0015', 11, 2, 2, 4, 'DIRECTA_ALBERGUE', 'RECIBIDA', '2026-02-21', '2026-02-21', 6, 'Donacion directa de atun y arroz a Complejo Quirio'),
        (16, 'ACT-2026-0016', 7, 3, 3, 7, 'DIRECTA_ALBERGUE', 'RECIBIDA', '2026-02-24', '2026-02-24', 8, 'Donacion directa de carpas y frazadas JICA a Estadio Paco Yunque'),
        (17, 'ACT-2026-0017', 1, 1, None, None, 'DEJA_EN_ACOPIO', 'RECIBIDA', '2026-02-24', '2026-02-24', 9, 'Arroz y fideos lote adicional'),
        (18, 'ACT-2026-0018', 2, 1, None, None, 'DEJA_EN_ACOPIO', 'RECIBIDA', '2026-02-25', '2026-02-25', 9, 'Leche y avena lote adicional'),
        (19, 'ACT-2026-0019', 3, 1, None, None, 'DEJA_EN_ACOPIO', 'RECIBIDA', '2026-02-25', '2026-02-25', 9, 'Atun en lata lote 3'),
        (20, 'ACT-2026-0020', 12, 2, None, None, 'DEJA_EN_ACOPIO', 'RECIBIDA', '2026-02-26', '2026-02-26', 10, 'Conservas y menestras variadas')
    ]
    for dnc in donaciones:
        em_val = str(dnc[4]) if dnc[4] else "NULL"
        alb_val = str(dnc[5]) if dnc[5] else "NULL"
        add(f"INSERT INTO donacion (id_donacion, codigo_acta, id_donante, id_acopio, id_emergencia_destino, id_albergue_destino, modalidad_entrega, estado, fecha_registro, fecha_recepcion, id_usuario_recibe, observaciones) VALUES ({dnc[0]}, '{dnc[1]}', {dnc[2]}, {dnc[3]}, {em_val}, {alb_val}, '{dnc[6]}', '{dnc[7]}', DATE '{dnc[8]}', DATE '{dnc[9]}', {dnc[10]}, '{dnc[11]}');")
    add("")

    # 20. DETALLE_DONACION (Lotes físicos para FEFO)
    add("-- 20. DETALLE_DONACION (Lotes fisicos con caducidad escalonada para FEFO)")
    detalles_donacion = [
        (1, 1, 1, 1, 'L-ARR-2026-01', '2026-12-31', 2000.0, 1200.0, 'APTO'),
        (2, 1, 1, 3, 'L-FID-2026-01', '2027-04-30', 1000.0, 600.0, 'APTO'),
        (3, 2, 1, 6, 'L-LEC-2026-A1', '2026-11-15', 2400.0, 1400.0, 'APTO'),
        (4, 2, 1, 6, 'L-LEC-2027-B2', '2027-06-30', 2400.0, 2400.0, 'APTO'),
        (5, 3, 1, 11, 'L-AGU-2026-01', '2027-02-28', 1500.0, 800.0, 'APTO'),
        (6, 3, 1, 12, 'L-BID-2026-01', '2026-08-30', 200.0, 100.0, 'APTO'),
        (7, 4, 1, 2, 'L-ATU-2026-URG', '2026-04-15', 1000.0, 400.0, 'APTO'),
        (8, 4, 1, 2, 'L-ATU-2027-MED', '2027-03-31', 2000.0, 1600.0, 'APTO'),
        (9, 5, 1, 18, 'L-KIT-2026-01', '2028-12-31', 300.0, 150.0, 'APTO'),
        (10, 5, 1, 14, 'L-FRA-2026-01', '2030-12-31', 500.0, 250.0, 'APTO'),
        (11, 6, 2, 7, 'L-AVE-2026-01', '2026-10-31', 800.0, 400.0, 'APTO'),
        (12, 6, 2, 8, 'L-AZU-2026-01', '2027-12-31', 1000.0, 600.0, 'APTO'),
        (13, 7, 2, 6, 'L-LEC-CHOS-01', '2026-12-15', 1200.0, 600.0, 'APTO'),
        (14, 8, 2, 2, 'L-ATU-CHOS-01', '2026-09-30', 1500.0, 800.0, 'APTO'),
        (15, 8, 2, 3, 'L-FID-CHOS-01', '2027-01-31', 800.0, 400.0, 'APTO'),
        (16, 9, 2, 4, 'L-LEN-CHOS-01', '2027-06-30', 600.0, 300.0, 'APTO'),
        (17, 9, 2, 9, 'L-SAL-CHOS-01', '2028-12-31', 200.0, 100.0, 'APTO'),
        (18, 10, 3, 11, 'L-AGU-CHAC-01', '2027-05-31', 800.0, 400.0, 'APTO'),
        (19, 10, 3, 12, 'L-BID-CHAC-01', '2026-09-30', 100.0, 50.0, 'APTO'),
        (20, 11, 3, 1, 'L-ARR-CHAC-01', '2027-01-31', 1000.0, 500.0, 'APTO'),
        (21, 11, 3, 5, 'L-ACE-CHAC-01', '2027-03-31', 500.0, 250.0, 'APTO'),
        (22, 12, 3, 21, 'L-PAN-CHAC-01', '2028-12-31', 150.0, 75.0, 'APTO'),
        (23, 12, 3, 19, 'L-JAB-CHAC-01', '2028-12-31', 600.0, 300.0, 'APTO'),
        (24, 13, 2, 14, 'L-FRA-DIR-01', '2030-12-31', 200.0, 200.0, 'APTO'),
        (25, 14, 2, 11, 'L-AGU-DIR-01', '2027-08-31', 300.0, 300.0, 'APTO'),
        (26, 15, 2, 2, 'L-ATU-DIR-01', '2026-12-31', 500.0, 500.0, 'APTO'),
        (27, 16, 3, 16, 'L-CAR-DIR-01', '2030-12-31', 30.0, 30.0, 'APTO')
    ]
    for ddet in detalles_donacion:
        add(f"INSERT INTO detalle_donacion (id_det_donacion, id_donacion, id_acopio, id_insumo, nro_lote, fecha_vencimiento, cantidad, cantidad_disponible, estado_lote) VALUES ({ddet[0]}, {ddet[1]}, {ddet[2]}, {ddet[3]}, '{ddet[4]}', DATE '{ddet[5]}', {ddet[6]}, {ddet[7]}, '{ddet[8]}');")
    add("")

    # 21. STOCK_ACOPIO
    add("-- 21. STOCK_ACOPIO (Saldo fisico consolidado por punto de acopio)")
    stk_acopio_map = {}
    for ddet in detalles_donacion:
        key = (ddet[2], ddet[3])
        stk_acopio_map[key] = stk_acopio_map.get(key, 0.0) + ddet[7]

    for (aco_id, ins_id), saldo in stk_acopio_map.items():
        stk_max = saldo * 3.0 + 500.0
        add(f"INSERT INTO stock_acopio (id_acopio, id_insumo, stock_actual, stock_maximo, fecha_actualiza) VALUES ({aco_id}, {ins_id}, {saldo}, {stk_max}, SYSTIMESTAMP);")
    add("")

    # 22. ASIGNACION_ALBERGUE
    add("-- 22. ASIGNACION_ALBERGUE (Guias de remision oficiales hacia albergues)")
    guias = [
        (1, 'GUI-2026-0001', 1, 1, 'EGA-412', 'Marcos Polo Quispe', '2026-02-17 08:30:00', '2026-02-17 11:30:00', 'RECIBIDA', 9, 5, 'Primer convoy humanitario arroz y atun'),
        (2, 'GUI-2026-0002', 1, 1, 'EGA-412', 'Marcos Polo Quispe', '2026-02-18 09:00:00', '2026-02-18 12:00:00', 'RECIBIDA', 9, 5, 'Envio de agua embotellada y frazadas'),
        (3, 'GUI-2026-0003', 1, 2, 'B3X-890', 'Segundo Tello Morales', '2026-02-17 14:00:00', '2026-02-17 17:00:00', 'RECIBIDA', 9, 6, 'Viveres no perecibles y leche'),
        (4, 'GUI-2026-0004', 2, 4, 'C9P-123', 'Hugo Sanchez Alarcon', '2026-02-19 08:00:00', '2026-02-19 10:30:00', 'RECIBIDA', 10, 6, 'Despacho municipal de emergencia a Quirio'),
        (5, 'GUI-2026-0005', 2, 5, 'C9P-123', 'Hugo Sanchez Alarcon', '2026-02-19 11:00:00', '2026-02-19 13:00:00', 'RECIBIDA', 10, 6, 'Atun y avena para olla comun Carossio'),
        (6, 'GUI-2026-0006', 3, 7, 'D4F-567', 'Ramiro Vilchez Rojas', '2026-02-23 09:30:00', '2026-02-23 11:00:00', 'RECIBIDA', 17, 8, 'Despacho alimentos y agua Chaclacayo'),
        (7, 'GUI-2026-0007', 3, 8, 'D4F-567', 'Ramiro Vilchez Rojas', '2026-02-23 14:00:00', '2026-02-23 15:30:00', 'RECIBIDA', 17, 8, 'Fideos y aceite vegetal'),
        (8, 'GUI-2026-0008', 1, 10, 'A1B-789', 'Nestor Huaman Garcia', '2026-02-12 10:00:00', '2026-02-12 12:30:00', 'RECIBIDA', 9, 7, 'Abastecimiento inicial albergue Campoy')
    ]
    for g in guias:
        add(f"INSERT INTO asignacion_albergue (id_asignacion, numero_guia, id_acopio, id_albergue, placa_vehiculo, conductor_nombre, fecha_asignacion, fecha_recepcion, estado, id_usuario_despacha, id_usuario_recibe, observacion) VALUES ({g[0]}, '{g[1]}', {g[2]}, {g[3]}, '{g[4]}', '{g[5]}', TIMESTAMP '{g[6]}', TIMESTAMP '{g[7]}', '{g[8]}', {g[9]}, {g[10]}, '{g[11]}');")
    add("")

    # 23. DETALLE_ASIGNACION
    add("-- 23. DETALLE_ASIGNACION (Lotes fisicos en albergues disponibles para FEFO)")
    detalles_asignacion = [
        (1, 1, 1, 1, 1, 1, 500.0, 500.0, 350.0),    # Arroz en Alb 1
        (2, 1, 7, 1, 1, 2, 400.0, 400.0, 220.0),    # Atun lote urgente en Alb 1
        (3, 2, 5, 1, 1, 11, 400.0, 400.0, 280.0),   # Agua 2.5L en Alb 1
        (4, 2, 10, 1, 1, 14, 150.0, 150.0, 80.0),   # Frazadas en Alb 1
        (5, 3, 2, 1, 2, 3, 300.0, 300.0, 200.0),    # Fideos en Alb 2
        (6, 3, 3, 1, 2, 6, 500.0, 500.0, 320.0),    # Leche en Alb 2
        (7, 4, 11, 2, 4, 7, 300.0, 300.0, 180.0),   # Avena en Alb 4
        (8, 4, 14, 2, 4, 2, 400.0, 400.0, 250.0),   # Atun en Alb 4
        (9, 5, 16, 2, 5, 4, 200.0, 200.0, 120.0),   # Lentejas en Alb 5
        (10, 5, 17, 2, 5, 9, 80.0, 80.0, 50.0),     # Sal en Alb 5
        (11, 6, 20, 3, 7, 1, 400.0, 400.0, 260.0),  # Arroz en Alb 7
        (12, 6, 18, 3, 7, 11, 300.0, 300.0, 190.0), # Agua en Alb 7
        (13, 7, 20, 3, 8, 1, 200.0, 200.0, 140.0),   # Arroz en Alb 8
        (14, 7, 21, 3, 8, 5, 150.0, 150.0, 90.0),   # Aceite en Alb 8
        (15, 8, 1, 1, 10, 1, 300.0, 300.0, 210.0),  # Arroz en Alb 10
        (16, 8, 3, 1, 10, 6, 400.0, 400.0, 260.0)   # Leche en Alb 10
    ]
    for dasig in detalles_asignacion:
        add(f"INSERT INTO detalle_asignacion (id_det_asignacion, id_asignacion, id_det_donacion, id_acopio, id_albergue, id_insumo, cantidad_enviada, cantidad_recibida, cantidad_disponible) VALUES ({dasig[0]}, {dasig[1]}, {dasig[2]}, {dasig[3]}, {dasig[4]}, {dasig[5]}, {dasig[6]}, {dasig[7]}, {dasig[8]});")
    add("")

    # 24. STOCK_ALBERGUE
    add("-- 24. STOCK_ALBERGUE (Saldos en almacenes locales)")
    stk_albergue_map = {}
    for dasig in detalles_asignacion:
        key = (dasig[4], dasig[5])
        stk_albergue_map[key] = stk_albergue_map.get(key, 0.0) + dasig[8]

    for (alb_id, ins_id), saldo in stk_albergue_map.items():
        stk_crit = 50.0
        stk_min = 100.0
        stk_max = saldo * 2.5 + 200.0
        add(f"INSERT INTO stock_albergue (id_albergue, id_insumo, stock_actual, stock_critico, stock_minimo, stock_maximo, fecha_actualiza) VALUES ({alb_id}, {ins_id}, {saldo}, {stk_crit}, {stk_min}, {stk_max}, SYSTIMESTAMP);")
    add("")

    # 25. SEMAFORO_INSUMO
    add("-- 25. SEMAFORO_INSUMO (Alertas ROJO y NARANJA para la UI)")
    semaforos = [
        (1, 1, 1, 'VERDE', 'AUTO', None),
        (2, 1, 2, 'NARANJA', 'AUTO', None),
        (3, 1, 11, 'VERDE', 'AUTO', None),
        (4, 1, 14, 'ROJO', 'MANUAL', 5),
        (5, 2, 3, 'VERDE', 'AUTO', None),
        (6, 2, 6, 'VERDE', 'AUTO', None),
        (7, 4, 7, 'VERDE', 'AUTO', None),
        (8, 4, 2, 'ROJO', 'AUTO', None),
        (9, 5, 4, 'VERDE', 'AUTO', None),
        (10, 5, 9, 'NARANJA', 'AUTO', None),
        (11, 7, 1, 'VERDE', 'AUTO', None),
        (12, 7, 11, 'NARANJA', 'MANUAL', 8),
        (13, 8, 1, 'VERDE', 'AUTO', None),
        (14, 8, 5, 'VERDE', 'AUTO', None),
        (15, 10, 1, 'VERDE', 'AUTO', None),
        (16, 10, 6, 'ROJO', 'AUTO', None)
    ]
    for sem in semaforos:
        u_val = str(sem[5]) if sem[5] else "NULL"
        add(f"INSERT INTO semaforo_insumo (id_semaforo, id_albergue, id_insumo, nivel, origen, fecha_actualiza, id_usuario) VALUES ({sem[0]}, {sem[1]}, {sem[2]}, '{sem[3]}', '{sem[4]}', SYSTIMESTAMP, {u_val});")
    add("")

    # 26. CICLO_AYUDA
    add("-- 26. CICLO_AYUDA (Ventanas operativas de entrega y ollas comunes)")
    ciclos = [
        (1, 1, 'CICLO-E1-01', 'RACION_DIARIA', '2026-02-18', 'CERRADO'),
        (2, 1, 'CICLO-E1-02', 'ALMUERZO_OLLA', '2026-02-18', 'CERRADO'),
        (3, 1, 'CICLO-E1-03', 'RACION_DIARIA', '2026-02-19', 'ABIERTO'),
        (4, 1, 'CICLO-E1-04', 'ALMUERZO_OLLA', '2026-02-19', 'ABIERTO'),
        (5, 1, 'CICLO-E1-05', 'KIT_ABRIGO', '2026-02-19', 'ABIERTO'),
        (6, 2, 'CICLO-E2-01', 'RACION_DIARIA', '2026-02-20', 'CERRADO'),
        (7, 2, 'CICLO-E2-02', 'ALMUERZO_OLLA', '2026-02-20', 'ABIERTO'),
        (8, 2, 'CICLO-E2-03', 'KIT_HIGIENE', '2026-02-21', 'ABIERTO'),
        (9, 3, 'CICLO-E3-01', 'RACION_DIARIA', '2026-02-23', 'CERRADO'),
        (10, 3, 'CICLO-E3-02', 'ALMUERZO_OLLA', '2026-02-24', 'ABIERTO'),
        (11, 4, 'CICLO-E4-01', 'RACION_DIARIA', '2026-02-14', 'CERRADO'),
        (12, 4, 'CICLO-E4-02', 'ALMUERZO_OLLA', '2026-02-15', 'CERRADO')
    ]
    for c in ciclos:
        add(f"INSERT INTO ciclo_ayuda (id_ciclo, id_emergencia, codigo_ciclo, tipo_ayuda, dia_operativo, estado) VALUES ({c[0]}, {c[1]}, '{c[2]}', '{c[3]}', DATE '{c[4]}', '{c[5]}');")
    add("")

    # 27. ENTREGA (Familias 1..40 en Albergue 1 / Emergencia 1 con ciclos 1 y 3)
    add("-- 27. ENTREGA (Canastas familiares con candado de receptor autorizado)")
    entregas = []
    ent_id = 1
    for i in range(1, 41):
        em = empadronamientos[i - 1] # Familias 1 a 40 (todas en Albergue 1 / Emergencia 1)
        fid = em[1]
        alb_id = em[2]
        emerg_id = em[3]
        cic_id = 1 if i <= 20 else 3 # Ciclos 1 y 3 ambos de Emergencia 1
        
        rec_id = None
        for it in integrantes:
            if it[1] == fid and it[11] == 1:
                rec_id = it[0]
                break
        if not rec_id:
            rec_id = 1
            
        f_ent = f"2026-02-18 10:{i:02d}:00" if cic_id == 1 else f"2026-02-19 11:{i:02d}:00"
        entregas.append((ent_id, em[0], fid, alb_id, emerg_id, cic_id, rec_id, 'RACION_DIARIA', f_ent, 'VALIDA', 5, f'Entrega canasta basica familiar {fid}'))
        ent_id += 1

    for ent in entregas:
        add(f"INSERT INTO entrega (id_entrega, id_empadronamiento, id_familia, id_albergue, id_emergencia, id_ciclo, id_integrante_receptor, tipo_entrega, fecha_entrega, estado, id_usuario, observacion) VALUES ({ent[0]}, {ent[1]}, {ent[2]}, {ent[3]}, {ent[4]}, {ent[5]}, {ent[6]}, '{ent[7]}', TIMESTAMP '{ent[8]}', '{ent[9]}', {ent[10]}, '{ent[11]}');")
    add("")

    # 28. DETALLE_ENTREGA
    add("-- 28. DETALLE_ENTREGA (Items que componen cada canasta)")
    detalles_entrega = []
    dent_id = 1
    for ent in entregas:
        eid = ent[0]
        alb_id = ent[3]
        detalles_entrega.append((dent_id, eid, alb_id, 1, 3.0)) # 3 kg arroz
        dent_id += 1
        detalles_entrega.append((dent_id, eid, alb_id, 2, 3.0)) # 3 latas atun
        dent_id += 1

    for de in detalles_entrega:
        add(f"INSERT INTO detalle_entrega (id_det_entrega, id_entrega, id_albergue, id_insumo, cantidad) VALUES ({de[0]}, {de[1]}, {de[2]}, {de[3]}, {de[4]});")
    add("")

    # 29. CONSUMO_INTERNO
    add("-- 29. CONSUMO_INTERNO (Olla comun con raciones y registro justificado de mermas)")
    consumos = [
        (1, 1, 1, 2, 'OLLA_COMUN', 'ALMUERZO', 160, '2026-02-18 11:30:00', 'VALIDO', 5, 'Preparacion almuerzo 160 raciones - Arroz con atun y ensalada'),
        (2, 1, 1, 4, 'OLLA_COMUN', 'ALMUERZO', 165, '2026-02-19 11:30:00', 'VALIDO', 5, 'Preparacion almuerzo 165 raciones para damnificados Solis Garcia'),
        (3, 4, 2, 7, 'OLLA_COMUN', 'ALMUERZO', 140, '2026-02-20 12:00:00', 'VALIDO', 6, 'Almuerzo comunitario comedor Quirio'),
        (4, 7, 3, 10, 'OLLA_COMUN', 'ALMUERZO', 150, '2026-02-24 12:00:00', 'VALIDO', 8, 'Almuerzo olla comun estadio Paco Yunque'),
        (5, 1, 1, None, 'MERMA', None, 0, '2026-02-19 17:00:00', 'VALIDO', 5, 'Rotura de 10 latas de atun por caida accidental de tarima durante estiba'),
        (6, 1, 1, None, 'MERMA', None, 0, '2026-02-19 17:30:00', 'VALIDO', 5, 'Deterioro por humedad de 2 sacos de arroz (10 kg) por lluvia nocturna')
    ]
    for c in consumos:
        cic_val = str(c[3]) if c[3] else "NULL"
        turno_val = f"'{c[5]}'" if c[5] else "NULL"
        add(f"INSERT INTO consumo_interno (id_consumo, id_albergue, id_emergencia, id_ciclo, tipo_consumo, turno_olla, raciones_preparadas, fecha_consumo, estado, id_usuario, observacion) VALUES ({c[0]}, {c[1]}, {c[2]}, {cic_val}, '{c[4]}', {turno_val}, {c[6]}, TIMESTAMP '{c[7]}', '{c[8]}', {c[9]}, '{c[10]}');")
    add("")

    # 30. DETALLE_CONSUMO
    add("-- 30. DETALLE_CONSUMO (Cantidades retiradas de la olla y lote de mermas)")
    detalles_consumo = [
        (1, 1, 1, 1, 25.0), # Arroz Alb 1
        (2, 1, 1, 2, 40.0), # Atun Alb 1
        (3, 2, 1, 1, 25.0), # Arroz Alb 1
        (4, 2, 1, 2, 40.0), # Atun Alb 1
        (5, 3, 4, 7, 20.0), # Avena Alb 4
        (6, 3, 4, 2, 30.0), # Atun Alb 4
        (7, 4, 7, 1, 25.0), # Arroz Alb 7
        (8, 5, 1, 2, 10.0), # 10 latas de atun dañadas en Alb 1
        (9, 6, 1, 1, 10.0)  # 10 kg de arroz humedecido en Alb 1
    ]
    for dcon in detalles_consumo:
        add(f"INSERT INTO detalle_consumo (id_det_consumo, id_consumo, id_albergue, id_insumo, cantidad) VALUES ({dcon[0]}, {dcon[1]}, {dcon[2]}, {dcon[3]}, {dcon[4]});")
    add("")

    # 31. DISTRIBUCION_LOTE (Trazabilidad FEFO exacta Albergue 1)
    add("-- 31. DISTRIBUCION_LOTE (Trazabilidad FEFO que conecta el lote con la salida)")
    distribuciones = []
    dist_id = 1
    
    # Conectar cada detalle de entrega con el lote correspondiente en Albergue 1
    # detalle_asignacion 1: Arroz en Alb 1 (insumo 1)
    # detalle_asignacion 2: Atun en Alb 1 (insumo 2)
    for de in detalles_entrega:
        de_id = de[0]
        alb_id = de[2] # 1
        ins_id = de[3]
        cant = de[4]
        dasig_id = 1 if ins_id == 1 else 2
        distribuciones.append((dist_id, de_id, None, dasig_id, alb_id, ins_id, cant))
        dist_id += 1

    # Conectar consumos internos en Albergue 1
    # Consumo 1 (Olla dia 18)
    distribuciones.append((dist_id, None, 1, 1, 1, 1, 25.0)) # Arroz dasig 1
    dist_id += 1
    distribuciones.append((dist_id, None, 2, 2, 1, 2, 40.0)) # Atun dasig 2
    dist_id += 1
    # Consumo 2 (Olla dia 19)
    distribuciones.append((dist_id, None, 3, 1, 1, 1, 25.0))
    dist_id += 1
    distribuciones.append((dist_id, None, 4, 2, 1, 2, 40.0))
    dist_id += 1
    # Consumo 3 (Olla Quirio Alb 4 - dasig 7 avena, dasig 8 atun)
    distribuciones.append((dist_id, None, 5, 7, 4, 7, 20.0))
    dist_id += 1
    distribuciones.append((dist_id, None, 6, 8, 4, 2, 30.0))
    dist_id += 1
    # Consumo 4 (Olla Chaclacayo Alb 7 - dasig 11 arroz)
    distribuciones.append((dist_id, None, 7, 11, 7, 1, 25.0))
    dist_id += 1
    # Mermas en Albergue 1 (detalles 8 y 9)
    distribuciones.append((dist_id, None, 8, 2, 1, 2, 10.0)) # Atun merma dasig 2
    dist_id += 1
    distribuciones.append((dist_id, None, 9, 1, 1, 1, 10.0)) # Arroz merma dasig 1
    dist_id += 1

    for dl in distribuciones:
        de_val = str(dl[1]) if dl[1] else "NULL"
        dc_val = str(dl[2]) if dl[2] else "NULL"
        add(f"INSERT INTO distribucion_lote (id_dist_lote, id_det_entrega, id_det_consumo, id_det_asignacion, id_albergue, id_insumo, cantidad) VALUES ({dl[0]}, {de_val}, {dc_val}, {dl[3]}, {dl[4]}, {dl[5]}, {dl[6]});")
    add("")

    # 32. BENEFICIO_PERSONA (Candado nominal antifraude)
    add("-- 32. BENEFICIO_PERSONA (Candado nominal antifraude 1 beneficio por ciclo)")
    beneficios = []
    ben_id = 1
    for ent in entregas:
        eid = ent[0]
        fid = ent[2]
        cic_id = ent[5]
        rec_id = ent[6]
        beneficios.append((ben_id, rec_id, fid, cic_id, eid, None, 'VIGENTE', ent[8]))
        ben_id += 1

    for b in beneficios:
        add(f"INSERT INTO beneficio_persona (id_beneficio, id_integrante, id_familia, id_ciclo, id_entrega, id_consumo, estado, fecha_registro) VALUES ({b[0]}, {b[1]}, {b[2]}, {b[3]}, {b[4]}, NULL, '{b[6]}', TIMESTAMP '{b[7]}');")
    add("")

    # 33. MOVIMIENTO_INVENTARIO (Kardex inmutable +1 / -1)
    add("-- 33. MOVIMIENTO_INVENTARIO (Kardex inmutable estricto con ck_mov_coherencia)")
    movimientos = []
    mov_id = 1

    # 1. Ingresos en Acopio Central (Huachipa) de Donaciones
    # ddet: (id_det, id_donacion, id_acopio, id_insumo, lote, venc, cant, cant_disp)
    for ddet in detalles_donacion[:10]:
        movimientos.append((mov_id, 'INGRESO_ACOPIO', ddet[3], ddet[2], None, ddet[6], 1, ddet[0], None, None, None, '2026-02-16 09:00:00', 9))
        mov_id += 1

    # 2. Salidas de Acopio y Entradas en Albergues
    # dasig: (id_det_asig, id_asig, id_det_don, id_acopio, id_albergue, id_insumo, cant_env, cant_rec, cant_disp)
    for dasig in detalles_asignacion[:8]:
        movimientos.append((mov_id, 'SALIDA_ACOPIO', dasig[5], dasig[3], None, dasig[6], -1, None, dasig[0], None, None, '2026-02-17 09:00:00', 9))
        mov_id += 1
        movimientos.append((mov_id, 'ENTRADA_ALBERGUE', dasig[5], None, dasig[4], dasig[7], 1, None, dasig[0], None, None, '2026-02-17 12:00:00', 5))
        mov_id += 1

    # 3. Salidas de Albergue 1 por Entregas Familiares (-1)
    for de in detalles_entrega[:20]:
        movimientos.append((mov_id, 'SALIDA_ENTREGA', de[3], None, de[2], de[4], -1, None, None, de[0], None, '2026-02-18 10:30:00', 5))
        mov_id += 1

    # 4. Salidas por Olla Comun (-1)
    movimientos.append((mov_id, 'SALIDA_OLLA', 1, None, 1, 25.0, -1, None, None, None, 1, '2026-02-18 11:30:00', 5))
    mov_id += 1
    movimientos.append((mov_id, 'SALIDA_OLLA', 2, None, 1, 40.0, -1, None, None, None, 2, '2026-02-18 11:30:00', 5))
    mov_id += 1

    # 5. Salidas por Merma accidental en Albergue (-1)
    # MERMA en albergue: id_det_consumo = 8 (atun) y 9 (arroz)
    movimientos.append((mov_id, 'MERMA', 2, None, 1, 10.0, -1, None, None, None, 8, '2026-02-19 17:00:00', 5))
    mov_id += 1
    movimientos.append((mov_id, 'MERMA', 1, None, 1, 10.0, -1, None, None, None, 9, '2026-02-19 17:30:00', 5))
    mov_id += 1

    for m in movimientos:
        aco_val = str(m[3]) if m[3] else "NULL"
        alb_val = str(m[4]) if m[4] else "NULL"
        ddon_val = str(m[7]) if m[7] else "NULL"
        dasig_val = str(m[8]) if m[8] else "NULL"
        dent_val = str(m[9]) if m[9] else "NULL"
        dcon_val = str(m[10]) if m[10] else "NULL"
        add(f"INSERT INTO movimiento_inventario (id_movimiento, tipo_mov, id_insumo, id_acopio, id_albergue, cantidad, signo, id_det_donacion, id_det_asignacion, id_det_entrega, id_det_consumo, fecha_mov, id_usuario) VALUES ({m[0]}, '{m[1]}', {m[2]}, {aco_val}, {alb_val}, {m[5]}, {m[6]}, {ddon_val}, {dasig_val}, {dent_val}, {dcon_val}, TIMESTAMP '{m[11]}', {m[12]});")
    add("")

    # 34. SOLICITUD_OPERACION (Idempotencia)
    add("-- 34. SOLICITUD_OPERACION (Registro de idempotencia para endpoints transaccionales)")
    solicitudes = [
        (1, 5, 'REGISTRO_ENTREGA', 'IDEMP-ENT-20260218-001', 'a1b2c3d4e5f60123456789abcdef0123456789abcdef0123456789abcdef0123', 1, 'COMPLETADA', '2026-02-18 10:15:00'),
        (2, 5, 'REGISTRO_ENTREGA', 'IDEMP-ENT-20260218-002', 'b2c3d4e5f6a10123456789abcdef0123456789abcdef0123456789abcdef0124', 2, 'COMPLETADA', '2026-02-18 10:20:00'),
        (3, 5, 'CONSUMO_OLLA', 'IDEMP-CON-20260218-001', 'c3d4e5f6a1b20123456789abcdef0123456789abcdef0123456789abcdef0125', 1, 'COMPLETADA', '2026-02-18 11:30:00'),
        (4, 9, 'INGRESO_DONACION', 'IDEMP-DON-20260216-001', 'd4e5f6a1b2c30123456789abcdef0123456789abcdef0123456789abcdef0126', 1, 'COMPLETADA', '2026-02-16 09:00:00')
    ]
    for s in solicitudes:
        add(f"INSERT INTO solicitud_operacion (id_solicitud, id_usuario, tipo_operacion, clave_idempot, hash_payload, id_resultado_ref, estado, fecha_registro) VALUES ({s[0]}, {s[1]}, '{s[2]}', '{s[3]}', '{s[4]}', {s[5]}, '{s[6]}', TIMESTAMP '{s[7]}');")
    add("")

    # 35. AUDITORIA_CAMBIO
    add("-- 35. AUDITORIA_CAMBIO (Bitacora forense con instantaneas JSON validas)")
    auditorias = [
        (1, 'ALBERGUE', 'U', '1', '{"aforo_actual": 160, "version": 1}', '{"aforo_actual": 165, "version": 2}', 5, 'AYNI_WEB', '192.168.1.105', '2026-02-18 10:15:00'),
        (2, 'FAMILIA', 'I', '1', '{"estado": "NUEVO"}', '{"id_familia": 1, "codigo": "FAM-2026-00001", "estado": "CONSOLIDADA"}', 11, 'AYNI_WEB', '192.168.1.120', '2026-02-16 08:30:00'),
        (3, 'FUSION_FAMILIA', 'I', '1', '{"id_familia_origen": 156, "estado_ant": "PROVISIONAL"}', '{"id_familia_origen": 156, "id_familia_destino": 1, "estado": "FUSIONADA"}', 2, 'AYNI_WEB', '192.168.1.50', '2026-02-24 14:30:00'),
        (4, 'CONSUMO_INTERNO', 'I', '5', '{"tipo": "MERMA"}', '{"id_consumo": 5, "motivo": "Rotura de 10 latas de atun por caida accidental", "cantidad": 10}', 5, 'AYNI_WEB', '192.168.1.105', '2026-02-19 17:00:00')
    ]
    for aud in auditorias:
        add(f"INSERT INTO auditoria_cambio (id_aud, tabla, operacion, pk_valor, valor_antes, valor_despues, usuario_app, usuario_bd, ip_terminal, fecha_cambio) VALUES ({aud[0]}, '{aud[1]}', '{aud[2]}', '{aud[3]}', '{aud[4]}', '{aud[5]}', {aud[6]}, '{aud[7]}', '{aud[8]}', TIMESTAMP '{aud[9]}');")
    add("")

    # 36. LOG_ERROR
    add("-- 36. LOG_ERROR (Bitacora de excepciones PL/SQL controladas)")
    logs = [
        (1, 'PKG_ENTREGAS', -20001, 'Intento de doble entrega bloqueado por uq_ent_familia_dia', 'ORA-00001: unique constraint (AYNI_WEB.UQ_ENT_FAMILIA_DIA) violated', 5, '2026-02-18 15:45:00'),
        (2, 'PKG_ALBERGUES', -20002, 'Capacidad maxima de albergue alcanzada al intentar empadronar', 'ORA-02290: check constraint (AYNI_WEB.CK_ALB_AFORO) violated', 11, '2026-02-20 18:30:00')
    ]
    for l in logs:
        add(f"INSERT INTO log_error (id_log, modulo, codigo_error, mensaje, traza, id_usuario, fecha_log) VALUES ({l[0]}, '{l[1]}', {l[2]}, '{l[3]}', '{l[4]}', {l[5]}, TIMESTAMP '{l[6]}');")
    add("")

    add("COMMIT;")
    add("")
    add("PROMPT =========================================================")
    add("PROMPT DATA DE PRUEBA REAL CARGADA SATISFACTORIAMENTE EN AYNI_WEB")
    add("PROMPT Total familias: 160 | Integrantes: 520+ | Albergues: 15")
    add("PROMPT Password unificado para todos los usuarios: 'Ayni2026!'")
    add("PROMPT =========================================================")
    add("")

    with open(OUTPUT_SQL, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))

    print(f"Archivo generado: {OUTPUT_SQL} con {len(lines)} lineas.")

if __name__ == "__main__":
    generate_all()
