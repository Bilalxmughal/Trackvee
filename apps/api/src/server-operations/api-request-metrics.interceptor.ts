import { CallHandler, ExecutionContext, HttpException, Injectable, NestInterceptor } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable, finalize, tap } from 'rxjs';
import { ApiRequestMetrics } from './api-request-metrics.js';

@Injectable()
export class ApiRequestMetricsInterceptor implements NestInterceptor {
  constructor(private readonly metrics: ApiRequestMetrics) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<Request & { body?: { timestamp?: unknown } }>();
    const response = http.getResponse<Response>();
    const startedAt = performance.now();
    let status = 200;
    const route = (request.originalUrl ?? request.url).split('?')[0] ?? '';
    const gatewayIngest = request.method === 'POST' && /\/api\/v\d+\/telemetry\/ingest\/?$/.test(route);
    const packetTimestamp = typeof request.body?.timestamp === 'string' ? request.body.timestamp : undefined;

    return next.handle().pipe(
      tap({
        error: (error: unknown) => { status = error instanceof HttpException ? error.getStatus() : 500; },
        complete: () => { status = response.statusCode || status; },
      }),
      finalize(() => this.metrics.recordRequest(performance.now() - startedAt, status, gatewayIngest, packetTimestamp)),
    );
  }
}
