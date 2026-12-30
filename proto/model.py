"""Generate the fixed GGUF v3 schema used by TFP4. Requires gguf==0.19.0."""
import gguf, numpy as np, base64
from pathlib import Path
w=gguf.GGUFWriter('/tmp/tfs.gguf','tasia_markov')
w.add_tensor('transition.weight',np.zeros((2,8),dtype=np.float32))
w.write_header_to_file()
w.write_kv_data_to_file()
w.write_tensors_to_file()
w.close()
t=gguf.GGUFReader('/tmp/tfs.gguf').tensors[0]
assert t.data.shape==(2,8)
print(base64.b64encode(Path('/tmp/tfs.gguf').read_bytes()[:t.data_offset]).decode())
