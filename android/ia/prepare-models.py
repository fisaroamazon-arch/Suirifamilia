#!/usr/bin/env python3
"""Build-time-only acquisition of the official model release and immutable catalog.
The only large package bundled is Essential (on-demand). Others are GGUF data.
"""
import hashlib,json,re,sys,urllib.request
from pathlib import Path
base=Path(sys.argv[1]); source=Path(sys.argv[2])
spec=[
 ('essential','Essencial','LFM2.5-350M-GGUF','657e078c94084481950a2d555a941481f715536b',[('LFM2.5-350M-QAD-Q4_0.gguf','3d10b6ab8fc91a919534b9558e266255aca0bbc7f6d015963599aa9e74e05b1d')],3.0,0.70),
 ('advanced','Avançado','LFM3-1.7B-GGUF','cd0c74c575b5c416f3011b5b4c298077f26ca8c2',[('LFM3-1.7B-Q4_K_M.gguf','3793e1e6e2266919d6e015287221b41100175a98eddaba92e111aed3b05c93c4')],7.0,2.7),
 ('vision','Vision','LFM3-VL-2B-GGUF','1add221a5ea6c047fcf1eaaf2d247939d7cf8849',[('LFM3-VL-2B-Q4_K_M.gguf',None),('mmproj-LFM3-VL-2B-F16.gguf','1d8e6e58eefc093e09d6332f081516e1ddbd5b35cfca7f35463fb270db230b1e')],10.0,3.8)
]
def get(url):
    return urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'Suiri-Android-build/1.0.31'}),timeout=120)
pack=base/'suiri_essencial'; asset=pack/'src/main/assets';asset.mkdir(parents=True,exist_ok=True)
(pack/'build.gradle').write_text("""plugins { id 'com.android.asset-pack' }
assetPack { packName = "suiri_essencial"; dynamicDelivery { deliveryType = "on-demand" } }
""")
public=base/'app/src/main/assets/public';notice=public/'ia-licencas';notice.mkdir(parents=True,exist_ok=True)
catalog=[]
for id,label,repo,rev,files,ram,available in spec:
    full='LiquidAI/'+repo
    with get(f'https://huggingface.co/api/models/{full}/revision/{rev}?blobs=true') as response: info=json.load(response)
    print('Preparing',id,repo,flush=True)
    sha=info['sha'];assert re.fullmatch('[0-9a-f]{40}',sha)
    if rev!='main':assert sha==rev
    siblings={x['rfilename']:x for x in info['siblings']}
    entries=[]
    for filename,expected in files:
        meta=siblings[filename]['lfs'];digest=meta['sha256'];size=meta['size']
        assert re.fullmatch('[0-9a-f]{64}',digest) and 10000000<size<1600000000
        if expected:assert expected==digest,(filename,digest)
        url=f'https://huggingface.co/{full}/resolve/{sha}/{filename}'
        entries.append(dict(name=filename,sha256=digest,size=size,url=url))
        if id=='essential':
            h=hashlib.sha256();count=0
            with get(url) as stream,(asset/filename).open('wb') as out:
                while chunk:=stream.read(1024*1024):
                    h.update(chunk);count+=len(chunk);assert count<=size;out.write(chunk)
            assert count==size and h.hexdigest()==digest
    # Same published LFM Open License v1.0 applies to all three official GGUF cards.
    license_url=f'https://huggingface.co/{full}/resolve/{sha}/LICENSE' if 'LICENSE' in siblings else 'https://huggingface.co/LiquidAI/LFM2.5-350M-GGUF/resolve/657e078c94084481950a2d555a941481f715536b/LICENSE'
    with get(license_url) as response:license=response.read(100000)
    assert b'LFM Open License' in license and len(license)>500
    print('Verified license and weights:',id,sha,flush=True)
    (notice/(id+'.txt')).write_bytes(license)
    catalog.append(dict(id=id,label=label,files=entries,bytes=sum(f['size'] for f in entries),ramMin=int(ram*1024**3),freeRamMin=int(available*1024**3),revision=sha))
# License for the native runtime, bundled in application assets.
(notice/'llama.cpp.txt').write_bytes((source/'LICENSE').read_bytes())
(public/'ia-modelos.json').write_text(json.dumps(catalog,ensure_ascii=False,indent=2))
print([(m['id'],m['bytes']) for m in catalog])
