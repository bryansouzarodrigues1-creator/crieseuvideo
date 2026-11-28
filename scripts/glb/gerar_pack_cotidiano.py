"""Pack "cotidiano": seis modelos procedurais low-poly para o diretor de IA.

  carro_sedan.glb       sedan-car-v1      4 rodas (roda_1..4), porta_motorista
  predio_banco.glb      bank-building-v1  porta (entrada em +Z)
  notebook.glb          laptop-v1         tela (dobradiça atrás)
  foguete.glb           rocket-v1         chama
  caixa_papelao.glb     cardboard-box-v1  aba_esq, aba_dir
  cachorro.glb          dog-v1            perna_1..4, rabo

Reaproveita FlatMeshBuilder / make_material / export_glb_hierarchy do pack do dinheiro.
Convenções (iguais às do pack do dinheiro): metros, +Y para cima, a frente do modelo é +Z,
origem no centro da base. Peças móveis são nós nomeados cuja ORIGEM é o pivô (eixo da roda,
dobradiça da porta, quadril da perna), para que rotacionar o nó gire a peça no lugar certo.

Uso:  python3 scripts/glb/gerar_pack_cotidiano.py [pasta_de_saida]   (padrão: public/models)
"""
import math
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gerar_pack_dinheiro import FlatMeshBuilder, export_glb_hierarchy, make_material  # noqa: E402


# ------------------------------------------------------------------------------
# Auxiliares novos (os do pack do dinheiro não são duplicados)
# ------------------------------------------------------------------------------
def rotate_y(builder, angle):
    """Gira a malha em torno de Y (mesma convenção de add_box_centered). Normais acompanham."""
    c, s = math.cos(angle), math.sin(angle)

    def rot(v):
        return np.array([v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c], dtype=np.float32)

    builder.positions = [rot(p) for p in builder.positions]
    builder.normals = [rot(n) for n in builder.normals]


def append_builder(dst, src):
    base = len(dst.positions)
    dst.positions.extend(src.positions)
    dst.normals.extend(src.normals)
    dst.indices.extend(i + base for i in src.indices)


def add_prism_profile_z(builder, z0, z1, profile_xy):
    """Extruda um polígono CONVEXO 2D do plano (x, y) ao longo de Z em [z0, z1]."""
    tmp = FlatMeshBuilder()
    tmp.add_prism_profile_x(-z1, -z0, [(px, py) for (px, py) in profile_xy])
    rotate_y(tmp, math.pi / 2)
    append_builder(builder, tmp)


def add_slab_on_edge(builder, x0, x1, p0, p1, t0, t1, thickness, normal_zy):
    """Placa fina (vidro) apoiada sobre uma aresta inclinada do perfil (z, y).
    p0->p1 é a aresta; t0..t1 (0..1) recorta o trecho; normal_zy aponta para fora."""
    n = math.hypot(*normal_zy)
    nz, ny = normal_zy[0] / n * thickness, normal_zy[1] / n * thickness
    a = (p0[0] + (p1[0] - p0[0]) * t0, p0[1] + (p1[1] - p0[1]) * t0)
    b = (p0[0] + (p1[0] - p0[0]) * t1, p0[1] + (p1[1] - p0[1]) * t1)
    builder.add_prism_profile_x(x0, x1, [a, b, (b[0] + nz, b[1] + ny), (a[0] + nz, a[1] + ny)])


def signed_volume(builder):
    """Volume com sinal da malha (positivo = normais para fora, malha fechada)."""
    total = 0.0
    p = builder.positions
    for i in range(0, len(builder.indices), 3):
        v0, v1, v2 = (p[builder.indices[i + k]].astype(np.float64) for k in range(3))
        total += float(np.dot(v0, np.cross(v1, v2))) / 6.0
    return total


def mat_emissive(name, hex_color, emissive_hex, strength=0.6, roughness=0.3):
    m = make_material(name, hex_color, roughness=roughness)
    from gerar_pack_dinheiro import srgb_to_linear
    m["emissiveFactor"] = [round(v * strength, 6) for v in srgb_to_linear(emissive_hex)[:3]]
    return m


def prim(builder, material):
    return {"builder": builder, "material": material}


PACK_BUILDERS = []  # (nome do arquivo, função); preenchido pelo decorador abaixo


def modelo(filename):
    def deco(fn):
        PACK_BUILDERS.append((filename, fn))
        return fn
    return deco


# ==============================================================================
# 1. carro_sedan.glb  (1,9 x 1,5 x 4,4 m)  frente = +Z, motorista no lado +X (volante à esquerda)
# ==============================================================================
SEDAN_WHEEL_R = 0.33
SEDAN_DOOR_PIVOT = (0.925, 0.0, 0.85)


@modelo("carro_sedan.glb")
def build_carro_sedan(filepath):
    materials = [
        make_material("mat_pintura_vermelha", "#C8423A", roughness=0.45, metallic=0.1),
        make_material("mat_vidro", "#35495C", roughness=0.15, metallic=0.1),
        make_material("mat_pneu", "#202225", roughness=0.9),
        make_material("mat_aro", "#B7BEC6", roughness=0.4, metallic=0.4),
        make_material("mat_plastico_escuro", "#2B2F36", roughness=0.7),
        make_material("mat_farol", "#F4EBB8", roughness=0.25),
        make_material("mat_lanterna", "#B3202A", roughness=0.35),
    ]
    DECK = 0.97
    paint, trim, glass, lights, tails = (FlatMeshBuilder() for _ in range(5))

    # Corpo inferior. Sobre as rodas o vão (arco) fica entre y=0,66 (topo do pneu) e y=0,70.
    paint.add_box(-0.90, 0.25, -0.95, 0.90, DECK, 0.95)
    paint.add_prism_profile_x(-0.90, 0.90, [(0.95, 0.70), (2.20, 0.70), (2.20, 0.78), (2.10, 0.90), (1.20, DECK), (0.95, DECK)])
    paint.add_box(-0.88, 0.30, 1.75, 0.88, 0.70, 2.20)
    paint.add_prism_profile_x(-0.90, 0.90, [(-0.95, 0.70), (-2.20, 0.70), (-2.20, 0.86), (-2.12, DECK), (-0.95, DECK)])
    paint.add_box(-0.88, 0.30, -2.20, 0.88, 0.70, -1.75)
    # Cabine (teto y=1,50). Pilares e teto na cor da pintura, vidros por cima.
    paint.add_prism_profile_x(-0.84, 0.84, [(0.95, DECK), (0.40, 1.50), (-0.60, 1.50), (-1.12, DECK)])
    # Retrovisores (presos à base do pilar A, à frente da dobradiça da porta)
    for sx in (-1, 1):
        xa, xb = sorted((sx * 0.84, sx * 0.95))
        paint.add_box(xa, 1.04, 0.88, xb, 1.14, 0.98)

    # Chassi visível pelos vãos das rodas, para-choques, grade
    trim.add_box(-0.55, 0.22, -1.75, 0.55, 0.72, 1.75)
    trim.add_box(-0.92, 0.28, 1.95, 0.92, 0.50, 2.22)
    trim.add_box(-0.92, 0.28, -2.22, 0.92, 0.52, -1.95)
    trim.add_box(-0.42, 0.50, 2.00, 0.42, 0.68, 2.22)
    # Maçanetas fixas (lado do passageiro) e faixa de soleira
    trim.add_box(-0.965, 0.84, 0.00, -0.945, 0.88, 0.22)
    for sx in (-1, 1):
        xa, xb = sorted((sx * 0.90, sx * 0.93))
        trim.add_box(xa, 0.26, -0.95, xb, 0.34, 0.95)

    # Faróis e lanternas
    for sx in (-1, 1):
        xa, xb = sorted((sx * 0.50, sx * 0.82))
        lights.add_box(xa, 0.58, 2.10, xb, 0.76, 2.215)
        xa, xb = sorted((sx * 0.55, sx * 0.85))
        tails.add_box(xa, 0.72, -2.22, xb, 0.86, -2.10)

    # Vidros: para-brisa, vidro traseiro, janelas laterais
    add_slab_on_edge(glass, -0.76, 0.76, (0.95, DECK), (0.40, 1.50), 0.12, 0.88, 0.03, (0.53, 0.55))
    add_slab_on_edge(glass, -0.76, 0.76, (-0.60, 1.50), (-1.12, DECK), 0.12, 0.88, 0.03, (-0.53, 0.52))
    rear_win = [(-0.36, 1.02), (-0.36, 1.44), (-0.60, 1.44), (-0.98, 1.053), (-0.98, 1.02)]
    front_win = [(0.78, 1.02), (0.78, 1.074), (0.40, 1.44), (-0.28, 1.44), (-0.28, 1.02)]
    for sx in (-1, 1):
        xa, xb = sorted((sx * 0.835, sx * 0.865))
        glass.add_prism_profile_x(xa, xb, rear_win)
        if sx < 0:  # no lado do motorista (+X) a janela dianteira pertence à porta
            glass.add_prism_profile_x(xa, xb, front_win)
    # Painel da porta fixa do passageiro (-X), igual ao da porta móvel
    paint.add_box(-0.95, 0.38, -0.30, -0.905, DECK, 0.85)

    # Porta do motorista (+X): dobradiça na aresta dianteira, nó com origem na dobradiça.
    px, py, pz = SEDAN_DOOR_PIVOT
    d_panel, d_glass, d_trim = FlatMeshBuilder(), FlatMeshBuilder(), FlatMeshBuilder()
    d_panel.add_box(0.905 - px, 0.38, -0.30 - pz, 0.95 - px, DECK, 0.0)
    d_glass.add_prism_profile_x(0.835 - px, 0.865 - px, [(z - pz, y) for (z, y) in front_win])
    d_trim.add_box(0.95 - px, 0.84, -0.22 - pz + 0.02, 0.965 - px, 0.88, -0.22 - pz + 0.24)  # maçaneta
    d_trim.add_box(0.95 - px, 0.40, -0.30 - pz, 0.96 - px, 0.45, -pz - 0.02 + 0.0 + (pz - 0.85))  # friso inferior

    # Rodas: origem = centro do eixo (y = raio). Giram em X; +X roda o carro para +Z.
    wheel_specs = [("roda_1", +0.80, +1.35), ("roda_2", -0.80, +1.35), ("roda_3", +0.80, -1.30), ("roda_4", -0.80, -1.30)]
    wheels = []
    for name, wx, wz in wheel_specs:
        tire, rim = FlatMeshBuilder(), FlatMeshBuilder()
        tire.add_cylinder_x(-0.11, 0.11, 0.0, 0.0, SEDAN_WHEEL_R, segments=16)
        side = 1 if wx > 0 else -1
        xa, xb = sorted((side * 0.10, side * 0.118))
        rim.add_cylinder_x(xa, xb, 0.0, 0.0, 0.19, segments=10)
        rim.add_box(xa, -0.15, -0.035, xb, 0.15, 0.035)
        rim.add_box(xa, -0.035, -0.15, xb, 0.035, 0.15)
        wheels.append({"name": name, "translation": [wx, SEDAN_WHEEL_R, wz], "primitives": [prim(tire, 2), prim(rim, 3)]})

    children = [
        {"name": "carroceria", "primitives": [prim(paint, 0), prim(trim, 4), prim(glass, 1), prim(lights, 5), prim(tails, 6)]},
        {"name": "porta_motorista", "translation": list(SEDAN_DOOR_PIVOT), "primitives": [prim(d_panel, 0), prim(d_glass, 1), prim(d_trim, 4)]},
    ] + wheels
    export_glb_hierarchy(filepath, "carro_sedan", {"name": "carro_sedan", "children": children}, materials)


# ==============================================================================
# 2. predio_banco.glb  (8 x 5 x 6 m)  entrada na face +Z, porta com dobradiça em x=+0,72
# ==============================================================================
BANK_DOOR_PIVOT = (0.72, 0.0, 1.05)


@modelo("predio_banco.glb")
def build_predio_banco(filepath):
    materials = [
        make_material("mat_pedra_clara", "#E6DFCE", roughness=0.8),
        make_material("mat_pedra_escura", "#B4A98F", roughness=0.85),
        make_material("mat_vidro", "#4F7088", roughness=0.15, metallic=0.1),
        make_material("mat_madeira_porta", "#5A3A25", roughness=0.7),
        make_material("mat_ouro", "#C9A227", roughness=0.35, metallic=0.4),
        make_material("mat_interior", "#2B2A2E", roughness=0.9),
        make_material("mat_faixa_verde", "#2F6B4F", roughness=0.7),
    ]
    stone, dark, glass, gold, inside, green = (FlatMeshBuilder() for _ in range(6))

    # Plataforma e degrau
    dark.add_box(-4.0, 0.0, -3.0, 4.0, 0.30, 2.70)
    dark.add_box(-3.7, 0.0, 2.70, 3.7, 0.15, 3.00)
    # Bloco principal com recesso da porta (abertura x = +-0,75, y = 0,30..2,70, recuo até z=0,70)
    stone.add_box(-3.9, 0.30, -2.9, -0.75, 4.20, 1.20)
    stone.add_box(0.75, 0.30, -2.9, 3.9, 4.20, 1.20)
    stone.add_box(-0.75, 0.30, -2.9, 0.75, 2.70, 0.70)
    stone.add_box(-0.75, 2.70, -2.9, 0.75, 4.20, 1.20)
    inside.add_box(-0.75, 0.30, 0.70, 0.75, 2.70, 0.72)
    # Cornija
    stone.add_box(-4.0, 4.20, -3.0, 4.0, 4.45, 1.20)
    # Pórtico: 4 colunas, entablamento, frontão
    for cx in (-3.0, -1.6, 1.6, 3.0):
        stone.add_cylinder_y(cx, 0.45, 3.60, 2.25, 0.26, segments=10, cap_bottom=False, cap_top=False)
        dark.add_box(cx - 0.34, 0.30, 2.25 - 0.34, cx + 0.34, 0.45, 2.25 + 0.34)
        dark.add_box(cx - 0.34, 3.60, 2.25 - 0.34, cx + 0.34, 3.75, 2.25 + 0.34)
    stone.add_box(-3.6, 3.75, 1.20, 3.6, 4.20, 2.85)
    green.add_box(-3.6, 3.80, 2.85, 3.6, 4.05, 2.87)
    add_prism_profile_z(stone, 1.20, 2.85, [(-3.6, 4.20), (3.6, 4.20), (0.0, 5.00)])
    add_prism_profile_z(dark, 2.85, 2.88, [(-3.1, 4.25), (3.1, 4.25), (0.0, 4.88)])
    gold.add_cylinder_z(0.0, 4.50, 2.88, 2.93, 0.25, segments=14)
    # Placa dourada sobre a porta
    gold.add_box(-0.9, 3.10, 1.20, 0.9, 3.50, 1.26)
    # Janelas
    for sx in (-1, 1):
        xa, xb = sorted((sx * 1.85, sx * 2.75))
        dark.add_box(xa, 1.20, 1.20, xb, 3.30, 1.24)
        xa, xb = sorted((sx * 1.95, sx * 2.65))
        glass.add_box(xa, 1.30, 1.24, xb, 3.20, 1.265)
        xa, xb = sorted((sx * 3.90, sx * 3.95))
        for cz in (-2.2, -1.0, 0.2):
            glass.add_box(xa, 1.30, cz - 0.35, xb, 3.20, cz + 0.35)
    for cx in (-2.5, 0.0, 2.5):
        glass.add_box(cx - 0.35, 1.30, -2.95, cx + 0.35, 3.20, -2.90)

    # Porta de entrada: origem na dobradiça (x=+0,72). +Y abre para fora (+Z).
    px, py, pz = BANK_DOOR_PIVOT
    leaf, pane, handle = FlatMeshBuilder(), FlatMeshBuilder(), FlatMeshBuilder()
    leaf.add_box(-1.44, 0.32, -0.04, 0.0, 2.66, 0.04)
    pane.add_box(-1.20, 1.15, -0.05, -0.24, 2.45, 0.05)
    handle.add_box(-1.38, 1.15, 0.04, -1.32, 1.75, 0.09)
    handle.add_box(-1.38, 1.15, -0.09, -1.32, 1.75, -0.04)

    children = [
        {"name": "fachada", "primitives": [prim(stone, 0), prim(dark, 1), prim(glass, 2), prim(gold, 4), prim(inside, 5), prim(green, 6)]},
        {"name": "porta", "translation": list(BANK_DOOR_PIVOT), "primitives": [prim(leaf, 3), prim(pane, 2), prim(handle, 4)]},
    ]
    export_glb_hierarchy(filepath, "predio_banco", {"name": "predio_banco", "children": children}, materials)


# ==============================================================================
# 3. notebook.glb  (0,34 x 0,25 x 0,24 m aberto)  tela com dobradiça atrás; fechado em 0, aberto em -1,9 (eixo X)
# ==============================================================================
LAPTOP_HINGE = (0.0, 0.0215, -0.116)


@modelo("notebook.glb")
def build_notebook(filepath):
    materials = [
        make_material("mat_aluminio", "#B9C0C8", roughness=0.4, metallic=0.5),
        make_material("mat_teclado", "#2A2D33", roughness=0.6),
        make_material("mat_tecla", "#E9ECEF", roughness=0.5),
        mat_emissive("mat_tela", "#2D6CB5", "#2D6CB5", strength=0.55),
        make_material("mat_moldura", "#16181C", roughness=0.5),
        mat_emissive("mat_janela", "#EAF2FB", "#EAF2FB", strength=0.45),
        mat_emissive("mat_grafico", "#F2A33A", "#F2A33A", strength=0.45),
    ]
    base, deck, keys, hinge = (FlatMeshBuilder() for _ in range(4))
    base.add_box(-0.17, 0.0, -0.12, 0.17, 0.016, 0.12)
    deck.add_box(-0.155, 0.016, -0.095, 0.155, 0.0165, 0.025)  # área do teclado
    deck.add_box(-0.055, 0.016, 0.045, 0.055, 0.0165, 0.108)  # trackpad
    # Teclas (5 fileiras x 13), altura 2,5 mm
    kw, kd, gap = 0.0195, 0.0145, 0.003
    x_start = -(13 * kw + 12 * gap) / 2
    for row in range(5):
        z0 = -0.088 + row * (kd + gap)
        n = 13
        for i in range(n):
            if row == 4 and 3 <= i <= 9:
                continue
            x0 = x_start + i * (kw + gap)
            keys.add_box(x0, 0.0165, z0, x0 + kw, 0.0190, z0 + kd)
    sx0 = x_start + 3 * (kw + gap)
    keys.add_box(sx0, 0.0165, -0.088 + 4 * (kd + gap), sx0 + 7 * kw + 6 * gap, 0.0190, -0.088 + 4 * (kd + gap) + kd)
    hinge.add_cylinder_x(-0.12, 0.12, 0.0165, -0.116, 0.0055, segments=8)

    # Tela: nó com origem na dobradiça (borda de trás da base). Fechada = 0 (deitada sobre a base).
    # O painel se estende de z=-0,004 (atrás) até z=+0,236 (frente) e fica logo acima da origem.
    lid, bezel, screen, win, chart = (FlatMeshBuilder() for _ in range(5))
    lid.add_box(-0.17, 0.0, -0.004, 0.17, 0.008, 0.236)
    bezel.add_box(-0.162, -0.0012, 0.004, 0.162, 0.0, 0.228)
    screen.add_box(-0.150, -0.0022, 0.016, 0.150, -0.0012, 0.216)
    win.add_box(-0.130, -0.0032, 0.040, -0.010, -0.0022, 0.190)
    chart.add_box(0.010, -0.0032, 0.040, 0.020, -0.0022, 0.100)
    chart.add_box(0.030, -0.0032, 0.040, 0.040, -0.0022, 0.140)
    chart.add_box(0.050, -0.0032, 0.040, 0.060, -0.0022, 0.120)
    chart.add_box(0.070, -0.0032, 0.040, 0.080, -0.0022, 0.170)

    children = [
        {"name": "base", "primitives": [prim(base, 0), prim(deck, 1), prim(keys, 2), prim(hinge, 1)]},
        {"name": "tela", "translation": list(LAPTOP_HINGE),
         "primitives": [prim(lid, 0), prim(bezel, 4), prim(screen, 3), prim(win, 5), prim(chart, 6)]},
    ]
    export_glb_hierarchy(filepath, "notebook", {"name": "notebook", "children": children}, materials)


# ==============================================================================
# 4. foguete.glb  (1,2 x 6 x 1,2 m)  de pé em +Y, apoiado nas aletas; chama é um nó filho
# ==============================================================================
@modelo("foguete.glb")
def build_foguete(filepath):
    materials = [
        make_material("mat_casco_branco", "#F1F3F6", roughness=0.4, metallic=0.1),
        make_material("mat_vermelho", "#D2392E", roughness=0.45),
        make_material("mat_vidro", "#4DA3D9", roughness=0.15, metallic=0.1),
        make_material("mat_metal_escuro", "#4A5058", roughness=0.5, metallic=0.4),
        mat_emissive("mat_chama_laranja", "#F26A1B", "#F26A1B", strength=0.7),
        mat_emissive("mat_chama_amarela", "#FFD54A", "#FFD54A", strength=0.8),
    ]
    SEG = 12
    hull, red, glass, metal = (FlatMeshBuilder() for _ in range(4))
    hull.add_cylinder_y(0, 0.90, 4.30, 0, 0.40, segments=SEG, cap_bottom=True, cap_top=False)
    red.add_cylinder_y(0, 3.55, 3.80, 0, 0.405, segments=SEG, cap_bottom=False, cap_top=False)
    red.add_cylinder_y(0, 1.10, 1.30, 0, 0.405, segments=SEG, cap_bottom=False, cap_top=False)
    # Ogiva em três degraus
    red.add_cylinder_y(0, 4.30, 5.00, 0, 0.40, 0.31, segments=SEG, cap_bottom=False, cap_top=False)
    red.add_cylinder_y(0, 5.00, 5.60, 0, 0.31, 0.16, segments=SEG, cap_bottom=False, cap_top=False)
    red.add_cylinder_y(0, 5.60, 6.00, 0, 0.16, 0.0, segments=SEG, cap_bottom=False, cap_top=False)
    # Bocal
    metal.add_cylinder_y(0, 0.45, 0.90, 0, 0.27, 0.18, segments=SEG, cap_bottom=True, cap_top=False)
    # Janela circular em +Z
    metal.add_cylinder_z(0, 3.20, 0.33, 0.43, 0.25, segments=SEG)
    glass.add_cylinder_z(0, 3.20, 0.33, 0.45, 0.18, segments=SEG)
    # Aletas: 4 em 0/90/180/270 graus, perfil (raio, y)
    fin_profile = [(0.35, 0.9), (0.62, 0.0), (0.62, 0.9), (0.35, 2.4)]
    for k in range(4):
        fin = FlatMeshBuilder()
        fin.add_prism_profile_x(-0.03, 0.03, fin_profile)
        rotate_y(fin, k * math.pi / 2)
        append_builder(red, fin)

    # Chama: nó com origem no bocal (y=0,45), aponta para baixo
    outer, core = FlatMeshBuilder(), FlatMeshBuilder()
    outer.add_cylinder_y(0, -0.43, 0.0, 0, 0.0, 0.24, segments=SEG, cap_bottom=False, cap_top=True)
    core.add_cylinder_y(0, -0.30, 0.0, 0, 0.0, 0.13, segments=SEG, cap_bottom=False, cap_top=True)

    children = [
        {"name": "corpo", "primitives": [prim(hull, 0), prim(red, 1), prim(glass, 2), prim(metal, 3)]},
        {"name": "chama", "translation": [0.0, 0.45, 0.0], "primitives": [prim(outer, 4), prim(core, 5)]},
    ]
    export_glb_hierarchy(filepath, "foguete", {"name": "foguete", "children": children}, materials)


# ==============================================================================
# 5. caixa_papelao.glb  (0,6 x 0,45 x 0,45 m)  fechada em 0; abas giram em Z (esq +, dir -)
# ==============================================================================
BOX_FLAP_Y = 0.446
BOX_FLOOR_Y = 0.015


@modelo("caixa_papelao.glb")
def build_caixa_papelao(filepath):
    materials = [
        make_material("mat_papelao", "#C99D66", roughness=0.9),
        make_material("mat_papelao_interno", "#A57C4B", roughness=0.9),
        make_material("mat_fita", "#E3CBA0", roughness=0.5),
        make_material("mat_etiqueta", "#F3F1EA", roughness=0.8),
    ]
    W, D, H, T = 0.60, 0.45, 0.44, 0.015
    shell, liner, label = FlatMeshBuilder(), FlatMeshBuilder(), FlatMeshBuilder()
    shell.add_box(-W / 2, 0.0, -D / 2, W / 2, BOX_FLOOR_Y, D / 2)
    shell.add_box(-W / 2, BOX_FLOOR_Y, -D / 2, -W / 2 + T, H, D / 2)
    shell.add_box(W / 2 - T, BOX_FLOOR_Y, -D / 2, W / 2, H, D / 2)
    shell.add_box(-W / 2 + T, BOX_FLOOR_Y, D / 2 - T, W / 2 - T, H, D / 2)
    shell.add_box(-W / 2 + T, BOX_FLOOR_Y, -D / 2, W / 2 - T, H, -D / 2 + T)
    # Forro interno (cor mais escura), 3 mm
    li = 0.003
    liner.add_box(-W / 2 + T, BOX_FLOOR_Y, -D / 2 + T, W / 2 - T, BOX_FLOOR_Y + li, D / 2 - T)
    liner.add_box(-W / 2 + T, BOX_FLOOR_Y, -D / 2 + T, -W / 2 + T + li, H - 0.004, D / 2 - T)
    liner.add_box(W / 2 - T - li, BOX_FLOOR_Y, -D / 2 + T, W / 2 - T, H - 0.004, D / 2 - T)
    liner.add_box(-W / 2 + T + li, BOX_FLOOR_Y, D / 2 - T - li, W / 2 - T - li, H - 0.004, D / 2 - T)
    liner.add_box(-W / 2 + T + li, BOX_FLOOR_Y, -D / 2 + T, W / 2 - T - li, H - 0.004, -D / 2 + T + li)
    # Etiqueta na frente (+Z)
    label.add_box(-0.12, 0.17, D / 2, 0.12, 0.30, D / 2 + 0.002)

    def flap(side):
        """side=-1: aba esquerda (dobradiça em x=-0,30, se estende para +x). side=+1: direita."""
        pivot_x = side * W / 2
        b, tape = FlatMeshBuilder(), FlatMeshBuilder()
        inward = -side
        xa, xb = sorted((0.0, inward * (W / 2)))
        b.add_box(xa, -0.006, -D / 2, xb, 0.006, D / 2)
        ta, tb = sorted((inward * (W / 2 - 0.045), inward * (W / 2)))
        tape.add_box(ta, 0.006, -D / 2 - 0.0, tb, 0.0075, D / 2)
        return pivot_x, b, tape

    children = [{"name": "caixa", "primitives": [prim(shell, 0), prim(liner, 1), prim(label, 3)]}]
    for name, side in (("aba_esq", -1), ("aba_dir", +1)):
        pivot_x, b, tape = flap(side)
        children.append({"name": name, "translation": [pivot_x, BOX_FLAP_Y, 0.0], "primitives": [prim(b, 0), prim(tape, 2)]})
    export_glb_hierarchy(filepath, "caixa_papelao", {"name": "caixa_papelao", "children": children}, materials)


# ==============================================================================
# 6. cachorro.glb  (~0,34 x 0,6 x 0,92 m)  frente +Z; pernas giram em X no quadril; rabo gira em Y
# ==============================================================================
DOG_HIP_Y = 0.30
DOG_LEGS = [  # nome, x, z  (o lado esquerdo do cachorro é +X)
    ("perna_1", +0.10, +0.17),  # dianteira esquerda
    ("perna_2", -0.10, +0.17),  # dianteira direita
    ("perna_3", +0.10, -0.23),  # traseira esquerda
    ("perna_4", -0.10, -0.23),  # traseira direita
]
DOG_TAIL_PIVOT = (0.0, 0.40, -0.31)


@modelo("cachorro.glb")
def build_cachorro(filepath):
    materials = [
        make_material("mat_pelo", "#D39A57", roughness=0.9),
        make_material("mat_pelo_claro", "#F3E3C3", roughness=0.9),
        make_material("mat_orelha", "#8E5B2E", roughness=0.9),
        make_material("mat_preto", "#1D1D20", roughness=0.5),
        make_material("mat_lingua", "#E0707F", roughness=0.7),
        make_material("mat_coleira", "#D64545", roughness=0.6),
        make_material("mat_ouro", "#D9B03A", roughness=0.35, metallic=0.3),
    ]
    fur, light, ear, black, tongue, collar, gold = (FlatMeshBuilder() for _ in range(7))
    # Corpo, pescoço, cabeça, focinho
    fur.add_box(-0.16, 0.22, -0.32, 0.16, 0.47, 0.26)
    light.add_box(-0.12, 0.215, -0.10, 0.12, 0.23, 0.22)  # barriga clara
    light.add_box(-0.10, 0.25, 0.24, 0.10, 0.46, 0.28)  # peito
    fur.add_box(-0.10, 0.40, 0.14, 0.10, 0.58, 0.27)  # pescoço
    fur.add_box(-0.13, 0.44, 0.22, 0.13, 0.62, 0.40)  # cabeça
    light.add_box(-0.075, 0.44, 0.40, 0.075, 0.54, 0.47)  # focinho
    black.add_box(-0.035, 0.50, 0.47, 0.035, 0.545, 0.485)  # nariz
    for sx in (-1, 1):
        xa, xb = sorted((sx * 0.045, sx * 0.075))
        black.add_box(xa, 0.55, 0.395, xb, 0.585, 0.41)  # olhos
        xa, xb = sorted((sx * 0.13, sx * 0.17))
        ear.add_box(xa, 0.48, 0.25, xb, 0.64, 0.36)  # orelhas caídas
    tongue.add_box(-0.025, 0.43, 0.40, 0.025, 0.446, 0.47)
    fur.add_box(-0.10, 0.47, -0.22, 0.10, 0.474, -0.04)  # mancha escura nas costas (mesma pelagem, fatia)
    ear.add_box(-0.10, 0.47, -0.22, 0.10, 0.476, -0.04)
    collar.add_box(-0.108, 0.43, 0.15, 0.108, 0.47, 0.26)
    gold.add_box(-0.02, 0.38, 0.262, 0.02, 0.43, 0.272)

    # Pernas: origem no quadril (y=0,30, dentro do corpo). Pé em y=0 no mundo.
    legs = []
    for name, lx, lz in DOG_LEGS:
        leg, paw = FlatMeshBuilder(), FlatMeshBuilder()
        leg.add_box(-0.045, -0.25, -0.05, 0.045, 0.05, 0.05)
        paw.add_box(-0.05, -DOG_HIP_Y, -0.055, 0.05, -0.25, 0.075)
        legs.append({"name": name, "translation": [lx, DOG_HIP_Y, lz], "primitives": [prim(leg, 0), prim(paw, 1)]})

    # Rabo: origem na raiz; inclinado para cima e para trás; gira em Y (abanar).
    tail = FlatMeshBuilder()
    tail.add_prism_profile_x(-0.025, 0.025, [(0.0, 0.0), (-0.05, 0.0), (-0.15, 0.17), (-0.10, 0.17)])
    tail_tip = FlatMeshBuilder()
    tail_tip.add_prism_profile_x(-0.026, 0.026, [(-0.10, 0.17), (-0.15, 0.17), (-0.155, 0.20), (-0.105, 0.20)])

    children = [
        {"name": "corpo", "primitives": [prim(fur, 0), prim(light, 1), prim(ear, 2), prim(black, 3), prim(tongue, 4),
                                         prim(collar, 5), prim(gold, 6)]},
    ] + legs + [
        {"name": "rabo", "translation": list(DOG_TAIL_PIVOT), "primitives": [prim(tail, 0), prim(tail_tip, 1)]},
    ]
    export_glb_hierarchy(filepath, "cachorro", {"name": "cachorro", "children": children}, materials)


# ==============================================================================
def build_all(output_dir):
    os.makedirs(output_dir, exist_ok=True)
    for filename, fn in PACK_BUILDERS:
        fn(os.path.join(output_dir, filename))
        print("ok", filename)


if __name__ == "__main__":
    default = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "public", "models"))
    build_all(sys.argv[1] if len(sys.argv) > 1 else default)
    print("Pack cotidiano: %d modelos .glb exportados." % len(PACK_BUILDERS))
