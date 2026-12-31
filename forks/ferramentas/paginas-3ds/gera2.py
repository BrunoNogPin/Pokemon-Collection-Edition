# menu do X empilhado no canto superior direito e as batalhas (Sun/Moon, X/Y, Omega Ruby/Alpha Sapphire): desenhados sobre o jogo
def xmenu(name,g,shots,P,flag='over'):
    """P: colunas e linhas do menu do jogo -> uma coluna so"""
    o=f"\npage {name} {g} {flag}\n#: {shots}\n#- t 0 0 428 240 {P['fora']}\n#+\n"
    X0=1420; n=0
    for lk in('own','pieces'):
        o+=lk+'\n'
        for k in range(6):
            c,r=(k%2,k//2) if P['order']=='row' else (k//3,k%3)
            a,b=c*143,r*P['dy']; y=34+k*108
            px0,py0,px1,py1=(v+w for v,w in zip(P['pill'],(a,b,a,b))); lx0,ly0,lx1,ly1=(v+w for v,w in zip(P['lab'],(a,b,a,b)))
            cx,cy,cc,ct=P['cur']
            if lk=='own':
                o+=f"if b {cx+a} {cy+b:g} {cc} {ct}\npan {X0} {y} 462 92 46 fffbe0 ffd23c 0.97 ff9d1e 7\nelse\npan {X0} {y} 462 92 46 ffffff {P['tint']} 0.94 {P['rim']} 4\nfi\n"
                ic=(px0+px1)/2; o+=f"art b {ic-21:g} {py0:g} {ic+21:g} {py1:g} {X0+8} {y+8} 92 76 38\n"
                o+=f"ink b {lx0:g} {ly0:g} {lx1:g} {ly1:g} {X0+108} {y+25} 340 {340*(ly1-ly0)/(lx1-lx0):.0f} {P['ink']} 14303f\nhit {px0:g} {py0:g} {px1:g} {ly1:g} {X0} {y} 462 92\n"
            else:
                o+=f"if b {cx+a} {cy+b:g} {cc} {ct}\npan 1330 {y} 552 92 46 e07800 a84a00 0.97 ffffff 5\nelse\npan 1330 {y} 552 92 46 {P['dark']} 0.72\nfi\n"
                o+=f"art b {px0:g} {py0:g} {px1:g} {py1:g} 1336 {y+4} {min(248,84*(px1-px0)/(py1-py0)):.0f} 84 40\n"
                o+=f"ink b {lx0:g} {ly0:g} {lx1:g} {ly1:g} 1592 {y+28} 280 {280*(ly1-ly0)/(lx1-lx0):.0f} {P['ink']} ffffff\nhit {px0:g} {py0:g} {px1:g} {ly1:g} 1330 {y} 552 92\n"
        o+=P['foot']
    return o
um=dict(pill=(34,30,143,67),lab=(27,70.8,150,87),dy=60,cur=(38,47,'fd8985',110),order='row',ink='130 50',tint='bfeaff',rim='2f8fd0',dark='0b3a6a 082a50',fora='b 0 0 320 30')
foot="art b 184 211 320 240 1522 694 360 80 16\nart b 177.8 209.2 193.4 224.8 1504 686 46 46 23\nart b {0} 1420 686 80 88 20\n"
um1=dict(um,foot=foot.format('293 4 314 27')); um2=dict(um,foot=foot.format('6 4 26 27'))
sm=dict(pill=(33.5,42,144,72.5),lab=(27,76.8,150,93.4),dy=55.6,cur=(37,55,'ff8683',110),order='col',ink='192 238',tint='bff4f0',rim='2a8fa8',dark='1a3f8a 122a66',fora='b 0 0 320 30',foot="art b 293 4 314 27 1420 686 80 88 20\n")
def xymenu():
    o="\npage xy-menu 2 over\n#: y/mx1 y/mx2 y/menu y/ia-menu y/ia-menu2\n#- t 0 0 428 240 b 164 100 316 140\n#+\n"
    for k in range(6):
        a,b=(k%2)*160.5,(k//2)*60; y=34+k*108
        o+=f"if b {CX[0]+a} {CX[1]+b} {CX[2]} 90\npan 1424 {y-2} 456 100 50 f04a3c d81e1e 1 ffffff 6\nfi\nart b {6.5+a} {44+b} {152.5+a} {76.5+b} 1430 {y+4} 444 88 44\nhit {4+a} {40+b} {154+a} {80+b} 1424 {y} 456 96\n"
    return o+"art b 288 216 312 238 1800 686 80 76 16\nhit 288 216 312 238 1800 686 80 76\n"
CX=(6,49,'e02b2b')
def orasmenu():
    o="\npage oras-menu 4 over\n#: or/menu or/menu2 or/ia-menu or/ia-menu2\n#- t 0 0 428 240 b 168 100 316 137 b 0 40 160 80\n#+\n"
    for k in range(6):
        a,b=(k%2)*160.5,(k//2)*60; y=34+k*108
        o+=f"""if b {CO[0]+a} {CO[1]+b} {CO[2]} 90
pan 1424 {y-2} 456 100 20 ff3a2c e01010 1 ffffff 6
fi
art b {6+a} {43+b} {152+a} {77+b} 1430 {y+4} 444 88 16
"""
    return o+"art b 293 220 313 239 1800 686 80 76 16\n"
CO=(8,47,'f70203')
def smcmd():
    B=[('FIGHT',(1010,250),'f2603a c81e2a',(258,110.8,319.6,125.6),(240,120,'db0001',120),(246,96,320,140),(243,40,320,198)),
       ('MON',(1274,216),'7fd23c 2f8f2a',(0,93.2,70,108.5),(80,68,'ff9a96',110),(0,64,78,111),(0,41,78,113)),
       ('BAG',(1504,170),'e0b81e 9a7a08',(12,177.5,52,194.5),(81,152,'fe9899',110),(0,146,78,196),(0,125,78,197)),
       ('RUN',(1688,184),'38b0d8 1a6a9c',(139,215.5,179,232.5),(161,188,'e50100',120),(96,196,226,240),(90,193,232,240))]
    o="\npage sm-battle 3 over\n#: moon/bat1 moon/bat-c1 moon/bat-c2 moon/bat-c3 moon/ia-bat moon/ia-bat2\n#- t 0 0 428 240 b 60 0 245 192 b 145 0 175 215\n#+\n"
    for lk in('own','pieces'):
        o+=lk+'\n'
        for n,(X,W),col,l,c,crop,h in B:
            o+=f"if b {c[0]} {c[1]} {c[2]} {c[3]}\npan {X-6} 914 {W+12} 132 44 fff3b0 ffb020 1 ffffff 5\nfi\n"
            if lk=='own':
                w=(l[2]-l[0])*56/(l[3]-l[1]); w=min(w,W-24); H=w*(l[3]-l[1])/(l[2]-l[0])
                o+=f"pan {X} 920 {W} 120 38 {col} 1 ffffff 5\n{'lit' if n=='FIGHT' else 'ink'} b {l[0]} {l[1]} {l[2]} {l[3]} {X+(W-w)/2:.0f} {980-H/2:.0f} {w:.0f} {H:.0f} {'72 108' if n=='FIGHT' else '140 205'} ffffff\n"
            else: o+=f"art b {crop[0]} {crop[1]} {crop[2]} {crop[3]} {X} 920 {W} 120 30\n"
            o+=f"hit {h[0]} {h[1]} {h[2]} {h[3]} {X} 920 {W} 120\n"
    return o+"both\nart b 0 0 38 31 1760 790 120 98 24\n"
def smmoves():
    o="\npage sm-moves 3 over\n#: moon/golpes moon/ia-golpes moon/ia-golpes2\n#- t 0 0 428 240 b 140 20 320 230 b 85 60 150 140\n#+\n"
    for lk in('own','pieces'):
        o+=lk+'\n'
        for k in range(4):
            X,Y,b=1000+(k%2)*448,790+(k//2)*134,k*50
            o+=f"if b 149 {46+b} fc8d84 120\npan {X-6} {Y-6} 440 134 34 fff3b0 ffb020 1 ffffff 5\nfi\n"
            if lk=='own':
                o+=f"""art b 277.4 {28.5+b} 280.6 {62+b} {X} {Y} 428 122 28
ink b 166 {30+b} 277 {46.6+b} {X+22} {Y+5} 333 50 110 40 101418
art b 160 {50.6+b} 205.4 {64.4+b} {X+18} {Y+56} 142 43 21
ink b 208.6 {50+b} 279 {66+b} {X+176} {Y+54} 214 48 165 225 ffffff
if b 250 {70+b} 222222 26
art b 243 {66+b} 318 {74.6+b} {X+226} {Y+99} 186 22 10
fi
hit 146 {25+b} 320 {76+b} {X} {Y} 428 122
"""
            else: o+=f"""art b 159 {26+b} 320 {71.6+b} {X} {Y} 428 122 24
art b 144.6 {22.6+b} 163.4 {41.4+b} {X-24} {Y-14} 50 50 25
if b 250 {70+b} 222222 26
art b 243 {65.6+b} 319.4 {75+b} {X+223} {Y+105} 203 25 11
fi
"""
    return o+"both\nart b 0 206 40 240 880 936 110 94 20\n"
def cmd4(name,g,shots,fora,B,r):
    """comandos em barra: (X,W), cor lisa do botao, palavra, toque, cursor"""
    o=f"\npage {name} {g} over\n#: {shots}\n#- t 0 0 428 240 {fora}\n#+\n"
    for (X,W),cor,w,h,c,q in B:
        k=min(3,(W-8)/(w[2]-w[0])); a,b=(w[2]-w[0])*k,(w[3]-w[1])*k
        o+=f"if b {c} 70\npan {X-6} 924 {W+12} 122 {r+6} fff3b0 ffb020 1 ffffff 5\nfi\nart b {cor} {X} 930 {W} 110 {r}\n{'cut' if q else 'art'} b {w[0]} {w[1]} {w[2]} {w[3]} {X+(W-a)/2:.0f} {985-b/2:.0f} {a:.0f} {b:.0f} {q+' 45 95' if q else ''}\nhit {h} {X} 930 {W} 110\n"
    return o
def mov4(name,g,shots,cur,L,R,rows,back,r,D):
    o=f"\npage {name} {g} over\n#: {shots}\n#- t 0 0 428 240 b 0 {rows[0]+3} {L-4} {rows[1]-4} b {R+4} {rows[0]+3} 320 {rows[1]-4} b 0 {rows[0]+63} {L-4} {rows[1]+56} b {R+4} {rows[0]+63} 320 {rows[1]+56} b 0 160 250 240 b 0 22 320 {rows[0]} b 50 90 100 112 b 240 90 290 112\n#+\n"
    for k in range(4):
        b=(k//2)*59.8; X,Y=1000+(k%2)*448,770+(k//2)*150; a,z=(0,L) if k%2==0 else (R,320)
        o+=f"if b {cur[k]} 70\npan {X-6} {Y-6} 444 150 {r+6} fff3b0 ffb020 1 ffffff 5\nfi\n"
        p,n,t,q=D[k%2]
        o+=f"""own
art b {p[0]} {p[1]+b:g} {p[2]} {p[3]+b:g} {X} {Y} 432 138 {r}
pan {X} {Y} 432 138 {r} 000000 000000 0.38
ink b {n[0]} {n[1]+b:g} {n[2]} {n[3]+b:g} {X+36} {Y+5} 360 {360*(n[3]-n[1])/(n[2]-n[0]):.0f} 70 25 ffffff
art b {t[0]} {t[1]+b:g} {t[2]} {t[3]+b:g} {X+20} {Y+79} 150 46 23
ink b {q[0]} {q[1]+b:g} {q[2]} {q[3]+b:g} {X+186} {Y+77} 232 {232*(q[3]-q[1])/(q[2]-q[0]):.0f} 170 225 ffffff
hit {a} {rows[0]+b:g} {z} {rows[1]+b:g} {X} {Y} 432 138
pieces
art b {a} {rows[0]+b:g} {z} {rows[1]+b:g} {X} {Y} 432 138 {r}
both
"""
    return o+f"if b 160 186 33303a 34\nart b 104 163 216 240 780 780 200 137 40\nfi\nart b {back} 862 938 122 104 24\n"
def box(name,g,shots,fora,side='r'):
    return f"\npage {name} {g} over\n#: {shots}\n#- t 0 0 428 240 {fora}\npan 1076 356 808 608 26 ffffff ffffff 0.9\nart b 0 0 320 240 1080 360 800 600 22\n"
def wait(name,g,shots):
    """enquanto o turno acontece: a tela de baixo nao mostra nada, fica so a luta"""
    return f"\npage {name} {g} over\n#: {shots}\n#- t 0 0 428 240 b 150 110 170 130\n#+\n"
def menus():
    XC=(((1010,262),'78 84 96 118',(120,89.6,198.4,111.4),'48 36 272 170','201 102 f5d3d6',''),((1286,170),'50 200 56 236',(8,209,52,227),'0 182 84 240','42 176 dfe5e0','51 218'),((1470,170),'176 214 184 238',(139,215,179,232.6),'112 192 206 240','162 195 c9e4f4','181 224'),((1654,236),'316.4 206 319.4 236',(250,210.6,318.6,231),'236 182 320 240','292 183 cff2d2','251.5 222'))
    OC=(((1010,262),'90 84 106 116',(118,89,198.6,111),'56 30 264 180','203 102 fbd1d3','118 100'),((1286,170),'56 206 64 232',(8,209.6,54,231),'0 186 88 240','36 184 d7d7d6','55 220'),((1470,170),'182 213 188 235',(140,214.6,180,233),'114 196 206 240','164 197 d7d7d7','181.5 222'),((1654,236),'262 196 300 206',(254,209,318.6,231),'236 180 320 240','296 178 dbd9da','252 218'))
    XF='b 0 0 320 36 b 0 36 60 176 b 262 36 320 176 b 80 60 240 160 b 0 164 320 204 b 86 176 114 240 b 206 176 234 240'; OF='b 110 80 220 150 b 20 170 60 200 b 150 180 180 205 b 280 165 310 195'
    XM=('66 47 d9eaf5','258 48 e4e2e1','66 95 dce2e6','257 107 dfe9f3'); OM=('67 47 f8d8d5','265 44 dbdbd9','74 104 d7d5d7','258 108 f0dedb')
    return ("\n# ==== the X menu, one under the other at the top right, and the battles' menus, over the game\n"+xmenu('usum-menu',1,'um/menu0 um/ia-m0',um1)+xmenu('usum-menu2',1,'um/menu1 um/ia-menu um/ia-menu2',um2)+xmenu('sm-menu',3,'moon/menu1 moon/menu2 moon/ia-menu moon/ia-menu2',sm)+xymenu()+orasmenu()
     +smcmd()+smmoves()+box('sm-battle-party',3,'moon/batx2','b 0 14 312 206')+box('sm-battle-bag',3,'moon/batx1','b 0 0 320 206')
     +cmd4('xy-battle',2,'y/bat1 y/bat-c2 y/bat-c3 y/bat-c4 y/mega y/ia-bat y/ia-bat2',XF,XC,55)+mov4('xy-moves',2,'y/bat2 y/gol2 y/gol3 y/gol4 y/ia-golpes y/ia-golpes2',XM,158,161.5,(41.5,98.5),'258 196 320 240',54,(((6,50,22,67),(24,51.4,124,69.4),(2,73.6,48.6,87.2),(62,73.6,140,88.6)),((298,50,314,67),(190,51.4,290,69.4),(179.2,73.6,225.8,87.2),(239.4,73.6,317.4,88.6))))
     +box('xy-battle-party',2,'y/battime','b 0 0 320 176')+box('xy-battle-bag',2,'y/batbolsa','b 0 0 60 40')+box('xy-battle-switch',2,'y/troca','b 60 40 250 125')
     +cmd4('oras-battle',4,'or/bat1 or/bat-c2 or/bat-c4',OF,OC,20)+mov4('oras-moves',4,'or/gol1 or/gol2 or/gol3 or/gol4 or/ia-bat',OM,155,164,(44,100),'258 198 320 240',16,(((5,51,21,68),(22,52.6,122,69.2),(1.6,72.6,48.4,88.4),(62,72.6,140,88.2)),((299,51,315,68),(192,52.6,292,69.2),(271.6,72.6,318.4,88.4),(178.4,72.6,256.4,88.2))))
     +box('oras-battle-party',4,'or/battime','b 0 0 320 176')+box('oras-battle-bag',4,'or/batbolsa','b 0 0 60 40')+wait('sm-wait',3,'moon/espera1 moon/espera2 moon/espera3')+wait('xy-wait',2,'y/espera1 y/espera2 y/espera3')+wait('oras-wait',4,'or/ia-golpes or/ia-golpes2 or/ia-bat2'))

import re
def volta(t):
    """o botao de voltar de Sun/Moon e Ultra: o canto azul e a bolinha do B, cada um com o seu recorte"""
    def f(m):
        x,y,w,h=map(float,m[2].split()[:4]); k=h/31; y1=y+h
        return f"art b 0 211.5 30 239 {x:g} {y1-28.5*k:.0f} {30*k:.0f} {27.5*k:.0f} {9*k:.0f}\nart b 23.4 208.8 38.8 224.2 {x+23.4*k:.0f} {y1-31.2*k:.0f} {15.4*k:.0f} {15.4*k:.0f} {7.7*k:.0f}"
    return re.sub(r"(?m)^art b 0 (?:206|208|209) (?:36|40|42) 240 ([^\n]*)$",lambda m:f([0,0,m[1]]),t)
def usum(s):
    if 'art b 84 208 206 240 760' not in s: return s
    def r(a,b,n=1):
        nonlocal s
        assert s.count(a)==n,(s.count(a),a); s=s.replace(a,b)
    for y,X in((0,60),(32,530)):
        i=s.index(f"if b 89 {14+y} 7a1a12 40\npan {X} 412"); j=s.index("end\n",i)
        s=s[:i]+f"pan {X} 415 450 88 24 7fe05a 1f9a55 1 ffffff 4\nart b 3.4 {6.4+y} 138 {33+y} {X} 415 450 88 24\n"+s[j:]
    r("ink b 92 47 156 57 520 224 376 58 200 235 ffffff","cut b 93 47.9 156 57 526 229 370 54 91.4 53 70 125"); r("ink b 256 65 319 75 1416 224 370 58 200 235 ffffff","cut b 256.4 65.9 319.4 75 1418 229 370 54 254.6 71 70 125")
    r("ink b 27 45 48 56 150 228 116 60 200 235 ffffff","cut b 15.4 45 46.4 56 112 226 166 59 49.6 51 80 135"); r("ink b 191 63 212 74 1040 228 116 60 200 235 ffffff","cut b 179.4 63 210.4 74 1002 226 166 59 177.4 70 80 135")
    r("cut b 53 45 66 57 270 226 65 60","cut b 53 45 66 55.4 290 228 65 52"); r("cut b 217 63 230 75 1160 226 65 60","cut b 217 63 230 73.4 1180 228 65 52")
    r("art b 84 208 206 240 760 930 495 130 20\n","art b 88 211.5 204 240 776 944 471 116 40\nart b 83.2 209.2 98.6 224.6 757 935 62 62 31\n"); r("art b 212 208 320 240 1390 930 438 130 20\n","art b 213 211.5 320 240 1394 944 434 116 40\nart b 208.8 209.2 224.2 224.6 1377 935 62 62 31\n")
    r("ink t 50 84 400 146 90 236 860 152 190 235 ffffff","ink t 50 84 400 146 90 236 860 152 190 235 3a2408")
    r("ink t 36 221 122 238 660 772 300 60 185 235 ffffff","ink t 36 221 120 237 660 772 293 56 185 235 ffffff")
    r("art b 150 10 168 30 1020 62 82 91 40\n",""); r("ink b 165 10 300 27 1124 66 608 77 130 60 21301f","ink b 167 10 300 27.6 1133 66 599 79 130 60 21301f")
    r("art b 120 217 320 240 1000 966 860 99\n","rep 8 24.1 0 106 0\nart b 125 220.4 144.4 239.8 1016 968 94 94 26\nend\n")
    r("art b 120 212 320 240 1000 956 860 120\n","rep 8 24.1 0 106 0\nart b 125 220.4 144.4 239.8 1016 968 94 94 26\nend\n")
    r("art b 2 27 19 45 40 122 92 98 30\n",""); r("art b 165 45 182 63 930 122 92 98 30\n",""); r("art b 208 209 226 229 1170 908 92 102 40\n","")
    r("art b 0 9 18 29 250 96 90 100 40\n","")
    r("cut b 296 212 310 226 1690 924 70 70 295 219 60 100\n","if b 302 223 1a90f0 60\ncut b 296 212 306.6 226 1690 924 53 70 295 219 60 100\nfi\n")
    r("ink b 2 3 316 44 100 86 1000 131 150 215 ffffff","ink b 4 7 314 42 106 98 988 112 150 215 ffffff"); r("ink b 228 210 294 226 1370 918 330 80 120 60 14303f","ink b 231.4 211.4 294 226 1387 925 313 73 120 60 14303f")
    # a equipe: numeros so em letras, retrato sem o item cortado, item solto, botoes sem a moldura branca
    for a,b,X in((0,0,90),(164,18,980)):
        i=s.index(f"if b {8+a if a==0 else 171} {35+b} d8302a 80\npan {X} 50"); j=s.index("hit ",i)
        s=s[:i]+f"""if b {20+a} {8+b} ff8a0a 60
pan {X} 50 850 250 40 fff3b0 f0a020 1 ff9d1e 9
fi
art b {17.6+a} {14.5+b} {47+a} {43.9+b} {X+36} 74 150 150 75
if b {48+a} {36+b} dfb832 60
art b {45.8+a} {34.2+b} {54.2+a} {43.8+b} {X+150} 172 47 54 8
fi
ink b {55+a} {20+b} {156+a} {37.6+b} {X+226} 72 495 86 80 35 1b2a20
art b {65+a} {38+b} {156+a} {46.7+b} {X+216} 158 590 58 26
lit b {93+a} {47.7+b} {154.6+a} {55+b} {X+438} 230 362 43 130 205 ffffff
if b {100+a} {20+b} ff7f98 45
art b {15.4+a} {42.5+b} {64.6+a} {55.5+b} {X+26} 234 200 53 10
else
ink b {15.6+a} {46.6+b} {45.4+a} {54.7+b} {X+22} 229 162 44 140 190 ffffff
cut b {53+a} {45+b} {66+a} {54.6+b} {X+200} 226 65 48 {51+a} {50+b} 60 100
fi
"""+s[j:]
    r("art b 88 211.5 204 240 776 944 471 116 40\n","art b 91 211.8 196.6 239 788 945 429 111 44\n"); r("art b 213 211.5 320 240 1394 944 434 116 40\n","art b 216.5 211.8 319 239 1408 945 417 111 40\n")
    return s
