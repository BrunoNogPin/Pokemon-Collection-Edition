import re,glob,os,sys
import numpy as np
from PIL import Image
C=open('../fulldex/tools/pc/usum-addon/usumfix.c',encoding='utf8').read()
def pts(n):
    b=re.search(r'static const Pt '+n+r'\[\][^=]*= \{(.*?)\};',C,re.S)[1]; return [tuple(map(int,m)) for m in re.findall(r'\{ (\d+), (\d+), (\d+), (\d+), (\d+) \}',b)]
P={n:pts(n) for n in('PT_ARENA','PT_ARENA_DIM','PT_WAIT','PT_RUN','PT_BACK','PT_ICIRC','PT_YESNO')}
tol=dict(PT_WAIT=30)
def f(a,p,t,r):
    ok=0
    for x,y,*c in p:
        q=a[max(0,y-r):y+r+1,max(0,x-r):x+r+1].reshape(-1,3); ok+=(abs(q-c).max(1)<=t).any()
    return ok/len(p)
seen=0
for g in sys.argv[1:]:
    for q in sorted(glob.glob(g),key=os.path.getmtime):
        a=np.asarray(Image.open(q).convert('RGB').resize((320,240),Image.BOX)).astype(int)
        v0=[f(a,P[n],tol.get(n,36),0) for n in P]; v1=[f(a,P[n],tol.get(n,36),1) for n in P]
        if max(v1)>=.5: print(os.path.basename(q)[-22:],' '.join('%s %.2f>%.2f'%(n[3:9],x,y) for n,x,y in zip(P,v0,v1) if y>=.3))
