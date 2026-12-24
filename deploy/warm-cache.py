"""Restore this release's verified public files from private S3 into Lightsail RAM."""
import hashlib
import json
import os
from pathlib import Path
import re
import shutil
import sys
import tarfile
import tempfile
from urllib.request import urlopen

config = json.loads(Path(sys.argv[1]).read_text())
release = config['release']
if not re.fullmatch(r'\d{8}T\d{6}Z', release):
    raise ValueError('Invalid release')
root = Path('/run/getupuni-site')
root.mkdir(exist_ok=True, mode=0o755)
target = root / release
if not target.is_dir():
    with tempfile.TemporaryDirectory(dir=root) as temporary:
        stage = Path(temporary)
        archive = stage / 'site.tar.gz'
        url = 'https://' + config['origin'] + '/site/_cache/' + release + '.tar.gz'
        with urlopen(url, timeout=45) as response, archive.open('wb') as output:
            shutil.copyfileobj(response, output)
        if hashlib.sha256(archive.read_bytes()).hexdigest() != config['cache_sha256']:
            raise ValueError('Release archive integrity check failed')
        files = stage / 'files'
        files.mkdir(mode=0o755)
        with tarfile.open(archive, 'r:gz') as package:
            for member in package:
                relative = Path(member.name)
                if not member.isfile() or relative.is_absolute() or '..' in relative.parts:
                    raise ValueError('Unexpected release entry')
                dest = files / relative
                dest.parent.mkdir(parents=True, exist_ok=True)
                with package.extractfile(member) as source, dest.open('wb') as output:
                    shutil.copyfileobj(source, output)
                os.chmod(dest, 0o644)
        if not (files / 'index.html').is_file():
            raise ValueError('Incomplete release')
        files.rename(target)
# Keep the current and the preceding releases available during a switch or rollback.
previous = sorted((d for d in root.iterdir() if d.is_dir() and re.fullmatch(r'\d{8}T\d{6}Z',d.name) and d != target), reverse=True)
for directory in previous[1:]:
    shutil.rmtree(directory)
print('Ready in RAM:', release)
