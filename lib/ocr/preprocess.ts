export async function preprocess(file: Blob) {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return file;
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
  if (shouldThreshold(gray)) {
    const threshold = otsu(gray);
    for (let pixel = 0; pixel < gray.length; pixel += 1) gray[pixel] = gray[pixel] > threshold ? 255 : 0;
  }
  for (let index = 0, pixel = 0; index < image.data.length; index += 4, pixel += 1) {
    image.data[index] = image.data[index + 1] = image.data[index + 2] = gray[pixel];
    image.data[index + 3] = 255;
  }
  context.putImageData(image, 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
  return blob ?? file;
}

function shouldThreshold(gray: Uint8ClampedArray) {
  let mid = 0;
  for (const value of gray) if (value > 48 && value < 208) mid += 1;
  return mid / gray.length > 0.25;
}

function otsu(gray: Uint8ClampedArray) {
  const histogram = new Uint32Array(256);
  for (const value of gray) histogram[value] += 1;
  let sum = 0;
  for (let tone = 0; tone < 256; tone += 1) sum += tone * histogram[tone];
  let background = 0;
  let weight = 0;
  let best = 0;
  let threshold = 127;
  for (let tone = 0; tone < 256; tone += 1) {
    weight += histogram[tone];
    if (!weight) continue;
    const rest = gray.length - weight;
    if (!rest) break;
    background += tone * histogram[tone];
    const split = weight * rest * (background / weight - (sum - background) / rest) ** 2;
    if (split > best) {
      best = split;
      threshold = tone;
    }
  }
  return threshold;
}
