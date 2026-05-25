class AppError(Exception):
    """业务异常，由 main.py 中的 exception handler 统一转换为 JSON 响应。"""

    def __init__(self, http_status: int, code: int, message: str):
        self.http_status = http_status
        self.code = code
        self.message = message
        super().__init__(message)
