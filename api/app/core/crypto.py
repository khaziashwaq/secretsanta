import base64
import json
import os
from dataclasses import dataclass
from uuid import UUID

from cryptography.hazmat.primitives.ciphers.aead import AESGCM

from app.core.config import get_settings


@dataclass(frozen=True)
class Sealed:
    key_version: int
    nonce: bytes
    ciphertext: bytes


class AddressCipher:
    """AES-256-GCM. Each value is bound to its row and owner, so it cannot be copied to another row."""

    def __init__(self, keys: dict[int, bytes], current: int) -> None:
        self._keys, self._current = keys, current

    @staticmethod
    def _context(address_id: UUID, user_id: UUID) -> bytes:
        return b"address:" + address_id.bytes + user_id.bytes

    def encrypt(self, data: dict[str, str], address_id: UUID, user_id: UUID) -> Sealed:
        nonce = os.urandom(12)
        plain = json.dumps(data, ensure_ascii=False).encode()
        sealed = AESGCM(self._keys[self._current]).encrypt(nonce, plain, self._context(address_id, user_id))
        return Sealed(self._current, nonce, sealed)

    def decrypt(self, sealed: Sealed, address_id: UUID, user_id: UUID) -> dict[str, str]:
        plain = AESGCM(self._keys[sealed.key_version]).decrypt(
            sealed.nonce, sealed.ciphertext, self._context(address_id, user_id)
        )
        data: dict[str, str] = json.loads(plain)
        return data


def get_address_cipher() -> AddressCipher:
    settings = get_settings()
    keys = {v: base64.b64decode(k.get_secret_value()) for v, k in settings.address_keys.items()}
    return AddressCipher(keys, settings.address_key_version)
