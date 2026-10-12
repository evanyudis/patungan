export async function waitForReceiptFont(load: () => Promise<FontFace[]>, timeout = 1500) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const fonts = await Promise.race([
      load(),
      new Promise<FontFace[]>((_, reject) => { timer = setTimeout(() => reject(new Error("Receipt font timed out.")), timeout); }),
    ]);
    return fonts.length > 0;
  } catch { return false; }
  finally { clearTimeout(timer); }
}
