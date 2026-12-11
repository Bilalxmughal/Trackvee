import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SiteSetting } from './entities/site-setting.entity.js';

@Injectable()
export class SiteSettingsService {
  constructor(
    @InjectRepository(SiteSetting)
    private repo: Repository<SiteSetting>,
  ) {}

  async getAll(): Promise<Record<string, unknown>> {
    const rows = await this.repo.find();
    return Object.fromEntries(rows.map(r => [r.key, r.value]));
  }

  async get(key: string): Promise<Record<string, unknown> | null> {
    const row = await this.repo.findOne({ where: { key } });
    return (row?.value ?? null) as Record<string, unknown> | null;
  }

  async upsert(key: string, value: Record<string, unknown>): Promise<SiteSetting> {
    if (key === 'contact') this.validateSocialLinks(value);
    const existing = await this.repo.findOne({ where: { key } });
    if (existing) {
      existing.value = value;
      return this.repo.save(existing);
    }
    return this.repo.save(this.repo.create({ key, value }));
  }

  private validateSocialLinks(value: Record<string, unknown>): void {
    const socials = value.socials;
    if (socials === undefined) return; // Existing contact settings remain backward-compatible.
    if (!socials || typeof socials !== 'object' || Array.isArray(socials)) {
      throw new BadRequestException('Social links must be an object.');
    }
    const allowedDomains: Record<string, string> = {
      linkedin: 'linkedin.com', facebook: 'facebook.com', instagram: 'instagram.com', tiktok: 'tiktok.com',
    };
    for (const [platform, rawLink] of Object.entries(socials as Record<string, unknown>)) {
      const domain = allowedDomains[platform];
      if (!domain || !rawLink || typeof rawLink !== 'object' || Array.isArray(rawLink)) {
        throw new BadRequestException('A social link entry is invalid.');
      }
      const link = rawLink as Record<string, unknown>;
      if (typeof link.url !== 'string' || typeof link.enabled !== 'boolean') {
        throw new BadRequestException(`The ${platform} link must include a URL and enabled state.`);
      }
      const rawUrl = link.url.trim();
      if (!rawUrl) continue;
      try {
        const url = new URL(rawUrl);
        if (url.protocol !== 'https:' || url.username || url.password || ![domain, `www.${domain}`].includes(url.hostname)) throw new Error();
      } catch {
        throw new BadRequestException(`Enter a valid HTTPS ${platform} profile URL.`);
      }
    }
  }
}
