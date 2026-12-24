import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

log = logging.getLogger("app.errors")


class AppError(Exception):
    def __init__(
        self,
        status: int,
        code: str,
        message: str,
        fields: dict[str, str] | None = None,
        headers: dict[str, str] | None = None,
    ) -> None:
        super().__init__(code)
        self.status, self.code, self.message = status, code, message
        self.fields, self.headers = fields or {}, headers


def not_found(message: str = "We couldn't find that.") -> AppError:
    return AppError(404, "not_found", message)


def error_response(
    request: Request,
    status: int,
    code: str,
    message: str,
    fields: dict[str, str] | None = None,
    headers: dict[str, str] | None = None,
) -> JSONResponse:
    body: dict[str, Any] = {
        "code": code,
        "message": message,
        "fields": fields or {},
        "request_id": getattr(request.state, "request_id", None),
    }
    return JSONResponse({"error": body}, status_code=status, headers=headers)


def _field_message(error: Any) -> str:
    match error["type"]:
        case "missing":
            return "This is required."
        case "string_too_short":
            return f"Use at least {error['ctx']['min_length']} characters."
        case "string_too_long":
            return f"Use at most {error['ctx']['max_length']} characters."
        case "value_error":
            return str(error["msg"]).removeprefix("Value error, ")
        case _:
            return "Check this value."


def install_error_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def handle_app_error(request: Request, exc: AppError) -> JSONResponse:
        return error_response(request, exc.status, exc.code, exc.message, exc.fields, exc.headers)

    @app.exception_handler(RequestValidationError)
    async def handle_validation(request: Request, exc: RequestValidationError) -> JSONResponse:
        # Never echo the input back: it may hold a password or an address.
        fields: dict[str, str] = {}
        for error in exc.errors():
            path = [str(p) for p in error["loc"] if p not in ("body", "query", "path")]
            fields.setdefault(".".join(path) or "body", _field_message(error))
        return error_response(request, 422, "invalid_input", "Some details need another look.", fields)

    @app.exception_handler(HTTPException)
    async def handle_http(request: Request, exc: HTTPException) -> JSONResponse:
        code = {404: "not_found", 405: "method_not_allowed"}.get(exc.status_code, "http_error")
        return error_response(
            request, exc.status_code, code, str(exc.detail), headers=dict(exc.headers or {})
        )
