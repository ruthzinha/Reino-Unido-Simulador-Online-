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

function loadFileAsImage(file: File): Promise<HTMLImageElement> {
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
      img.onload = () => resolve(img);
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function compressCanvasToDataUrl(canvas: HTMLCanvasElement, initialQuality = 0.82, maxChars = 240_000): string {
  let q = initialQuality;
  let dataUrl = canvas.toDataURL('image/jpeg', q);
  while (dataUrl.length > maxChars && q > 0.45) {
    q = Math.max(0.45, q - 0.1);
    dataUrl = canvas.toDataURL('image/jpeg', q);
  }
  return dataUrl;
}

/**
 * Redimensiona e comprime foto de perfil (avatar) para no máximo 256x256px (recorte quadrado centralizado).
 */
export async function resizeAvatarToDataUrl(
  file: File,
  maxDim = 256,
  quality = 0.82
): Promise<string> {
  const img = await loadFileAsImage(file);
  const naturalWidth = img.naturalWidth || img.width;
  const naturalHeight = img.naturalHeight || img.height;
  const side = Math.min(naturalWidth, naturalHeight);
  const targetDim = Math.max(64, Math.min(maxDim, side || maxDim));
  const sx = Math.floor((naturalWidth - side) / 2);
  const sy = Math.floor((naturalHeight - side) / 2);

  const canvas = document.createElement('canvas');
  canvas.width = targetDim;
  canvas.height = targetDim;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Navegador sem suporte a processamento de imagem.');
  }
  ctx.drawImage(img, sx, sy, side, side, 0, 0, targetDim, targetDim);
  return compressCanvasToDataUrl(canvas, quality, 200_000);
}

/**
 * Redimensiona e comprime foto de capa (banner) para no máximo 800x300px mantendo proporção panorâmica limpa.
 */
export async function resizeCoverToDataUrl(
  file: File,
  maxWidth = 800,
  maxHeight = 300,
  quality = 0.82
): Promise<string> {
  const img = await loadFileAsImage(file);
  const naturalWidth = img.naturalWidth || img.width;
  const naturalHeight = img.naturalHeight || img.height;

  const targetRatio = maxWidth / maxHeight;
  const srcRatio = naturalWidth / Math.max(1, naturalHeight);

  let sx = 0;
  let sy = 0;
  let sWidth = naturalWidth;
  let sHeight = naturalHeight;

  if (srcRatio > targetRatio) {
    sWidth = Math.round(naturalHeight * targetRatio);
    sx = Math.floor((naturalWidth - sWidth) / 2);
  } else if (srcRatio < targetRatio) {
    sHeight = Math.round(naturalWidth / targetRatio);
    sy = Math.floor((naturalHeight - sHeight) / 2);
  }

  const outWidth = Math.max(160, Math.min(maxWidth, sWidth));
  const outHeight = Math.max(60, Math.min(maxHeight, Math.round(outWidth / targetRatio)));

  const canvas = document.createElement('canvas');
  canvas.width = outWidth;
  canvas.height = outHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Navegador sem suporte a processamento de imagem.');
  }
  ctx.drawImage(img, sx, sy, sWidth, sHeight, 0, 0, outWidth, outHeight);
  return compressCanvasToDataUrl(canvas, quality, 320_000);
}
