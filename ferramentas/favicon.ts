// Gera favicon.ico e apple-touch-icon.png a partir de public/favicon.svg: node ferramentas/favicon.ts
import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const svg = readFileSync('public/favicon.svg', 'utf8');
const png = (fonte: string, lado: number) => sharp(Buffer.from(fonte), { density: (72 * lado) / 32 }).resize(lado, lado).png({ compressionLevel: 9 }).toBuffer();

// ICO é um índice seguido das imagens em PNG.
const lados = [16, 32, 48];
const imagens = await Promise.all(lados.map((l) => png(svg, l)));
const cabecalho = Buffer.alloc(6 + 16 * lados.length);
cabecalho.writeUInt16LE(1, 2);
cabecalho.writeUInt16LE(lados.length, 4);
let posicao = cabecalho.length;
lados.forEach((lado, i) => {
  const o = 6 + 16 * i;
  cabecalho.writeUInt8(lado, o);
  cabecalho.writeUInt8(lado, o + 1);
  cabecalho.writeUInt16LE(1, o + 4);
  cabecalho.writeUInt16LE(32, o + 6);
  cabecalho.writeUInt32LE(imagens[i]!.length, o + 8);
  cabecalho.writeUInt32LE(posicao, o + 12);
  posicao += imagens[i]!.length;
});
writeFileSync('public/favicon.ico', Buffer.concat([cabecalho, ...imagens]));

// No iPhone o sistema arredonda os cantos: fundo cheio e uma folga em volta das letras.
const tocar = svg.replace('viewBox="0 0 32 32"', 'viewBox="-2 -2 36 36"').replace('<rect class="fundo" width="32" height="32" rx="7"/>', '<rect class="fundo" x="-2" y="-2" width="36" height="36"/>');
writeFileSync('public/apple-touch-icon.png', await png(tocar, 180));
console.log('public/favicon.ico e public/apple-touch-icon.png gerados');
