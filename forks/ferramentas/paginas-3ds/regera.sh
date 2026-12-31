# Refaz a tabela das paginas. Parte sempre da tabela de 13ef2d6d: usum() so age na versao escrita a mao.
git -C ../fulldex show 13ef2d6d:tools/pc/usum-addon/usum_pages.txt > ../fulldex/tools/pc/usum-addon/usum_pages.txt
python gera1.py && python ensaia.py pontos | grep -v "14 pontos 14 lisos"
