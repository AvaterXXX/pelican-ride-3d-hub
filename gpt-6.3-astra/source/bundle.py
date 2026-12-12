"""Build a portable page from just the files in this directory."""
from pathlib import Path

here = Path(__file__).resolve().parent
def read(name):
    return (here / name).read_text(encoding="utf-8")

page = read("index.html").replace('<link rel="stylesheet" href="style.css">', '<style>\n' + read("style.css") + '\n</style>')
page = page.replace('<head>', '<head>\n<!-- Three.js\n' + read("THREE-LICENSE.txt") + '\n-->')
for name in ("three.min.js", "studio.js", "coast.js", "rider.js", "roadster.js", "drive.js"):
    js = read(name).replace('</script', r'<\/script')
    page = page.replace(f'<script src="{name}"></script>', '<script>\n' + js + '\n</script>')
(here / '逆风飞驰.html').write_text(page, encoding='utf-8')
