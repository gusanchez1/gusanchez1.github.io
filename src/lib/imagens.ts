import type { ImageMetadata } from 'astro';

/**
 * Monta src/srcset a partir de arquivos já prontos. Nada é redimensionado nem recomprimido no build,
 * então cada imagem publicada é byte a byte um arquivo registrado no manifesto (ferramentas/materiais.json).
 */
export function conjunto(fontes: ImageMetadata[], preferida = 960) {
  const ordem = [...fontes].sort((a, b) => a.width - b.width);
  const maior = ordem.at(-1)!;
  const padrao = ordem.find((f) => f.width >= preferida) ?? maior;
  return {
    src: padrao.src,
    width: maior.width,
    height: maior.height,
    maior: maior.src,
    srcset: ordem.map((f) => `${f.src} ${f.width}w`).join(', '),
  };
}
