// Rules shared by every image upload field. Must match the API's image filter.
export const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp,image/gif";
export const IMAGE_TYPES = IMAGE_ACCEPT.split(",");
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

export function image_type_error(file: File): string | undefined {
    if (!IMAGE_TYPES.includes(file.type)) {
        return "Choose a JPG, PNG, WEBP, or GIF image.";
    }
    if (file.size > MAX_IMAGE_BYTES) {
        return "The image is too large. Choose an image of 5 MB or less.";
    }
    return undefined;
}
