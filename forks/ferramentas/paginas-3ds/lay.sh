# lay.sh Merged|SideBySide jogo... : disposição das cópias de teste (SideBySide para fotos cruas, Merged para jogar)
cd "/d/Projetos/Pokemon Collection Launcher/forks/codigo/teste-3ds"; l=$1; shift; for g in "$@"; do sed -i "s/^layout = .*/layout = \"$l\"/" $g/config/settings.toml; done
