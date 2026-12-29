# Lido pelo CMake logo depois de project() (scripts/fork.mjs). O windres não aceita espaços nas pastas de inclusão,
# e o recurso do programa não precisa delas.
set(CMAKE_RC_COMPILE_OBJECT "<CMAKE_RC_COMPILER> -O coff --preprocessor=gcc --preprocessor-arg=-E --preprocessor-arg=-xc-header --preprocessor-arg=-DRC_INVOKED <SOURCE> <OBJECT>")
