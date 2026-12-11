import { BadGatewayException, HttpException, HttpStatus, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { execFile as execFileCallback } from 'node:child_process';
import { statfs } from 'node:fs/promises';
import * as os from 'node:os';
import { promisify } from 'node:util';

const execFile = promisify(execFileCallback);
const GITHUB_REPOSITORY = 'Bilalxmughal/Trackvee';
const DEPLOY_WORKFLOW = 'deploy.yml';

interface Pm2Process {
  name?: string;
  pm2_env?: { status?: string; restart_time?: number; pm_uptime?: number };
  monit?: { memory?: number; cpu?: number };
}

@Injectable()
export class ServerOperationsService {
  private lastManualDispatchAt = 0;

  constructor(private readonly config: ConfigService) {}

  async getOverview() {
    const rootPath = process.platform === 'win32' ? process.cwd().split(/[\\/]/)[0] + '\\' : '/';
    const [filesystem, pm2] = await Promise.all([
      statfs(rootPath).catch(() => null),
      this.readPm2Processes(),
    ]);
    const memoryTotal = os.totalmem();
    const memoryFree = os.freemem();
    const diskTotal = filesystem ? Number(filesystem.blocks) * Number(filesystem.bsize) : null;
    const diskFree = filesystem ? Number(filesystem.bfree) * Number(filesystem.bsize) : null;

    return {
      checkedAt: new Date().toISOString(),
      host: {
        hostname: os.hostname(),
        platform: os.platform(),
        release: os.release(),
        architecture: os.arch(),
        nodeVersion: process.version,
        uptimeSeconds: Math.floor(os.uptime()),
        cpuCores: os.cpus().length,
        loadAverage: os.loadavg(),
      },
      memory: {
        totalBytes: memoryTotal,
        freeBytes: memoryFree,
        usedPercent: memoryTotal ? Math.round((1 - memoryFree / memoryTotal) * 100) : null,
      },
      disk: {
        totalBytes: diskTotal,
        freeBytes: diskFree,
        usedPercent: diskTotal && diskFree !== null ? Math.round((1 - diskFree / diskTotal) * 100) : null,
      },
      apiProcess: {
        pid: process.pid,
        uptimeSeconds: Math.floor(process.uptime()),
        memoryBytes: process.memoryUsage().rss,
      },
      services: pm2,
      manualDeployConfigured: Boolean(this.config.get<string>('GITHUB_ACTIONS_DISPATCH_TOKEN')?.trim()),
    };
  }

  async getDeployments() {
    const token = this.config.get<string>('GITHUB_ACTIONS_DISPATCH_TOKEN')?.trim();
    if (!token) return { configured: false, available: false, runs: [] };

    try {
      const response = await fetch(
        `https://api.github.com/repos/${GITHUB_REPOSITORY}/actions/workflows/${DEPLOY_WORKFLOW}/runs?branch=main&per_page=8`,
        { headers: this.githubHeaders(token), signal: AbortSignal.timeout(8000) },
      );
      if (!response.ok) return { configured: true, available: false, runs: [] };
      const payload = await response.json() as { workflow_runs?: Array<Record<string, unknown>> };
      const runs = (payload.workflow_runs ?? []).map(run => ({
        id: Number(run.id),
        runNumber: Number(run.run_number),
        title: typeof run.display_title === 'string' ? run.display_title : 'API deployment',
        status: typeof run.status === 'string' ? run.status : 'unknown',
        conclusion: typeof run.conclusion === 'string' ? run.conclusion : null,
        commit: typeof run.head_sha === 'string' ? run.head_sha.slice(0, 8) : '',
        branch: typeof run.head_branch === 'string' ? run.head_branch : '',
        createdAt: typeof run.created_at === 'string' ? run.created_at : null,
        url: typeof run.html_url === 'string' ? run.html_url : null,
      }));
      return { configured: true, available: true, runs };
    } catch {
      return { configured: true, available: false, runs: [] };
    }
  }

  async dispatchApiDeploy() {
    const token = this.config.get<string>('GITHUB_ACTIONS_DISPATCH_TOKEN')?.trim();
    if (!token) throw new ServiceUnavailableException('Manual API deployment is not configured on the server');
    if (Date.now() - this.lastManualDispatchAt < 30_000) {
      throw new HttpException('A deployment was requested recently. Check deployment history before trying again.', HttpStatus.TOO_MANY_REQUESTS);
    }

    let response: Response;
    try {
      response = await fetch(
        `https://api.github.com/repos/${GITHUB_REPOSITORY}/actions/workflows/${DEPLOY_WORKFLOW}/dispatches`,
        {
          method: 'POST',
          headers: { ...this.githubHeaders(token), 'Content-Type': 'application/json' },
          body: JSON.stringify({ ref: 'main' }),
          signal: AbortSignal.timeout(10000),
        },
      );
    } catch {
      throw new ServiceUnavailableException('GitHub Actions could not be reached. No deployment was confirmed.');
    }
    if (response.status !== 204) {
      throw new BadGatewayException('GitHub did not accept the API deployment request');
    }
    this.lastManualDispatchAt = Date.now();
    return { accepted: true, workflow: DEPLOY_WORKFLOW, ref: 'main' };
  }

  private githubHeaders(token: string): Record<string, string> {
    return {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'X-GitHub-Api-Version': '2022-11-28',
    };
  }

  private async readPm2Processes() {
    try {
      const { stdout } = await execFile('pm2', ['jlist'], { timeout: 4000, maxBuffer: 1024 * 1024 });
      const parsed = JSON.parse(stdout) as Pm2Process[];
      const services = parsed
        .filter(item => item.name === 'trackvee-api' || item.name === 'trackvee-gateway')
        .map(item => ({
          name: item.name,
          status: item.pm2_env?.status ?? 'unknown',
          restarts: item.pm2_env?.restart_time ?? 0,
          uptimeSince: item.pm2_env?.pm_uptime ? new Date(item.pm2_env.pm_uptime).toISOString() : null,
          memoryBytes: item.monit?.memory ?? 0,
          cpuPercent: item.monit?.cpu ?? 0,
        }));
      return { available: true, services };
    } catch {
      return { available: false, services: [] };
    }
  }
}
