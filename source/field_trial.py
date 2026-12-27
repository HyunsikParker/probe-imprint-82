"""Run the off-target spot tests with Node. Pass a fresh output directory."""
from pathlib import Path
import sys,subprocess,shutil
ROOT=Path(__file__).resolve().parent
if __name__=="__main__":
    arg=sys.argv[1]
    if arg!="preflight":
        out=Path(arg)
        out.mkdir()
        arg=str(out/'result.json')
    node=shutil.which("node")
    assert node is not None
    subprocess.run([node,str(ROOT/"field_test.js"),arg],cwd=ROOT,check=True,timeout=110)
