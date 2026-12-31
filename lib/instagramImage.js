// Convert the selected image before upload. Letterbox unusually wide or tall
// artwork so the full composition remains visible in the approved feed image.
export async function instagramImageFile(source) {
  const image = new Image();
  const objectUrl = typeof source !== "string" ? URL.createObjectURL(source) : null;
  try {
    if (!objectUrl) image.crossOrigin = "anonymous";
    image.src = objectUrl || source;
    await image.decode();
    const ratio = image.naturalWidth / image.naturalHeight;
    const width = 1080;
    const height = Math.ceil(width / Math.max(0.8, Math.min(1.91, ratio)));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    context.fillStyle = "#fff";
    context.fillRect(0, 0, width, height);
    const w = Math.min(width, height * ratio);
    const h = w / ratio;
    context.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
    const jpeg = await new Promise(resolve => canvas.toBlob(resolve, "image/jpeg", 0.93));
    if (!jpeg) throw new Error("Conversion failed");
    return new File([jpeg], "instagram-" + crypto.randomUUID() + ".jpg", { type: "image/jpeg" });
  } catch {
    throw new Error("Could not prepare this Instagram photo. Upload a JPG, PNG or WebP file.");
  } finally {
    if (objectUrl) URL.revokeObjectURL(objectUrl);
  }
}
