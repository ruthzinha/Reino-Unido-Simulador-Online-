export interface ResizedImageResult {
  dataUrl: string;
  width: number;
  height: number;
  naturalWidth: number;
  naturalHeight: number;
}

export function resizeImageWithMeta(
  file: File,
  maxDim: number,
  squareCrop: boolean,
  quality = 0.82
): Promise<ResizedImageResult> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Selecione um arquivo de imagem válido (JPG, PNG ou WebP).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Não foi possível ler a imagem selecionada.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Formato de imagem não suportado.'));
      img.onload = () => {
        const naturalWidth = img.naturalWidth || img.width;
        const naturalHeight = img.naturalHeight || img.height;
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Navegador sem suporte a processamento de imagem.'));
          return;
        }

        if (squareCrop) {
          const side = Math.min(naturalWidth, naturalHeight);
          const sx = Math.floor((naturalWidth - side) / 2);
          const sy = Math.floor((naturalHeight - side) / 2);
          canvas.width = maxDim;
          canvas.height = maxDim;
          ctx.drawImage(img, sx, sy, side, side, 0, 0, maxDim, maxDim);
        } else {
          let targetW = naturalWidth;
          let targetH = naturalHeight;
          if (targetW > maxDim || targetH > maxDim) {
            if (targetW >= targetH) {
              targetH = Math.round((targetH * maxDim) / targetW);
              targetW = maxDim;
            } else {
              targetW = Math.round((targetW * maxDim) / targetH);
              targetH = maxDim;
            }
          }
          canvas.width = Math.max(1, targetW);
          canvas.height = Math.max(1, targetH);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        }

        resolve({
          dataUrl: canvas.toDataURL('image/jpeg', quality),
          width: canvas.width,
          height: canvas.height,
          naturalWidth,
          naturalHeight,
        });
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export async function resizeImageToDataUrl(
  file: File,
  maxDim: number,
  squareCrop: boolean,
  quality = 0.82
): Promise<string> {
  const res = await resizeImageWithMeta(file, maxDim, squareCrop, quality);
  return res.dataUrl;
}
