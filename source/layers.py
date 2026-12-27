"""Cut two consumables for the supplied example and check the three nominal stacks.
Use: python layers.py PATH_TO_PARTS NEW_DIRECTORY
The disposable layers share the carrier origin. Units are millimetres.
"""
from pathlib import Path
import csv, math, hashlib, json, sys, itertools
import struct
from collections import Counter
import ezdxf
from OCP.BRepPrimAPI import BRepPrimAPI_MakeCylinder
from OCP.gp import gp_Ax2, gp_Dir, gp_Pnt
import make_parts as cad
import parts_audit as audit

SLIP=cad.rectangle(cad.S['paper'])
FILM=[(13,11),(62.6,11),(69,17.4),(69,43),(19.4,43),(13,36.6)]
OUTER=cad.rectangle((13,11,56,32))
LAYERS={'slip':(SLIP,1.40,.10),'film':(FILM,1.50,.10)}
STAGES={'mark':['nest','post_a','post_b','carrier','slip','mask'],
        'press':['carrier','slip','film'],
        'photo':['nest','post_a','post_b','carrier','slip']}

def preflight():
    audit.preflight()
    assert cad.S['paper']==[11,9,60,36] and cad.S['plate']==1.4
    assert [i[1:] for i in cad.S['paper_marks']]==[[15,41],[67,13]]
    assert audit.volume(cad.extrude(SLIP,1.4,.1))>215.99
    assert min(edge(SLIP,x,y) for _,x,y in cad.S['paper_marks'])==4
    assert edge(OUTER,15,41)==2

def edge(poly,x,y):
    # Signed distance to the nearest inward-facing support line of a convex cut.
    return min(((b-u)*(y-v)-(c-v)*(x-u))/math.hypot(b-u,c-v)
               for (u,v),(b,c) in zip(poly,poly[1:]+poly[:1]))

def cut_file(f,p):
    doc=ezdxf.new("R2010")
    doc.units=ezdxf.units.MM
    doc.header['$MEASUREMENT']=1
    doc.layers.add('CUT',color=7)
    doc.modelspace().add_lwpolyline(p,close=True,dxfattribs={'layer':'CUT'})
    doc.saveas(f)
    check=ezdxf.readfile(f)
    ring,=check.modelspace()
    assert not check.audit().errors and check.units==4 and ring.closed and ring.dxf.layer=='CUT'
    assert all(a==b for a,b in zip(list(ring.get_points("xy")),p,strict=True))

def move(dx,dy,deg):
    angle=math.radians(deg);a=math.cos(angle);b=math.sin(angle)
    return [(41+dx+(x-41)*a-(y-27)*b,27+dy+(x-41)*b+(y-27)*a)for x,y in FILM]

def room(ring):
    # Allow 0.30 mm around each nominal pencil dot. For the example targets,
    # cover the 2.12 mm search radius plus a 0.60 mm contact radius.
    targets=min(edge(ring,x,y)-2.72 for _,x,y,d in cad.S["layout"])
    marks=min(-edge(ring,x,y)-1.20 for _,x,y in cad.S["paper_marks"])
    return targets,marks

def series(angles,rotations):
    rows=[]
    for a in angles:
        for spin in rotations:
            r=math.radians(a)
            x,y=.25*math.cos(r),.25*math.sin(r)
            cover,gap=room(move(x,y,spin))
            rows.append(dict(bearing=a,angle=spin,x=x,y=y,cover=cover,gap=gap))
    return rows

def mesh_volume(src,points,z,h):
    raw=src.read_bytes()
    count,=struct.unpack_from('<I',raw,80)
    # An extruded n-sided convex cut has two (n-2)-triangle caps and n walls.
    assert count==4*len(points)-4 and len(raw)==84+50*count
    corners={(round(x,4),round(y,4),round(t,4))for x,y in points for t in (z,z+h)}
    edges=Counter();total=0.
    for i in range(count):
        tri=[struct.unpack_from('<3f',raw,84+50*i+12+12*j) for j in range(3)]
        assert all(tuple(round(v,4)for v in q) in corners for q in tri) and len(set(tri))==3
        edges.update(zip(tri,tri[1:]+tri[:1]))
        (a,b,c),(d,e,f),(g,k,m)=tri
        total+=a*(e*m-f*k)-b*(d*m-f*g)+c*(d*k-e*g)
    assert all(edges[(u,v)]==edges[(v,u)]==1 for u,v in edges)
    return total/6

def build(root,out):
    preflight()
    out.mkdir()
    parts=out/'layers';parts.mkdir()
    objects={p:audit.read_step(root/(p+'.step')) for p in ('mask','carrier','nest')}
    table=list(csv.reader((root/'sample.csv').open()))
    assert table[1:]==[[str(q)for q in row] for row in cad.S["layout"]]
    for p,(points,z,h)in LAYERS.items():
        primitive=cad.extrude(points,z,h)
        cad.write_solid(parts/p,primitive)
        cut_file(parts/(p+'.dxf'),points)
        objects[p]=audit.read_step(parts/(p+'.step'))
        analytic={'slip':216.,'film':(56*32-6.4**2)*.1}[p]
        assert abs(audit.volume(objects[p])-analytic)<1e-6
        assert abs(mesh_volume(parts/(p+'.stl'),points,z,h)-analytic)<.001
    for key,d in [('post_a','locator_left'),('post_b','locator_right')]:
        x,y=cad.S[d]
        axis=gp_Ax2(gp_Pnt(x,y,-4),gp_Dir(0,0,1))
        objects[key]=BRepPrimAPI_MakeCylinder(axis,1.5,10.).Shape()
    pairs=sorted(set(pair for names in STAGES.values()for pair in itertools.combinations(sorted(names),2)))
    checks=[dict(parts=[i,j],mm3=audit.common(objects[i],objects[j])) for i,j in pairs]
    nominal=room(FILM)
    negative=room(OUTER)
    lead=series(range(0,360,45),[0.])
    go=(max(t["mm3"] for t in checks)<1e-6 and min(nominal)>.45 and negative[1]<-1.
        and min(t["cover"]for t in lead)>2.8 and min(t["gap"]for t in lead)>.23)
    rest=series([3.75+7.5*i for i in range(48)],[-.25,.25]) if go else []
    all_rows=lead+rest
    metrics=dict(paths=2,stages=len(STAGES),pairs=len(pairs),interference=max(t["mm3"]for t in checks),
                 poses=len(all_rows),negative=negative[1],min_margin=min(t["cover"]for t in all_rows),
                 min_gap=min(t["gap"]for t in all_rows),nominal=round(1.40+.10+.10,2))
    files={f.name:hashlib.sha256(f.read_bytes()).hexdigest() for f in parts.iterdir()}
    data=dict(terminal=True,metrics=metrics,arrangements=STAGES,collision=checks,poses=all_rows,
              nominal=nominal,control=negative,continued=go,files=files)
    (out/'result.json').write_text(json.dumps(data,indent=2,allow_nan=False))
    print(metrics)
if __name__=="__main__":
    if sys.argv[1]=='preflight':preflight()
    else:build(Path(sys.argv[1]),Path(sys.argv[2]))
