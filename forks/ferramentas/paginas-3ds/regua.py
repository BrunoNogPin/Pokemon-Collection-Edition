"""python regua.py saida.jpg um/time:b um/bolsa:c ... : cada tela a 3x com régua de 20 em 20"""
import sys
from PIL import Image,ImageDraw
L=[]
for a in sys.argv[2:]:
    n,s=a.split(':'); im=Image.open('telas/%s-%s.png'%(n,s)).convert('RGB'); w=320 if s=='b' else 428; im=im.resize((w*3,720)); d=ImageDraw.Draw(im)
    for x in range(0,w,20):
        d.line((x*3,0,x*3,720),fill=(255,0,255) if x%100==0 else (90,90,90)); d.text((x*3+2,0),str(x),fill='white',stroke_width=1,stroke_fill='black')
    for y in range(0,240,20): d.line((0,y*3,w*3,y*3),fill=(255,0,255) if y%100==0 else (90,90,90)); d.text((1,y*3),str(y),fill='white',stroke_width=1,stroke_fill='black')
    L.append(im)
W=max(sum(i.width for i in L[k:k+2]) for k in range(0,len(L),2)); o=Image.new('RGB',(W+6,-(-len(L)//2)*726))
for k,i in enumerate(L): o.paste(i,(0 if k%2==0 else L[k-1].width+6,k//2*726))
o.save(sys.argv[1],quality=88)
