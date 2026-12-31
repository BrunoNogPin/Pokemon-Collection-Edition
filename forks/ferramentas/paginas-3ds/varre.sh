# varre.sh JOGO NOME "PASSOS" [CHAVE=valor] : telas cruas lado a lado, do comeco (ou PONTO=arquivo de estado)
cd "/d/Projetos/Pokemon Collection Launcher/forks/codigo/teste-3ds"; g=$1; n=$2; p=$3; shift 3; rm -f $g/data/log.txt
E=(); [ -n "$PONTO" ] && E=("LAUNCHER_RESUME=D:/Projetos/Pokemon Collection Launcher/forks/codigo/teste-3ds/$PONTO.state")
N3F=$g timeout 110 python n3.py "$n" "" "$p" LAUNCHER_ENGINE=3ds "$(cat keys.txt)" "${E[@]}" OMEGA_WIN_SIZE=1920x1080 OMEGA_NX_LOADSTATE= "$@" 2>&1 | grep -v "screen: frame"
