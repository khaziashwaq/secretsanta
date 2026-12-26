const LONGEST_SIDE = 1400;

export class PhotoError extends Error {}

/** Shrinks a photo in the browser, so a phone's 8 MB picture doesn't use up someone's data. Returns a data URL. */
export async function shrinkPhoto(file: File): Promise<string> {
  let picture: ImageBitmap;
  try {
    picture = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new PhotoError("We couldn't read that photo. Try a JPEG or PNG.");
  }
  if (Math.min(picture.width, picture.height) < 300) throw new PhotoError("That photo is too small. Use one at least 300 pixels wide and high.");
  const scale = Math.min(1, LONGEST_SIDE / Math.max(picture.width, picture.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(picture.width * scale);
  canvas.height = Math.round(picture.height * scale);
  canvas.getContext("2d")!.drawImage(picture, 0, 0, canvas.width, canvas.height);
  picture.close();
  return canvas.toDataURL("image/jpeg", 0.85);
}

/** The part of a data URL that the API wants. */
export const base64Of = (dataUrl: string) => dataUrl.slice(dataUrl.indexOf(",") + 1);
