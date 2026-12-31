O="D:/Projetos/Pokemon Collection Launcher/forks/codigo/teste-3ds"; cd "$O"
K="viva;w3;X:.3;w4;par:ia-menu;A:.3;w7;par:ia-a;A:.3;w3;par:ia-a2;B:.3;w3;B:.3;w6;DOWN:.2;w1;par:ia-menu2;A:.3;w7;par:ia-b;B:.3;w6;RIGHT:.2;w1;A:.3;w7;par:ia-c"
Kb="viva;w3;par:ia-bat;A:.3;w3;par:ia-golpes;DOWN:.2;w1;par:ia-golpes2;B:.3;w3;RIGHT:.2;w1;par:ia-bat2"
PONTO=$2 bash varre.sh $1 ia1_$1 "$K" "ZAKURO_HD_TEXTURES=$O/pac-$1" >/dev/null 2>&1; PONTO=$3 bash varre.sh $1 ia2_$1 "$Kb" "ZAKURO_HD_TEXTURES=$O/pac-$1" >/dev/null 2>&1
