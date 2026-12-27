"""Make fresh copies and compare with the shipped pages and example measurements.
Run: python -B source/check.py NEW_DIRECTORY
Use --cad to rebuild the solids and consumables. Use --card to test the PDF with Poppler.
"""
from pathlib import Path
import hashlib,json,subprocess,sys,shutil,argparse
HERE=Path(__file__).resolve().parent
BASE=HERE.parent
def sha(p):return hashlib.sha256(p.read_bytes()).hexdigest()
def run(*a):
    subprocess.run([sys.executable,"-B",*map(str,a)],cwd=HERE,check=True,timeout=180)
def close(a,b):
    if isinstance(b,float):return abs(a-b)<max(1e-7,abs(b)*1e-6)
    return a==b
def report(key,out):
    row=json.loads((out/'result.json').read_bytes())['metrics']
    expected=json.loads((BASE/'evidence'/'metrics.json').read_bytes())[key]
    fail={k:(row.get(k),v)for k,v in expected.items() if k not in row or not close(row[k],v)}
    if fail:raise ValueError(key+' differs: '+str(fail))
    print("Matched",key,len(row),"measurements")
def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("output",type=Path);p.add_argument("--cad",action='store_true');p.add_argument("--card",action='store_true')
    a=p.parse_args()
    if not __debug__:raise SystemExit("Run without Python optimisation so that all assertions stay enabled.")
    f=a.output.resolve();f.mkdir()
    assert shutil.which('node'),"Install Node.js first."
    run('make_reader.py',f/'reader.html')
    run('make_view.py',BASE/'parts',f/'index.html')
    for name in ('index.html','reader.html'):
        assert sha(f/name)==sha(BASE/'docs'/name),name
    print("Rebuilt both offline pages byte for byte.")
    for key,script in [('spots','reading_audit.py'),('lens','lens_read.py'),('field','field_trial.py')]:
        run(script,f/key);report(key,f/key)
    if a.cad:
        run('parts_audit.py',f/'seat');report('seat',f/'seat')
        run('layers.py',f/'seat'/'parts',f/'layers');report('layers',f/'layers')
    if a.card:
        run('camera_trial.py',f/'paper');report('paper',f/'paper')
    print("All requested comparisons passed.")
if __name__=='__main__':main()
