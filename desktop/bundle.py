"""Run from the repository root to create the self-contained HTML app."""
from pathlib import Path
import re,html
s=Path('index.html').read_text()
s=re.sub(r'<header>.*?</header>','',s,flags=re.S)
s=re.sub(r'<nav>.*?</nav>', '<nav><b><span>◈</span> TasiaFS 1.0</b><a href="#demo">Archive</a><a href="#bench">Results</a></nav>',s)
s=s.replace('<small>TASIAFS 1.0','<small>OFFLINE EDITION').replace('Try the actual source files behind this page','Try six bundled source files')
s=s.replace("el('layers').innerHTML+=","if(el('layers'))el('layers').innerHTML+=")
s=s.replace('</footer>','</footer><details><summary>Third-party notices</summary><pre style="white-space:pre-wrap">'+html.escape(Path('THIRD_PARTY.txt').read_text())+'</pre></details>')
def inline(match):
 name=match[1]
 code=Path(name).read_text()
 assert '</script' not in code.lower()
 return f'<script id="src-{name}">'+code+'</script>'
s=re.sub(r'<script src="([a-z0-9]+\.js)"></script>',inline,s)
assert '<script src=' not in s
s=s.replace('<meta charset="utf-8">','''<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'wasm-unsafe-eval'; style-src 'unsafe-inline'; img-src data:; connect-src 'none'; object-src 'none'; base-uri 'none'">''')
Path('TasiaFS-1.0.html').write_text(s)
