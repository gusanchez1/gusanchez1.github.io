// Troca a foto profissional: node ferramentas/foto.ts caminho/da/foto-nova.jpg
// Gera os dois tamanhos com os mesmos nomes (endereços já divulgados), sem metadados, e devolve a foto a "pendente".
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { site } from '../src/data/site.ts';
import { atualizar, gravar } from './manifesto.ts';

const origem = process.argv[2];
if (!origem) {
  console.error('uso: node ferramentas/foto.ts <arquivo da foto>');
  process.exit(1);
}
for (const { arquivo, largura, altura } of Object.values(site.foto)) {
  // rotate() aplica a orientação da câmera antes de os metadados serem descartados.
  writeFileSync(`public/${arquivo}`, await sharp(origem).rotate().resize(largura, altura, { fit: 'cover', position: 'attention' }).webp({ quality: 82 }).toBuffer());
}
gravar(process.cwd(), (await atualizar(process.cwd())).materiais);
console.log('Foto trocada nos dois tamanhos. Confira o enquadramento e aprove em ferramentas/materiais.json.');
