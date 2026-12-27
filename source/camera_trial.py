"""Measure digital crops of the two patterns on the delivered A4 PDF."""
from pathlib import Path
import json,sys,math,subprocess,hashlib,shutil
ROOT=Path(__file__).resolve().parent
book=ROOT.parent/'docs'/'camera-card.pdf'
node=shutil.which('node')
raster=shutil.which('pdftoppm')
A=[224,260,300,406,530]
B=[239,279,315,342,480,600]
def sha(f):return hashlib.sha256(f.read_bytes()).hexdigest()
def run(*args):return subprocess.run(list(map(str,args)),check=True,timeout=20,capture_output=True).stdout
def checks():
    assert node and raster and not set(A).intersection(B) and len(A)==5 and len(B)==6
    assert len(set(A+B))==11 and min(A+B)>8*25.4
    assert b'595.276 x 841.89 pts (A4)' in run('pdfinfo',book)
    assert (ROOT/'reader.js').read_text() in (ROOT.parent/'docs'/'reader.html').read_text()
    run(node,ROOT/'camera_check.js','preflight')
    assert sha(book)=='9c48881ef66ea2da9bf046b73e767d94410bc67ace26990d1bee85b32a2eb68f'
def group(out,key,rates):
    rows=[]
    for dpi in rates:
        scale=dpi/25.4
        for slip,bottom in [(False,175),(True,87)]:
            stem=out/('%s-%d-%s'%(key,dpi,int(slip)))
            raw=stem.with_suffix('.pgm')
            assert not raw.exists()
            left,top=int(13*scale),int((297-bottom-54-6)*scale)
            run(raster,'-singlefile','-f',1,'-l',1,'-gray','-r',dpi,'-x',left,'-y',top,
                '-W',math.ceil(94*scale),'-H',math.ceil(66*scale),book,stem)
            assert raw.is_file()
            rows.append(dict(group=key,dpi=dpi,y=bottom,slip=slip,scale=scale,left=left,top=top,path=str(raw),sha=sha(raw)))
    payload=out/(key+'-input.json')
    payload.write_text(json.dumps(rows,indent=1))
    dest=out/(key+'-read.json')
    run(node,ROOT/'camera_check.js',payload,dest)
    return json.loads(dest.read_bytes())
def numbers(samples):
    errors=sorted(v for t in samples for v in t['errors'])
    return dict(pairs=len(samples)//2,contact_status=sum(r['statusMatches']for r in samples),
        accepted_in_error=sum(r['unsafeAccepts']for r in samples),
        structural_checks=sum(int(r['good'])for r in samples),positions=len(errors),
        max_mm=max(errors,default=999.),p95_mm=errors[int(.95*(len(errors)-1))] if errors else 999.,
        slips=sum(r['counts']['blocked']==12 and r['part']=='B' for r in samples))
def main(target):
    checks()
    if target=='preflight':print('Fixed drawings, source and raster inputs');return
    out=Path(target);out.mkdir()
    a=group(out,'prefix',A);initial=numbers(a)
    b=[]
    if initial['contact_status']==120 and initial['structural_checks']==10 and initial['max_mm']<=.15:
        b=group(out,'holdout',B)
    final=numbers(a+b)
    result=dict(terminal=True,pdf=sha(book),code=sha(ROOT/'reader.js'),metrics=final,prefix=initial,
        holdout=numbers(b) if b else None,method='Digital raster crops of two patterns.')
    (out/'result.json').write_text(json.dumps(result,indent=2))
    print(final)
if __name__=='__main__':main(sys.argv[1])
