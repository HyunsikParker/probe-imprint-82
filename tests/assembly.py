"""Check keyboard, pointer, stage selection, geometry and the reader link offline."""
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
import json,sys,re,os,hashlib
def picture(page,who,name,save):
    page.wait_for_function("()=>request===0")
    assert page.evaluate("()=>document.documentElement.scrollWidth<=innerWidth+1"),(who,name)
    layout=page.evaluate("""()=>{const box=view.getBoundingClientRect(),w=view.width,h=view.height;
        const data=pen.getImageData(0,0,w,h).data;let n=0,x0=w,x1=-1,y0=h,y1=-1;
        for(let i=0;i<data.length;i+=4)if(data[i+1]<215){
          const k=i/4,x=k%w,y=(k-x)/w;n++;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y)
        }
        return {w,h,x0,x1,y0,y1,ink:n/(w*h),scale:box.width,css:box.height,view:visibleParts().map(pair=>pair[0]),label:view.getAttribute('aria-label')}
    }""")
    assert layout["ink"]>.001 and layout["x0"]>2 and layout["y0"]>2 and layout["x1"]<layout['w']-2 and layout["y1"]<layout["h"]-2,(name,layout)
    if save:page.screenshot(path=out/(who+"-"+name+".png"),full_page=True)
    return layout

def profile(browser,w,h,dark,mobile,big,full):
    context=browser.new_context(offline=True,has_touch=mobile,is_mobile=mobile,
        color_scheme='dark'if dark else 'light',viewport={'width':w,'height':h},locale='en-GB',reduced_motion='reduce',service_workers='block')
    p=context.new_page()
    p.set_default_timeout(4000)
    errs=[];info={};who=str(w)+('b'if big else '')
    p.on('pageerror',lambda e:errs.append(str(e)[:180]))
    p.on('console',lambda m:errs.append(m.text[:150])if m.type=='error'else None)
    p.on("request",lambda r:errs.append("network") if not r.url.startswith(("file:","data:","blob:")) else None)
    p.goto(file.as_uri())
    if big:p.evaluate("document.documentElement.style.fontSize='21px'")
    def shot(name,save=False):
        assert not errs,errs
        info[name]=picture(p,who,name,save)
    def el(k):return p.locator("#"+k)
    def tap(k):
        a=el(k)
        if mobile:a.tap()
        else:a.click()
    try:
        shot("initial",True)
        assert set(info["initial"]["view"])=={'slip','mask','carrier','nest','posts','pencil'}
        tap("close")
        shot("seated",full)
        tap('plan')
        shot("markTop",full)
        tap("press")
        shot("press",full)
        assert set(info["press"]["view"])=={"carrier","slip","pencil","film"}
        tap('close');tap('plan');shot('filmTop',full)
        tap("photo")
        shot("photo",full)
        assert set(info["photo"]["view"])=={'slip','carrier','nest','posts','pencil','ink'}
        assert el("tilt").input_value()=="90" and el("z").input_value()=="0"
        tap("guides")
        shot("unlabelled")
        assert el('guides').get_attribute("aria-pressed")=="false"
        assert el('view').evaluate("""v=>{
          let camera=project(visibleParts(),v.width,v.height);
          const w=v.width,h=v.height,s=camera.scale,at=(x,y)=>pen.getImageData(w/2+s*(x-41),h/2-s*(y-27),1,1).data[1];
          return at(27,49)<112&&at(77,49)<112&&at(37,36)<112&&at(67,13)<112&&at(41,27)>210&&at(7,23)>143&&at(-5,27)<121;
        }"""),"incorrect top colours"
        tap("guides")
        tap('explode');shot('exploded')
        assert int(el("tilt").input_value())<=55
        tap("mark")
        if not mobile:
            r=el("view").bounding_box()
            p.mouse.move(r['x']+r['width']*.5,r['y']+r['height']*.4)
            p.mouse.down();p.mouse.move(r['x']+r['width']*.71,r['y']+r['height']*.4,steps=4);p.mouse.up()
            assert int(el("turn").input_value())>45
        el("turn").press("Home");assert el("turn").input_value()=="-180"
        el("tilt").press("Home");el("z").press("End")
        shot("low")
        tap("home")
        for name in ['mask','carrier','slip','posts','nest']:
            a=p.locator('[data-kind="'+name+'"]')
            a.press('Enter')
            shot(name,full and name=='mask')
            assert set(info[name]["view"])-{'pencil'}=={name}
            assert el('close').is_disabled()
        tap("all")
        shot('restored')
        assert not el('close').is_disabled()
        if full:
            p.emulate_media(media='print')
            p.pdf(path=out/(who+'-sheet.pdf'),format='A4')
            p.emulate_media(media='screen')
        if (file.parent/'reader.html').is_file():
            p.get_by_role("link",name="Open reader").click()
            expect(p.locator("#pinID")).to_have_text("P03")
            info["reader"]="ok"
            if full:
                with context.expect_page() as new:p.get_by_role("link",name="See the assembly").click()
                tab=new.value
                expect(tab.locator("#step")).to_have_text("Mark the slip")
                assert tab.url==file.as_uri()
                tab.close()
                with p.expect_download()as dl:p.get_by_role("link",name="Sample targets (CSV)").click()
                dl.value.save_as(out/"sample.csv")
                assert (out/"sample.csv").read_bytes()==(file.parent/"sample.csv").read_bytes()
                info['round_trip']='ok'
        assert not errs,errs
        print(who,"OK",len(info),flush=True)
        return True
    except Exception as e:
        print(who,"FAIL",str(e)[:290],errs[:3],flush=True)
        p.screenshot(path=out/(who+"-failed.png"),full_page=True)
        return False
    finally:
        (out/(who+'.json')).write_text(json.dumps({"errors":errs,"details":info},indent=2))
        context.close()
if __name__=="__main__":
    file=Path(__file__).resolve().parents[1]/"docs/index.html"
    out=Path(sys.argv[1]).resolve();out.mkdir()
    assert file.is_file()
    rows=[(1365,900,False,False,False,True),(375,812,False,True,False,False),
          (768,1024,True,False,False,False),(390,844,True,True,True,False),
          (896,414,False,True,True,False),(320,680,False,True,False,False)]

    with sync_playwright() as p:
        browser=p.chromium.launch(executable_path=os.environ.get("CHROMIUM_PATH"),args=['--disable-background-networking'],headless=True)
        success=[profile(browser,*row)for row in rows]
        report=dict(sha=hashlib.sha256(file.read_bytes()).hexdigest(),version=browser.version,profiles=len(rows),success=sum(success))
        (out/'summary.json').write_text(json.dumps(report,indent=2))
        print(report)
        browser.close()
    assert all(success)
