import { Injectable } from '@nestjs/common';

export interface ApiMinuteMetrics {
  requestCount: number;
  errorCount: number;
  p95Ms: number | null;
  gatewayIngestCount: number;
  gatewayIngestFailures: number;
  gatewayMaxPacketLagSeconds: number | null;
  durationSamplesMs: number[];
}

@Injectable()
export class ApiRequestMetrics {
  private requestCount = 0;
  private errorCount = 0;
  private durations: number[] = [];
  private gatewayIngestCount = 0;
  private gatewayIngestFailures = 0;
  private gatewayMaxPacketLagSeconds: number | null = null;

  recordRequest(durationMs: number, status: number, gatewayIngest: boolean, packetTimestamp?: string): void {
    this.requestCount += 1;
    if (status >= 500) this.errorCount += 1;
    this.durations.push(Math.max(0, durationMs));
    if (!gatewayIngest) return;
    if (status >= 200 && status < 300) {
      this.gatewayIngestCount += 1;
      const packetTime = packetTimestamp ? Date.parse(packetTimestamp) : NaN;
      if (Number.isFinite(packetTime)) {
        const lag = Math.round(Math.max(0, (Date.now() - packetTime) / 1000));
        this.gatewayMaxPacketLagSeconds = Math.max(this.gatewayMaxPacketLagSeconds ?? 0, lag);
      }
    } else {
      this.gatewayIngestFailures += 1;
    }
  }

  currentSnapshot(): ApiMinuteMetrics {
    const durations = [...this.durations].sort((a, b) => a - b);
    const p95Ms = durations.length ? Math.round(durations[Math.min(durations.length - 1, Math.ceil(durations.length * 0.95) - 1)]!) : null;
    const result = {
      requestCount: this.requestCount,
      errorCount: this.errorCount,
      p95Ms,
      gatewayIngestCount: this.gatewayIngestCount,
      gatewayIngestFailures: this.gatewayIngestFailures,
      gatewayMaxPacketLagSeconds: this.gatewayMaxPacketLagSeconds,
      durationSamplesMs: [...this.durations],
    };
    return result;
  }

  resetSnapshot(): void {
    this.requestCount = 0;
    this.errorCount = 0;
    this.durations = [];
    this.gatewayIngestCount = 0;
    this.gatewayIngestFailures = 0;
    this.gatewayMaxPacketLagSeconds = null;
  }

  drainSnapshot(): ApiMinuteMetrics {
    const snapshot = this.currentSnapshot();
    this.resetSnapshot();
    return snapshot;
  }

  restoreSnapshot(snapshot: ApiMinuteMetrics): void {
    this.requestCount += snapshot.requestCount;
    this.errorCount += snapshot.errorCount;
    this.durations.push(...snapshot.durationSamplesMs);
    this.gatewayIngestCount += snapshot.gatewayIngestCount;
    this.gatewayIngestFailures += snapshot.gatewayIngestFailures;
    this.gatewayMaxPacketLagSeconds = Math.max(this.gatewayMaxPacketLagSeconds ?? 0, snapshot.gatewayMaxPacketLagSeconds ?? 0) || null;
  }
}
