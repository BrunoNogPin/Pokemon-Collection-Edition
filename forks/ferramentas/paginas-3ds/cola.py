"""python cola.py saida.jpg largura colunas foto... : junta fotos numa folha"""
import sys
from PIL import Image,ImageDraw
o,w,c=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); fs=sys.argv[4:]
ims=[]
for f in fs:
    i=Image.open(f).convert('RGB'); i.thumbnail((w-4,4000)); ims.append(i)
h=max(i.height for i in ims)+16; r=-(-len(ims)//c); s=Image.new('RGB',(c*w,r*h)); d=ImageDraw.Draw(s)
for k,(f,i) in enumerate(zip(fs,ims)): s.paste(i,(k%c*w,k//c*h+14)); d.text((k%c*w+3,k//c*h+1),f.replace('fotos/',''),fill='yellow')
s.save(o,quality=88)
