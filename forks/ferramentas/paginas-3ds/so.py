"""python so.py saida.jpg desenho pagina:foto ... : so um desenho, em tamanho grande (K=escala)"""
import sys,os; os.environ.setdefault('K','0.66')
from ensaia import *
P={p['name']:p for p in read()}; I=[draw(P[a.split(':')[0]],a.split(':')[1],sys.argv[2]) for a in sys.argv[3:]]
c=2 if len(I)>1 else 1; w,h=I[0].size; o=Image.new('RGB',(c*w,-(-len(I)//c)*h))
for i,m in enumerate(I): o.paste(m,(i%c*w,i//c*h))
o.save(sys.argv[1],quality=90)
