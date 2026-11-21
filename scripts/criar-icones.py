"""Cria ícones de instalação a partir do logo original do Figma."""
from pathlib import Path
from PIL import Image, ImageOps

raiz = Path(__file__).resolve().parents[1]
destino = raiz / 'frontend' / 'public' / 'icons'
destino.mkdir(exist_ok=True)
with Image.open(raiz / 'frontend' / 'public' / 'assets' / 'f69a4.png') as logo:
    for tamanho in (192, 512):
        tela = Image.new('RGBA', (tamanho, tamanho), '#122d44')
        redimensionado = ImageOps.contain(logo.convert('RGBA'), (int(tamanho * .85), int(tamanho * .85)))
        tela.alpha_composite(redimensionado, ((tamanho - redimensionado.width) // 2, (tamanho - redimensionado.height) // 2))
        tela.convert('RGB').save(destino / f'icon-{tamanho}.png')
print('Ícones PWA: 192×192 e 512×512.')
