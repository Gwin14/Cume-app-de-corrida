"""Composes the App Store art for Cume from raw app captures (1320x2868).

  python3 store/screenshots/compose.py <raw dir> [iphone|header|search|all] [locale ...]

Raw captures live in <raw dir>/<locale>/{home,live,summits,season,heart,profile,share}.png.
Output goes to store/screenshots/{iphone,header,search}/<locale>/: screenshots as JPEG, header and
search art as PNG (the only still format App Store Connect takes there).
"""
import os, shutil, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
F = f'file://{ROOT}/node_modules/@expo-google-fonts'
P = f'file://{ROOT}/assets/images/photos'
LIME, INK = '#D4FF3A', '#0A0A0A'

SHOTS = ['home', 'live', 'summits', 'season', 'heart', 'profile', 'share']
PHOTO = {'live': 'run', 'season': 'lm-ojosdelsalado', 'profile': 'ridges'}

# kicker (search terms), headline (two lines), optional note telling what belongs to Cume Pro
CAP = {
 'en-US': [('Running & walk tracker', 'Every run|is a climb', 'Everest is part of Cume Pro'),
           ('GPS · Pace · Distance', 'Track every|mile, live', ''),
           ('Virtual run challenges', '46 real summits|to conquer', '16 free · 30 with Cume Pro'),
           ('Seasons & medals', 'A new challenge,|a real deadline', ''),
           ('Heart rate · Pace · Splits', 'Know your run|inside out', 'Zones with Cume Pro'),
           ('Streaks · Goals · Records', 'Consistency|you can see', ''),
           ('Share cards', 'Show off|the climb', '')],
 'pt-BR': [('Corrida e caminhada', 'Cada corrida|é uma subida', 'O Everest faz parte do Cume Pro'),
           ('GPS · Ritmo · Distância', 'Cada quilômetro|ao vivo', ''),
           ('Desafio virtual', '46 cumes reais|para conquistar', '16 grátis · 30 no Cume Pro'),
           ('Temporadas e medalhas', 'Um novo desafio,|um prazo real', ''),
           ('Frequência cardíaca · Ritmo', 'Entenda|cada treino', 'Zonas no Cume Pro'),
           ('Sequência · Metas · Recordes', 'Constância|que dá para ver', ''),
           ('Cartões para compartilhar', 'Mostre o quanto|você subiu', '')],
 'es-ES': [('Correr y caminar', 'Cada carrera|es una subida', 'El Everest es parte de Cume Pro'),
           ('GPS · Ritmo · Distancia', 'Cada kilómetro,|en vivo', ''),
           ('Reto virtual', '46 cumbres reales|por conquistar', '16 gratis · 30 con Cume Pro'),
           ('Temporadas y medallas', 'Un nuevo reto,|una fecha límite', ''),
           ('Frecuencia cardíaca · Ritmo', 'Entiende cada|entrenamiento', 'Zonas con Cume Pro'),
           ('Rachas · Metas · Récords', 'Constancia|que se ve', ''),
           ('Tarjetas para compartir', 'Presume|tu subida', '')],
 'fr-FR': [('Course & marche', 'Chaque course|est une ascension', 'L’Everest fait partie de Cume Pro'),
           ('GPS · Allure · Distance', 'Chaque kilomètre|en direct', ''),
           ('Défi virtuel', '46 vrais sommets|à conquérir', '16 gratuits · 30 avec Cume Pro'),
           ('Saisons & médailles', 'Un nouveau défi,|une vraie échéance', ''),
           ('Fréquence cardiaque · Allure', 'Comprenez|chaque séance', 'Zones avec Cume Pro'),
           ('Séries · Objectifs · Records', 'Une régularité|qui se voit', ''),
           ('Cartes à partager', 'Montrez|votre ascension', '')],
 'de-DE': [('Laufen & Gehen', 'Jeder Lauf|ist ein Aufstieg', 'Der Everest gehört zu Cume Pro'),
           ('GPS · Tempo · Distanz', 'Jeder Kilometer|live im Blick', ''),
           ('Virtuelle Challenge', '46 echte Gipfel|warten auf dich', '16 gratis · 30 mit Cume Pro'),
           ('Saisons & Medaillen', 'Neue Challenge,|echte Frist', ''),
           ('Herzfrequenz · Tempo', 'Versteh jeden|deiner Läufe', 'Zonen mit Cume Pro'),
           ('Serien · Ziele · Rekorde', 'Ausdauer,|die man sieht', ''),
           ('Karten zum Teilen', 'Zeig, wie hoch|du schon bist', '')],
 'it':    [('Corsa e camminata', 'Ogni corsa|è una salita', 'L’Everest è incluso in Cume Pro'),
           ('GPS · Ritmo · Distanza', 'Ogni chilometro,|dal vivo', ''),
           ('Sfida virtuale', '46 vette reali|da conquistare', '16 gratis · 30 con Cume Pro'),
           ('Stagioni e medaglie', 'Una nuova sfida,|una vera scadenza', ''),
           ('Frequenza cardiaca · Ritmo', 'Capisci ogni|allenamento', 'Zone con Cume Pro'),
           ('Serie · Obiettivi · Record', 'La costanza|che si vede', ''),
           ('Card da condividere', 'Mostra quanto|sei salito', '')],
}
CAP['en-GB'] = [*CAP['en-US']]
CAP['en-GB'][0] = ('Walk & running tracker', *CAP['en-US'][0][1:])
CAP['en-GB'][1] = ('GPS · Pace · Distance', 'Track every|kilometre, live', '')
CAP['en-GB'][2] = ('Virtual challenges', *CAP['en-US'][2][1:])
CAP['es-MX'] = [*CAP['es-ES']]
CAP['es-MX'][1] = ('GPS · Ritmo · Distancia', 'Cada kilómetro|en vivo', '')
CAP['es-MX'][5] = ('Rachas · Metas · Récords', 'Constancia|que se nota', '')

HEAD = {
 'en-US': 'Running & walk tracker · 46 real summits', 'en-GB': 'Walk & running tracker · 46 real summits',
 'pt-BR': 'Corrida e caminhada · 46 cumes reais', 'es-ES': 'Correr y caminar · 46 cumbres reales',
 'es-MX': 'Correr y caminar · 46 cumbres reales', 'fr-FR': 'Course & marche · 46 vrais sommets',
 'de-DE': 'Laufen & Gehen · 46 echte Gipfel', 'it': 'Corsa e camminata · 46 vette reali',
}

CSS = f'''
@font-face{{font-family:Tight;font-weight:900;src:url({F}/inter-tight/900Black/InterTight_900Black.ttf)}}
@font-face{{font-family:Tight;font-weight:700;src:url({F}/inter-tight/700Bold/InterTight_700Bold.ttf)}}
@font-face{{font-family:Mono;font-weight:700;src:url({F}/geist-mono/700Bold/GeistMono_700Bold.ttf)}}
*{{box-sizing:border-box}} html,body{{margin:0;overflow:hidden}} body{{position:relative;font-family:Tight}}
.dots{{position:absolute;inset:0;background-image:radial-gradient(currentColor 2.2px,transparent 2.6px);background-size:44px 44px;opacity:.13}}
.photo{{position:absolute;left:0;top:0;width:100%;object-fit:cover;filter:grayscale(1) contrast(1.08)}}
.k{{font-family:Mono;font-weight:700;letter-spacing:.09em;text-transform:uppercase;display:flex;align-items:center;justify-content:center;gap:.6em;white-space:nowrap}}
.k:before{{content:"";width:.5em;height:.5em;border-radius:50%;background:currentColor}}
h1{{margin:0;font-weight:900;letter-spacing:-.045em;word-spacing:.09em;line-height:.97;white-space:nowrap}}
h1 span{{display:block;width:fit-content;margin:0 auto}}
.dev{{position:absolute;background:#050505;overflow:hidden}}
.dev .scr{{position:absolute;overflow:hidden;background:#050505}}
.dev img{{display:block;width:100%}}
.bar{{position:absolute;left:0;right:0;top:0;color:#fff;font-family:-apple-system,"SF Pro Text",system-ui;font-weight:600}}
.note{{position:absolute;font-family:Mono;font-weight:700;letter-spacing:.02em;white-space:nowrap;opacity:.72;transform:translateX(-50%)}}
'''

STATUS = '''<svg viewBox="0 0 440 62" style="position:absolute;left:0;top:0;width:100%"><rect x="157" y="14" width="126" height="37" rx="18.5" fill="#000"/>
<text x="70" y="40" text-anchor="middle" font-size="17.5" fill="#fff" font-family="-apple-system,SF Pro Text,system-ui" font-weight="600">9:41</text>
<g fill="#fff"><rect x="334" y="33" width="3.4" height="5" rx="1"/><rect x="339.2" y="30.6" width="3.4" height="7.4" rx="1"/><rect x="344.4" y="27.9" width="3.4" height="10.1" rx="1"/><rect x="349.6" y="25" width="3.4" height="13" rx="1"/>
<path d="M367 28.2c2.6 0 5 1 6.8 2.7l1.4-1.5A11.9 11.9 0 0 0 367 26.100c-3.200 0-6.100 1.200-8.200 3.300l1.400 1.500a9.800 9.800 0 0 1 6.800-2.700zm0 4c1.500 0 2.900.6 3.900 1.500l1.500-1.500a7.800 7.800 0 0 0-10.800 0l1.500 1.500c1-.9 2.400-1.500 3.900-1.500zm0 3.700c-.8 0-1.500.300-2 .800l2 2 2-2c-.500-.500-1.200-.800-2-.800z"/>
<rect x="381.500" y="25.500" width="24" height="12" rx="3.800" fill="none" stroke="#fff" stroke-opacity=".4"/><rect x="383.200" y="27.200" width="20.600" height="8.600" rx="2.400"/><path d="M407 29.700v3.900c.9-.3 1.500-1.100 1.500-1.950s-.6-1.600-1.500-1.950z" opacity=".5"/></g></svg>'''


def device(img, w, style, sheet=False):
    """An iPhone with the capture inside; w is the outer width in px."""
    b = w * .0195
    sw = w - 2 * b
    r = w * .145
    inner = (f'<div style="position:absolute;left:0;right:0;top:{sw*.155:.1f}px;border-radius:{r*.42:.1f}px {r*.42:.1f}px 0 0;overflow:hidden;background:#0c0c0c;box-shadow:0 0 0 2px #242424"><img src="{img}"></div>'
             if sheet else f'<img src="{img}">')
    return (f'<div class="dev" style="width:{w}px;height:{w*2.129:.1f}px;border-radius:{r+b:.1f}px;box-shadow:0 0 0 {w*.0025:.1f}px #3b3b3b,0 {w*.04:.0f}px {w*.13:.0f}px rgba(0,0,0,.45);{style}">'
            f'<div class="scr" style="inset:{b:.1f}px;border-radius:{r:.1f}px">{inner}{STATUS}</div></div>')


FIT = '''<script>document.fonts.ready.then(()=>{for(const e of document.querySelectorAll('[data-fit]')){const m=+e.dataset.fit;let s=parseFloat(getComputedStyle(e).fontSize);
const w=()=>Math.max(...[...(e.children.length?e.children:[e])].map(x=>x.getBoundingClientRect().width));while(w()>m&&s>20){s-=1;e.style.fontSize=s+'px'}}})</script>'''


def page(body, w, h, bg, fg):
    return f'<!doctype html><meta charset="utf-8"><style>{CSS} html,body{{width:{w}px;height:{h}px}} body{{background:{bg};color:{fg}}}</style>{body}{FIT}'


def headline(text, size, fit, dark, extra=''):
    a, b = text.split('|')
    return f'<h1 data-fit="{fit}" style="font-size:{size}px;text-align:center;{extra}"><span>{a}</span><span style="color:{LIME if dark else INK}">{b}</span></h1>'


def iphone(raw, loc, i):
    shot, (k, h, note) = SHOTS[i], CAP[loc][i]
    dark = i % 2 == 1
    W, H = 1320, 2868
    fg = '#FFFFFF' if dark else INK
    bg = '#050505' if dark else LIME
    back = (f'<img class="photo" src="{P}/{PHOTO[shot]}.jpg" style="height:1500px;opacity:.62"><div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(5,5,5,.55) 0,rgba(5,5,5,.5) 380px,#050505 1420px)"></div>'
            if dark else '<div class="dots"></div>')
    n = f'<div class="note" style="left:50%;top:628px;font-size:33px">{note}</div>' if note else ''
    body = (f'{back}<div class="k" style="position:absolute;left:0;right:0;top:142px;font-size:38px;color:{LIME if dark else INK}">{k}</div>'
            f'<div style="position:absolute;left:0;right:0;top:224px;color:{fg}">{headline(h, 176, 1200, dark)}</div>'
            f'{device(f"file://{raw}/{loc}/{shot}.png", 1130, "left:95px;top:712px", shot == "share")}{n}')
    return page(body, W, H, bg, fg), W, H, f'iphone/{loc}/{i+1:02d}-{shot}'


def header(raw, loc):
    W, H = 3840, 1646
    r = f'file://{raw}/{loc}'
    body = ('<div class="dots"></div>'
            + device(f'{r}/heart.png', 640, 'left:-150px;top:470px;transform:rotate(-8deg)')
            + device(f'{r}/home.png', 700, 'left:390px;top:250px;transform:rotate(-4deg)')
            + device(f'{r}/season.png', 640, 'right:-150px;top:470px;transform:rotate(8deg)')
            + device(f'{r}/summits.png', 700, 'right:390px;top:250px;transform:rotate(4deg)')
            + f'<div style="position:absolute;left:1130px;width:1580px;top:560px;color:{INK}">{headline(CAP[loc][0][1], 260, 1440, False)}'
            + f'<div style="margin-top:56px;text-align:center"><span data-fit="1440" style="font-weight:700;font-size:64px;letter-spacing:-.02em;white-space:nowrap">{HEAD[loc]}</span></div></div>')
    return page(body, W, H, LIME, INK), W, H, f'header/{loc}/header'


def search(raw, loc):
    W, H = 3840, 2560
    r = f'file://{raw}/{loc}'
    body = ('<div class="dots"></div>'
            + device(f'{r}/live.png', 1010, 'left:300px;top:960px;transform:rotate(-6deg)')
            + device(f'{r}/summits.png', 1010, 'right:300px;top:960px;transform:rotate(6deg)')
            + device(f'{r}/home.png', 1130, 'left:1355px;top:770px')
            + f'<div style="position:absolute;left:0;right:0;top:170px;color:{INK}">{headline(CAP[loc][0][1], 268, 3300, False)}</div>')
    return page(body, W, H, LIME, INK), W, H, f'search/{loc}/search'


def render(job):
    html, w, h, name = job
    png = not name.startswith('iphone')
    out = f"{HERE}/{name}.{'png' if png else 'jpg'}"
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with tempfile.TemporaryDirectory() as t:
        open(f'{t}/p.html', 'w').write(html)
        subprocess.run([CHROME, '--headless=new', '--hide-scrollbars', '--allow-file-access-from-files', '--force-device-scale-factor=1', f'--user-data-dir={t}/u',
                        f'--window-size={w},{h}', '--virtual-time-budget=6000', f'--screenshot={t}/p.png', f'file://{t}/p.html'], capture_output=True, timeout=90)
        if png: shutil.move(f'{t}/p.png', out)
        else: subprocess.run(['sips', '-s', 'format', 'jpeg', '-s', 'formatOptions', '92', f'{t}/p.png', '--out', out], capture_output=True)
    ok = os.path.exists(out)
    return f"{'ok ' if ok else 'FAIL'} {name} {os.path.getsize(out)//1024 if ok else 0} KB"


if __name__ == '__main__':
    raw, kind = os.path.abspath(sys.argv[1]), (sys.argv[2] if len(sys.argv) > 2 else 'all')
    jobs = []
    for loc in sys.argv[3:] or CAP:
        if kind in ('iphone', 'all'): jobs += [iphone(raw, loc, i) for i in range(len(SHOTS))]
        if kind in ('header', 'all'): jobs.append(header(raw, loc))
        if kind in ('search', 'all'): jobs.append(search(raw, loc))
    with ThreadPoolExecutor(4) as ex:
        for line in ex.map(render, jobs): print(line)
