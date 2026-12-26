"""Every photo is redrawn before it is kept, which drops hidden details such as where it was taken."""

import base64
import binascii
import io
import warnings

from PIL import Image, ImageOps, UnidentifiedImageError

from app.core.errors import AppError

LONGEST_SIDE = 1200
MOST_PIXELS = 25_000_000


def _refused(message: str) -> AppError:
    return AppError(422, "invalid_photo", message, {"photo": message})


def clean(encoded: str) -> bytes:
    unreadable = "We couldn't read that photo. Try a JPEG or PNG."
    try:
        raw = base64.b64decode(encoded, validate=True)
        with warnings.catch_warnings():
            warnings.simplefilter("ignore", Image.DecompressionBombWarning)  # measured below, before decoding
            image = Image.open(io.BytesIO(raw), formats=("JPEG", "PNG", "WEBP"))
        if image.width * image.height > MOST_PIXELS:
            raise _refused("That photo is too large. Try a smaller one.")
        if min(image.size) < 300:
            raise _refused("That photo is too small. Use one at least 300 pixels wide and high.")
        image.draft("RGB", (LONGEST_SIDE, LONGEST_SIDE))
        upright = ImageOps.exif_transpose(image).convert("RGB")
    except (binascii.Error, ValueError, OSError, SyntaxError, UnidentifiedImageError) as exc:
        raise _refused(unreadable) from exc
    except Image.DecompressionBombError as exc:
        raise _refused("That photo is too large. Try a smaller one.") from exc
    upright.thumbnail((LONGEST_SIDE, LONGEST_SIDE))
    fresh = Image.new("RGB", upright.size)
    fresh.paste(upright)
    out = io.BytesIO()
    fresh.save(out, "JPEG", quality=78, optimize=True)
    return out.getvalue()
