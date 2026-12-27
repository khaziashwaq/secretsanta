import re
from urllib.parse import urlsplit


def razorpay_link(value: str) -> str:
    """People are sent here to pay, so nothing but Razorpay's own addresses is allowed."""
    problem = "Paste a Razorpay link, like https://rzp.io/rzp/your-club."
    value = value.strip()
    if len(value) > 300 or re.search(r"[\s\\]", value):
        raise ValueError(problem)
    try:
        url = urlsplit(value)
        port = url.port
    except ValueError:
        raise ValueError(problem) from None
    host = url.hostname or ""
    known = host in ("rzp.io", "razorpay.me", "razorpay.com") or host.endswith(".razorpay.com")
    if url.scheme != "https" or not known or port or "@" in url.netloc or len(url.path) < 2:
        raise ValueError(problem)
    return value
