export interface DocumentAttachment {
  docUrl?: string;
  pdfName?: string;
  pdfDataUrl?: string;
}

export const MAX_PDF_UPLOAD_BYTES = 400_000;

export function sanitizeExternalDocUrl(raw?: string | null): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  let candidate = trimmed;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(candidate)) {
    candidate = `https://${candidate}`;
  }
  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error('Link de documento inválido. Informe uma URL completa (ex: https://docs.google.com/...).');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Somente links seguros HTTP ou HTTPS são permitidos.');
  }
  return parsed.toString().slice(0, 600);
}

export function cleanPdfDataUrl(raw?: string | null): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (!trimmed.startsWith('data:application/pdf;base64,')) return '';
  if (trimmed.length > 620_000) return '';
  return trimmed;
}

export async function readPdfAsDataUrl(file: File): Promise<{ pdfName: string; pdfDataUrl: string }> {
  const isPdfType = file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
  if (!isPdfType) {
    throw new Error('Selecione apenas arquivos no formato PDF (.pdf).');
  }
  if (file.size > MAX_PDF_UPLOAD_BYTES) {
    throw new Error('O arquivo PDF deve ter no máximo 400 KB para envio em tempo real.');
  }

  // Verify %PDF header bytes
  const headBuf = await file.slice(0, 5).arrayBuffer();
  const headText = new TextDecoder().decode(headBuf);
  if (!headText.startsWith('%PDF')) {
    throw new Error('Arquivo inválido: o documento não possui assinatura PDF válida.');
  }

  const pdfDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:application/pdf;base64,')) {
        resolve(reader.result);
      } else {
        reject(new Error('Não foi possível ler o arquivo PDF.'));
      }
    };
    reader.onerror = () => reject(new Error('Falha na leitura do arquivo PDF.'));
    reader.readAsDataURL(file);
  });

  const safeName = file.name.replace(/[^a-zA-Z0-9À-ÿ._ -]/g, '').slice(0, 80) || 'documento.pdf';
  return { pdfName: safeName, pdfDataUrl };
}
