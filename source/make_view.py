"""Pack the five STL meshes and the viewer code into one offline page.
Run with Python 3.11 or later: python make_view.py PARTS OUTPUT.html
"""
from pathlib import Path
import base64,struct,hashlib,json,sys,math

def pack(path,expected):
    b=path.read_bytes()
    count,=struct.unpack_from('<I',b,80)
    assert count==expected and len(b)==84+count*50
    indexed={};indices=[]
    for f in range(count):
        for corner in range(3):
            k=84+f*50+12+corner*12
            xyz=b[k:k+12]
            assert all(math.isfinite(x) and abs(x)<100 for x in struct.unpack('<3f',xyz))
            indices.append(indexed.setdefault(xyz,len(indexed)))
    assert len(indexed)<65536
    packed=b''.join(indexed)+struct.pack('<'+'H'*len(indices),*indices)
    size=len(indexed)*12
    # Each original vertex must round-trip bit for bit, in triangle order.
    for j in range(len(indices)):
        i,=struct.unpack_from('<H',packed,size+j*2)
        k=84+(j//3)*50+12+(j%3)*12
        assert packed[i*12:i*12+12]==b[k:k+12]
    return dict(sha256=hashlib.sha256(b).hexdigest(),count=count,n=len(indexed),
                buffer=base64.b64encode(packed).decode('ascii'))

def assemble(parts,dest):
    here=Path(__file__).resolve().parent
    files={'carrier':5984,'nest':1272,'mask':2428,'slip':12,'film':20}
    meshes={n:pack(parts/(n+'.stl'),q)for n,q in files.items()}
    s=json.loads((here/'imprint.json').read_text())
    spec={key:s[key] for key in ('layout','locator_left','locator_right','paper_marks','outer')}
    data=json.dumps(dict(meshes=meshes,spec=spec),separators=(',',':')).replace('<','\\u003c')
    text=(here/'assembly.in.html').read_text()
    for key,value in [('__SCENE__',data),('__ORBIT__',(here/'orbit.js').read_text())]:
        assert text.count(key)==1 and '</script' not in value.lower()
        text=text.replace(key,value)
    raw=text.encode()
    dest.open('xb').write(raw)
    print(dest.name,len(raw),hashlib.sha256(raw).hexdigest())
if __name__=='__main__':assemble(Path(sys.argv[1]),Path(sys.argv[2]))
