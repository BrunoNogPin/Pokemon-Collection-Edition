"""python ensaia.py saida.jpg [pagina...]      desenha as páginas da tabela a partir das fotos (os dois desenhos, lado a lado)
   python ensaia.py pontos                     escolhe os pontos ('at') que reconhecem cada página e grava na tabela
Na tabela, a linha '#: um/time um/time2' diz as fotos da página."""
import sys,os,re,glob
import numpy as np
from PIL import Image,ImageDraw
TB=r'D:\Projetos\Pokemon Collection Launcher\forks\codigo\fulldex\tools\pc\usum-addon\usum_pages.txt'
os.chdir(r'D:\Projetos\Pokemon Collection Launcher\forks\codigo\teste-3ds')
GAME={'1':('um','us'),'2':('y','x'),'3':('moon',),'4':('or','as')}
cache={}
def cap(n):
    if n not in cache:
        t=Image.open('telas/%s-c.png'%n).convert('RGB'); b=Image.open('telas/%s-b.png'%n).convert('RGB'); cache[n]=(t,b)
    return cache[n]
small={}
def lo(n):
    if n not in small:
        t,b=cap(n); small[n]=(np.asarray(t.resize((428,240),Image.BOX)).astype(int),np.asarray(b.resize((320,240),Image.BOX)).astype(int))
    return small[n]
def read():
    pg=[];p=None
    for i,l in enumerate(open(TB,encoding='utf8').read().split('\n')):
        if l.startswith('#+') and p: p['tudo']=1; continue
        f=re.match(r'#-\s*(.*)',l)
        if f and p: v=f[1].split(); p['fora']+=[(v[k],*map(float,v[k+1:k+5])) for k in range(0,len(v),5)]; continue
        f=re.match(r'#:\s*(.*)',l)
        if f and p: p['shots']+=f[1].split(); continue
        a=l.split('#')[0].split()
        if not a: continue
        if a[0]=='page': p=dict(name=a[1],games=a[2],over=len(a)>3 and a[3]=='over',flag=a[3] if len(a)>3 else '',fora=[],tudo=0,shots=[],it=[],line=i); pg.append(p)
        elif p: p['it'].append(a)
    return pg
def hexc(s): return tuple(int(s[i:i+2],16) for i in(0,2,4))
def draw(p,shot,look,W=1920,H=1080):
    K=float(os.environ.get("K","0.5")); T,B=cap(shot); lt,lb=lo(shot)
    im=Image.new('RGB',(int(W*K),int(H*K)))
    if p['over']: im.paste(T.resize((im.width,int(im.width*T.height/T.width))),(0,0))
    def src(S): return (T,428,lt) if S=='t' else (B,320,lb)
    def crop(S,s,w,h):
        g,sw,_=src(S); k=g.width/sw; return g.crop([v*k for v in s]).resize((max(1,round(w)),max(1,round(h))),Image.BICUBIC)
    def pt(a,sx,sy):
        S,x,y=a[1],int(float(a[2])+sx),int(float(a[3])+sy); m=src(S)[2]
        if not(0<=y<240 and 0<=x<m.shape[1]): return False
        return (abs(m[y,x]-np.array(hexc(a[4])))<=(float(a[5]) if len(a)>5 else 26)).all()
    def mask(w,h,r):
        m=Image.new('L',(round(w)*2,round(h)*2)); ImageDraw.Draw(m).rounded_rectangle((0,0,round(w)*2-1,round(h)*2-1),r*2,255); return m.resize((max(1,round(w)),max(1,round(h))),Image.BOX)
    def grad(w,h,a,b):
        t=np.linspace(0,1,max(1,round(h)))[:,None,None]; return Image.fromarray((np.array(a)*(1-t)+np.array(b)*t).repeat(max(1,round(w)),1).astype('uint8'))
    lk='both'; skip=0; dep=0; rep=None; i=0; sx=sy=dx=dy=0; it=p['it']; n=0
    while i<len(it):
        a=it[i]; o=a[0]
        if o in('own','pieces','both'): lk=o; i+=1; continue
        if o=='at' or lk not in('both',look): i+=1; continue
        if o=='if': 
            dep+=1
            if not skip and not pt(a,sx,sy): skip=dep
        elif o=='else': skip=0 if skip==dep else (skip or dep)
        elif o=='fi':
            if skip==dep: skip=0
            dep-=1
        elif o=='rep': rep=(i,[float(v) for v in a[1:6]]); n=0
        elif o=='end':
            n+=1; R=rep[1]
            if n<R[0]: sx,sy,dx,dy=(v*n for v in R[1:]); i=rep[0]
            else: sx=sy=dx=dy=0
        elif not skip:
            if o=='fill': im.paste(grad(*im.size,hexc(a[1]),hexc(a[2])),(0,0))
            elif o=='back': im.paste(crop(a[1],[float(v) for v in a[2:6]],*im.size),(0,0))
            elif o=='pan':
                x,y,w,h,r=(float(v) for v in a[1:6]); x=(x+dx)*K; y=(y+dy)*K; w*=K; h*=K; r*=K; al=float(a[8])
                if len(a)>10:
                    e=float(a[10])*K; im.paste(hexc(a[9]),(round(x-e),round(y-e)),mask(w+2*e,h+2*e,r+e).point(lambda v:int(v*al)))
                im.paste(grad(w,h,hexc(a[6]),hexc(a[7])),(round(x),round(y)),mask(w,h,r).point(lambda v:int(v*al)))
            elif o in('art','ink','cut','lit'):
                v=[float(q) for q in a[2:10]]; s=[v[0]+sx,v[1]+sy,v[2]+sx,v[3]+sy]; x=(v[4]+dx)*K; y=(v[5]+dy)*K; w=v[6]*K; h=v[7]*K; c=crop(a[1],s,w,h)
                if o=='art': im.paste(c,(round(x),round(y)),mask(w,h,(float(a[10]) if len(a)>10 else 0)*K))
                else:
                    A=np.asarray(c).astype(float)
                    if o in('ink','lit'): k=A@np.array([.299,.587,.114]) if o=='ink' else A.min(2); l0,l1=float(a[10]),float(a[11]); col=Image.new('RGB',c.size,hexc(a[12]))
                    else:
                        m=src(a[1])[2]; rf=m[int(float(a[11])+sy),int(float(a[10])+sx)]; k=abs(A-rf).max(2); l0,l1=float(a[12]),float(a[13]); col=c
                    im.paste(col,(round(x),round(y)),Image.fromarray((np.clip((k-l0)/(l1-l0),0,1)*255).astype('uint8')))
        i+=1
    return im
def pontos():
    pg=read(); allc={}
    for f in glob.glob('telas/*/*-c.png'): allc.setdefault(f.replace('\\','/').split('/')[1],[]).append(f.replace('\\','/')[6:-6])
    out={}
    for p in pg:
        sh=[lo(n) for n in p['shots']]
        if not sh: continue
        others=[n for g in p['games'] for d in GAME[g] for n in allc.get(d,[]) if n not in p['shots']]
        oth=[lo(n) for n in others]; C=[]
        no={'t':np.zeros((240,460),bool),'b':np.zeros((240,460),bool)}; rp=[(0,0)]       # onde ficam nomes, figuras e botões: mudam
        def out_(S,x0,y0,x1,y1): no[S][int(max(0,y0-2)):int(max(0,y1+3)),int(max(0,x0-2)):int(max(0,x1+3))]=True
        for a in ([] if p['tudo'] else p['it']):
            if a[0]=='rep': rp=[(float(a[2])*k,float(a[3])*k) for k in range(int(a[1]))]
            elif a[0]=='end': rp=[(0,0)]
            elif a[0] in('ink','cut','hit','lit'):
                S,v=('b',a[1:5]) if a[0]=='hit' else (a[1],a[2:6]); v=[float(q) for q in v]
                for X,Y in rp: out_(S,v[0]+X,v[1]+Y,v[2]+X,v[3]+Y)
        for f in p['fora']: out_(*f)
        for S in(1,0):
            A=[s[S] for s in sh]; w=A[0].shape[1]
            for y in range(4,236,4):
                for x in range(4,w-4,4):
                    if no['tb'[S]][y,x]: continue
                    c=A[0][y,x]
                    if any(abs(a[y-1:y+2,x-1:x+2]-c).max()>14 for a in A): continue
                    liso=all(abs(a[y-3:y+4,max(0,x-3):x+4]-c).max()<=22 for a in A)   # longe de bordas: as texturas nitidas mudam so as bordas
                    mis=np.array([abs(o[S][y,x]-c).max()>40 for o in oth],bool) if oth else np.zeros(0,bool)
                    C.append((S,x,y,c,mis,liso))
        if sum(c[5] for c in C)>=40: C=[c for c in C if c[5]]
        cnt=np.zeros(len(oth)); sel=[]
        while len(sel)<14 and C:
            wt=1/(1+cnt)**2
            def sc(q): return (wt*q[4]).sum()-sum(max(0,1-(abs(q[1]-z[1])+abs(q[2]-z[2]))/40)*.4*wt.mean() for z in sel if z[0]==q[0])*(len(oth) or 1)
            q=max(C,key=sc); C=[c for c in C if c is not q]; sel.append(q); cnt+=q[4]
        out[p['line']]=['at %s %d %d %02x%02x%02x'%(('t','b')[s],x,y,*c) for s,x,y,c,*_ in sel]
        bad=[(others[i],int(len(sel)-cnt[i])) for i in range(len(oth)) if len(sel)-cnt[i]>=.6*len(sel)]
        print(p['name'],len(sel),'pontos',sum(q[5] for q in sel),'lisos','| parecidas: '+str(bad) if bad else '')
    L=open(TB,encoding='utf8').read().split('\n'); R=[]; cur=None
    for i,l in enumerate(L):
        if l.startswith('page '): cur=i
        if l.startswith('at ') and cur in out: continue
        R.append(l)
        if i in out: R+=out[i]
    open(TB,'w',encoding='utf8',newline='\n').write('\n'.join(R))
if __name__=='__main__':
    if sys.argv[1]=='pontos': pontos(); sys.exit()
    pg=[p for p in read() if len(sys.argv)<3 or p['name'] in sys.argv[2:]]
    rows=[(p,s) for p in pg for s in (p['shots'] if len(sys.argv)>2 else p['shots'][:1])]
    s=Image.new('RGB',(1920,len(rows)*554)); d=ImageDraw.Draw(s)
    for k,(p,n) in enumerate(rows):
        for j,l in enumerate(('own','pieces')): s.paste(draw(p,n,l),(j*960,k*554+14))
        d.text((4,k*554),p['name']+' '+n,fill='yellow')
    s.save(sys.argv[1],quality=90)
