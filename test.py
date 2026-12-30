from playwright.sync_api import sync_playwright
from pathlib import Path
import os,sys
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv('CHROME') or None,args=['--no-sandbox'])
 page=b.new_page()
 page.on('pageerror',lambda e: print(e))
 page.goto(sys.argv[1] if len(sys.argv)>1 else Path('index.html').resolve().as_uri())
 page.click('#sample',timeout=5000)
 def check(expected):
  page.wait_for_function("!document.querySelector('#sample').disabled",timeout=6000)
  msg=page.inner_text('#result')
  print(msg)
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
 b.close()
