g=$1; c=$2; b=$3; m=$4; f="$5"; k="$6"; cd "D:/Projetos/Pokemon Collection Launcher/forks/codigo/teste-3ds"
[ $m = pecas ] && touch $g/usumfix_pieces.txt || rm -f $g/usumfix_pieces.txt
PONTO=$c bash varre.sh $g mi_${g}_${m} "$f" "ZAKURO_HD_TEXTURES=D:/Projetos/Pokemon Collection Launcher/forks/codigo/teste-3ds/pac-$g" >/dev/null 2>&1
PONTO=$b bash varre.sh $g mb_${g}_${m} "$k" "ZAKURO_HD_TEXTURES=D:/Projetos/Pokemon Collection Launcher/forks/codigo/teste-3ds/pac-$g" >/dev/null 2>&1
rm -f $g/usumfix_pieces.txt
for q in mi mb; do for x in fotos/${q}_${g}_${m}/*.jpg; do cp $x fotos/misty/${g}-${m}-$(basename $x); done; done
