#!/usr/bin/env python3
"""產出 favicon PNG（32／180）：深梅底＋日落漸層 G。
svg 版手寫（src/favicon.svg）；PNG 用 DejaVu Sans Bold Raster，
兩者同一設計（粗 sans VI＋日落漸層＋深梅圓角底）。2026-12-09 裁示 VI 不用 G）。
重跑：python3 scripts/make_favicon.py
"""
from PIL import Image, ImageDraw, ImageFont

S = 512
BG = (20, 15, 29, 255)  # 深梅 #140f1d（夜主題底）
STOPS = [(255, 176, 32), (255, 90, 54), (232, 67, 122), (138, 46, 255)]  # 日落→霓虹


def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def gradient(size):
    """對角漸層：沿 (x+y) 方向在色標間插值。"""
    img = Image.new("RGB", size)
    px = img.load()
    n = size[0] + size[1] - 1
    for y in range(size[1]):
        for x in range(size[0]):
            t = (x + y) / n
            seg = t * (len(STOPS) - 1)
            i = min(int(seg), len(STOPS) - 2)
            px[x, y] = lerp(STOPS[i], STOPS[i + 1], seg - i)
    return img


def main():
    # 圓角底
    base = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(base)
    d.rounded_rectangle([0, 0, S - 1, S - 1], radius=112, fill=BG)
    # VI 遮罩（DejaVu Sans Bold）：两字符、字號略小于單字 G 以維持同視覺重量
    font = ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 340)
    mask = Image.new("L", (S, S), 0)
    md = ImageDraw.Draw(mask)
    bbox = md.textbbox((0, 0), "VI", font=font)
    w, h = bbox[2] - bbox[0], bbox[3] - bbox[1]
    md.text(((S - w) / 2 - bbox[0], (S - h) / 2 - bbox[1]), "VI", font=font, fill=255)
    grad = gradient((S, S))
    g = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    g.paste(grad, (0, 0), mask)
    base.alpha_composite(g)
    base.save("src/favicon-512.png")
    base.resize((32, 32), Image.LANCZOS).save("src/favicon-32.png")
    base.resize((180, 180), Image.LANCZOS).save("src/favicon-180.png")
    # .ico：瀏覽器會自動請求 /favicon.ico（沒有就 404 一筆）
    base.save("src/favicon.ico", sizes=[(16, 16), (32, 32), (48, 48)])
    print("favicon ok: 512/180/32 png + ico")


if __name__ == "__main__":
    main()