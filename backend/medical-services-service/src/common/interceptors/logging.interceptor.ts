import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable, tap } from 'rxjs';

// INTERCEPTOR: measures how long each request takes, logs it,
// and adds an X-Response-Time header so you can see it in the browser network tab.
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly serviceName = 'medical-services-service';

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const req = http.getRequest<Request>();
    const res = http.getResponse<Response>();
    const started = Date.now();

    return next.handle().pipe(
      tap(() => {
        const ms = Date.now() - started;
        if (!res.headersSent) res.setHeader('X-Response-Time', `${ms}ms`);
        console.log(`[${this.serviceName}] ${req.method} ${req.originalUrl} ${res.statusCode} ${ms}ms`);
      }),
    );
  }
}
