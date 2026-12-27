from pathlib import Path
import sys,subprocess,hashlib,shutil
NODE=shutil.which("node")
ROOT=Path(__file__).resolve().parent
def main(arg):
    if arg!="preflight":
        out=Path(arg)
        out.mkdir()
        arg=str(out/'result.json')
    assert NODE is not None
    subprocess.run([NODE,str(ROOT/"reading_audit.js"),arg],cwd=ROOT,check=True,timeout=90)
if __name__=="__main__":main(sys.argv[1])