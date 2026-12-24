/**
 * Manifesto de materiais (ferramentas/materiais.json): aprovação positiva, arquivo por arquivo.
 * Vale o que está registrado e aprovado; qualquer outro byte é recusado na publicação.
 * Só guarda dados técnicos: autorizações e conversas ficam fora do repositório.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { listar, sha256 } from './artefato.ts';

export const PASTAS = ['src/assets', 'public'];
export const MANIFESTO = 'ferramentas/materiais.json';
/** Arquivos que precisam estar registrados (texto puro, como as licenças das fontes, não entra). */
export const EH_MATERIAL = /\.(png|jpe?g|webp|avif|gif|svg|ico|pdf|woff2?|mp4|webm)$/i;

export interface Material {
  /** Mesmo id para os tamanhos de uma mesma captura. */
  id: string;
  caminho: string;
  tipo: 'captura' | 'foto' | 'curriculo' | 'icone' | 'compartilhamento' | 'fonte';
  projeto: string | null;
  variante: string | null;
  largura: number | null;
  altura: number | null;
  sha256: string;
  revisao: 'provisorio' | 'revisado';
  aprovacao: 'pendente' | 'aprovado' | 'nao-autorizado';
  /** O que ainda falta confirmar. Um material aprovado não pode ter pendências. */
  pendencias: string[];
  /** Informações comerciais visíveis na imagem. 'indicadores-financeiros' exige confirmação própria na liberação. */
  contem?: ('precos' | 'bairro' | 'indicadores-financeiros')[];
  /**
   * Quando o responsável declarou que o cliente autorizou o que aparece. É só a autorização comercial:
   * não substitui a revisão, a aprovação do arquivo nem a liberação da publicação.
   */
  autorizacaoCliente?: string;
  origem: string;
  /** Endereços já divulgados que este arquivo passa a atender, só depois de aprovado. */
  urlsAntigas?: string[];
}

export const lerManifesto = (raiz: string): Material[] => JSON.parse(readFileSync(join(raiz, MANIFESTO), 'utf8')).materiais;

export const arquivosDeMateriais = (raiz: string) =>
  PASTAS.flatMap((pasta) => {
    try {
      return listar(join(raiz, pasta)).filter((f) => EH_MATERIAL.test(f)).map((f) => `${pasta}/${f}`);
    } catch {
      return [];
    }
  }).sort();

/** Arquivos de imagem citados por um projeto, como caminhos a partir da raiz. */
export function arquivosDoConteudo(valor: unknown): string[] {
  if (typeof valor === 'string') return valor.startsWith('../../assets/') ? [valor.replace('../../', 'src/')] : [];
  return valor && typeof valor === 'object' ? Object.values(valor).flatMap(arquivosDoConteudo) : [];
}

/** Incoerências entre o manifesto, os arquivos e o conteúdo. Reprovam os testes, mesmo sem publicar. */
export function conferirManifesto(raiz: string, conteudo: Record<string, unknown> = {}): string[] {
  const erros: string[] = [];
  const materiais = lerManifesto(raiz);
  const porCaminho = new Map(materiais.map((m) => [m.caminho, m]));
  if (porCaminho.size !== materiais.length) erros.push('manifesto: caminho repetido');

  const existentes = new Set(arquivosDeMateriais(raiz));
  for (const f of existentes) {
    const m = porCaminho.get(f);
    if (!m) erros.push(`${f}: arquivo não registrado no manifesto`);
    else if (m.sha256 !== sha256(join(raiz, f))) erros.push(`${f}: arquivo alterado depois do registro (o hash não confere)`);
  }
  for (const m of materiais) {
    if (!existentes.has(m.caminho)) erros.push(`${m.caminho}: registrado no manifesto, mas não existe`);
    if (m.aprovacao === 'aprovado' && (m.revisao !== 'revisado' || m.pendencias.length)) erros.push(`${m.caminho}: marcado como aprovado sem revisão ou com pendências`);
    if (m.aprovacao === 'nao-autorizado') erros.push(`${m.caminho}: material não autorizado não pode ficar no projeto`);
  }

  const citados = new Set(Object.values(conteudo).flatMap(arquivosDoConteudo));
  for (const f of citados) if (!existentes.has(f)) erros.push(`${f}: citado no conteúdo, mas não existe`);
  for (const m of materiais) if (m.tipo === 'captura' && !citados.has(m.caminho) && Object.keys(conteudo).length) erros.push(`${m.caminho}: captura que nenhum projeto usa`);
  return erros;
}

/** Materiais ainda sem aprovação, agrupados por id, em frases curtas. */
export function semAprovacao(raiz: string): string[] {
  const grupos = new Map<string, Material[]>();
  for (const m of lerManifesto(raiz)) if (m.aprovacao !== 'aprovado') grupos.set(m.id, [...(grupos.get(m.id) ?? []), m]);
  return [...grupos].map(([id, lista]) => {
    const falta = [...new Set(lista.flatMap((m) => m.pendencias))].join(', ') || 'aprovação';
    return `material sem aprovação: ${id} (${lista.length} arquivo${lista.length > 1 ? 's' : ''}; falta: ${falta})`;
  });
}
