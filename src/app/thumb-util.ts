const MAX_THUMB = 2 * 1024 * 1024;

/** YouTube aceita só PNG/JPG até 2 MB: converte/reduz quando precisa. */
export async function fitThumb(file: File): Promise<Blob> {
  if (file.size <= MAX_THUMB && /^image\/(png|jpeg)$/.test(file.type)) return file;
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1920 / bmp.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  for (const q of [0.92, 0.85, 0.75, 0.65]) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", q));
    if (blob && blob.size <= MAX_THUMB) return blob;
  }
  throw new Error("Não consegui deixar a imagem abaixo de 2 MB.");
}
