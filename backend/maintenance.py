"""Daily local backup and retention; no cloud storage charges."""
import os
import sqlite3
from contextlib import closing
from datetime import datetime, timedelta, timezone
from pathlib import Path

folder=Path(os.environ.get('DATA_DIRECTORY','/var/lib/getupuni'))
backup=folder/'backups';backup.mkdir(mode=0o700,exist_ok=True)
current=datetime.now(timezone.utc)
with closing(sqlite3.connect(folder/'leads.sqlite3')) as source:
    with source:
        source.execute('DELETE FROM enquiries WHERE updated_at < ?',((current-timedelta(days=90)).isoformat(timespec='seconds'),))
        source.execute('DELETE FROM rate_events WHERE happened < ?',((current-timedelta(days=1)).timestamp(),))
    destination=backup/(current.strftime('%Y-%m-%d')+'.sqlite3')
    with closing(sqlite3.connect(destination)) as target:source.backup(target)
    os.chmod(destination,0o600)
for file in backup.glob('*.sqlite3'):
    if file.stat().st_mtime < (current-timedelta(days=7)).timestamp():file.unlink()
print('Daily backup and retention completed.')
