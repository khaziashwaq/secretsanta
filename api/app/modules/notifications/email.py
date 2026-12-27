import html
import json
import logging
import time
import uuid
from pathlib import Path
from typing import Protocol

import httpx

from app.core.config import get_settings

log = logging.getLogger("app.email")


class EmailSender(Protocol):
    def send(self, to: str, subject: str, text: str, html_body: str, key: str | None = None) -> None:
        """Raises if it fails. A repeated `key` must not send a second copy."""


class ResendSender:
    """Sends over HTTPS, because Render's free plan blocks SMTP."""

    def __init__(self, api_key: str, sender: str) -> None:
        self._key, self._from = api_key, sender

    def send(self, to: str, subject: str, text: str, html_body: str, key: str | None = None) -> None:
        headers = {"Authorization": f"Bearer {self._key}"}
        if key:
            headers["Idempotency-Key"] = key
        response = httpx.post(
            "https://api.resend.com/emails",
            headers=headers,
            json={"from": self._from, "to": [to], "subject": subject, "text": text, "html": html_body},
            timeout=15,
        )
        response.raise_for_status()


class MailboxSender:
    """Development only: writes each message to a folder instead of sending it."""

    def __init__(self, folder: str) -> None:
        self._folder = Path(folder)

    def send(self, to: str, subject: str, text: str, html_body: str, key: str | None = None) -> None:
        self._folder.mkdir(parents=True, exist_ok=True)
        path = self._folder / f"{time.time_ns()}-{uuid.uuid4().hex[:6]}.json"
        path.write_text(json.dumps({"to": to, "subject": subject, "text": text, "html": html_body}))


def get_email_sender() -> EmailSender:
    settings = get_settings()
    if settings.resend_api_key:
        return ResendSender(settings.resend_api_key.get_secret_value(), settings.email_from)
    return MailboxSender(settings.dev_mailbox_dir)


def compose(lines: list[str], button: str, url: str, *, brand: str | None = None) -> tuple[str, str]:
    """Plain text and HTML versions of one short message with one button."""
    brand = brand or get_settings().brand_name
    text = "\n\n".join([*lines, f"{button}:\n{url}", brand])
    paragraphs = "".join(f"<p>{html.escape(line)}</p>" for line in lines)
    body = (
        '<div style="background:#FBF5E9;padding:32px 16px;font:17px/1.5 sans-serif;color:#22332A">'
        '<div style="max-width:480px;margin:auto;background:#FFFDF8;padding:28px;border:1px solid #E4D9C3">'
        f'<p style="font-size:22px;font-weight:bold;color:#1C4B36;margin-top:0">{html.escape(brand)}</p>'
        f'{paragraphs}<p style="margin:28px 0"><a href="{html.escape(url)}" style="background:#1C4B36;color:#fff;'
        f'padding:12px 20px;border-radius:10px;text-decoration:none;font-weight:bold">{html.escape(button)}</a></p>'
        f'<p style="font-size:14px;color:#5C6A60">Button not working? Copy this into your browser:<br>'
        f"{html.escape(url)}</p></div></div>"
    )
    return text, body


def _deliver(
    sender: EmailSender, kind: str, to: str, subject: str, lines: list[str], button: str, url: str
) -> None:
    text, body = compose(lines, button, url)
    try:
        sender.send(to, subject, text, body)
        log.info("email sent", extra={"kind": kind})
    except Exception as exc:  # the person can ask for another; the request already succeeded
        log.error("email failed", extra={"kind": kind, "error": type(exc).__name__})


# The token sits after '#', so browsers never send it to a server or in a referrer.
def _link(path: str, token: str) -> str:
    return f"{get_settings().web_origin}{path}#token={token}"


def send_verification(sender: EmailSender, to: str, token: str) -> None:
    brand = get_settings().brand_name
    _deliver(
        sender, "verify_email", to, "Confirm your email",
        [f"Welcome to {brand}. Confirm your email and you're ready to start.",
         "The link works for 24 hours. If you didn't sign up, ignore this email."],
        "Confirm email", _link("/verify-email", token),
    )  # fmt: skip


def send_password_reset(sender: EmailSender, to: str, token: str) -> None:
    _deliver(
        sender, "reset_password", to, "Choose a new password",
        ["Use this link to choose a new password. It works for one hour and signs you out everywhere else.",
         "If you didn't ask for this, ignore this email. Your password hasn't changed."],
        "Choose a new password", _link("/reset-password", token),
    )  # fmt: skip


def send_already_registered(sender: EmailSender, to: str, token: str) -> None:
    _deliver(
        sender, "already_registered", to, "You already have an account",
        ["Someone, probably you, tried to sign up with this email. You already have an account, so just log in.",
         "Forgotten your password? This link lets you choose a new one. It works for one hour."],
        "Choose a new password", _link("/reset-password", token),
    )  # fmt: skip
