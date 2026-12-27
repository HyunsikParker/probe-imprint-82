"""Project two engineering views from the same CAD coordinates, CSV and slip trial."""
from pathlib import Path
from reportlab.pdfgen.canvas import Canvas
from reportlab.pdfbase import pdfmetrics as pm
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.colors import HexColor
import os,sys,csv,math,json,subprocess
here=Path(__file__).resolve().parent
samples=here.parent/'evidence'
out=Path(sys.argv[1]);out.mkdir()
s=json.loads((here/'imprint.json').read_bytes())
fonts=Path(sys.argv[2])
for k,f in [('text','WorkSans-Regular'),('bold','WorkSans-Bold'),('mono','IBMPlexMono-Regular'),('num','IBMPlexMono-Bold')]:
    pm.registerFont(TTFont(k,fonts/(f+'.ttf')))
ink='#102238';ink2='#334858';label='#415665';blue='#193F9E';pale='#DDE6FF';red='#AC2D11';white='#ffffff';line='#BCCBCE';slate='#8597A4';base='#F7F7F2'
strings=[]
def paint(fill,stroke,w,d=()):
    if fill:c.setFillColor(HexColor(fill))
    if stroke:c.setStrokeColor(HexColor(stroke))
    c.setDash(d);c.setLineWidth(w)
def put(x,y,t,font='text',size=26,col=ink,align=0,width=1400):
    span=pm.stringWidth(t,font,size)
    assert span<=width and 0<x-span*align and x+span*(1-align)<1600 and 0<y<1000-size,(t,span,x,y)
    paint(col,None,1)
    c.setFont(font,size);c.drawString(x-span*align,y,t);strings.append((name,t,round(x,2),round(y,2)))
def rule(x,y,a,b,col=ink,w=2,d=()):
    paint(None,col,w,d);c.line(x,y,a,b)
def dot(x,y,r,f=None,stroke=None,w=1.6,d=()):
    paint(f,stroke,w,d);c.circle(x,y,r,int(bool(stroke)),int(bool(f)))
def poly(ps,f=None,stroke=ink,w=2.0,d=()):
    paint(f,stroke,w,d)
    path=c.beginPath();path.moveTo(*ps[0])
    for p in ps[1:]:path.lineTo(*p)
    if f:path.close()
    c.drawPath(path,stroke=int(bool(stroke)),fill=int(bool(f)))
def cross(x,y,r,stroke=ink,w=1.8):
    rule(x-r,y,x+r,y,stroke,w);rule(x,y-r,x,y+r,stroke,w)
def start(n,title,bottom,right):
    global c,name
    name=n
    c=Canvas(str(out/(n+'.pdf')),pagesize=(1600,1000),invariant=1)
    c.setTitle(title);c.setAuthor('Probe Imprint 82');c.setCreator('Probe Imprint 82')
    paint(base,None,1);c.rect(0,0,1600,1000,0,1)
    put(78,858,title,'bold',79,ink,width=1390)
    put(80,799,bottom,'text',34,ink2,width=1435)
    rule(80,95,1520,95,slate,1.5)
    put(80,47,'PROBE IMPRINT 82     /     DESIGN STUDY','num',22,ink2)
    put(1520,47,right,'mono',22,ink2,1)
def end():
    c.showPage();c.save()
    subprocess.run(['pdftoppm','-singlefile','-png','-r','72',str(out/(name+'.pdf')),str(out/name)],check=True)
    assert (out/(name+'.png')).stat().st_size<5000000

def draw_plate(x,y,k,trial=False):
    def xy(a,b):return x+k*a,y+k*b
    def outline(z):
        return [(x+k*i,y+k*j+z) for i,j in [(0,0),(82,0),(82,54),(4,54),(0,50)]]
    poly(outline(-8),ink,ink,2);poly(outline(0),'#E3EAEB',ink,3)
    px,py,w,h=s['paper']
    paint(white,line,2)
    c.rect(*xy(px,py),k*w,k*h,1,1)
    if not trial:
        for i in range(5,60,5):rule(*xy(px+i,py),*xy(px+i,py+h),'#E2E8EF',1)
        for i in range(5,36,5):rule(*xy(px,py+i),*xy(px+w,py+i),'#E2E8EF',1)
    for name,d in [('outer',s['outer_dia']),('checks',s['check_dia'])]:
        for z,a,b in s[name]:dot(*xy(a,b),k*d*.5,ink)
    dot(*xy(*s['locator_left']),s['bore']*.5*k,base,ink2,2)
    a,b=s['locator_right'];d=s['bore'];L=s['slot_length']
    paint(base,ink2,2);c.roundRect(*xy(a-L/2,b-d/2),L*k,d*k,k*d/2,1,1)
    for z,a,b in s['paper_marks']:
        m,n=xy(a,b)
        if trial:
            dot(*xy(a+.68,b-.36),k*.75,ink)
            dot(m,n,k*.75,None,red,2.35,(4,3))
        else:dot(m,n,k*.75,ink)
        put(m+(35 if z=='J'else -51 if trial else -33),n-7,z,'num',23,ink2,.5)
    return xy

def first():
    start('contact-map','Probe Imprint 82','Check pin alignment with a paper impression.','SYNTHETIC READING    /    mm')
    x,y,k=85,147,11.0
    rows=list(csv.DictReader((samples/'shifted-pin.csv').open()))
    xy=draw_plate(x,y,k)
    for row,(pid,a,b,d) in zip(rows,s['layout'],strict=True):
        assert pid==row['id'] and row['input']=='synthetic_shift'
        m,n=xy(a,b)
        tx,ty=(float(row[q])for q in ('dx_mm','dy_mm'))
        if pid=='P03':chosen=(row,m,n,tx,ty)
        dot(m,n,k*d/2,pale,blue,2.65)
        dot(*xy(a+tx,b+ty),k*.2,red if pid=='P03' else ink,None)
    row,m,n,tx,ty=chosen
    assert row['result']=='overhang'
    dot(m,n,33,None,blue,3.75)
    put(m,n-66,'P03','num',26,blue,.5)
    poly([(m+24,n+24),(m+145,648),(1031,648),(1111,591)],None,blue,2.7)
    dot(1111,591,4,blue)
    a,b=1217,538;unit=116
    dot(a,b,unit,pale,blue,4)
    u,v=a+tx*unit,b+ty*unit
    rule(a-159,b,1507,b,slate,1.7,(7,6));rule(a,b-143,a,b+143,slate,1.7,(7,6))
    rule(a,b,u,v,red,3.4);cross(a,b,10,ink,2.2);dot(u,v,unit*.2,white,red,5);dot(u,v,4.5,red)
    put(1217,705,'PAD Ø 2.00','num',23,blue,.5)
    rule(u+4,v+25,u+21,v+85,red,2.1)
    put(1494,662,'TIP Ø 0.40','num',22,red,1)
    put(1278,323,'P03    /    EDGE MARGIN','num',24,ink2,.5)
    put(1278,226,'−0.62 mm','bold',74,red,.5)
    put(1278,174,'Tip overhangs the pad','text',27,ink,.5)
    end()

def second():
    start('paper-slip','Did the paper move?','The dashed circle shows where the pencil mark belongs.','CAMERA CARD    /    LOWER PATTERN')
    x,y,k=85,147,11.0
    xy=draw_plate(x,y,k,True)
    dx,dy=.68,-.36
    for z,a,b,_ in s['layout']:dot(*xy(a+dx,b+dy),.28*k,ink)
    a,b=xy(67,13)
    dot(a,b,32,None,red,3)
    poly([(a+32,b),(948,b),(1070,453),(1146,498)],None,red,2.8)
    dot(1146,498,4,red)
    put(1276,704,'PAPER MARK K','num',27,ink,.5)
    a,b=1214,555;k=119
    dot(a+dx*k,b+dy*k,.75*k,ink,None)
    dot(a,b,.75*k,None,red,4,(9,7))
    cross(a,b,10,red,4)
    cross(a+dx*k,b+dy*k,10,white,3.5)
    put(1274,366,'0.68 mm right, 0.36 mm down','text',27,ink,.5)
    put(1274,256,'All 12 blocked','bold',60,red,.5)
    put(1274,198,'Refit the slip. Make a fresh impression.','text',22,ink,.5)
    end()
first();second()
(out/'labels.json').write_text(json.dumps(strings,ensure_ascii=False,indent=2))
