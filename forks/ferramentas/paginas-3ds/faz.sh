# faz.sh : compila a peça e põe nas cópias de teste (nunca na do launcher)
R="/d/Projetos/Pokemon Collection Launcher"; W="$R/forks/codigo/pecas/usum"; S="$R/forks/codigo/fulldex/tools/pc/usum-addon"; cd "$W" || exit 1
export PATH="$R/forks/codigo/pecas/w64devkit/bin:$PATH"
python -I "$S/mkglsl.py" "$S/usumfix.c" . && for n in vert frag; do "$R/tools/vulkan/glslang/bin/glslang.exe" -V usumfix.$n -o usumfix.$n.spv >/dev/null || exit 1; done
python -I "$S/spv2h.py" usumfix.vert.spv usumfix.frag.spv > vk_shaders.h
gcc -O2 -Wall -Wno-unused-function -Wno-unused-variable -shared -s -I. -I"$S" -I"$R/tools/vulkan/headers/include" -o SDL2.dll "$S/usumfix.c" "$S/usumfix.def" -static-libgcc || exit 1
for g in ${@:-y um moon x us or as}; do [ -d "$R/forks/codigo/teste-3ds/$g" ] && cp SDL2.dll "$R/forks/codigo/teste-3ds/$g/SDL2_fulldex.dll"; done; echo pronto
