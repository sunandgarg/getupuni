"""Upload the complete static site and generate its Lightsail S3 origin configuration."""
from pathlib import Path
from datetime import datetime, timezone
import json, subprocess, argparse

project=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--profile',default=None,help='AWS CLI profile; omit to use the default credential chain')
args=parser.parse_args()
config=json.loads((project/'deploy/s3-current.json').read_text());bucket=config['bucket'];origin=config['origin'];release=datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')
aws=['aws','--region',config['region']]+(['--profile',args.profile] if args.profile else [])
if not (project/'dist/index.html').is_file():raise SystemExit('Run node scripts/check.mjs first.')
subprocess.run([*aws,'s3','sync',str(project/'dist'),f's3://{bucket}/site/{release}/','--only-show-errors','--cache-control','public, max-age=0, must-revalidate'],check=True)
mapping=[]
for path in sorted((project/'dist').rglob('index.html')):
 relative='/'+path.relative_to(project/'dist').as_posix();route=relative.removesuffix('/index.html') or '/'
 mapping.append(f'        {route} {relative}')
 if route!='/':mapping.append(f'        {route}/ {relative}')
caddy='''{
    email info@getupuni.in
    cert_issuer acme {
        disable_tlsalpn_challenge
    }
}
getupuni.in, www.getupuni.in {
    encode zstd gzip
    header {
        Strict-Transport-Security "max-age=31536000"
        X-Content-Type-Options "nosniff"
        X-Frame-Options "DENY"
        Referrer-Policy "strict-origin-when-cross-origin"
        Permissions-Policy "camera=(), microphone=(), geolocation=()"
        -Server
    }
    map {path} {site_object} {
__MAPPING__
        default {path}
    }
    @backend path /api/* /admin /admin/*
    handle @backend {
        reverse_proxy 127.0.0.1:8000
    }
    handle {
        header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; media-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'"
        @unsupported not method GET HEAD
        respond @unsupported 405
        route {
            rewrite * /site/__RELEASE__{site_object}?
            reverse_proxy https://__ORIGIN__ {
                header_up Host __ORIGIN__
                header_up -Cookie
                header_up -Authorization
                header_up -X-CSRF-Token
                header_up -Referer
                header_up -Origin
                header_up -X-Forwarded-For
                header_up -X-Forwarded-Host
                header_down -Server
                header_down -X-Amz-Request-Id
                header_down -X-Amz-Id-2
                header_down -X-Amz-Version-Id
                header_down -X-Amz-Server-Side-Encryption
                @missing status 403 404
                handle_response @missing {
                    root * /opt/getupuni/current/dist
                    rewrite * /404.html
                    file_server {
                        status 404
                    }
                }
            }
        }
    }
    handle_errors {
        respond "The website is temporarily unavailable. Please try again shortly." 503
    }
}
'''.replace('__MAPPING__','\n'.join(mapping)).replace('__RELEASE__',release).replace('__ORIGIN__',origin)
(project/'deploy/Caddyfile').write_text(caddy)
record={**config,'release':release,'files':sum(p.is_file() for p in (project/'dist').rglob('*'))}
(project/'deploy/s3-current.json').write_text(json.dumps(record,indent=2)+'\n')
print('Uploaded',record['files'],'static files to the restricted S3 release',release)
