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
active_manifest = Path('/opt/getupuni/current/deploy/s3-current.json')
active = ''
if active_manifest.is_file():
    active = json.loads(active_manifest.read_text()).get('release', '')
if not re.fullmatch(r'\d{8}T\d{6}Z', active):
    existing = sorted((d.name for d in root.iterdir() if d.is_dir() and re.fullmatch(r'\d{8}T\d{6}Z', d.name)), reverse=True)
    active = existing[0] if existing else ''

def remove_obsolete():
    for directory in root.iterdir():
        if directory.is_dir() and re.fullmatch(r'\d{8}T\d{6}Z', directory.name) and directory.name not in (release, active):
            shutil.rmtree(directory)

if not target.is_dir():
    # Keep the compressed archive on disk. Only extracted public files use the
    # small RAM cache, and the active release remains available during the swap.
    with tempfile.TemporaryDirectory(prefix='getupuni-archive-', dir='/var/tmp') as temporary:
        archive = Path(temporary) / 'site.tar.gz'
        url = 'https://' + config['origin'] + '/site/_cache/' + release + '.tar.gz'
        with urlopen(url, timeout=45) as response, archive.open('wb') as output:
            shutil.copyfileobj(response, output)
        if hashlib.sha256(archive.read_bytes()).hexdigest() != config['cache_sha256']:
            raise ValueError('Release archive integrity check failed')
        remove_obsolete()
        with tempfile.TemporaryDirectory(dir=root) as staging:
            files = Path(staging) / 'files'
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
remove_obsolete()
print('Ready in RAM:', release)
