# gera as páginas de X/Y (2) e Omega Ruby/Alpha Sapphire (4), que têm a mesma geometria, e Sun/Moon (3)
E=r'D:/Projetos/Pokemon Collection Launcher/forks/codigo/fulldex/tools/pc/usum-addon/usum_pages.txt'
s=open(E,encoding='utf8').read(); s=s.split('\n# ==== X, Y')[0].rstrip()+'\n'
def duo(name,g,shots,bg='t 0 0 428 240',dark='0.55',flag=''):
    return f"""
page {name} {g}{flag}
#: {shots}
back {bg}
pan 0 0 1920 1080 0 000000 000000 {dark}
art t 0 0 428 240 30 247 1045 586 14
art b 0 0 320 240 1095 247 795 586 14
"""
def bag(name,g,shots,P):
    o=f"""
page {name} {g}
#: {shots}
own
fill {P['bg']}
pan 60 36 920 352 34 {P['card']} 1 ffffff 5
ink t 150 2 280 18 325 48 390 48 {P['head']}
cut t 200 64 227 88 96 112 124 110 {P['ico']} 22 55
ink t 120 36 310 56 230 110 684 72 {P['name']}
ink t 234 66 280 84 780 176 184 72 {P['name']}
ink t 60 106 364 164 100 238 778 148 {P['desc']}
"""
    for X,sy in((60,0),(530,33)):
        o+=f"""rep 3 0 66 0 172
pan {X} 440 450 108 26 {P['mon']} 1 ffffff 5
art b 13 {43.6+sy} 143 {74.8+sy} {X} 440 450 108 26
end
"""
    o+=f"""pan 1010 30 850 890 44 {P['list']} 0.4
rep 6 0 30 0 142
if b {P['cur']}
pan 1070 58 720 118 50 {P['on']} 7
else
pan 1070 58 720 118 50 {P['off']} 5
fi
ink b 168.6 20.6 302 39.2 1132 76 610 85 {P['li']} 21301f
hit 160 15 312 44 1070 58 720 118
end
art b 315 10 319.6 204 1824 60 14 830 7
pan 0 950 1920 130 0 {P['bar']} 1
rep 5 32 0 156 0
art b 1 4 32 35 60 948 128 128 64
end
rep 4 40 0 180 0
art b 166 211 194 239 1150 952 122 122 61
end
pieces
back {P['back']}
art t 0 0 428 180 40 30 940 395 24
rep 3 0 66 0 160
art b 2 44 156 74 40 450 462 90 10
art b 2 77 156 107 518 450 462 90 10
end
pan 0 950 1920 130 0 {P['bar']} 1
rep 5 32 0 118 0
art b 1.5 4.5 31.5 34.5 60 964 102 102 51
end
rep 4 40 0 130 0
art b 166.4 211.6 193.6 238.8 1200 964 102 102 51
end
art b 158 12 320 208 1050 24 740 895 24
"""
    return o
def party(name,g,shots,P):
    o=f"""
page {name} {g}
#: {shots}
own
fill {P['bg']}
"""
    for X,a,b in((90,0,0),(980,161,10)):
        o+=f"""rep 3 0 65 0 285
if b {P['cur'][0 if a==0 else 1]}
pan {X} 50 850 250 {P['r']} {P['on']} 9
else
pan {X} 50 850 250 {P['r']} {P['off']} 6
fi
pan {X+28} 74 164 164 82 ffffff ffffff 1 {P['aro']} 5
art b {P['fx']-15+a} {P['fy']-15+b} {P['fx']+15+a} {P['fy']+15+b} {X+28} 74 164 164 82
if b {34+a} {34+b} d9bb3f 60
art b {29.8+a} {32+b} {38.4+a} {42.6+b} {X+158} 184 47 58 8
fi
ink b {39+a} {P['ny']+b} {138+a} {41+b} {X+217} {105+(P['ny']-21)*4.9:.0f} 490 {(41-P['ny'])*4.9:.0f} 150 60 1b2a20
art b {24.4+a} {43.6+b} {104.2+a} {51+b} {X+220} 212 380 35 17
ink b {29.4+a} {52+b} {99+a} {61.2+b} {X+616} 206 212 48 150 60 1b2a20
art b {80+a if P['lv'] else 45+a} {7+b if P['lv'] else 12+b} {128+a if P['lv'] else 86+a} {18+b if P['lv'] else 23+b} {X+224} 60 {196 if P['lv'] else 168} 45 16
cut b {139.4+a} {25.4+b} {150.4+a} {38.8+b} {X+738} 116 66 82 {P['gen'].format(136+a,26+b)} 50 100
hit {4+a} {6+b} {154+a} {64+b} {X} 50 850 250
end
"""
    o+=f"""pan 0 940 1920 140 0 {P['bar']} 1
art b 8 211 141 240 90 948 567 124 62
art b 240 211 270 240 1570 948 128 124 62
art b 280 211 310 240 1730 948 128 124 62
pieces
back b 158.6 66 160.6 112
art b 0 0 320 209 217 16 1486 971 40
pan 0 995 1920 85 0 {P['bar']} 1
art b 6 210 141 240 217 999 360 80 40
art b 240 210 312 240 1500 999 192 80 40
"""
    return o
def pmenu(name,g,shots,P):
    W,N='ink b 228.4 218.2 309.8 232.6 1314 911 440 78 130 60 14303f','ink b 236.8 218.2 309.8 232.6 1360 911 394 78 130 60 14303f'; P=dict(P,l1=N if P['nar'] else W,l2=W if P['nar'] else N)
    return f"""
page {name} {g}
#: {shots}
back t 10 0 410 240
own
pan 0 0 1920 1080 0 0a2015 0a2015 0.35
pan 60 60 1100 230 40 {P['msg']}
ink b 10 11 310 45 113 96 990 112 150 215 ffffff
rep 6 0 -30 0 -150
if b {P['hp']} {P['has']}
if b {P['cur']}
pan 1230 890 600 124 {P['r']} {P['on']} 8
else
if b {P['cur2']}
pan 1230 890 600 124 {P['r']} {P['on']} 8
else
pan 1230 890 600 124 {P['r']} {P['off']} 5
fi
fi
if b {P['volta']} 40
ink b 228.4 218.2 295 232.6 1314 911 360 78 130 60 14303f
cut b 296.6 217.4 {P['vx']} 231.8 1693 911 {5.1*(P['vx']-296.6):.0f} 74 296 219 45 95
else
if b {P['cond']}
{P['l1']}
else
{P['l2']}
fi
fi
hit 222 212 318 238 1230 890 600 124
fi
if b {P['sub']}
if b {P['scur']}
pan 640 890 560 124 {P['r']} {P['on']} 8
else
pan 640 890 560 124 {P['r']} {P['off']} 5
fi
ink b 138 218.2 208 232.6 724 911 378 78 130 60 14303f
hit 131 212 215 238 640 890 560 124
fi
end
pieces
pan 0 0 240 1080 0 {P['veu']}
pan 1680 0 240 1080 0 {P['veu']}
art b 0 0 320 240 240 0 1440 1080
"""
def options(name,g,shots,P):
    return f"""
page {name} {g}
#: {shots}
back t 0 0 428 180
own
pan 250 50 1420 960 50 {P['box']} 0.95 ffffff 6
rep 5 0 30 0 130
if b {P['cur']}
pan 310 90 1300 108 {P['r']} {P['on']} 7
else
pan 310 90 1300 108 {P['r']} {P['off']} 5
fi
ink b 14 50 142 70 340 94 640 100 {P['lab']}
pan 1100 102 400 84 {P['r2']} {P['val']} 1
ink b 168 50 288 70 1020 94 560 100 {P['valc']}
cut b 144 49 161 72 1020 100 68 88 162 48 40 90
cut b 297 49 315 72 1520 100 70 88 296 48 40 90
hit 4 46 144 76 310 90 700 108
hit 144 46 316 76 1020 90 590 108
end
pan 310 760 1300 210 34 {P['msg']}
ink t 14 188 414 232 360 780 1200 132 150 215 ffffff
art b 46 211 72 239 100 940 120 126 60
art b 100 211 208 240 1690 830 215 58 28
art b 211 211 319 240 1690 920 215 58 28
pieces
art b 0 28 320 209 247 20 1426 807 24
art t 0 184 428 238 247 840 1426 180 14
art b 46 211 72 239 80 950 110 116 55
art b 100 211 208 240 1690 900 215 58 28
art b 211 211 319 240 1690 980 215 58 28
"""
def summary(name,g,shots,P):
    return f"""
page {name} {g}
#: {shots}
#- t 0 0 428 240 b 0 0 140 208 b 144 14 318 206
back {P['back']}
art t {P['info']} 50 30 500 505 18
art t {P['st']} 50 552 500 {P['sth']} 18
art b 0 0 141 209 610 30 600 890 24
art b 141 4 317 206 1240 30 640 735 24
art t {P['ab']} 1240 785 640 {P['abh']} 14
pan 0 970 1920 110 0 {P['bar']} 1
art b 0 211 320 240 420 974 1080 98
"""
xy=dict(bg='f08a2a a33a12',card='fff3d8 ffc983',head='90 40 7a3c10',ico='198 66',name='150 225 4a2008',desc='70 30 4a2008',mon='6b5440 33251c',li='150 60',list='7a2a08 5a1c04',
  cur='164 21 e9272e 80',on='ffffff ffe9a8 1 ff5a3c',off='fffef2 e8e4c4 1 9c8c40',bar='f4f4f4 c4c4c8',back='t 60 60 180 90')
oras=dict(bg='ffd84a 7cc85c',card='fff6b0 ffd23c',head='70 25 1c4fae',ico='192 74',name='120 40 3a3010',desc='130 50 1d3a4a',mon='0f5a70 063848',li='110 45',list='0f6a7a 0a4a58',
  cur='165 17 f90300 110',on='ffffff ffe07a 1 e8382c',off='ffd45a f7a41c 1 fff4d0',bar='2c8c84 0f4c50',back='t 250 30 390 60')
pg='\n# ==== X, Y (2), Omega Ruby and Alpha Sapphire (4): the same places, each with its colours\n'
pg+=duo('xy-title',2,'y/ab1',bg='b 20 20 300 180',dark='0.7',flag=' open')+duo('xy-continue',2,'y/ab2',bg='b 0 120 320 200',dark='0.25',flag=' open')
pg+='\npage xy-field 2 field\n#: y/pss y/pss2 y/ab4\n'
pg+=duo('xy-dex-top',2,'y/dex1',bg='b 10 200 200 235')+duo('xy-dex',2,'y/dex2 y/dex3',bg='t 20 40 60 80',dark='0.2')+duo('xy-card',2,'y/cartao y/ia-c',bg='t 414 20 427 230',dark='0.15')
pg+=bag('xy-bag',2,'y/bolsa y/bolsa2 y/ia-b',xy)
pg+=party('xy-party',2,'y/time y/ia-a',dict(bg='7fc7a4 2a7a63',r=110,cur=('3 58 f23531 100','164 68 f23531 100'),on='ffffff f3e9b8 1 ff5a3c',off='fafaf4 d4d8c8 1 4aa82c',ny=21,fx=20.5,fy=24,aro='4aa82c',gen='{} {}',lv=1,lvc='2c7a18',bar='f4f4f4 c4c4c8'))
pg+=pmenu('xy-party-menu',2,'y/time-menu y/tm2 y/tm3 y/ia-a2',dict(veu='ffffff ffffff 0.5',msg='30363c 14181c 0.95 6a747c 5',has='3a3a3e 45',hp='276 237',vx=311.4,volta='303 230 4a6a8c',cond='232 227 444748 50',nar=1,cur='316 214 d72624 100',cur2='222 213 df2b2b 100',sub='175 237 3a3b3f 45',scur='132 213 df2b2b 100',r=60,on='ffffff ffe9a8 1 ff5a3c',off='ffffff c8ccd2 1 5a6068'))
pg+=options('xy-options',2,'y/opcoes y/opcoes2',dict(box='6a6470 3a3642',cur='3 49 fb3031 90',r=50,r2=36,on='ffffff ffe4f4 1 ff5a3c',off='ffffff d4d2d8 1 8a8492',lab='150 60 2a2630',val='ffffff f0dcfa',valc='150 60 5a1c64',msg='30363c 14181c 1 6a747c 5'))
pg+=duo('xy-summary',2,'y/resumo1 y/resumo1b y/resumo2',bg='t 200 28 218 60',dark='0.1')+duo('xy-summary2',2,'y/resumo3',bg='t 0 60 50 120',dark='0.1')
pg+='\npage oras-field 4 field\n#: or/campo-ab5\n'
pg+=duo('oras-title',4,'or/ab2',bg='t 0 150 428 240',dark='0.5',flag=' open')+duo('oras-continue',4,'or/ab4',bg='t 0 210 12 220',dark='0.2',flag=' open')+duo('oras-dex-top',4,'or/dex1',bg='t 10 20 90 100',dark='0.25')+duo('oras-dex',4,'or/dex2',dark='0.75')
pg+=bag('oras-bag',4,'or/bolsa or/ia-b',oras)
pg+=party('oras-party',4,'or/time or/ia-a',dict(bg='9adf8a 2f8a5c',r=36,cur=('3 57 fa0301 130','164 67 fa0301 130'),on='ffffff fff0a8 1 e8382c',off='c8fbff 5ccfe4 1 0f8fb0',ny=23.6,fx=22,fy=22,aro='0f8fb0',gen='{} {}',lv=0,lvc='0f6a86',bar='2c8c84 0f4c50'))
pg+=pmenu('oras-party-menu',4,'or/time-menu or/tm2 or/tm3 or/ia-a2',dict(veu='ffffff ffffff 0.5',msg='4f8a86 2f625e 0.97 e87060 5',has='fefefd 25',hp='254 216',vx=314.4,volta='300 226 41608c',cond='227 218 ffffff 30',nar=0,cur='314 212 f60303 100',cur2='224 212 f80301 100',sub='168 217 ffffff 30',scur='135 212 f90200 110',r=26,on='ffffff ffe07a 1 e8382c',off='ffffff d4d4d8 1 6a6a74'))
pg+=options('oras-options',4,'or/opcoes',dict(box='8f8a92 5c5862',cur='5 68 d30b0d 130',r=26,r2=20,on='ffffff fff0b8 1 e8382c',off='ffffff dcdcdc 1 9a9aa2',lab='215 170 c86a08',val='e8e8e4 cfd2cc',valc='150 60 2a2a2a',msg='5f8a86 3f625e 1 e87060 5'))
pg+=duo('oras-summary',4,'or/resumo',bg='t 405 20 425 80',dark='0.1')

pg+="\n# ==== Sun, Moon (3)\n"
pg+='\npage sm-field 3 field\n#: moon/campo moon/salvar\n\npage sm-early 3 over\n#: moon/ab3 moon/campo2 moon/bolsa6\n'
pg+=duo('sm-title',3,'moon/ab1',bg='b 20 20 300 180',dark='0.7',flag=' open')+duo('sm-continue',3,'moon/ab2',bg='b 0 0 320 180',dark='0.25',flag=' open')
pg+="""
page sm-bag 3
#: moon/bolsa moon/bolsa2 moon/ia-b
own
fill ffb52e e9621c
pan 60 36 920 352 34 fff0c4 ffc26a 1 ffffff 5
ink t 150 6 280 24 325 46 390 54 175 225 8a4412
cut t 202 56 224 82 100 116 110 130 232 60 14 40
ink t 110 38 320 57 232 112 672 61 120 60 33240c
ink t 228 62 280 80 780 180 184 64 120 60 33240c
ink t 50 88 400 148 90 236 860 148 150 210 4a2a08
"""
for X,o in ((60,0),(530,31.6)):
    pg+=f"""rep 3 0 63.2 0 112
if b 40 {30+o:g} e8f8ec 60
pan {X} 415 450 88 24 7fe05a 1f9a55 1 ffffff 4
art b 3 {8.6+o:g} 138.6 {33+o:g} {X} 415 450 88 24
else
pan {X} 412 450 98 24 c98a4a 9c5a26 0.6 ffffff 3
fi
end
"""
pg+="""art t 1 191 125 239 60 762 238 92 14
pan 320 762 660 92 24 3a3f55 23263a 0.9 ffffff 4
ink t 169 220 224 236 360 772 248 72 110 50 ffffff
ink t 306 220 366 236 660 772 270 72 110 50 ffffff
pan 1010 30 850 890 44 c4500f a83d0c 0.35
rep 7 0 28 0 122
if b 157 44 ff8c8b 100
pan 1070 58 720 100 50 ffffff ffe9a8 1 ff9d1e 7
else
pan 1070 58 720 100 50 ffffff d4e8fc 1 2f4a7a 5
fi
ink b 171 38.6 300 56 1129 64 585 83 130 60 21301f
hit 156 34 312 60 1070 58 720 100
end
art b 316 30 320 236 1822 60 14 830 7
pan 0 950 1920 130 0 c98a4a 9c5a26 1
art b 0 209 42 240 60 950 160 126 20
art b 148.6 0.4 316 22 1010 964 770 102 18
hit 147 0 317 26 1010 956 770 118
pieces
fill ffb52e e9621c
art t 19 0 409 152 50 30 936 365 24
art t 1 191 125 239 50 420 300 116 14
art t 160 214 370 239 420 440 566 70 14
art b 0 4 143 36 50 580 460 103 14
art b 0 36 143 68 526 580 460 103 14
art b 0 68 143 99 50 695 460 103 14
art b 0 99 143 131 526 695 460 103 14
art b 0 131 143 163 50 810 460 103 14
art b 0 163 143 194 526 810 460 103 14
art b 147 30 320 240 1040 30 780 900 24
pan 0 950 1920 130 0 c98a4a 9c5a26 1
art b 0 209 42 240 60 950 160 126 20
art b 148.6 0.4 316 22 1010 964 770 102 18

page sm-bag-menu 3
#: moon/bolsa-menu
back t 130 155 420 195
pan 0 0 1920 1080 0 0a1520 0a1520 0.45
art t 19 0 409 152 60 330 936 365 24
own
pan 60 60 1080 230 40 2c241c 15100c 0.95 c9a86a 5
ink b 2 3 316 44 100 86 1000 131 150 215 ffffff
rep 6 0 -28 0 -140
if b 173 229 ddeffd 45
if b 164 223 fe4535 90
pan 1230 900 600 118 59 fffbe0 ffdf70 1 ff9d1e 8
else
pan 1230 900 600 118 59 ffffff b4e6fb 1 2f8fd0 5
fi
ink b 178 214 294 232 1270 910 500 92 120 60 14303f
hit 160 212 320 238 1230 900 600 118
fi
end
pieces
art b 0 0 320 46 60 60 1080 155 24
art b 158 150 320 240 1100 480 760 422 24

page sm-party 3
#: moon/time moon/ia-a
own
fill c9f05a 25a368
"""
for X,a,b in ((90,0,0),(980,157,12)):
    pg+=f"""rep 3 0 63 0 285
if b {140+a} {25+b} f8fff8 110
if b {10+a} {38+b} f03434 75
pan {X} 50 850 250 40 fff3b0 f0a020 1 ff9d1e 9
else
pan {X} 50 850 250 40 f4fff0 9be08a 1 1c8a4c 6
fi
cut b {21.6+a} {13+b} {52+a} {42+b} {X+38} 82 170 162 {60+a} {42+b} 55 110
ink b {53+a} {28.6+b} {150+a} {44+b} {X+220} 78 485 77 110 55 1b2a20
art b {53.4+a} {46+b} {154.6+a} {61.4+b} {X+220} 160 580 80 18
cut b {53+a} {13+b} {104+a} {28+b} {X+570} 240 194 57 {60+a} {42+b} 60 120
hit {4+a} {10+b} {158+a} {66+b} {X} 50 850 250
else
pan {X} 50 850 250 40 1c8a4c 14703c 0.45
fi
end
"""
pg+="""art b 0 208 42 240 90 930 171 130 20
pieces
back b 158.6 66 160.6 206
art b 0 0 320 207 217 20 1486 961 40
art b 0 208 42 240 217 990 118 90 10

page sm-party-menu 3
#: moon/time-menu moon/ia-a2
back t 0 0 428 240
pan 0 0 1920 1080 0 0a2015 0a2015 0.45
own
pan 60 60 1080 230 40 2c241c 15100c 0.95 c9a86a 5
ink b 4 7 314 42 106 98 988 112 150 215 ffffff
rep 7 0 -28 0 -140
if b 312 224 b0f0ff 75
if b 218 216 ff877e 90
pan 1230 900 600 118 59 fffbe0 ffdf70 1 ff9d1e 8
else
pan 1230 900 600 118 59 ffffff b4e6fb 1 2f8fd0 5
fi
ink b 231 212.4 294.6 227.6 1326 917 327 78 120 60 14303f
if b 301 223 1c90f0 60
cut b 294 211 308 227.6 1690 916 72 86 290 219 60 100
fi
hit 214 206 320 234 1230 900 600 118
fi
end
pieces
pan 0 0 240 1080 0 0a2a10 0a2a10 0.6
pan 1680 0 240 1080 0 0a2a10 0a2a10 0.6
art b 0 0 320 240 240 0 1440 1080

"""
pg+=duo("sm-summary",3,"moon/resumo",bg="t 0 0 1 1",dark="0").replace("back t 0 0 1 1","fill 9adf4a 1f8f5a")
pg+=duo("any",1234,"",dark="0.84").replace("#: \n","")
pg=pg.replace('back t 0 0 0 0\nfill','fill')
from gera2 import volta,usum
s=usum(s)
a=s.index('page usum-dex 1'); s=s[:a].rstrip()+'\n'
i=s.index('page usum-summary'); j=s.index('page usum-options'); s=s[:i]+s[j:]
s+=(duo('usum-summary',1,'um/resumo1 um/resumo1b',bg='t 0 0 1 1',dark='0').replace('back t 0 0 1 1','fill b4ec48 24a06a')+duo('usum-dex',1,'um/menu2 um/ia-a',dark='0.6')+duo('usum-dex-list',1,'um/dexlista um/ia-a2',bg='t 215 60 330 150',dark='0.1')
 +duo('usum-passport',1,'um/passaporte um/ia-c',bg='t 4 226 200 238',dark='0.1')+duo('usum-album',1,'um/album um/ia-b',bg='t 0 0 214 120',dark='0.1'))
from gera2 import menus
import re
s=re.sub(r'\npage usum-menu2? 1 field\n(?:(?!\npage ).)*','',s,flags=re.S); pg+=menus()
import re
X={'usum-title': 'b 0 0 320 240', 'usum-continue': 't 80 50 330 168', 'usum-field': 't 0 0 428 240 b 24 80 296 236', 'usum-menu': 't 0 0 428 240 b 20 28 310 212', 'usum-menu2': 't 0 0 428 240 b 20 28 310 212', 'xy-title': 'b 0 0 320 240', 'xy-continue': 't 70 28 360 140', 'xy-field': 't 0 0 428 240 b 0 30 320 200', 'xy-card': 't 60 20 428 240 b 20 10 300 190', 'xy-dex': 't 0 0 428 240 b 0 26 306 206', 'xy-dex-top': '', 'oras-title': 'b 0 0 320 240', 'oras-continue': 't 60 28 366 134', 'oras-field': 't 0 0 428 240 b 0 0 244 196 b 256 20 320 200', 'oras-menu': 't 0 0 428 240 b 200 100 316 160', 'oras-dex': 't 0 0 428 240 b 0 0 308 206', 'oras-dex-top': 'b 70 10 310 200', 'sm-title': 'b 0 0 320 240', 'sm-continue': 't 70 50 366 168', 'sm-field': 't 0 0 428 240 b 24 80 296 236', 'sm-menu': 't 0 0 428 240 b 30 40 300 220', 'sm-early': 't 0 0 428 240', 'sm-summary': 't 0 0 428 240 b 0 24 160 196', 'sm-bag-menu': 'b 150 0 320 240', 'usum-dex': '', 'usum-dex-list': 't 0 0 428 240 b 116 0 312 240'}
t=re.sub(r'(?m)^at [^\n]*\n','',s+pg)
for n,v in X.items():
    if v: t=re.sub(r'(\npage %s \d[^\n]*\n#:[^\n]*\n)(?:#-[^\n]*\n)?'%n,lambda m:m[1]+'#- '+v+'\n',t)
i=t.index('page usum-title'); j=t.index('page usum-field'); t=t[:i]+t[i:j].replace('back t 0 0 428 240\npan 0 0 1920 1080 0 000000 000000 0.6','back b 20 20 300 180\npan 0 0 1920 1080 0 000000 000000 0.7',1).replace('back t 0 0 428 240\npan 0 0 1920 1080 0 000000 000000 0.6','back b 0 0 320 200\npan 0 0 1920 1080 0 000000 000000 0.35',1)+t[j:]
P=re.split(r'(?m)^(?=page )',t); vis=set(); Q=P[:1]     # cada pagina uma vez so
for x in P[1:]:
    n=x.split()[1]
    if n=='sm-bag-menu': continue          # muda com o bolso: fica com a pagina 'any', como nos outros jogos
    if n not in vis: vis.add(n); Q.append(x)
t=''.join(Q); print(len(vis),'paginas')
t=volta(t); open(E,'w',encoding='utf8',newline='\n').write(t)
