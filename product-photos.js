const PRODUCT_PHOTO_MAX_LENGTH = 18_000;

function getProductPhoto(value) {
  if (typeof value !== "string" || value.length > PRODUCT_PHOTO_MAX_LENGTH) {
    return "";
  }
  return /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value) ? value : "";
}

function renderProductPhoto(product, { eager = false } = {}) {
  const photo = getProductPhoto(product.photo);
  return photo ? `<img class="product-photo" src="${photo}" alt="" width="56" height="56" loading="${eager ? "eager" : "lazy"}" decoding="async" />` : "";
}

async function prepareProductPhoto(file) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    throw new Error("Choose a JPG, PNG or WebP photo.");
  }
  if (file.size > 12 * 1024 * 1024) {
    throw new Error("Choose a photo smaller than 12 MB.");
  }

  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("This photo could not be opened.");
  }

  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { alpha: false });
    for (const maxSide of [320, 240, 160, 128]) {
      const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      context.fillStyle = "#fff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const photo = getProductPhoto(canvas.toDataURL("image/jpeg", 0.72));
      if (photo) {
        return photo;
      }
    }
    throw new Error("This photo could not be resized. Choose a different photo.");
  } finally {
    bitmap.close();
  }
}
