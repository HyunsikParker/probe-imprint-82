"""Embed the instrument sources in one offline page. No bundler or web server."""
from pathlib import Path
import hashlib,sys

def build(destination):
    root=Path(__file__).resolve().parent
    sources=dict(STYLE='reader.css',SPEC='imprint.json',READER='reader.js',
                 SAMPLES='bench.js',FIELD='field.js',APP='screen.js')
    page=(root/'reader.in.html').read_text(encoding="utf-8")
    for marker,name in sources.items():
        tag='__'+marker+'__'
        source=(root/name).read_text(encoding="utf-8")
        assert page.count(tag)==1 and '</script' not in source.lower() and '</style' not in source.lower()
        page=page.replace(tag,source)
    data=page.encode("utf-8")
    destination.open('xb').write(data)
    print(destination.name,len(data),hashlib.sha256(data).hexdigest())
if __name__=="__main__":build(Path(sys.argv[1]))
