#!/bin/sh
set -eu
cd proto
blood check
blood test
blood build tasiafs --emit cdylib --target wasm32 --opt z -o core.wasm
cd ..
python3 - <<'PY'
import base64,re,pathlib
p=pathlib.Path('prototype.js')
data=base64.b64encode(pathlib.Path('proto/core.wasm').read_bytes()).decode()
p.write_text(re.sub(r"atob\('[^']+'\)", "atob('"+data+"')",p.read_text()))
PY
