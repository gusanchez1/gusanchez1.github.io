/** PDF mínimo e válido, para testar a conferência de metadados sem usar documentos de verdade. */
export function pdfDeTeste(opcoes: { autor?: string; autorUtf16?: string; autorXmp?: string; texto?: string; idioma?: string; link?: string } = {}) {
  const literal = (s: string) => `(${s.replace(/([()\\])/g, '\\$1')})`;
  const utf16 = (s: string) => `<FEFF${[...s].map((c) => c.charCodeAt(0).toString(16).padStart(4, '0')).join('')}>`;
  const conteudo = `BT /F1 12 Tf 72 720 Td ${literal(opcoes.texto ?? 'Documento de teste')} Tj ET`;
  const xmp = opcoes.autorXmp
    ? `<?xpacket begin="" id="x"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:creator><rdf:Seq><rdf:li>${opcoes.autorXmp}</rdf:li></rdf:Seq></dc:creator></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>`
    : '';
  const info = [opcoes.autor && `/Author ${literal(opcoes.autor)}`, opcoes.autorUtf16 && `/Author ${utf16(opcoes.autorUtf16)}`, '/Title (Teste)'].filter(Boolean).join(' ');
  const objetos = [
    `<< /Type /Catalog /Pages 2 0 R ${xmp ? '/Metadata 7 0 R' : ''} ${opcoes.idioma ? `/Lang (${opcoes.idioma})` : ''} >>`,
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> ${opcoes.link ? `/Annots [<< /Type /Annot /Subtype /Link /Rect [72 700 200 730] /A << /S /URI /URI ${literal(opcoes.link)} >> >>]` : ''} >>`,
    `<< /Length ${conteudo.length} >>\nstream\n${conteudo}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< ${info} >>`,
    ...(xmp ? [`<< /Type /Metadata /Subtype /XML /Length ${xmp.length} >>\nstream\n${xmp}\nendstream`] : []),
  ];
  let pdf = '%PDF-1.7\n';
  const posicoes = objetos.map((o, i) => {
    const p = pdf.length;
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return p;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objetos.length + 1}\n0000000000 65535 f \n${posicoes.map((p) => `${String(p).padStart(10, '0')} 00000 n \n`).join('')}`;
  pdf += `trailer\n<< /Size ${objetos.length + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}
