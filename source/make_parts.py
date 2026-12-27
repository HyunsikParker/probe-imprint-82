"""Solids and cutting profiles for a removable, unpowered contact gauge. Dimensions in mm."""
from pathlib import Path
import csv
import json
import math
import sys
import ezdxf
from OCP.gp import gp_Pnt, gp_Vec, gp_Ax2, gp_Dir
from OCP.BRepBuilderAPI import (BRepBuilderAPI_MakePolygon, BRepBuilderAPI_MakeFace,
    BRepBuilderAPI_MakeEdge, BRepBuilderAPI_MakeWire)
from OCP.GC import GC_MakeArcOfCircle
from OCP.BRepPrimAPI import BRepPrimAPI_MakePrism, BRepPrimAPI_MakeCylinder, BRepPrimAPI_MakeBox
from OCP.BRepAlgoAPI import BRepAlgoAPI_Cut
from OCP.BRepCheck import BRepCheck_Analyzer
from OCP.BRepMesh import BRepMesh_IncrementalMesh
from OCP.STEPControl import STEPControl_Writer, STEPControl_AsIs
from OCP.IFSelect import IFSelect_RetDone
from OCP.StlAPI import StlAPI_Writer

HERE=Path(__file__).resolve().parent
S=json.loads((HERE/'imprint.json').read_text())
W,H=S['width'],S['height']

def outline(margin=0.):
    # Offset the cut corner perpendicular to its edge.
    c=S['clip']+(1.-math.sqrt(2))*margin
    return [(-margin,-margin),(W+margin,-margin),(W+margin,H+margin),(c,H+margin),(-margin,H-c)]

def rectangle(q):
    x,y,w,h=q
    return [(x,y),(x+w,y),(x+w,y+h),(x,y+h)]

def circles(name):
    left=(*S['locator_left'],S['bore'])
    if name=='carrier':
        return [left]+[(x,y,S['outer_dia']) for _,x,y in S['outer']]+[(x,y,S['check_dia']) for _,x,y in S['checks']]
    if name=='mask':
        return [left]+[(x,y,S['mark_dia']) for _,x,y in S['paper_marks']]
    if name=='nest':
        return [(*S[key],S['post_hole']) for key in ('locator_left','locator_right')]
    raise ValueError(name)

def slot():
    x,y=S['locator_right']
    r=S['bore']/2
    d=S['slot_length']/2-r
    if d<=0: raise ValueError('slot must exceed bore diameter')
    return [(x-d,y-r),(x+d,y-r),(x+d,y+r),(x-d,y+r)],r

def cut(solid,tool):
    op=BRepAlgoAPI_Cut(solid,tool)
    if not op.IsDone() or op.Shape().IsNull():raise RuntimeError('incomplete subtraction')
    return op.Shape()

def extrude(points,z,h):
    poly=BRepBuilderAPI_MakePolygon()
    for x,y in points:poly.Add(gp_Pnt(x,y,z))
    poly.Close()
    return BRepPrimAPI_MakePrism(BRepBuilderAPI_MakeFace(poly.Wire()).Face(),gp_Vec(0,0,h)).Shape()

def capsule(z,h):
    P,r=slot()
    p=[gp_Pnt(x,y,z)for x,y in P]
    wire=BRepBuilderAPI_MakeWire()
    for i,j,d in [(0,1,1),(2,3,-1)]:
        wire.Add(BRepBuilderAPI_MakeEdge(p[i],p[j]).Edge())
        q=gp_Pnt(p[j].X()+d*r,S['locator_right'][1],z)
        arc=GC_MakeArcOfCircle(p[j],q,p[(j+1)%4]).Value()
        wire.Add(BRepBuilderAPI_MakeEdge(arc).Edge())
    face=BRepBuilderAPI_MakeFace(wire.Wire()).Face()
    return BRepPrimAPI_MakePrism(face,gp_Vec(0,0,h)).Shape()

def sheet(name):
    z=0 if name=='carrier' else S['plate']+.10
    h=S['plate'] if name=='carrier' else S['stencil']
    body=extrude(outline(),z,h)
    body=cut(body,capsule(z-1,h+2))
    if name=='mask':
        body=cut(body,extrude(rectangle(S['window']),z-1,h+2))
    return body

def nest():
    m=S['stand_margin'];b=S['stand_base'];lip=S['lip']
    under=gp_Pnt(-m,-m,-b)
    s=BRepPrimAPI_MakeBox(under,W+2*m,H+2*m,b+lip).Shape()
    s=cut(s,extrude(outline(S['fit']),0.,lip+1.))
    w=S['notch_width'];d=S['notch_depth']
    for y in (-m-1,H-d):
        s=cut(s,extrude(rectangle(((W-w)/2,y,w,m+d+1)),-b-1,b+lip+2))
    return s

def solid(name):
    obj=nest() if name=='nest' else sheet(name)
    for x,y,d in circles(name):
        axis=gp_Ax2(gp_Pnt(x,y,-10.),gp_Dir(0.,0.,1.))
        obj=cut(obj,BRepPrimAPI_MakeCylinder(axis,d/2,20.).Shape())
    if not BRepCheck_Analyzer(obj).IsValid():raise ValueError(name+' is not a valid solid')
    return obj

def dxf(path,name):
    doc=ezdxf.new('R2010')
    doc.units=ezdxf.units.MM
    doc.header['$MEASUREMENT']=1
    doc.layers.add('CUT',color=7)
    msp=doc.modelspace()
    attr={'layer':'CUT'}
    msp.add_lwpolyline(outline(),close=True,dxfattribs=attr)
    if name=='mask':msp.add_lwpolyline(rectangle(S['window']),close=True,dxfattribs=attr)
    for x,y,d in circles(name):msp.add_circle((x,y),d/2,dxfattribs=attr)
    corners,r=slot()
    msp.add_lwpolyline([(x,y,b)for (x,y),b in zip(corners,[0.,1.,0.,1.])],format='xyb',close=True,dxfattribs=attr)
    doc.saveas(path)

def write_solid(path,obj):
    writer=STEPControl_Writer()
    if writer.Transfer(obj,STEPControl_AsIs)!=IFSelect_RetDone:raise ValueError('STEP transfer')
    if writer.Write(str(path.with_suffix('.step')))!=IFSelect_RetDone:raise ValueError('STEP output')
    mesh=BRepMesh_IncrementalMesh(obj,.008,False,.085,False)
    if not mesh.IsDone():raise ValueError('tessellation')
    stl=StlAPI_Writer()
    stl.ASCIIMode=False
    if not stl.Write(obj,str(path.with_suffix('.stl'))):raise ValueError('STL output')

def build(out):
    out=Path(out);out.mkdir(parents=True,exist_ok=False)
    for name in ['carrier','mask','nest']:
        write_solid(out/name,solid(name))
        if name!='nest':dxf(out/(name+'.dxf'),name)
    with (out/'sample.csv').open('x',newline='')as f:
        writer=csv.writer(f)
        writer.writerow(['id','x_mm','y_mm','pad_diameter_mm'])
        writer.writerows(S['layout'])

if __name__=='__main__':
    if len(sys.argv)!=2:raise SystemExit('Usage: python make_parts.py NEW_DIRECTORY')
    build(sys.argv[1])
