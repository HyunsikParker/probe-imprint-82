"""Offline interaction checks against the exact single-file reader. Only local test data."""
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import argparse,csv,json,hashlib,math,subprocess,sys,os,re
R=Path(__file__).resolve().parents[1]
spec=json.loads((R/'source/imprint.json').read_bytes())
def digest(f):return hashlib.sha256(f.read_bytes()).hexdigest()
def crop(folder,which):
    scale=300/25.4
    bottom={'A':175,'B':87}[which]
    stem=folder/('test-'+which)
    left=int(13*scale);top=int((297-bottom-54-6)*scale)
    width=math.ceil(94*scale); height=math.ceil(66*scale)
    subprocess.run(list(map(str,['pdftoppm','-singlefile','-png','-r',300,'-x',left,'-y',top,'-W',width,'-H',height,R/'docs/camera-card.pdf',stem])),check=True,timeout=16)
    clicks=[(((19+x)*scale-left)/width,((297-bottom-y)*scale-top)/height) for name,x,y in spec['outer']]
    return stem.with_suffix('.png'),clicks
def inspect(browser,path,out,cards,profile):
    width,height,mobile,scheme,large=profile
    label=str(width)+'-'+scheme+('-big' if large else '')
    context=browser.new_context(offline=True,accept_downloads=True,has_touch=mobile,is_mobile=mobile,
        color_scheme=scheme,viewport={'width':width,'height':height},locale='en-GB',reduced_motion='reduce',
        service_workers='block')
    page=context.new_page()
    page.set_default_timeout(3500)
    faults=[]; sent=[]; result={'screens':{},'csv':{},'flows':[],'page_errors':faults,'requests':sent}
    def guard(route):
        u=route.request.url
        if u.startswith(('data:','file:','blob:')):return route.continue_()
        sent.append(u[:30]);route.abort()
    context.route('**/*',guard)
    page.on('pageerror',lambda e:faults.append(str(e)[:180]))
    page.on('console',lambda m: faults.append(str(m.text)[:180]) if m.type=='error' else None)
    page.goto(path.as_uri())
    if large:
        page.evaluate("document.documentElement.style.fontSize='21px'")
    def item(k):return page.locator('#'+k)
    def act(k):item(k).click()
    def text(k):return item(k).inner_text()
    def check(name,picture=False):
        assert not sent and not faults,(sent,faults)
        m=page.evaluate("""()=>{const d=document.documentElement,w=innerWidth;
          return {scroll:d.scrollWidth,width:w,over:Array.from(document.body.querySelectorAll('*'))
           .filter(e=>e.clientWidth&&getComputedStyle(e).overflowX==='visible'&&e.scrollWidth>e.clientWidth+3&&e.tagName!=='SVG')
           .map(e=>e.tagName+'.'+e.className+'#'+e.id).slice(0,12),
           small:Array.from(document.querySelectorAll('button,input,select,a,[role=button]'))
           .filter(e=>{const b=e.getBoundingClientRect();return b.width>0&&b.height>0&&(b.width<24||b.height<24)}).map(e=>e.id||e.tagName).slice(0,8)}}""")
        result['screens'][name]=m
        if picture:page.screenshot(path=out/(label+'-'+name+'.png'),full_page=True,animations='disabled')
        assert m['scroll']<=m['width']+1,(label,name,m)
    def download(name,kind):
        with page.expect_download() as download:act("save")
        f=out/(label+'-'+name+'.csv');download.value.save_as(f)
        with f.open(encoding='utf-8',newline='')as stream:r=list(csv.DictReader(stream))
        assert len(r)==12 and all(len(v)==15 and v['input']==kind for v in r)
        if kind=='synthetic_extra':
            assert all(v["paper_review"]=="inspect" and abs(float(v["spot_xy_mm"].split(":")[0])-49)<.13 and abs(float(v["spot_xy_mm"].split(":")[1])-33)<.13 for v in r)
        elif kind.startswith('synthetic_'):
            assert all(v["paper_review"]==("blocked" if kind=="synthetic_slip" else "none") and not v["spot_xy_mm"] for v in r)
        for q in r:
            if q['result'] in ('blocked','unread'):assert not any(q[k]for k in ('dx_mm','dy_mm','offset_mm','edge_margin_mm'))
        result['csv'][name]=[q['result']for q in r]
        return {q['id']:q['result']for q in r}
    def align(which,save):
        f,clicks=cards[which]
        item('picture').set_input_files(str(f))
        expect(item('align')).to_be_visible()
        assert item('measure').is_disabled()
        item('photo').focus()
        for key in ('Shift+ArrowRight','ArrowDown','ArrowLeft','Enter'):item('photo').press(key)
        assert '2/4' in text('phase')
        act('undo')
        assert '1/4' in text('phase')
        item('photo').scroll_into_view_if_needed()
        for i,(x,y) in enumerate(clicks):
            b=item('photo').bounding_box()
            u,v=b['x']+x*b['width'],b['y']+y*b['height']
            if not 24<=v<=height-24:
                page.evaluate("dy=>window.scrollBy(0,dy)",v-height/2)
                b=item('photo').bounding_box(); u,v=b['x']+x*b['width'],b['y']+y*b['height']
            if mobile:page.touchscreen.tap(u,v)
            else:page.mouse.click(u,v)
            if i<3:assert str(i+2)+'/4' in text('phase')
            if i==2:check('points',which=='A' and save)
        assert not item('measure').is_disabled()
        act('measure')
        assert item('bench').is_visible(),text('photoError')
        statuses=download('card'+which,'local_photo')
        if which=='A':
            want={'P03':'overhang','P05':'unread','P06':'unread','P07':'border'}
            assert all(statuses[k]==want.get(k,'inside') for k in statuses),statuses
        else:assert set(statuses.values())=={'blocked'} and 'Paper mark' in text('fault')
        check('read'+which,save)
        result['flows'].append('card'+which)
    try:
        expect(item('pinID')).to_be_visible()
        assert 'P03' in text('pinID') and item('rows').locator('tr').count()==12
        check('opening',True)
        item('filters').locator('[data-filter="overhang"]').click()
        assert item('rows').locator('tr').count()==1 and item('forward').is_disabled()
        item('filters').locator('[data-filter="all"]').click()
        act('forward')
        assert 'P02' in text('pinID')
        act('back')
        assert 'P01' in text('pinID')
        act('inkView');act('fitView')
        item("rows").locator('[data-row="6"]').click()
        expect(item("pinID")).to_be_focused()
        assert text('pinID')=='P07'
        act("returnList")
        expect(item("rows").locator('[data-row="6"]')).to_be_focused()
        assert item("rows").locator("tr").nth(2).locator("td").nth(1).inner_text().endswith("0.62")
        assert item('sheet').evaluate('e=>e.scrollWidth-e.clientWidth')<2 or large
        result['flows'].append('row and return')
        result['flows'].append('pick')
        for k in ('double','missing','slip','flat','shift'):
            item('example').select_option(k)
            check(k, k=='slip' and not large)
            records=download(k,'synthetic_'+k)
            if k=='flat':assert set(records.values())=={'inside'},records
            if k=='shift':assert records['P03']=='overhang'
            if k=='slip':assert set(records.values())=={'blocked'}
            if k in ('missing','double'):assert 'unread' in records.values()
            result['flows'].append(k)
        item("example").select_option("extra")
        expect(item("paperHint")).to_contain_text("Diamonds")
        expect(item("surveyNote")).to_contain_text("X 49.0, Y 33.0")
        expect(item("diagram").locator(".loose")).to_have_count(1)
        expect(item("diagram").locator("image")).to_have_count(1)
        assert item('diagram').locator('.paper-label').count()==14
        check("whole",not large)
        assert set(download('extra','synthetic_extra').values())=={'inside'}
        item('guides').uncheck()
        assert item("diagram").locator('.paper-label').count()==0
        expect(item("diagram").locator(".loose")).to_have_count(0)
        act("mapView")
        expect(item("diagram").locator(".loose")).to_have_count(1)
        expect(item('diagram').locator("image")).to_have_count(0)
        item("example").select_option("shift")
        assert not item("surveyNote").is_visible()
        expect(item("diagram").locator(".loose")).to_have_count(0)
        result['flows'].append('extra dot and outlines')
        result['flows'].append('position and survey export')
        act('setupButton')
        item('csvText').fill('id,x_mm,y_mm,pad_diameter_mm\nP01,25,21,1.8\nP01,25,23,1.5')
        act('apply')
        assert text('setupError').strip()
        act('reset');item('tip').fill('9')
        act('apply')
        assert text('setupError').strip()
        check('setup',not large)
        act('reset')
        csv_file=R/'docs/sample.csv'
        item('csvText').fill('')
        item('csvFile').set_input_files(str(csv_file))
        expect(item('csvText')).to_have_value(re.compile('P12'),timeout=1800)
        act('apply')
        assert not item('setup').is_visible()
        act('realign');page.keyboard.press('Escape')
        assert not item('align').is_visible()
        result['flows'].append('settings')
        item('picture').set_input_files(dict(name='invalid.png',mimeType='image/png',buffer=b'no image'))
        expect(item('alert')).to_be_visible()
        assert item('example').input_value()=='shift'
        align('A',not large)
        act('sheetView');assert item("paperHint").is_visible()
        before=download('checkA','local_photo')
        assert before['P06']=='unread'
        act('mapView')
        act('realign');act('cancel')
        assert item('example').input_value()=='photo'
        item('example').select_option('flat')
        item('example').select_option('photo')
        align('B',not large)
        act('sheetView')
        assert item('diagram').locator('image').count()==1
        act('forget')
        assert item('diagram').locator('image').count()==0
        assert item('current').is_disabled() and item('forget').is_hidden()
        page.emulate_media(media='print')
        page.pdf(path=out/(label+'-print.pdf'),format='A4')
        page.emulate_media(media='screen')
        report=out/(label+'-print.pdf')
        assert re.search(rb'Pages:\s+1\s',subprocess.check_output(['pdfinfo',report]))
        readback=subprocess.check_output(['pdftotext',report,'-']).decode()
        assert all(k in readback for k in ['P01','P12','Overhang','Edge margin','Probe Imprint 82'])
        check('last')
        assert not sent and not faults
        print(label,'OK',len(result['flows']),flush=True)
        return result
    except Exception as ex:
        import traceback
        result['trace']=traceback.format_exc(limit=3)[-1250:]
        page.screenshot(path=out/(label+'-failure.png'),full_page=True)
        result['exception']=str(ex)[:520]
        print(label,'FAIL',str(ex)[:250],faults[:2],flush=True)
        return result
    finally:
        (out/(label+'.json')).write_text(json.dumps(result,indent=2))
        context.close()
def main():
    path=R/'docs/reader.html'
    out=Path(sys.argv[1]).resolve();out.mkdir()
    assert path.is_file() and not path.is_symlink()
    cards={k:crop(out,k) for k in 'AB'}
    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"),args=['--disable-background-networking'],headless=True)
        results=[inspect(browser,path,out,cards,row)for row in [
          (1365,900,False,'light',False),(375,812,True,'light',False),
          (768,1024,True,'dark',False),(390,844,True,'dark',True),
          (896,414,True,'light',True),(320,680,True,'light',False)]]
        ver=browser.version;browser.close()
    summary=dict(file=path.name,sha=digest(path),ver=ver,profiles=len(results),good=sum('exception'not in r for r in results))
    (out/'summary.json').write_text(json.dumps(summary,indent=2));print(summary)
    assert summary['good']==len(results)
if __name__=='__main__':main()
