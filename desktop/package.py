"""Cross-build with ziglang 0.13.0 from the project root."""
from pathlib import Path
import hashlib,sys,subprocess,zipfile
subprocess.run([sys.executable,'desktop/bundle.py'],check=True)
app=Path('TasiaFS-0.9.html')
exe=Path('TasiaFS-0.9.exe')
key=hashlib.sha256(app.read_bytes()).hexdigest()
subprocess.run([sys.executable,'-m','ziglang','cc','-target','x86_64-windows-gnu','-Os','-s','-Wl,--subsystem,windows','-DHTML_'+key,'desktop/windows.c','-lshell32','-lshlwapi','-luser32','-o',str(exe)],check=True)
assert app.read_bytes() in exe.read_bytes()
with zipfile.ZipFile('TasiaFS-0.9-Windows-x64.zip','w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:
 for p in (exe,app,Path('desktop/README.txt')):
  z.write(p,p.name)
