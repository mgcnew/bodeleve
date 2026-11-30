"""Ícones do app (aba do navegador e PWA): letra B branca sobre o acento da casa.

PROVISÓRIO: o logotipo oficial ainda não foi aprovado ([LOGO] em Dados da casa). Quando houver, troque a forma
`B` abaixo (ou os arquivos de app/public) e rode de novo. Rodar: `cd gen && python3 icones.py`.

Gera em app/public: favicon.svg, icon-192.png, icon-512.png (cantos arredondados), icon-maskable-512.png
(sem cantos, glifo dentro da zona segura de 80%) e apple-touch-icon.png (180 px, sem cantos; o iOS arredonda).
"""

from pathlib import Path

from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parent.parent / "app" / "public"
ACCENT = "#D63A12"  # --cor-primaria em design/tokens.css
WHITE = "#FFFFFF"
SS = 4  # supersampling para suavizar as bordas

# Letra B em 512 x 512: haste + duas barrigas (retângulo + semicírculo); os miolos são recortados na cor do fundo.
# (x0, x do centro da curva, y de cima, y de baixo, raio)
STEM = (150, 106, 202, 406)
OUTER = [(150, 258, 106, 276), (150, 272, 224, 406)]
HOLES = [(202, 258, 158, 224), (202, 272, 276, 354)]


def _d(x0, xc, y0, y1):
    r = (y1 - y0) / 2
    return x0, xc, y0, y1, r


def svg(rounded: bool) -> str:
    parts = []
    bg = f'<rect width="512" height="512" rx="{112 if rounded else 0}" fill="{ACCENT}"/>'
    parts.append(bg)
    x0, y0, x1, y1 = STEM
    parts.append(f'<rect x="{x0}" y="{y0}" width="{x1 - x0}" height="{y1 - y0}" fill="{WHITE}"/>')
    for s in OUTER:
        a, xc, t, b, r = _d(*s)
        parts.append(f'<path d="M{a} {t}H{xc}A{r:g} {r:g} 0 0 1 {xc} {b}H{a}Z" fill="{WHITE}"/>')
    for s in HOLES:
        a, xc, t, b, r = _d(*s)
        parts.append(f'<path d="M{a} {t}H{xc}A{r:g} {r:g} 0 0 1 {xc} {b}H{a}Z" fill="{ACCENT}"/>')
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="Bodeleve">' + "".join(parts) + "</svg>\n"


def png(size: int, rounded: bool) -> Image.Image:
    k = SS * size / 512
    img = Image.new("RGB", (round(512 * k), round(512 * k)), ACCENT)
    d = ImageDraw.Draw(img)

    def shape(s, fill):
        a, xc, t, b, r = _d(*s)
        d.rectangle([a * k, t * k, xc * k, b * k], fill=fill)
        d.ellipse([(xc - r) * k, t * k, (xc + r) * k, b * k], fill=fill)

    x0, y0, x1, y1 = STEM
    d.rectangle([x0 * k, y0 * k, x1 * k, y1 * k], fill=WHITE)
    for s in OUTER:
        shape(s, WHITE)
    for s in HOLES:
        shape(s, ACCENT)
    img = img.resize((size, size), Image.LANCZOS)
    if rounded:
        mask = Image.new("L", (size * SS, size * SS), 0)
        ImageDraw.Draw(mask).rounded_rectangle([0, 0, size * SS - 1, size * SS - 1], radius=112 * size * SS / 512, fill=255)
        out = Image.new("RGBA", (size, size), (0, 0, 0, 0))
        out.paste(img, (0, 0), mask.resize((size, size), Image.LANCZOS))
        return out
    return img


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "favicon.svg").write_text(svg(rounded=True))
    png(192, True).save(OUT / "icon-192.png", optimize=True)
    png(512, True).save(OUT / "icon-512.png", optimize=True)
    png(512, False).save(OUT / "icon-maskable-512.png", optimize=True)
    png(180, False).save(OUT / "apple-touch-icon.png", optimize=True)
    print("ícones gerados em", OUT)
