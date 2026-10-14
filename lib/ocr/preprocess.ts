export async function preprocess(file: Blob) {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions);
  const longSide = Math.max(bitmap.width, bitmap.height);
  const scale = Math.min(3, 2000 / longSide);
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return file;
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close?.();
  const image = context.getImageData(0, 0, width, height);
  const gray = new Uint8ClampedArray(width * height);
  let min = 255;
  let max = 0;
  for (let index = 0, pixel = 0; index < image.data.length; index += 4, pixel += 1) {
    const value = Math.round(image.data[index] * 0.299 + image.data[index + 1] * 0.587 + image.data[index + 2] * 0.114);
    gray[pixel] = value;
    if (value < min) min = value;
    if (value > max) max = value;
  }
  const span = Math.max(1, max - min);
  for (let pixel = 0; pixel < gray.length; pixel += 1) gray[pixel] = Math.round(((gray[pixel] - min) * 255) / span);
  for (let index = 0, pixel = 0; index < image.data.length; index += 4, pixel += 1) {
    image.data[index] = image.data[index + 1] = image.data[index + 2] = gray[pixel];
    image.data[index + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  return blob ?? file;
}
