from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parents[3]
W, H = 1200, 630
resample = Image.Resampling.LANCZOS

# ImageGen provides the atmosphere; crop to the standard OG aspect ratio.
bg = Image.open(ROOT / 'docs/design/opengraph/background.png').convert('RGB')
bg = ImageOps.fit(bg, (W, H), method=resample, centering=(0.5, 0.5)).convert('RGBA')

# Add a subtle edge vignette so text survives every platform crop/compression.
vig = Image.new('RGBA', (W, H), (0, 0, 0, 0))
vd = ImageDraw.Draw(vig)
vd.rectangle((0, 0, W, H), fill=(3, 5, 16, 18))
vd.rectangle((0, 0, 535, H), fill=(3, 5, 16, 48))
bg = Image.alpha_composite(bg, vig)

def contain(im, size):
    im = im.copy()
    im.thumbnail(size, resample)
    return im

def paste_shadowed(base, item, xy, blur=22, opacity=120, offset=(8, 16)):
    shadow = Image.new('RGBA', base.size, (0,0,0,0))
    alpha = item.getchannel('A').point(lambda a: a * opacity // 255)
    shape = Image.new('RGBA', item.size, (2, 4, 16, 255))
    shape.putalpha(alpha)
    shadow.alpha_composite(shape, (xy[0] + offset[0], xy[1] + offset[1]))
    shadow = shadow.filter(ImageFilter.GaussianBlur(blur))
    base.alpha_composite(shadow)
    base.alpha_composite(item, xy)

# Brand mark.
logo = contain(Image.open(ROOT / 'public/saibi-wordmark-dark.png').convert('RGBA'), (194, 56))
bg.alpha_composite(logo, (66, 48))

draw = ImageDraw.Draw(bg)
mono = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial Bold.ttf', 13)
headline = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial Bold Italic.ttf', 53)
body = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf', 22)
small_bold = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial Bold.ttf', 14)

draw.text((68, 145), 'A HOME FOR PEOPLE WHO BUILD', font=mono, fill='#aeb9dc', spacing=2)
draw.text((64, 188), 'BUILD YOUR', font=headline, fill='#f8f9ff', stroke_width=1, stroke_fill='#f8f9ff')
draw.text((64, 244), 'PRODUCT.', font=headline, fill='#f8f9ff', stroke_width=1, stroke_fill='#f8f9ff')
draw.text((64, 300), 'BRING YOUR', font=headline, fill='#ff4569', stroke_width=1, stroke_fill='#ff4569')
draw.text((64, 356), 'PEOPLE.', font=headline, fill='#ff4569', stroke_width=1, stroke_fill='#ff4569')

draw.text((68, 446), 'The community home for the people', font=body, fill='#c7cce0')
draw.text((68, 478), 'building around your product.', font=body, fill='#c7cce0')

# A restrained label completes the developer-product feel.
pill = (68, 544, 254, 584)
draw.rounded_rectangle(pill, radius=12, fill='#111a38', outline='#5369bc', width=1)
draw.ellipse((83, 560, 91, 568), fill='#ef143e')
draw.text((103, 556), 'YOUR PEOPLE, HERE', font=small_bold, fill='#f3f5ff')

# Build a crisp application window from the real product view.
ui_src = Image.open(ROOT / 'public/landing/community-home.webp').convert('RGB')
panel_w, panel_h = 630, 414
panel = Image.new('RGBA', (panel_w, panel_h), (8, 12, 32, 255))
pd = ImageDraw.Draw(panel)
pd.rounded_rectangle((0, 0, panel_w-1, panel_h-1), radius=20, fill='#111936', outline='#8595dc', width=2)
pd.ellipse((18, 17, 25, 24), fill='#ef4565')
pd.ellipse((31, 17, 38, 24), fill='#7783b4')
pd.ellipse((44, 17, 51, 24), fill='#7783b4')
chrome_font = ImageFont.truetype('/System/Library/Fonts/Supplemental/Arial.ttf', 10)
pd.text((238, 14), 'your people, right here', font=chrome_font, fill='#b9c3e8')
ui = ImageOps.fit(ui_src, (panel_w-16, panel_h-44), method=resample)
mask = Image.new('L', ui.size, 0)
ImageDraw.Draw(mask).rounded_rectangle((0,0,ui.width-1,ui.height-1), radius=9, fill=255)
panel.paste(ui, (8, 36), mask)
panel = panel.rotate(4.2, resample=Image.Resampling.BICUBIC, expand=True)
paste_shadowed(bg, panel, (533, 133), blur=25, opacity=170, offset=(12, 20))

# Layer the Saibi key language around the product without crowding the headline.
red_key = contain(Image.open(ROOT / 'public/landing/code-key.webp').convert('RGBA'), (145, 145)).rotate(-10, resample=Image.Resampling.BICUBIC, expand=True)
paste_shadowed(bg, red_key, (500, 36), blur=13, opacity=110, offset=(4, 10))
blue_key = contain(Image.open(ROOT / 'public/landing/key-braces.webp').convert('RGBA'), (125, 92)).rotate(9, resample=Image.Resampling.BICUBIC, expand=True)
paste_shadowed(bg, blue_key, (1060, 48), blur=12, opacity=100, offset=(4, 9))

# Sib sits above the app window as the recognizable share-card signature.
sib = contain(Image.open(ROOT / 'public/sib/poses/wave-open.webp').convert('RGBA'), (285, 285))
paste_shadowed(bg, sib, (920, 335), blur=18, opacity=145, offset=(5, 12))

# Hairline frame protects the card on white embed surfaces.
draw = ImageDraw.Draw(bg)
draw.rounded_rectangle((8, 8, W-9, H-9), radius=23, outline=(128, 146, 226, 48), width=1)

out = ROOT / 'public/og-image.png'
bg.convert('RGB').save(out, 'PNG', optimize=True)
print(out)
