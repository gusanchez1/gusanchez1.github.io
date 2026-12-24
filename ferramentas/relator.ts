/** Relatório dos testes de navegador: uma linha por verificação, com a versão dos arquivos e a data. */
import type { FullResult, Reporter, TestCase, TestResult } from '@playwright/test/reporter';
import { mkdirSync, writeFileSync } from 'node:fs';
import { versaoDe } from './versao.ts';

export default class Relator implements Reporter {
  private linhas: string[] = [];
  private contagem: Record<string, number> = {};

  onTestEnd(teste: TestCase, r: TestResult) {
    const navegador = teste.parent.project()?.name ?? '?';
    this.contagem[`${navegador} ${r.status}`] = (this.contagem[`${navegador} ${r.status}`] ?? 0) + 1;
    const falha = r.status === 'passed' || r.status === 'skipped' ? '' : ` — ${r.error?.message?.replace(/\[[0-9;]*m/g, '').split('\n').slice(0, 6).join(' / ')}`;
    this.linhas.push(`| ${r.status} | ${navegador} | ${teste.title}${falha.replace(/\|/g, '\\|')} |`);
  }

  onEnd(resultado: FullResult) {
    const dist = process.env.DIST || 'dist';
    const resumo = Object.entries(this.contagem).sort().map(([k, n]) => `- ${k}: ${n}`).join('\n');
    mkdirSync('resultados', { recursive: true });
    writeFileSync(
      'resultados/navegador.md',
      `# Testes de navegador\n\n- Versão dos arquivos testados (hash do dist): \`${versaoDe(dist)}\`\n- Executado em: ${new Date().toISOString()}\n- Resultado geral: ${resultado.status}\n\n${resumo}\n\n| Resultado | Navegador | Verificação (página · idioma · tema · resolução) |\n| --- | --- | --- |\n${this.linhas.join('\n')}\n`,
    );
  }
}
