/**
 * Mantém o manifesto de materiais em dia. Nunca aprova nada: isso é feito à mão, depois de revisar.
 *   npm run manifesto              mostra o que mudou
 *   npm run manifesto -- --gravar  registra arquivos novos e devolve os alterados para "pendente"
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { sha256 } from './artefato.ts';
import { arquivosDeMateriais, lerManifesto, MANIFESTO, type Material } from './materiais.ts';

const tipoDe = (f: string): Material['tipo'] =>
  f.endsWith('.pdf') ? 'curriculo' : f.endsWith('.woff2') ? 'fonte' : /favicon|apple-touch/.test(f) ? 'icone' : /og-image/.test(f) ? 'compartilhamento' : /public\/images\//.test(f) ? 'foto' : 'captura';

async function dimensoes(arquivo: string) {
  if (!/\.(png|jpe?g|webp|avif|gif|svg)$/i.test(arquivo)) return { largura: null, altura: null };
  const { width, height } = await sharp(readFileSync(arquivo)).metadata();
  return { largura: width ?? null, altura: height ?? null };
}

export async function atualizar(raiz: string) {
  let antigos: Material[] = [];
  try {
    antigos = lerManifesto(raiz);
  } catch {}
  const porCaminho = new Map(antigos.map((m) => [m.caminho, m]));
  const mudancas: string[] = [];
  const materiais: Material[] = [];
  for (const caminho of arquivosDeMateriais(raiz)) {
    const hash = sha256(join(raiz, caminho));
    const antigo = porCaminho.get(caminho);
    porCaminho.delete(caminho);
    if (antigo?.sha256 === hash) {
      materiais.push(antigo);
      continue;
    }
    const nome = basename(caminho).replace(/\.\w+$/, '');
    const projeto = caminho.match(/^src\/assets\/img\/([^/]+)\//)?.[1] ?? null;
    mudancas.push(`${antigo ? 'alterado' : 'novo'}: ${caminho}`);
    materiais.push({
      id: antigo?.id ?? (projeto ? `${projeto}/${nome.replace(/-\d+w$/, '')}` : nome),
      caminho,
      tipo: antigo?.tipo ?? tipoDe(caminho),
      projeto: antigo?.projeto ?? (projeto === 'nardelli' ? 'nardelli-barber' : projeto),
      variante: antigo?.variante ?? null,
      ...(await dimensoes(join(raiz, caminho))),
      sha256: hash,
      revisao: 'provisorio',
      aprovacao: 'pendente',
      pendencias: ['revisao', 'aprovacao-final'],
      origem: antigo ? `${antigo.origem} (alterado depois)` : 'registrado automaticamente; descrever a origem',
      ...(antigo?.urlsAntigas && { urlsAntigas: antigo.urlsAntigas }),
      // O que aparece na imagem continua valendo; a autorização do cliente, não: os bytes são outros.
      ...(antigo?.contem && { contem: antigo.contem }),
    });
  }
  for (const caminho of porCaminho.keys()) mudancas.push(`removido: ${caminho}`);
  return { materiais, mudancas };
}

export const gravar = (raiz: string, materiais: Material[]) =>
  writeFileSync(join(raiz, MANIFESTO), `{\n  "materiais": [\n${materiais.map((m) => `    ${JSON.stringify(m)}`).join(',\n')}\n  ]\n}\n`);

if (import.meta.url === pathToFileURL(resolve(process.argv[1] ?? '')).href) {
  const { materiais, mudancas } = await atualizar(process.cwd());
  console.log(mudancas.length ? mudancas.join('\n') : 'Manifesto em dia.');
  if (process.argv.includes('--gravar')) gravar(process.cwd(), materiais);
  else if (mudancas.length) process.exit(1);
}
