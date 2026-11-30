const MAX_BYTES = 70 * 1024;

const loadImage = (file) =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("That file couldn't be read as a picture."));
    };
    img.src = url;
  });

const toBlob = (canvas, type, quality) =>
  new Promise((resolve) => canvas.toBlob(resolve, type, quality));

const toDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Couldn't read the picture."));
    reader.readAsDataURL(blob);
  });

// Shrinks any picture to a small square (logo fitted inside, never cropped) and returns it as a data address
export async function logoFromFile(file) {
  if (file.type === "image/svg+xml")
    throw new Error("SVG files aren't supported. Use a PNG or JPG.");
  if (!file.type.startsWith("image/"))
    throw new Error("Choose a picture (PNG or JPG).");
  if (file.size > 10 * 1024 * 1024)
    throw new Error("That picture is over 10 MB. Choose a smaller one.");

  const img = await loadImage(file);
  const longest = Math.max(img.naturalWidth, img.naturalHeight);
  if (!longest) throw new Error("That file couldn't be read as a picture.");

  for (const size of [256, 192, 128]) {
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    const scale = size / longest;
    const w = img.naturalWidth * scale;
    const h = img.naturalHeight * scale;
    ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);

    // WebP is smallest. Safari can't make it and quietly gives PNG, which the check below skips.
    for (const [type, quality] of [["image/webp", 0.85], ["image/png"]]) {
      const blob = await toBlob(canvas, type, quality);
      if (blob && blob.type === type && blob.size <= MAX_BYTES)
        return toDataUrl(blob);
    }
  }
  throw new Error(
    "That picture is too detailed to shrink into a small logo. Try a simpler image.",
  );
}
