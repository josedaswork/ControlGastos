import os
import shutil

from PIL import Image, ImageDraw

SRC_IMAGE = 'src/assets/images/app_icon_yellow_1796919067944.jpg'
ANDROID_RES = 'android/app/src/main/res'
PUBLIC_DIR = 'public'
ASSETS_PUBLIC_DIR = 'android/app/src/main/assets/public'

# Background color of the icon (matches the logo's golden background)
BG_COLOR = '#C99100'
SPLASH_BG_COLOR = '#F8FAFC'

ANDROID_MIPMAPS = [
    {'name': 'mipmap-mdpi', 'size': 48, 'fgSize': 108},
    {'name': 'mipmap-hdpi', 'size': 72, 'fgSize': 162},
    {'name': 'mipmap-xhdpi', 'size': 96, 'fgSize': 216},
    {'name': 'mipmap-xxhdpi', 'size': 144, 'fgSize': 324},
    {'name': 'mipmap-xxxhdpi', 'size': 192, 'fgSize': 432},
]

SPLASH_SCREENS = [
    ('drawable/splash.png', 480, 320, 100),
    ('drawable-land-mdpi/splash.png', 480, 320, 100),
    ('drawable-land-hdpi/splash.png', 800, 480, 140),
    ('drawable-land-xhdpi/splash.png', 1280, 720, 180),
    ('drawable-land-xxhdpi/splash.png', 1600, 960, 220),
    ('drawable-land-xxxhdpi/splash.png', 1920, 1280, 260),
    ('drawable-port-mdpi/splash.png', 320, 480, 120),
    ('drawable-port-hdpi/splash.png', 480, 800, 160),
    ('drawable-port-xhdpi/splash.png', 720, 1280, 200),
    ('drawable-port-xxhdpi/splash.png', 960, 1600, 260),
    ('drawable-port-xxxhdpi/splash.png', 1280, 1920, 320),
]

SUPERSAMPLE = 4


def square(src, size):
    return src.resize((size, size), Image.LANCZOS)


def with_mask(img, draw_shape):
    """Applies an anti-aliased alpha mask drawn by draw_shape(draw, big_size)."""
    size = img.size[0]
    big = size * SUPERSAMPLE
    mask = Image.new('L', (big, big), 0)
    draw_shape(ImageDraw.Draw(mask), big)
    out = img.copy()
    out.putalpha(mask.resize((size, size), Image.LANCZOS))
    return out


def rounded(img, radius_ratio):
    def shape(draw, big):
        draw.rounded_rectangle((0, 0, big - 1, big - 1), radius=int(big * radius_ratio), fill=255)
    return with_mask(img, shape)


def circle(img):
    def shape(draw, big):
        draw.ellipse((0, 0, big - 1, big - 1), fill=255)
    return with_mask(img, shape)


def generate():
    print(f'Starting asset generation from {SRC_IMAGE}...')
    src = Image.open(SRC_IMAGE).convert('RGBA')

    # 1. Update ic_launcher_background.xml
    bg_xml_path = os.path.join(ANDROID_RES, 'values', 'ic_launcher_background.xml')
    os.makedirs(os.path.dirname(bg_xml_path), exist_ok=True)
    with open(bg_xml_path, 'w', encoding='utf-8') as f:
        f.write(f'''<?xml version="1.0" encoding="utf-8"?>
<resources>
    <color name="ic_launcher_background">{BG_COLOR}</color>
</resources>
''')
    print('Updated ic_launcher_background.xml with', BG_COLOR)

    # 2. Generate Mipmap icons (Adaptive Foreground + Legacy icons)
    for item in ANDROID_MIPMAPS:
        folder = os.path.join(ANDROID_RES, item['name'])
        os.makedirs(folder, exist_ok=True)
        size = item['size']
        fg_size = item['fgSize']

        # 2a. Legacy square with rounded corners: ic_launcher.png
        rounded(square(src, size), 0.2).save(os.path.join(folder, 'ic_launcher.png'))

        # 2b. Legacy round icon: ic_launcher_round.png
        circle(square(src, size)).save(os.path.join(folder, 'ic_launcher_round.png'))

        # 2c. Adaptive Foreground: ic_launcher_foreground.png
        # Adaptive icon safe area is inner 66% (72dp of 108dp).
        # We scale inner content to ~78% so logo is perfectly within the safe mask.
        inner_size = int(fg_size * 0.78)
        fg = Image.new('RGBA', (fg_size, fg_size), BG_COLOR)
        offset = (fg_size - inner_size) // 2
        fg.paste(square(src, inner_size), (offset, offset))
        fg.save(os.path.join(folder, 'ic_launcher_foreground.png'))
        print(f'Generated {item["name"]} (legacy: {size}x{size}, fg: {fg_size}x{fg_size})')

    # 3. Generate Web and PWA icons
    web_icons = [
        ('favicon.png', 32),
        ('icon-192.png', 192),
        ('icon-512.png', 512),
        ('icon.png', 512),
    ]
    for filename, s in web_icons:
        # PWA standard: square icon with soft rounded corners
        dest = os.path.join(PUBLIC_DIR, filename)
        rounded(square(src, s), 0.18).save(dest)
        print(f'Generated {dest} ({s}x{s})')

        # Mirror to android/app/src/main/assets/public/
        if os.path.exists(ASSETS_PUBLIC_DIR):
            shutil.copyfile(dest, os.path.join(ASSETS_PUBLIC_DIR, filename))

    # 4. Generate Splash screens
    splash_logo = rounded(square(src, 512), 110 / 512)

    for path, w, h, icon_sz in SPLASH_SCREENS:
        full_path = os.path.join(ANDROID_RES, path)
        os.makedirs(os.path.dirname(full_path), exist_ok=True)
        canvas = Image.new('RGBA', (w, h), SPLASH_BG_COLOR)
        logo = splash_logo.resize((icon_sz, icon_sz), Image.LANCZOS)
        canvas.alpha_composite(logo, ((w - icon_sz) // 2, (h - icon_sz) // 2))
        canvas.convert('RGB').save(full_path)
        print(f'Generated splash: {path} ({w}x{h}, logo {icon_sz}px)')

    print('\nAll Android icons and splash screens successfully generated!')


if __name__ == '__main__':
    generate()
