"""Generate deterministic, public benchmark inputs using Python 3."""
import random,struct,sys,shutil,subprocess
from pathlib import Path
out=Path(sys.argv[1]);out.mkdir(exist_ok=True,parents=True)
shutil.copyfile('zstd.wasm',out/'zstd.wasm')
(out/'noise.bin').write_bytes(random.Random(42).randbytes(131072))
(out/'measurements.csv').write_text('time,sensor,temperature,load\n'+''.join(f'{i},{i%113},{2000+i//37},{(i*7919)%10000}\n' for i in range(12000)))
(out/'points.bin').write_bytes(b''.join(struct.pack('<III',i,3*i+1,19*i+7) for i in range(20000)))
def previous(name):
 return subprocess.check_output(["git","show","e6238aa7990a816b423abda8fdd7cdfce8e7a86f:"+name])
(out/"english.txt").write_bytes(previous("index.html")+previous("proto/README.md"))
