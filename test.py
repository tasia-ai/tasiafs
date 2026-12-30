from playwright.sync_api import sync_playwright
from pathlib import Path
import os,sys
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROME') or None,args=['--no-sandbox'])
 page=b.new_page()
 page.on('pageerror',lambda e: print(e))
 page.goto(sys.argv[1] if len(sys.argv)>1 else Path('index.html').resolve().as_uri())
 page.select_option("#ai","0")
 for action in ["multi","snap","sensor","telemetry"]:
  page.click("#"+action)
  page.wait_for_function("!document.querySelector('#sample').disabled",timeout=60000)
  print(page.inner_text("#comparison"),page.inner_text("#result"),page.inner_text("#methods"))
  if action=='multi':
   assert 'Stride 1' in page.inner_text('#methods') and 'Decimal 1' in page.inner_text('#methods')
   continue
  assert dict(snap="Delta 60",sensor="Mixer 1",telemetry="GGUF 1")[action] in page.inner_text("#methods")
 page.uncheck("#deep")
 page.uncheck('#shared')  # isolate the original block deduplication example
 page.click('#sample',timeout=5000)
 def check(expected):
  page.wait_for_function("!document.querySelector('#sample').disabled",timeout=300000)
  msg=page.inner_text('#result')
  print(msg,page.text_content("#comparison"))
  assert expected in msg
 check('2 unique blocks out of 4')
 def download(i):
  with page.expect_download() as dl: page.locator('#downloads a').nth(i).click()
  return dl.value.path().read_bytes()
 for w in [360,1280]:
  page.set_viewport_size(dict(width=w,height=800))
  assert page.evaluate('document.documentElement.scrollWidth')<=w
 def item(data,name='test.tfs'):return dict(name=name,mimeType='application/octet-stream',buffer=data)
 data=[os.urandom(262145),b'',b'abc'*300,b'Z'*255,b'Y'*256]
 page.set_input_files('#choose',[item(d,str(i)+'.bin') for i,d in enumerate(data)])
 check('Round trip verified')
 archive=download(0)
 page.set_input_files('#openVolume',item(archive))
 check('Checksum verified')
 assert all(download(i)==d for i,d in enumerate(data))
 page.set_input_files('#openVolume',item(archive[:-1]))
 check('Invalid')
 assert page.locator('#downloads a').count()==0
 import hashlib
 base=os.urandom(2**21)
 page.check('#adaptive')
 page.set_input_files('#choose',[item(base,'a'),item(b'insert'+base,'b')])
 check('Round trip verified')
 assert download(2)==b'insert'+base
 import struct,json
 meta=json.dumps([[[4,2]],[['old',[0]]]]).encode()
 raw=b'TFP1'+struct.pack('<I',len(meta))+meta+bytes([4,7])
 page.set_input_files('#openVolume',item(raw+hashlib.sha256(raw).digest()))
 check('Checksum verified')
 assert download(0)==bytes([7]*4)
 meta=struct.pack('<HHIIBH',1,1,3,3,0,1)+b'x'+struct.pack('<HH',1,0)
 raw=b'TFP2'+struct.pack('<I',len(meta))+meta+b'abc'
 page.set_input_files('#openVolume',item(raw+hashlib.sha256(raw).digest()))
 check('Checksum verified')
 assert download(0)==b'abc'
 if os.getenv('LARGE'):
  page.click('#big')
  check('64 unique blocks out of 256')
  assert download(0).startswith(b'TFSB')
  import tempfile
  page.uncheck('#adaptive')
  page.uncheck('#gguf')
  with tempfile.TemporaryDirectory() as temp:
   path=Path(temp)/'large.bin'
   chunk=os.urandom(16*1024**2)
   path.write_bytes(chunk+os.urandom(len(chunk))+chunk*6+b'end')
   page.set_input_files('#choose',str(path))
   check('Round trip verified')
   with page.expect_download() as dl: page.locator('#downloads a').first.click()
   path2=Path(temp)/'large.tfs'
   dl.value.save_as(path2)
   assert path2.stat().st_size<34*1024**2
   page.set_input_files('#openVolume',str(path2))
   check('Checksum verified')
   with page.expect_download() as dl: page.locator('#downloads a').first.click()
   assert dl.value.path().read_bytes()==path.read_bytes()
   with path2.open('r+b') as dst: dst.truncate(path2.stat().st_size-1)
   page.set_input_files('#openVolume',str(path2))
   check('Invalid')
  page.check('#gguf')
 if os.getenv('BENCHMARK'):
  f=Path(os.environ['BENCHMARK'])
  for adaptive in [False]:
   page.check("#deep")
   page.set_checked('#adaptive',adaptive)
   page.set_input_files('#choose',str(f.resolve()))
   check('Round trip verified')
   page.set_input_files('#openVolume',item(download(0)))
   check('Checksum verified')
   assert download(0)==f.read_bytes()
 b.close()
