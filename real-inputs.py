"""Collect exact unmodified Linux benchmark inputs and verify their manifest."""
from pathlib import Path
import hashlib,shutil,subprocess,sys
out=Path(sys.argv[1])
out.mkdir()
def collect(group,paths):
    dest=out/group
    dest.mkdir()
    for path in paths:
        shutil.copyfile(path,dest/path.name)
collect('icons', Path('/usr/share/icons/hicolor/48x48/apps').glob('*.png'))
collect('python', Path('/usr/lib').glob('python3.*/json/*.py'))
collect('licenses',[Path('/usr/share/common-licenses')/n for n in ('Apache-2.0','GPL-2','GPL-3','LGPL-2.1','MPL-2.0')])
collect('programs',[Path('/usr/bin')/n for n in ('cat','head','tail','ls')])
collect('zones',[p for p in Path('/usr/share/zoneinfo/Europe').iterdir() if p.is_file() and not p.is_symlink()])
(out/'revisions').mkdir()
for rev in ["08fca973781c0561ea2a11798c195c99574e076b","c3595ca63a973eba2c784e54aa44fbf0c0ceac85","543301b45aa9d759f33e98447ac37e961706f4c0","e85628cb88aa43663cb58f49415f245cf3f4ee2a","5c484be27fba8bcd7f10811e78815e563f9fbe07","e6238aa7990a816b423abda8fdd7cdfce8e7a86f","5f461263476a1d242ae7ae76f46dcae1944e140d"]:
    (out/'revisions'/(rev[:7]+'.html')).write_bytes(subprocess.check_output(['git','show',rev+':index.html']))
actual=''.join(hashlib.sha256(p.read_bytes()).hexdigest()+'  '+p.relative_to(out).as_posix()+'\n' for p in sorted(out.glob('*/*')))
if actual!=Path('real-inputs.sha256').read_text():
    sys.exit('Installed data differs from the published set. Compare only archives of identical local files.')
print('All source hashes match.')
