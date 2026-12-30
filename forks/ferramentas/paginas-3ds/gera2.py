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
um=dict(pill=(34,30,143,67),lab=(27,70.5,150,86.5),dy=60,cur=(38,47,'fd8985',110),order='row',ink='130 50',tint='bfeaff',rim='2f8fd0',dark='0b3a6a 082a50',fora='b 0 0 320 30')
foot="art b 182 207 320 240 1512 686 370 88 20\nart b {0} 1420 686 80 88 20\n"
um1=dict(um,foot=foot.format('293 4 314 27')); um2=dict(um,foot=foot.format('6 4 26 27'))
sm=dict(pill=(33.5,42,144,72.5),lab=(27,78,150,94),dy=55.6,cur=(37,55,'ff8683',110),order='col',ink='192 238',tint='bff4f0',rim='2a8fa8',dark='1a3f8a 122a66',fora='b 0 0 320 30',foot="art b 293 4 314 27 1420 686 80 88 20\n")
def xymenu():
    o="\npage xy-menu 2 over\n#: y/mx1 y/mx2 y/menu\n#- t 0 0 428 240 b 164 100 316 140\n#+\n"
    for k in range(6):
        a,b=(k%2)*160.5,(k//2)*60; y=34+k*108
        o+=f"if b {CX[0]+a} {CX[1]+b} {CX[2]} 90\npan 1422 {y-2} 460 100 50 ffd23c ff9d1e 1 ffffff 6\nfi\nart b {6.5+a} {44+b} {152.5+a} {76.5+b} 1430 {y+4} 444 88 44\nhit {4+a} {40+b} {154+a} {80+b} 1424 {y} 456 96\n"
    return o+"art b 288 216 312 238 1800 686 80 76 16\nhit 288 216 312 238 1800 686 80 76\n"
CX=(6,49,'e02b2b')
def orasmenu():
    o="\npage oras-menu 4 over\n#: or/menu or/menu2\n#- t 0 0 428 240 b 168 100 316 137 b 0 40 160 80\n#+\n"
    for k in range(6):
        a,b=(k%2)*160.5,(k//2)*60; y=34+k*108
        o+=f"""if b {CO[0]+a} {CO[1]+b} {CO[2]} 90
pan 1424 {y} 456 96 20 ffd23c ff9d1e 1 ffffff 6
fi
art b {6+a} {43+b} {152+a} {77+b} 1430 {y+4} 444 88 16
"""
    return o+"art b 293 220 313 239 1800 686 80 76 16\n"
CO=(8,47,'f70203')
def smcmd():
    B=[('FIGHT',(1010,250),'f2603a c81e2a',(259,109.5,319,127),(240,120,'db0001',120),(246,96,320,140),(243,40,320,198)),
       ('MON',(1274,216),'7fd23c 2f8f2a',(0,92.5,70,108.5),(80,68,'ff9a96',110),(0,64,78,111),(0,41,78,113)),
       ('BAG',(1504,170),'e0b81e 9a7a08',(12,177.5,52,194.5),(81,152,'fe9899',110),(0,146,78,196),(0,125,78,197)),
       ('RUN',(1688,184),'38b0d8 1a6a9c',(139,215.5,179,232.5),(161,188,'e50100',120),(96,196,226,240),(90,193,232,240))]
    o="\npage sm-battle 3 over\n#: moon/bat1 moon/bat-c1 moon/bat-c2 moon/bat-c3\n#- t 0 0 428 240 b 60 0 245 192 b 145 0 175 215\n#+\n"
    for lk in('own','pieces'):
        o+=lk+'\n'
        for n,(X,W),col,l,c,crop,h in B:
            o+=f"if b {c[0]} {c[1]} {c[2]} {c[3]}\npan {X-6} 914 {W+12} 132 44 fff3b0 ffb020 1 ffffff 5\nfi\n"
            if lk=='own':
                w=(l[2]-l[0])*56/(l[3]-l[1]); w=min(w,W-24); H=w*(l[3]-l[1])/(l[2]-l[0])
                o+=f"pan {X} 920 {W} 120 38 {col} 1 ffffff 5\nink b {l[0]} {l[1]} {l[2]} {l[3]} {X+(W-w)/2:.0f} {980-H/2:.0f} {w:.0f} {H:.0f} 150 215 ffffff\n"
            else: o+=f"art b {crop[0]} {crop[1]} {crop[2]} {crop[3]} {X} 920 {W} 120 30\n"
            o+=f"hit {h[0]} {h[1]} {h[2]} {h[3]} {X} 920 {W} 120\n"
    return o+"both\nart b 0 0 38 31 1760 790 120 98 24\n"
def smmoves():
    o="\npage sm-moves 3 over\n#: moon/golpes\n#- t 0 0 428 240 b 140 20 320 230 b 85 60 150 140\n#+\n"
    for lk in('own','pieces'):
        o+=lk+'\n'
        for k in range(4):
            X,Y,b=1000+(k%2)*448,790+(k//2)*134,k*50
            o+=f"if b 149 {46+b} fc8d84 120\npan {X-6} {Y-6} 440 134 34 fff3b0 ffb020 1 ffffff 5\nfi\n"
            if lk=='own':
                o+=f"""art b 282 {27.5+b} 316 {61+b} {X} {Y} 428 122 28
ink b 166 {30+b} 296 {46+b} {X+22} {Y+8} 390 48 110 40 101418
art b 158.5 {50.5+b} 206 {64.5+b} {X+18} {Y+64} 146 43 20
ink b 208 {50+b} 279 {66+b} {X+176} {Y+62} 214 48 165 225 ffffff
hit 146 {25+b} 320 {76+b} {X} {Y} 428 122
"""
            else: o+=f"art b 148 {26+b} 320 {75+b} {X} {Y} 428 122 24\n"
    return o+"both\nart b 0 206 40 240 880 936 110 94 20\n"
def cmd4(name,g,shots,fora,B,r):
    """comandos em barra: (X,W), recorte, toque, cursor"""
    o=f"\npage {name} {g} over\n#: {shots}\n#- t 0 0 428 240 {fora}\n#+\n"
    for (X,W),crop,h,c in B:
        o+=f"if b {c} 70\npan {X-6} 924 {W+12} 122 {r+6} fff3b0 ffb020 1 ffffff 5\nfi\nart b {crop} {X} 930 {W} 110 {r}\nhit {h} {X} 930 {W} 110\n"
    return o
def mov4(name,g,shots,cur,L,R,rows,back,r):
    o=f"\npage {name} {g} over\n#: {shots}\n#- t 0 0 428 240 b 0 {rows[0]+3} {L-4} {rows[1]-4} b {R+4} {rows[0]+3} 320 {rows[1]-4} b 0 {rows[0]+63} {L-4} {rows[1]+56} b {R+4} {rows[0]+63} 320 {rows[1]+56} b 0 160 250 240 b 0 22 320 {rows[0]} b 50 90 100 112 b 240 90 290 112\n#+\n"
    for k in range(4):
        b=(k//2)*59.8; X,Y=1000+(k%2)*448,770+(k//2)*150; a,z=(0,L) if k%2==0 else (R,320)
        o+=f"if b {cur[k]} 70\npan {X-6} {Y-6} 444 150 {r+6} fff3b0 ffb020 1 ffffff 5\nfi\nart b {a} {rows[0]+b:g} {z} {rows[1]+b:g} {X} {Y} 432 138 {r}\n"
    return o+f"if b 160 186 33303a 34\nart b 104 163 216 240 780 780 200 137 40\nfi\nart b {back} 862 938 122 104 24\n"
def box(name,g,shots,fora,side='r'):
    return f"\npage {name} {g} over\n#: {shots}\n#- t 0 0 428 240 {fora}\npan 1076 356 808 608 26 ffffff ffffff 0.9\nart b 0 0 320 240 1080 360 800 600 22\n"
def menus():
    XC=(((1010,276),'96 78 226 128','48 36 272 170','201 102 f5d3d6'),((1300,196),'0 196 76 238','0 182 84 240','42 176 dfe5e0'),((1510,170),'127 200 195 240','112 192 206 240','162 195 c9e4f4'),((1694,186),'242 196 320 238','236 182 320 240','292 183 cff2d2'))
    OC=(((1010,276),'102 81 222 124','56 30 264 180','203 102 fbd1d3'),((1300,196),'2 203 74 238','0 186 88 240','36 184 d7d7d6'),((1510,170),'124 203 192 236','114 196 206 240','164 197 d7d7d7'),((1694,186),'246 203 320 238','236 180 320 240','296 178 dbd9da'))
    XF='b 0 0 320 36 b 0 36 60 176 b 262 36 320 176 b 80 60 240 160 b 0 164 320 204 b 86 176 114 240 b 206 176 234 240'; OF='b 110 80 220 150 b 20 170 60 200 b 150 180 180 205 b 280 165 310 195'
    XM=('66 47 d9eaf5','258 48 e4e2e1','66 95 dce2e6','257 107 dfe9f3'); OM=('67 47 f8d8d5','265 44 dbdbd9','74 104 d7d5d7','258 108 f0dedb')
    return ("\n# ==== the X menu, one under the other at the top right, and the battles' menus, over the game\n"+xmenu('usum-menu',1,'um/menu0',um1)+xmenu('usum-menu2',1,'um/menu1',um2)+xmenu('sm-menu',3,'moon/menu1 moon/menu2',sm)+xymenu()+orasmenu()
     +smcmd()+smmoves()+box('sm-battle-party',3,'moon/batx2','b 0 14 312 206')+box('sm-battle-bag',3,'moon/batx1','b 0 0 320 206')
     +cmd4('xy-battle',2,'y/bat1 y/bat-c2 y/bat-c3 y/bat-c4 y/mega',XF,XC,55)+mov4('xy-moves',2,'y/bat2 y/gol2 y/gol3 y/gol4',XM,158,161.5,(41.5,98.5),'258 196 320 240',54)
     +box('xy-battle-party',2,'y/battime','b 0 0 320 176')+box('xy-battle-bag',2,'y/batbolsa','b 0 0 60 40')+box('xy-battle-switch',2,'y/troca','b 60 40 250 125')
     +cmd4('oras-battle',4,'or/bat1 or/bat-c2 or/bat-c4',OF,OC,20)+mov4('oras-moves',4,'or/gol1 or/gol2 or/gol3 or/gol4',OM,155,164,(44,100),'258 198 320 240',16)
     +box('oras-battle-party',4,'or/battime','b 0 0 320 176')+box('oras-battle-bag',4,'or/batbolsa','b 0 0 60 40'))
