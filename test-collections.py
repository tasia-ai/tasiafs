"""Run against localhost with only public web assets exposed."""
import os,tempfile,threading,shutil
from pathlib import Path
from http.server import ThreadingHTTPServer,SimpleHTTPRequestHandler
from functools import partial
from playwright.sync_api import sync_playwright
with tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
 for f in [Path('index.html'),*Path('.').glob('*.js')]:
  shutil.copyfile(f,Path(folder)/f.name)
 server=ThreadingHTTPServer(('127.0.0.1',0),partial(SimpleHTTPRequestHandler,directory=folder))
 threading.Thread(target=server.serve_forever,daemon=True).start()
 b=pw.chromium.launch(executable_path=os.getenv('CHROME') or None,args=['--no-sandbox'])
 page=b.new_page()
 if os.getenv('OFFLINE'):
  page.context.set_offline(True)
  page.goto(Path('TasiaFS-1.0.html').resolve().as_uri())
 else:
  page.goto('http://127.0.0.1:%d/'%server.server_port)
 page.click('#project')
 def wait():
  page.locator("#project:enabled").wait_for(timeout=120000)
  print(page.inner_text('#result'),page.inner_text('#comparison'))
 wait()
 assert 'Round trip verified' in page.inner_text('#result')
 with page.expect_download() as dl: page.locator('#downloads a').first.click()
 data=dl.value.path().read_bytes()
 assert data[:4] in (b'TFC7',b'TFC8',b'TFA9')
 def open_archive(buf):
  page.set_input_files('#openVolume',dict(name='test.tfs',mimeType='application/octet-stream',buffer=buf))
  wait()
 open_archive(data)
 assert page.locator('#downloads a').count()==6
 for a in page.locator('#downloads a').all():
  with page.expect_download() as dl:a.click()
  assert dl.value.path().read_bytes()==Path(dl.value.suggested_filename).read_bytes()
 open_archive(data[:-1])
 assert page.locator('#downloads a').count()==0
 b.close()
 server.shutdown()
