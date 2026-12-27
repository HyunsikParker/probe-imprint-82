"""Engineering plates in millimetres. Run: python drawings.py NEW_DIRECTORY FONT_DIRECTORY"""
from pathlib import Path
import json,sys,os,math,textwrap
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
here=Path(__file__).resolve().parent
S=json.loads((here/'imprint.json').read_bytes())
fonts=Path(sys.argv[2])
for key,f in [('plain','WorkSans-Regular'),('bold','WorkSans-Bold'),('mono','IBMPlexMono-Regular'),('code','IBMPlexMono-Bold')]:
    pdfmetrics.registerFont(TTFont(key,fonts/(f+'.ttf')))
ink=.09
mid=.32
grey=.65
pale=.93
log=[]
def begin(file,title,w=297,h=210):
    global c,width,height
    width=w;height=h
    c=Canvas(str(file),pagesize=(w*mm,h*mm),invariant=1,pageCompression=1)
    c.setCreator('Probe Imprint 82')
    c.setAuthor('Probe Imprint 82')
    c.setTitle(title)
    c.setSubject('Offline inspection of a removable probe impression')
def put(x,y,s,size=9,font='plain',shade=ink,align='left',limit=270):
    s=str(s)
    n=pdfmetrics.stringWidth(s,font,size)/mm
    start=x-n*dict(left=0,center=.5,right=1)[align]
    assert n<=limit+.12 and min(start,width-start-n,y,height-y-size/mm)>=4.5, (s[:100],x,y,n,limit)
    log.append((c.getPageNumber(),s,round(start,2),round(y,2),round(n,2),size))
    c.setFont(font,size)
    c.setFillGray(shade);c.drawString(start*mm,y*mm,s)
def para(x,y,s,span=72,size=9.8,lead=4.85,font='plain',shade=ink):
    a=''
    for t in str(s).split():
        if pdfmetrics.stringWidth((a+' '+t).strip(),font,size)>span*mm:
            put(x,y,a,size,font,shade,limit=span);a='';y-=lead
        a=(a+' '+t).strip()
    if a:put(x,y,a,size,font,shade,limit=span)
    return y-lead
def rule(x1,y1,x2,y2,w=.23,g=ink,dash=False):
    c.setStrokeGray(g);c.setLineWidth(w*mm);c.setDash([3,2]if dash else [])
    c.line(x1*mm,y1*mm,x2*mm,y2*mm)
    c.setDash([])
def poly(points,fill=1,g=ink,w=.31,broken=False):
    path=c.beginPath();path.moveTo(*(mm*t for t in points[0]))
    for pt in points[1:]:path.lineTo(*(mm*t for t in pt))
    path.close()
    c.setLineWidth(w*mm);c.setStrokeGray(g)
    if fill!=None:c.setFillGray(fill)
    c.setDash([3,2] if broken else [])
    c.drawPath(path,stroke=1,fill=int(fill!=None));c.setDash([])
def dot(x,y,d,fill=1,w=.28,g=ink):
    c.setFillGray(fill);c.setStrokeGray(g);c.setLineWidth(max(.05,w)*mm)
    c.circle(mm*x,mm*y,mm*d/2,stroke=int(w>0),fill=1)
def cross(x,y,r=1.4):
    rule(x-r,y,x+r,y,.12,mid);rule(x,y-r,x,y+r,.12,mid)
def box(x,y,w,h):
    return [(x,y),(x+w,y),(x+w,y+h),(x,y+h)]
def outline(m=0.):
    a=4+(1-math.sqrt(2))*m
    return [(-m,-m),(82+m,-m),(82+m,54+m),(a,54+m),(-m,54-a)]
def slot():
    return [(x+1.55*math.cos(math.radians(t)),27+1.55*math.sin(math.radians(t)))
      for x,start in [(77,-90),(76,90)] for t in range(start,start+181,6)]
def dim(x1,y1,x2,y2,q,label=None):
    # q offsets the dimension above a horizontal pair or left of a vertical pair.
    L=math.hypot(x2-x1,y2-y1);dx=(x2-x1)/L;dy=(y2-y1)/L
    assert x2>=x1 and y2>=y1
    s=-1 if q<0 else 1
    for x,y,j in [(x1,y1,1),(x2,y2,-1)]:
        rule(x-dy*s*.9,y+dx*s*.9,x-dy*(q+1.4*s),y+dx*(q+1.4*s),.15,mid)
        a,b=x-dy*q,y+dx*q
        poly([(a,b),(a+j*dx*2.15-.38*dy,b+j*dy*2.15+.38*dx),(a+j*dx*2.15+.38*dy,b+j*dy*2.15-.38*dx)],ink,ink,.1)
    rule(x1-dy*q,y1+dx*q,x2-dy*q,y2+dx*q,.17)
    c.saveState();c.translate(mm*((x1+x2)/2-dy*q),mm*((y1+y2)/2+dx*q))
    c.rotate(math.degrees(math.atan2(dy,dx)))
    text=str(label) if label is not None else ('%g'%L)
    c.setFillGray(ink);c.setFont('mono',8.5);c.drawCentredString(0,1.3*mm,text)
    c.restoreState()
def banner(i,title,part,scale):
    put(14,195,'PROBE IMPRINT 82',10,'code')
    put(75,195,part,9,'mono',mid)
    put(283,195,'MECHANICAL  /  A    '+str(i).zfill(2)+' : 05',9,'code',align='right')
    rule(14,191.5,283,191.5,.55)
    put(14,177,title,24,'bold',limit=210)
    put(283,178,scale,9.1,'mono',align='right')
    rule(14,171,283,171,.21,mid)
    rule(14,15,283,15,.3,ink)
    put(14,9,'NOMINAL DIMENSIONS  /  mm',8,'mono',mid)
    put(283,9,'DESIGN STUDY     •     CHECK AGAINST YOUR FIXTURE',8,'mono',mid,'right')
def cap(x,y,s):
    put(x,y,s,9.1,'code',limit=100)
def col(x,y,head,text,span=74):
    cap(x,y,head)
    return para(x,y-6.4,text,span)-4.
def table(x,top,headers,rows,dx=(0,35,60,76),rowh=6.35,span=77):
    for i,row in enumerate([headers]+rows):
        y=top-rowh*i
        for j,t in enumerate(row):put(x+dx[j],y,t,8.1,'code' if not i else 'mono',ink,('left' if j==0 else 'right'))
        rule(x,y-1.85,x+span,y-1.85,.28 if not i else .12,ink if not i else grey)
    return y-9


def camera_face(x,y,slip):
    # The outline is outside every marker search window.
    poly([(x+i,y+j) for i,j in outline()],1,mid,.15)
    for k,d in [('outer',2.4),('checks',1.6)]:
        for _,a,b in S[k]:dot(x+a,y+b,d,0.,0)
    dx,dy=(.68,-.36) if slip else (0.,0.)
    for _,a,b in S['paper_marks']:dot(x+a+dx,y+b+dy,1.5,0.,0)
    for pid,a,b,_ in S['layout']:
        if not slip and pid=='P06':continue
        x0,y0=x+a+dx,y+b+dy
        if not slip and pid=='P05':
            for t in (-.83,.83):dot(x0+t,y0,.56,0.,0)
        else:
            u,v=(0.,0.) if slip else {'P03':(1.37,.18),'P07':(.95,.10)}.get(pid,(.08,-.07))
            dot(x0+u,y0+v,.56,0.,0)
def camera(file):
    begin(file,'Probe Imprint 82 | Two camera checks',210,297)
    put(15,281,'PROBE IMPRINT 82   /   CAMERA CHECK',9.1,'code')
    put(195,281,'A4     1 : 1',9.1,'mono',mid,'right')
    rule(15,277,195,277,.48)
    put(15,263,'Read a mark before you build',23,'bold')
    para(15,254,'Print at actual size on white paper. Measure the 100 mm line at the bottom. Photograph one outline at a time, straight on, with all four corners visible. Fill the frame. Use the sample setup in the offline reader.',179,10.5,5.3)
    camera_face(19,175,False)
    camera_face(19,87,True)
    cap(115,226,'01   ONE SHIFTED PIN')
    y=para(115,218,'Open the top photo. Select the four largest dots clockwise, starting next to the clipped corner. Choose Read marks.',79,10.1,5.2)
    y=para(115,y-3.4,'Look for Overhang at P03 and Border at P07. P05 has two marks and P06 is blank. Both should show Unread.',79,10.1,5.2)
    assert y>=171
    cap(115,138,'02   THE PAPER MOVED')
    y=para(115,130,'Open the lower photo. The corner and check holes stayed in place. The two paper marks moved 0.68 mm right and 0.36 mm down with every pin mark.',79,10.1,5.2)
    y=para(115,y-3.4,'The reader should block all 12 results. If it reports a fit, check which photo you opened and which corners you selected.',79,10.1,5.2)
    assert y>=82
    for tag,y in [('01    CONTACT PATTERN',164),('02    REGISTRATION FAULT',76)]:
        put(60,y,tag,8.2,'mono',mid,'center')
    rule(15,65,195,65,.24)
    cap(15,57,'IF THE MARKS LOOK DIFFERENT')
    para(15,49,'Check the print scale, focus and glare. After registration, choose Impression to inspect the marks. These two printed patterns test the reading procedure. Check the gauge against a known reference before using it on a fixture.',178,10,5.1)
    rule(15,23,115,23,.4)
    for t in range(0,101,10):
        u=15+t
        rule(u,20.5 if t%50==0 else 22,u,26 if t%50==0 else 24.5,.26)
        if t%50==0:put(u,15,t,8,'mono',mid,'center')
    put(124,21.8,'100 mm',8.5,'code')
    put(195,14,'SYNTHETIC MARKS',8.2,'mono',mid,'right')
    c.showPage();c.save()


def nest_plan():
    return [(-7,-7),(32,-7),(32,3),(50,3),(50,-7),(89,-7),
            (89,61),(50,61),(50,51),(32,51),(32,61),(-7,61)]
def overview():
    banner(1,'Probe Imprint 82','CONTACT GAUGE','EXPLODED VIEW   /   NTS')
    def pt(x,y,z):return (66+1.18*x-.70*y,43+.29*x+.39*y+z)
    def face(points,z,fill=1.,w=.32):
        poly([pt(x,y,z)for x,y in points],fill,ink,w)
    def stack(points,z,height):
        for start,end in zip(points,points[1:]+points[:1]):
            if pt(*start,z)[0] < pt(*end,z)[0]:
                poly([pt(*start,z),pt(*end,z),pt(*end,z+height),pt(*start,z+height)],.82,ink,.25)
        face(points,z+height)
    def circle(u,v,d,z,fill=ink):
        face([(u+d*.5*math.cos(t*math.pi/20),v+d*.5*math.sin(t*math.pi/20))for t in range(40)],z,fill,.12)
    def tag(x,y,z,n,delta):
        a,b=pt(x,y,z)
        u,v=176,b+delta
        rule(a,b,u,v,.19,mid)
        dot(a,b,1.1,ink,0)
        put(u+2,v-1,n,8.6,'code')
    stack(nest_plan(),-4,5)
    face(outline(.25),1,.83,.18)
    for x in (5.5,76.5):circle(x,27,3.06,1)
    for y in (-7,51):face(box(32,y,18,10),1,1,.17)
    tag(87,20,1,'04',-16)
    for z in (26,72):
        if z==72:
            face(box(11,9,60,36),49,.94,.22)
            for _,a,b in S['paper_marks']:circle(a,b,1.5,49)
            tag(70,13,49,'03',-9)
        h=1.4 if z==26 else 2
        stack(outline(),z,h)
        top=z+h
        face(slot(),top,ink,.14);circle(5.5,27,3.1,top)
        if z==26:
            for key,d in [('outer',2.4),('checks',1.6)]:
                for _,a,b in S[key]:circle(a,b,d,top)
            tag(81,18,top,'02',-12)
        else:
            # A clear opening. Continue the exploded construction through the cut.
            face(box(18,15,46,24),top,.95,.32)
            face(box(18,15,46,24),top-.65,1,.19)
            for _,a,b in S['paper_marks']:circle(a,b,1.8,top)
            tag(81,18,top,'01',-2)
    rule(195,28,195,161,.18,grey)
    x=202
    y=col(x,160,'01   PENCIL STENCIL','Use the two small holes to mark the slip. Lift the stencil off before the impression.',80)
    y=col(x,y-3,'02   CARRIER','The contact face points up. The round hole locates the plate. The slot allows for a small difference in pin spacing.',80)
    y=col(x,y-3,'03   PAPER','Tape down a fresh white slip. Add a separate transfer film, coated face toward the paper. Keep the same slip in place for the photo.',80)
    y=col(x,y-3,'04   DESK NEST','Use the dark base and two removable dowels at the desk. Only the carrier, slip and transfer film go into the fixture.',80)
    assert y>28,y
    put(17,28,'CONTACT FACE UP    /    CLIPPED CORNER AT UPPER LEFT IN PLAN',8.3,'mono',mid)
    put(17,22,'The desk dowels, tape and transfer film are omitted from this view.',9,'plain',mid)
    c.showPage()


def face_page(mask):
    i=3 if mask else 2
    banner(i,'Pencil stencil' if mask else 'Contact carrier',
           'PART 01    /    MASK.STEP' if mask else 'PART 02    /    CARRIER.STEP','PLAN  2 : 1    /    +Z')
    u,v=25,44
    def p(x,y):return u+2*x,v+2*y
    def shape(a,fill=1.,line=.36,dashed=False):
        poly([p(*z)for z in a],fill,ink,line,dashed)
    shape(outline())
    dim(*p(0,54),*p(82,54),9,'82')
    dim(*p(0,0),*p(0,54),10,'54')
    a,b=p(5.5,27);e,f=p(76.5,27)
    if mask:
        rule(a-8,b,a+8,b,.15,grey,True)
        rule(e-8,f,e+8,f,.15,grey,True)
    else:rule(a-8,b,e+8,f,.15,grey,True)
    dot(a,b,6.2);cross(a,b,4.9)
    shape(slot());cross(e,f,5)
    if not mask:
        for key,d in [('outer',2.4),('checks',1.6)]:
            for idx,x,y in S[key]:
                m,n=p(x,y)
                dot(m,n,2*d);cross(m,n,d+1.2)
                put(m+(6 if x<60 else -6),n-.96,idx,8.1,'code',align='center')
        put(107,122,'KEEP THIS FACE FLAT',8.4,'code',mid,'center')
        put(107,114,'Paper position on sheet 03',8.9,'plain',mid,'center')
        put(44,91,'ROUND',7.8,'mono',mid)
        put(171,91,'SLOT',7.8,'mono',mid,'right')
        dim(a,v,e,v,-10,'71  CENTRES')
        rule(a,b-6,a,v-1,.14,grey,True)
        rule(e,f-6,e,v-1,.14,grey,True)
    else:
        shape(box(*S['paper']),None,.2,True)
        shape(box(*S['window']),.945,.32)
        for idx,x,y in S['paper_marks']:
            m,n=p(x,y)
            dot(m,n,S['mark_dia']*2);cross(m,n,3.6)
            put(m if idx=='J'else m-6,n-7.2 if idx=='J'else n-1.,idx,8.3,'code',align='center')
        put(107,98,'OPEN',9,'code',mid,'center')
        dim(*p(18,39),*p(64,39),6,'46')
        dim(*p(64,15),*p(64,39),-7,'24')
        put(107,52,'DASHED LINE   /   PAPER UNDER STENCIL',8.1,'mono',mid,'center')
        dim(*p(11,0),*p(71,0),-10,'60  PAPER')
        for x in (11,71):rule(*p(x,9),*p(x,0),.15,grey,True)
    # Datum cross at lower left, not a manufacturing feature.
    rule(22,44,28,44,.2);rule(25,41,25,47,.2)
    put(25,37,'0,0',8,'mono',mid,'center')
    put(25,22,'ORIGIN   /   LOWER LEFT     +X RIGHT     +Y UP      4 × 4 CLIP AT UPPER LEFT',8.3,'mono',mid)
    rule(197,22,197,162,.18,grey)
    x=204
    table_rows=[('Round','5.5','27','3.10'),('Slot','76.5','27','*')]
    for key,d in ([('paper_marks','1.80')]if mask else [('outer','2.40'),('checks','1.60')]):
        table_rows.extend([(idx,X,Y,d)for idx,X,Y in S[key]])
    top=table(x,160,['Feature','X','Y','Dia.'],table_rows,dx=(0,32,54,77),rowh=6.0)
    y=para(x,top,'* Horizontal slot, 4.10 overall by 3.10. End centres at X 76 and 77. All holes go through.',78,9.35,4.6)-4.3
    if mask:
        y=col(x,y,'2.00 THICK','Place the stencil on the desk dowels. The opening measures 46 × 24 and starts at (18, 15). Cut only the solid contours in mask.dxf.',78)
        y=col(x,y,'MARK THE SLIP','Centre a 60 × 36 slip at (41, 27). Its lower left sits at (11, 9). Tape the edges outside the working area. Shade J and K with a soft pencil.',78)
        y=col(x,y,'BEFORE PRESSING','Remove the stencil. Keep both marks visible and put the transfer film over the paper. Keep tape clear of all contact points.',78)
    else:
        y=col(x,y,'1.40 THICK','Use flat, pale, nonconductive stock. Deburr both faces. Keep this face free of print, glue and dark tool marks.',78)
        y=col(x,y,'OPTICAL REFERENCES','Use A–D to register the photo. E–H check the result independently. Inspect hole centres and diameters on the finished part.',78)
    assert y>13,(i,y)
    c.showPage()


def nest_page():
    banner(4,'Desk nest','PART 04    /    NEST.STEP','PLAN  1.5 : 1    /    +Z')
    def p(x,y):return 42+1.5*x,63+1.5*y
    def proj(points):return [p(*a) for a in points]
    poly(proj(nest_plan()),.84,ink,.34)
    poly(proj(outline(.25)),1,ink,.27)
    for y in [-7,51]:
        poly(proj(box(32,y,18,10)),1,1,.2)
    # Restore the notch edges where the pocket opens into the finger relief.
    for a,b in zip(nest_plan(),nest_plan()[1:]+nest_plan()[:1]):rule(*p(*a),*p(*b),.34)
    dim(*p(-7,61),*p(89,61),8.7,'96')
    dim(*p(-7,-7),*p(-7,61),9,'68')
    dim(*p(32,51),*p(50,51),-14,'18')
    rule(*p(-10,27),*p(92,27),.16,mid,True)
    for x in (5.5,76.5):
        a,b=p(x,27)
        dot(a,b,3.06*1.5);cross(a,b,4.)
    for x in (-11.35,96):put(*p(x,26.4),'S',8.5,'code',align='center')
    put(*p(41,15),'RECESSED FLOOR     Z = 0',8.5,'mono',mid,'center')
    put(30,42,'S–S    /    H 1.5 : 1    V 2.25 : 1',8.1,'mono',mid)
    x0=p(-7,0)[0];x1=p(89,0)[0]
    a=p(-.25,0)[0];b=p(82.25,0)[0]
    z=31.6
    poly([(x0,z-9),(x1,z-9),(x1,z+2.25),(b,z+2.25),(b,z),(a,z),(a,z+2.25),(x0,z+2.25)],pale)
    for x in (5.5,76.5):
        u=p(x,0)[0]
        poly(box(u-2.295,z-9,4.59,9),1,1,.38)
        for d in (-2.295,2.295):rule(u+d,z-9,u+d,z,.27)
        rule(u,z-11,u,z+3,.13,mid,True)
    dim(x1,z-9,x1,z+2.25,-7,'5')
    put(100,z-5.75,'4 BASE + 1 LIP',8.3,'mono',ink,'center')
    rule(197,22,197,162,.18,grey)
    x=204
    y=col(x,160,'MATTE DARK BASE','Use the carrier coordinate system. The base starts at (−7, −7) and ends at (89, 61). The lip rises 1 above the 4 mm floor.',78)
    y=col(x,y,'POCKET','Offset the carrier outline 0.25 outward, including the clipped edge. The pocket is 82.50 × 54.50 overall. The carrier should sit flat.',78)
    y=col(x,y,'TWO FINGER CUTS','Each cut runs from X 32 to 50 through the full base. Cut 10 in from each long side. The inner edges sit at Y 3 and 51.',78)
    y=col(x,y,'TWO DOWELS','Through bores: 3.06 diameter at (5.5, 27) and (76.5, 27). Finish to fit two removable 3 × 10 dowels. Check the fit with the actual parts.',78)
    y=col(x,y,'ON THE DESK','Seat the dowels against the bench. They project 6 mm above the pocket floor. Lift the assembly off the pins before going to the fixture.',78)
    assert y>15,y
    c.showPage()


def field_page():
    banner(5,'From impression to edge margin','BENCH PROCEDURE','WORKED EXAMPLE')
    x=14
    y=col(x,160,'01   CHECK THE STACK','Use an isolated, unpowered fixture. Compare the two locating pins and the contact orientation with sheet 02. Check probe travel, clearance and force before closing the fixture.',81)
    y=col(x,y,'02   MEASURE THE LAYERS','The example stack totals 1.60 mm only at nominal thickness. Check actual materials and compression with a known reference. Keep tape out of the contact zone.',81)
    rows=[('Carrier','1.40'),('Slip','0.10'),('Transfer film','0.10'),('Total','1.60')]
    y=table(x,y,['Contact stack','Example'],rows,(0,79),7.0,80)
    y=col(x,y,'03   MAKE ONE IMPRESSION','Use a fresh marked slip. Press once. Lift the film, leave the slip taped and return the carrier to the desk nest. Look for stray marks as well as missing or double impressions.',81)
    assert y>16,y
    rule(102,24,102,162,.16,grey)
    x=109
    y=col(x,160,'04   REGISTER THE IMAGE','Use diffuse light. Photograph the face square on with the clipped corner at upper left. Open reader.html, load the photo and choose A, B, C and D clockwise.',79)
    y=col(x,y,'05   VERIFY THE FIT','Check holes E–H and paper marks J and K. The reader stops if a mark is missing or the offset exceeds 0.18 mm for a hole or 0.30 mm for a paper mark. Check the seating and tape.',79)
    y=col(x,y,'06   ENTER THE TARGETS','Choose Setup. Load the pin list or edit the sample. Use the diameter of the contact footprint. Add an allowance for play, film spread and errors in the finished gauge.',79)
    y=col(x,y,'07   VERIFY REPEATABILITY','Try three fresh slips on a known setup. Compare signed offsets and registration. Investigate inconsistent marks before adjusting a fixture.',79)
    assert y>16,y
    rule(195,24,195,162,.16,grey)
    x=202
    cap(x,160,'WHAT THE MARGIN MEANS')
    dot(229,132,35,1,.38)
    rule(204,132,277,132,.12,mid,True)
    cross(229,132,2.2)
    dot(253.5,132,7,pale,.38)
    cross(253.5,132,1)
    dim(229,129,253.5,129,-20,'1.40')
    put(229,154,'2.00 PAD',7.8,'mono',mid,'center')
    put(262,140,'0.40 TIP',7.8,'mono',mid,'center')
    rule(259,139,256,135,.17,mid)
    y=para(x,102,'Subtract the tip radius and centre offset from the pad radius. This tip extends 0.60 mm past the pad.',80)
    put(x,y-3.5,'1.00 − 0.20 − 1.40 = −0.60 mm',10,'code')
    y=para(x,y-12.1,'Add the allowance, worst check offset, worst paper offset and 1.2 pixels converted to mm at the lowest corner density. This sum defines the border band.',81)
    y=para(x,y-4,'With a 0.33 mm band, this tip overhangs. Inspect any border result and any unread mark by hand. An impression shows where a pin touched. Test continuity separately.',81)
    assert y>19,y
    put(202,22,'SYNTHETIC EXAMPLE   /   DESIGN NOT YET BUILT',7.9,'mono',mid)
    c.showPage()
def plates(file):
    begin(file,'Probe Imprint 82 | Mechanical drawings')
    overview()
    face_page(False);face_page(True)
    nest_page();field_page()
    c.save()
def publish(out):
    assert S['width']==82 and S['height']==54 and S['plate']==1.4 and S['stencil']==2
    assert S['window']==[18,15,46,24] and S['paper']==[11,9,60,36]
    assert S['locator_left']==[5.5,27] and S['locator_right']==[76.5,27]
    out=Path(out);out.mkdir(exist_ok=False)
    plates(out/'drawings.pdf');camera(out/'camera-card.pdf')
    (out/'text-zones.json').write_text(json.dumps(log,ensure_ascii=False,indent=1))
if __name__=='__main__':publish(sys.argv[1])
