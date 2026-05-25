from fastapi.responses import JSONResponse


def ok(data=None, message: str = "success") -> dict:
    return {"code": 0, "message": message, "data": data}


def fail(http_status: int, code: int, message: str) -> JSONResponse:
    return JSONResponse(
        status_code=http_status,
        content={"code": code, "message": message, "data": None},
    )
