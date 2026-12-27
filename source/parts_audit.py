"""Check volumes, closed edges and nominal fits against the drawings."""
import sys,json,math,time,hashlib
from pathlib import Path
import ezdxf
import numpy as np
from collections import Counter
import make_parts as cad
from OCP.BRepAlgoAPI import BRepAlgoAPI_Common
from OCP.BRepCheck import BRepCheck_Analyzer
from OCP.BRepGProp import BRepGProp
from OCP.GProp import GProp_GProps
from OCP.STEPControl import STEPControl_Reader
from OCP.IFSelect import IFSelect_RetDone
from OCP.TopExp import TopExp_Explorer
from OCP.TopAbs import TopAbs_SOLID
from OCP.gp import gp_Pnt,gp_Vec,gp_Trsf,gp_Ax2,gp_Dir
from OCP.BRepPrimAPI import BRepPrimAPI_MakeCylinder
from OCP.BRepBuilderAPI import BRepBuilderAPI_Transform

def volume(s):
    prop=GProp_GProps()
    BRepGProp.VolumeProperties_s(s,prop)
    return prop.Mass()
def read_step(f):
    reader=STEPControl_Reader()
    assert reader.ReadFile(str(f))==IFSelect_RetDone
    assert reader.TransferRoots()==1
    s=reader.OneShape()
    assert not s.IsNull() and BRepCheck_Analyzer(s).IsValid()
    exp=TopExp_Explorer(s,TopAbs_SOLID)
    n=0
    while exp.More():n+=1;exp.Next()
    assert n==1
    return s
def read_stl(f):
    b=f.read_bytes()
    n=int.from_bytes(b[80:84],'little')
    assert 84+n*50==len(b) and n>12
    t=np.frombuffer(b,offset=84,dtype=[('n','<f4',3),('p','<f4',(3,3)),('a','<u2')])['p'].astype(float)
    assert np.isfinite(t).all()
    a,u,v=t.transpose(1,0,2)
    vol=float(np.einsum('ij,ij->',a,np.cross(u,v))/6)
    normal=np.cross(u-a,v-a)
    assert np.min(np.linalg.norm(normal,axis=1))>1e-9
    ids=np.unique(t.reshape(-1,3),axis=0,return_inverse=True)[1].reshape(-1,3)
    edges=Counter((int(x[i]),int(x[(i+1)%3]))for x in ids for i in range(3))
    defect=sum(1 for (i,j),n in edges.items()if n!=1 or edges[(j,i)]!=1)
    return dict(n=len(t),mm3=vol,broken_edges=defect,span=np.ptp(t.reshape(-1,3),axis=0).tolist())

def areas():
    face=82*54-4*4/2
    post=math.pi*1.55**2
    slot=3.1+post
    carrier=face-post-slot-4*math.pi*(1.2**2+.8**2)
    mask=face-post-slot-2*math.pi*.9**2-46*24
    margin=.25
    chamfer=4+(2-math.sqrt(2))*margin
    upper=96*68-(82+2*margin)*(54+2*margin)+chamfer**2/2-2*18*(7-margin)
    lower=96*68-2*18*(7+3)-2*math.pi*1.53**2
    return dict(carrier=carrier*1.40,mask=mask*2,nest=lower*4+upper)

def dx(f,name):
    doc=ezdxf.readfile(f)
    assert doc.units==4 and not doc.audit().errors
    el=list(doc.modelspace())
    assert all(t.dxf.layer=='CUT' for t in el)
    arcs=[t for t in el if t.dxftype()=='CIRCLE'];q=[t for t in el if t.dxftype()=='LWPOLYLINE']
    assert len(q)==(2 if name=='carrier' else 3) and len(q)+len(arcs)==len(el)
    assert all(t.closed for t in q)
    assert len(arcs)==(9 if name=='carrier' else 3)
    assert sorted((o.dxf.center[0],o.dxf.center[1],o.dxf.radius*2)for o in arcs)==sorted(cad.circles(name))
    loop=[t for t in q if any(v[-1] for v in t.get_points('xyb'))]
    assert len(loop)==1
    seg=list(loop[0].virtual_entities())
    assert [t.dxftype()for t in seg]==['LINE','ARC','LINE','ARC']
    for i in [1,3]:assert abs(seg[i].dxf.radius-1.55)<1e-6
    assert abs(seg[1].dxf.center.x-77.)<1e-6 and abs(seg[3].dxf.center.x-76.)<1e-6
    return len(arcs)+len(q)
def offset(s,x,y,z):
    t=gp_Trsf();t.SetTranslation(gp_Vec(x,y,z))
    return BRepBuilderAPI_Transform(s,t,True).Shape()
def common(a,b):
    result=BRepAlgoAPI_Common(a,b);assert result.IsDone()
    return abs(volume(result.Shape()))

def check(out):
    out.mkdir();folder=out/'parts'
    cad.build(folder)
    expected=areas();summary={}
    solid={}
    for name,mm3 in expected.items():
        obj=solid[name]=read_step(folder/(name+'.step'))
        stl=read_stl(folder/(name+'.stl'))
        step=volume(obj)
        summary[name]=dict(step_mm3=step,stl=stl,analytic_mm3=mm3,step_error=abs(step-mm3),stl_error=abs(stl['mm3']-mm3)/mm3)
        if name!='nest':summary[name]['paths']=dx(folder/(name+'.dxf'),name)
    a,b,c=solid.values()
    post=lambda x:BRepPrimAPI_MakeCylinder(gp_Ax2(gp_Pnt(x,27,-4),gp_Dir(0,0,1)),1.5,10).Shape()
    gauges=[a,b,c,post(5.5),post(76.5)]
    collision=[common(x,y)for i,x in enumerate(gauges) for y in gauges[i+1:]]
    # Check the 0.10 slip under the marking stencil. See layers.py for the film.
    paper=cad.extrude([(11,9),(71,9),(71,45),(11,45)],1.4,.10)
    collision.extend(common(x,paper)for x in gauges)
    # Probe envelope must stay inside paper and outside all pencil marks.
    count=0
    for _,x,y,d in cad.S['layout']:
        assert min(x-11,71-x,y-9,45-y)>d/2+3
        assert all(math.hypot(u-x,v-y)>(d/2+4.)for _,u,v in cad.S['paper_marks'])
        count+=1
    # Positive control: the slide should accommodate 0.4 mm pitch error but a 0.65 mm error must bind.
    play=common(a,post(76.9))
    hard=common(a,post(77.15))
    wrong=common(offset(a,-.30,0,0),c)
    metrics=dict(solids=len(summary),paths=sum(i.get('paths',0)for i in summary.values()),broken_edges=sum(d['stl']['broken_edges']for d in summary.values()),
        max_step_error=max(i['step_error']for i in summary.values()),max_stl_error=max(i['stl_error']for i in summary.values()),
        interference=max(collision+[play]),binding=hard,lip_collision=wrong,targets=count)
    files={i.name:hashlib.sha256(i.read_bytes()).hexdigest()for i in sorted(folder.iterdir())}
    with (out/'result.json').open('x')as f:json.dump(dict(metrics=metrics,terminal=True,summary=summary,files=files,collisions=collision),f,indent=2,allow_nan=False)
def preflight():
    assert cad.S['width']==82 and cad.S['height']==54
    assert all(v>0 for v in areas().values())
    assert abs(volume(cad.capsule(0,1))-(math.pi*1.55**2+3.1))<1e-6
    assert len(cad.S['layout'])==12
    print('OCCT cylinder slot, fixed dimensions and operators ready')
if __name__=='__main__':
    if sys.argv[1]=='preflight':preflight()
    else:check(Path(sys.argv[1]))
