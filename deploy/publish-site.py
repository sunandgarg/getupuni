"""Upload the complete static site and generate its Lightsail S3 origin configuration."""
from pathlib import Path
from datetime import datetime, timezone
import json, subprocess, argparse, gzip, hashlib, io, tarfile

project=Path(__file__).resolve().parents[1]
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--profile',default=None,help='AWS CLI profile; omit to use the default credential chain')
args=parser.parse_args()
config=json.loads((project/'deploy/s3-current.json').read_text());bucket=config['bucket'];origin=config['origin'];release=datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%SZ')
aws=['aws','--region',config['region']]+(['--profile',args.profile] if args.profile else [])
if not (project/'dist/index.html').is_file():raise SystemExit('Run node scripts/check.mjs first.')
subprocess.run([*aws,'s3','sync',str(project/'dist'),f's3://{bucket}/site/{release}/','--only-show-errors','--cache-control','public, max-age=0, must-revalidate'],check=True)
# Store an additional compact snapshot for a cold start of the private RAM cache.
# Only the same public directory that was uploaded above belongs in this archive.
bundle=io.BytesIO()
with tarfile.open(fileobj=bundle,mode='w:gz',compresslevel=1) as archive:
    for file in sorted((project/'dist').rglob('*')):
        if not file.is_file(): continue
        relative=file.relative_to(project/'dist').as_posix()
        archive.add(file,arcname=relative,recursive=False)
        if file.suffix not in {'.css','.js','.html','.json','.svg','.xml','.txt','.webmanifest'}: continue
        data=file.read_bytes()
        if len(data)<512: continue
        quality = '11' if relative == 'lp/amity-university-noida/index.html' else '7'
        compressed=subprocess.run(['brotli','-q',quality,'-c'],input=data,stdout=subprocess.PIPE,check=True).stdout
        for suffix, blob in [('br',compressed),('gz',gzip.compress(data,compresslevel=6,mtime=0))]:
            entry=tarfile.TarInfo(relative+'.'+suffix)
            entry.size=len(blob)
            archive.addfile(entry,io.BytesIO(blob))
bundle_bytes=bundle.getvalue()
cache_hash=hashlib.sha256(bundle_bytes).hexdigest()
subprocess.run([*aws,'s3','cp','-',f's3://{bucket}/site/_cache/{release}.tar.gz','--only-show-errors'],input=bundle_bytes,check=True)
mapping=[]
for path in sorted((project/'dist').rglob('index.html')):
 relative='/'+path.relative_to(project/'dist').as_posix();route=relative.removesuffix('/index.html') or '/'
 mapping.append(f'        {route} {relative}')
 if route!='/':mapping.append(f'        {route}/ {relative}')
moved_guides=[]
for index,guide in enumerate(json.loads((project/'src/simple-colleges.json').read_text())):
 if guide.get('existing'):continue
 old='/lp'+guide['route']
 moved_guides.append(f'''    @moved_guide_{index} path {old} {old}/
    handle @moved_guide_{index} {{
        route {{
            rewrite * {guide['route']}
            redir {{uri}} 308
        }}
    }}''')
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
    @old_amity path /lp/amity-university-all-campuses /lp/amity-university-all-campuses/
    handle @old_amity {
        route {
            rewrite * /lp/amity-university
            redir {uri} 308
        }
    }
__MOVED_GUIDES__
    map {path} {public_cache} {
        ~^/lp/ "public, max-age=0, s-maxage=300, must-revalidate"
        default "public, max-age=0, must-revalidate"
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
        header Cache-Control {public_cache}
        @manifests path *.webmanifest
        header @manifests Content-Type application/manifest+json
        @versioned path /assets/responsive/* /assets/app.*.js
        header @versioned Cache-Control "public, max-age=31536000, immutable"
        route {
            root * /run/getupuni-site/__RELEASE__
            @cached file {site_object}
            handle @cached {
                rewrite * {site_object}
                file_server {
                    precompressed br gzip
                    disable_canonical_uris
                }
            }
            handle {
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
    }
    handle_errors {
        respond "The website is temporarily unavailable. Please try again shortly." 503
    }
}
'''.replace('__MAPPING__','\n'.join(mapping)).replace('__MOVED_GUIDES__','\n'.join(moved_guides)).replace('__RELEASE__',release).replace('__ORIGIN__',origin)
(project/'deploy/Caddyfile').write_text(caddy)
record={**config,'cache_sha256':cache_hash,'release':release,'files':sum(p.is_file() for p in (project/'dist').rglob('*'))}
(project/'deploy/s3-current.json').write_text(json.dumps(record,indent=2)+'\n')
print('Uploaded',record['files'],'static files to the restricted S3 release',release)
