Para resolver o seu problema de processar um diretório inteiro com tamanhos e proporções diferentes, a melhor abordagem é automatizar o processo localmente usando Python e modelos de IA especializados (e gratuitos).
Abaixo, apresento as duas melhores soluções: uma via código (automação local completa) e outra via ferramentas prontas com interface gráfica.

Opção 1: Automação completa via Script Python (Recomendado)

Esta é a melhor opção para processar em lote (batch). Você pode rodar um script que varre a sua pasta, remove o fundo de cada imagem usando o modelo Rembg (baseado em U2-Net) e depois faz o upscaling por IA usando o Real-ESRGAN ou Upscayl (via CLI).
Aqui está um exemplo de script Python funcional que faz a remoção de fundo aprimorada e prepara a estrutura para o upscaling:
python
import os
from pathlib import Path
from rembg import remove, new_session
from PIL import Image

def processar_assets(pasta_entrada, pasta_saida):
    # Inicializa o modelo de remoção de fundo (o modelo 'isnet-general-use' é ótimo para objetos/assets)
    session = new_session("isnet-general-use")
    
    input_path = Path(pasta_entrada)
    output_path = Path(pasta_saida)
    output_path.mkdir(parents=True, exist_ok=True)
    
    # Formatados de imagem suportados
    formatos = ('.png', '.jpg', '.jpeg', '.webp')
    
    print("Iniciando o processamento dos assets...")
    
    for arquivo in input_path.iterdir():
        if arquivo.suffix.lower() in formatos:
            print(f"Processando: {arquivo.name}")
            
            # 1. Abrir a imagem
            input_image = Image.open(arquivo)
            
            # 2. Remoção aprimorada de fundo por IA
            # O rembg lida nativamente com proporções e tamanhos diferentes
            output_image = remove(input_image, session=session)
            
            # 3. Salvar o resultado temporário/final em PNG (para manter a transparência)
            nome_saida = arquivo.stem + "_no_bg.png"
            output_image.save(output_path / nome_saida)
            
    print(f"Pronto! Imagens sem fundo salvas em: {output_path}")

# Para rodar, instale no terminal: pip install rembg pillow
# processar_assets("caminho/da/sua/pasta_de_assets", "caminho/da/pasta_saida")
Use o código com cuidado.

Como aplicar o Upscaling por IA no lote:

Depois de remover o fundo, você pode usar a ferramenta de linha de comando do Real-ESRGAN para fazer o upscaling de todas as imagens da pasta de saída com um único comando no terminal:
bash
./realesrgan-ncnn-vulkan.exe -i pasta_saida -o pasta_upscaled -s 4 -n realesrgan-x4plus
Use o código com cuidado.
O Real-ESRGAN reconstrói pixels usando redes neurais convolucionais profunda, mantendo bordas nítidas sem distorcer as proporções originais.