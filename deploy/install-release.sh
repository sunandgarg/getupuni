#!/usr/bin/env bash
set -euo pipefail
release="/opt/getupuni/releases/$(date -u +%Y%m%dT%H%M%SZ)"
install -d -m 0755 "$release"
tar -xzf /home/ubuntu/getupuni-release.tar.gz -C "$release"
chown -R root:root "$release"
chmod -R u=rwX,go=rX "$release"
/opt/getupuni/venv/bin/pip install --disable-pip-version-check -r "$release/backend/requirements.txt"
caddy validate --config "$release/deploy/Caddyfile" --adapter caddyfile
/usr/bin/python3 "$release/deploy/warm-cache.py" "$release/deploy/s3-current.json"
previous_release="$(readlink -f /opt/getupuni/current || true)"
previous_caddy="$(mktemp)"
cp /etc/caddy/Caddyfile "$previous_caddy"
rollback() {
    if [ -n "$previous_release" ]; then
        ln -sfn "$previous_release" /opt/getupuni/current
        cp "$previous_caddy" /etc/caddy/Caddyfile
        systemctl restart getupuni || true
        systemctl reload caddy || true
    fi
    rm -f "$previous_caddy"
}
trap rollback ERR
if [ -f /home/ubuntu/getupuni-production.env ]; then
    install -o root -g root -m 0600 /home/ubuntu/getupuni-production.env /etc/getupuni.env
    rm /home/ubuntu/getupuni-production.env
fi
ln -sfn "$release" /opt/getupuni/current
install -m 0644 "$release/deploy/getupuni.service" /etc/systemd/system/getupuni.service
install -m 0644 "$release/deploy/getupuni-maintenance.service" /etc/systemd/system/getupuni-maintenance.service
install -m 0644 "$release/deploy/getupuni-maintenance.timer" /etc/systemd/system/getupuni-maintenance.timer
install -m 0644 "$release/deploy/Caddyfile" /etc/caddy/Caddyfile
install -m 0644 "$release/deploy/getupuni-cache.service" /etc/systemd/system/getupuni-cache.service
install -m 0644 "$release/deploy/getupuni-lms.service" /etc/systemd/system/getupuni-lms.service
if [ -f /home/ubuntu/getupuni-lms.env ]; then
    install -o root -g root -m 0600 /home/ubuntu/getupuni-lms.env /etc/getupuni-lms.env
    rm /home/ubuntu/getupuni-lms.env
fi
systemctl daemon-reload
systemctl enable getupuni-cache.service
systemctl enable --now getupuni getupuni-maintenance.timer
systemctl restart getupuni
curl --fail --silent --show-error --retry 10 --retry-connrefused --retry-delay 1 --retry-max-time 20 -H "Host: getupuni.in" http://127.0.0.1:8000/api/health
if [ -s /etc/getupuni-lms.env ]; then
    systemctl enable getupuni-lms
    systemctl restart getupuni-lms
fi
systemctl reload caddy
curl --fail --silent --show-error --max-time 30 --resolve getupuni.in:443:127.0.0.1 https://getupuni.in/ -o /dev/null
trap - ERR
rm -f "$previous_caddy"
