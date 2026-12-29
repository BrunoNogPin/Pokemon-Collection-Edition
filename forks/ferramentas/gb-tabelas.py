# Gera forks/codigo/fulldex/gba/frontend/gb_look_tables.h: onde fica cada coisa na memória de cada jogo
# (dos .sym da pret) e as cores de Red, Blue e Yellow (gb-cores.txt). Uso: python gb-tabelas.py
# Os .sym (pokered, pokeblue, pokeyellow, pokegold, pokesilver, pokecrystal, pokecrystal11) ficam em
# forks/codigo/simbolos: https://github.com/pret/pokered/tree/symbols e as pastas iguais dos outros três.
import json, os, re
AQUI = os.path.dirname(os.path.abspath(__file__))
SIM = os.path.join(AQUI, '..', 'codigo', 'simbolos')
SAIDA = os.path.join(AQUI, '..', 'codigo', 'fulldex', 'gba', 'frontend', 'gb_look_tables.h')
JOGOS = [('pokered', 'ea9bcae617fdf159b045185467ae58b2e4a48b9a', 1), ('pokeblue', 'd7037c83e1ae5b39bde3c30787637ba1d4c48ce2', 1),
         ('pokeyellow', 'cc7d03262ebfaf2f06772c1a480c7d9d5f4a38e1', 1),
         ('pokegold', 'd8b8a3600a465308c9953dfa04f0081c05bdcb94', 2), ('pokesilver', '49b163f7e57702bc939d642a18f591de55d92dae', 2),
         ('pokecrystal', 'f4cd194bdee0d04ca4eac29e09b8e4e9d818c133', 2), ('pokecrystal11', 'f2f52230b536214ef7c9924f483392993e226cfb', 2)]
# campo: (nome na 1ª geração, nome na 2ª)
RAM = {'tileMap': ('wTileMap', 'wTilemap'), 'mapId': ('wCurMap', 'wMapNumber'), 'mapGroup': (None, 'wMapGroup'), 'tileset': ('wCurMapTileset', 'wMapTileset'),
       'mapHeight': ('wCurMapHeight', 'wMapHeight'), 'connections': ('wCurMapConnections', 'wMapConnections'), 'north': ('wNorthConnectedMap', 'wNorthMapConnection'),
       'border': ('wMapBackgroundTile', 'wMapBorderBlock'), 'battle': ('wIsInBattle', 'wBattleMode'), 'riding': ('wWalkBikeSurfState', 'wPlayerState'),
       'partySpecies': ('wPartySpecies', 'wPartySpecies'), 'party': ('wPartyMon1', 'wPartyMon1'), 'partyCount': ('wPartyCount', 'wPartyCount'),
       'monIndex': ('wMonHIndex', None), 'enemy': ('wEnemyMonSpecies2', None), 'own': ('wBattleMonSpecies2', None), 'sprites': ('wSpriteStateData1', None),
       'hiddenFlags': ('wToggleableObjectFlags', None), 'hiddenList': ('wToggleableObjectList', None),
       'mapObjects': (None, 'wMapObjects'), 'objectMasks': (None, 'wObjectMasks'), 'usedSprites': (None, 'wUsedSprites'), 'variableSprites': (None, 'wVariableSprites')}
ROM = {'mapBanks': ('MapHeaderBanks', None), 'mapPointers': ('MapHeaderPointers', 'MapGroupPointers'), 'palettes': ('SuperPalettes', None),
       'monPalettes': ('MonsterPalettes', None), 'dexOrder': ('PokedexOrder', None), 'spriteTable': (None, 'OverworldSprites')}
# Cor da roupa de cada boneco da 1ª geração: 0 vermelho, 1 azul, 2 verde, 3 marrom, 4 rosa, 5 Poké Bola (branco e
# vermelho), 7 roxo (em Yellow, amarelo). O 6 é da segunda paleta do jogo (sombras e balões).
BONECOS = {0: 'Red CooltrainerM Rocker Waiter Lance Lorelei SilphPresident', 1: 'Blue Sailor Guard GymGuide Swimmer Gentleman Seel LittleBoy Snorlax GameboyKid OfficerJenny Captain',
           2: 'Youngster BikeShopClerk SafariZoneWorker Fisher Clerk SilphWorkerM Biker Bulbasaur Oddish', 4: 'CooltrainerF Girl Beauty Nurse Daisy Mom BrunetteGirl LinkReceptionist SilphWorkerF LittleGirl Fairy Clefairy Jigglypuff Chansey MiddleAgedWoman',
           5: 'PokeBall Paper Pokedex', 7: 'Rocket Channeler Koga Agatha Giovanni Monster Jessie James Pikachu'}
cor = {n: c for c, l in BONECOS.items() for n in l.split()}

def simbolos(nome):
    s = {}
    for l in open(os.path.join(SIM, nome + '.sym')):
        m = re.match(r'(\w\w):(\w{4}) (\S+)', l)
        if m: s[m[3]] = (int(m[1], 16), int(m[2], 16))
    return s

def cores():
    pal, tab, atual = {}, {}, None
    for l in open(os.path.join(AQUI, 'gb-cores.txt'), encoding='utf8'):
        l = l.split('#')[0].strip()
        if l.startswith('pal '):
            _, g, i, *v = l.split()
            pal.setdefault(g, {})[int(i)] = [r | g_ << 5 | b << 10 for r, g_, b in (map(int, x.split(',')) for x in v)]
        elif l.startswith('tileset '): _, n, g = l.split(); atual = int(n); tab[atual] = [g, []]
        elif l.startswith('='): tab[atual][1] = tab[int(l[1:])][1]
        elif l: tab[atual][1] += [int(c) for c in l.replace(' ', '')]
    assert all(len(t) == 96 for _, t in tab.values())
    return pal, tab

pal, tab = cores()
grupos = list(pal)
o = ['#pragma once', '// Made by forks/ferramentas/gb-tabelas.py (launcher) from pret\'s symbol files and its own colours. Do not edit by hand.',
     '#include <cstdint>', 'namespace GbLook {', 'struct Rom { uint8_t bank; uint16_t at; };',
     'struct Place { const char* sha1; int gen; bool yellow; uint16_t ' + ', '.join(RAM) + '; Rom ' + ', '.join(ROM) + '; uint8_t sprite[90]; };',
     'inline const Place kPlaces[] = {']
for nome, sha, gen in JOGOS:
    s = simbolos(nome); inv = {}
    for k, v in s.items(): inv.setdefault(v, []).append(k)
    ram = [s[n[gen - 1]][1] if n[gen - 1] else 0 for n in RAM.values()]
    rom = [s[n[gen - 1]] if n[gen - 1] else (0, 0) for n in ROM.values()]
    bon = [3] * 90
    if gen == 1:
        # (os nomes, na ordem da tabela de bonecos: o .sym não traz os números)
        ordem = json.load(open(os.path.join(AQUI, 'gb-bonecos.json')))['yellow' if nome == 'pokeyellow' else 'red']
        for i, n in enumerate(ordem): bon[i + 1] = cor.get(n, 3)
        if nome == 'pokeyellow':
            for i, n in enumerate(ordem):
                if bon[i + 1] == 7 and n != 'Pikachu': bon[i + 1] = 1
    o.append('    { "%s", %d, %s, %s, %s, { %s } }, // %s' % (sha, gen, 'true' if nome == 'pokeyellow' else 'false', ', '.join('0x%04X' % v for v in ram),
             ', '.join('{ 0x%02X, 0x%04X }' % v for v in rom), ', '.join(map(str, bon)), nome))
o += ['};', '// Red, Blue, Yellow: palette groups (8 palettes of 4 colours, RGB 555) and each tileset\'s group and tiles.',
      'inline const uint16_t kColours[%d][32] = {' % len(grupos)]
for g in grupos: o.append('    { ' + ', '.join('0x%04X' % c for i in range(8) for c in pal[g][i]) + ' }, // ' + g)
o += ['};', 'struct Tiles { uint8_t group; char tile[97]; };', 'inline const Tiles kTiles[] = {']
for i in range(24): o.append('    { %d, "%s" },' % (grupos.index(tab[i][0]), ''.join(map(str, tab[i][1]))))
o += ['};', '}', '']
open(SAIDA, 'w', encoding='utf8', newline='\n').write('\n'.join(o))
