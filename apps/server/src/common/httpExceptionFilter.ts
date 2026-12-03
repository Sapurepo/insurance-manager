import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import type { Response } from "express";

const CODE_BY_STATUS: Record<number, string> = {
  400: "BAD_REQUEST",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  409: "CONFLICT",
  503: "SERVICE_UNAVAILABLE",
};

/** 모든 에러를 프론트 계약 `{ code, message }` 로 맞춘다(packages/types ApiError). */
@Catch()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger("HttpException");

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    if (!(exception instanceof HttpException)) {
      this.logger.error(exception);
      res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
        code: "INTERNAL_SERVER_ERROR",
        message: "서버 오류가 발생했어요.",
      });
      return;
    }
    const status = exception.getStatus();
    const body = exception.getResponse();
    // Nest 기본 본문의 statusCode·error 는 계약 밖이라 버리고, 던진 쪽이 준 code·details 등은 살린다.
    const extra: Record<string, unknown> =
      typeof body === "object" && body !== null ? { ...body } : {};
    delete extra.statusCode;
    delete extra.error;
    res.status(status).json({
      code: CODE_BY_STATUS[status] ?? "ERROR",
      ...extra,
      message: exception.message,
    });
  }
}
