import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { INTERNAL_STAFF_ROLES, type InternalStaffRole } from '@yotrack/types';
import { AuditLogsService } from '../audit-logs/audit-logs.service.js';
import { MobilePushToken } from '../alerts/entities/mobile-push-token.entity.js';
import { City } from '../cities/entities/city.entity.js';
import { User } from '../users/entities/user.entity.js';
import { PushCampaignRecipient } from './entities/push-campaign-recipient.entity.js';
import { PushCampaign } from './entities/push-campaign.entity.js';

export type PushAudienceMode = 'all' | 'users' | 'cities' | 'clients' | 'organization_type' | 'filters';
export interface PushAudience {
  mode: PushAudienceMode; ids?: string[]; organizationType?: 'b2b' | 'b2c';
  cityIds?: string[]; clientIds?: string[]; userIds?: string[]; [key: string]: unknown;
}

const CLIENT_ROLES = ['client_owner', 'client_super_admin', 'client_admin', 'client_user'];
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class PushNotificationsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PushNotificationsService.name);
  private timer: ReturnType<typeof setInterval> | undefined;
  private processing = false;

  constructor(
    @InjectRepository(PushCampaign) private readonly campaigns: Repository<PushCampaign>,
    @InjectRepository(PushCampaignRecipient) private readonly recipients: Repository<PushCampaignRecipient>,
    @InjectRepository(MobilePushToken) private readonly pushTokens: Repository<MobilePushToken>,
    @InjectRepository(City) private readonly cities: Repository<City>,
    private readonly dataSource: DataSource,
    private readonly audit: AuditLogsService,
  ) {}

  onModuleInit(): void {
    this.timer = setInterval(() => { void this.processDueCampaigns(); }, 30_000);
    this.timer.unref?.();
    void this.processDueCampaigns();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  async audienceOptions(filters: { citySearch?: string; clientSearch?: string; userSearch?: string; cityIds?: string; clientIds?: string; organizationType?: string }) {
    const pattern = (value?: string) => {
      const q = typeof value === 'string' ? value.trim().slice(0, 120) : '';
      return q ? `%${q.replaceAll('%', '\\%').replaceAll('_', '\\_')}%` : null;
    };
    const cityPattern = pattern(filters.citySearch);
    const clientPattern = pattern(filters.clientSearch);
    const userPattern = pattern(filters.userSearch);
    const parseIds = (value?: string) => {
      const ids = value ? value.split(',').filter(Boolean) : [];
      if (ids.length > 500 || ids.some(id => !UUID_RE.test(id))) throw new BadRequestException('Invalid audience filter');
      return [...new Set(ids)];
    };
    const cityIds = parseIds(filters.cityIds);
    const clientIds = parseIds(filters.clientIds);
    const organizationType = filters.organizationType === 'b2b' || filters.organizationType === 'b2c' ? filters.organizationType : null;
    const cityQuery = this.cities.createQueryBuilder('city')
      .select(['city.id', 'city.name'])
      .where('city.isActive = :active', { active: true })
      .orderBy('city.name', 'ASC')
      .take(500);
    if (cityPattern) cityQuery.andWhere('city.name ILIKE :cityPattern', { cityPattern });
    const [cities, clients, users] = await Promise.all([
      cityQuery.getMany(),
      this.dataSource.query(`
        SELECT o.id, o.name, o.type AS "organizationType", o.city_id AS "cityId", c.name AS "cityName",
          COUNT(DISTINCT u.id)::int AS "userCount", COUNT(DISTINCT p.id)::int AS "deviceCount"
        FROM organizations o
        LEFT JOIN cities c ON c.id = o.city_id
        LEFT JOIN users u ON u.organization_id = o.id AND u.is_active = true AND u.role::text = ANY($2::text[])
        LEFT JOIN mobile_push_tokens p ON p.user_id = u.id AND p.organization_id = o.id
        WHERE o.is_active = true AND ($1::text IS NULL OR o.name ILIKE $1 OR COALESCE(o.company_name, '') ILIKE $1)
          AND ($3::uuid[] = '{}'::uuid[] OR o.city_id = ANY($3::uuid[]) OR EXISTS (
            SELECT 1 FROM users cu WHERE cu.organization_id = o.id AND cu.is_active = true AND (cu.city_id = ANY($3::uuid[]) OR EXISTS (
              SELECT 1 FROM user_city_access ca WHERE ca.user_id = cu.id AND ca.city_id = ANY($3::uuid[])
            ))
          ))
          AND ($4::text IS NULL OR o.type = $4)
        GROUP BY o.id, c.name ORDER BY o.name LIMIT 500
      `, [clientPattern, CLIENT_ROLES, cityIds, organizationType]),
      this.dataSource.query(`
        SELECT u.id, u.first_name AS "firstName", u.last_name AS "lastName", u.email,
          o.id AS "organizationId", o.name AS "organizationName", o.type AS "organizationType",
          COALESCE(o.city_id, u.city_id) AS "cityId", c.name AS "cityName",
          COUNT(DISTINCT p.id)::int AS "deviceCount"
        FROM users u
        JOIN organizations o ON o.id = u.organization_id AND o.is_active = true
        LEFT JOIN cities c ON c.id = COALESCE(o.city_id, u.city_id)
        LEFT JOIN mobile_push_tokens p ON p.user_id = u.id AND p.organization_id = o.id
        WHERE u.is_active = true AND u.role::text = ANY($2::text[])
          AND ($1::text IS NULL OR u.email ILIKE $1 OR COALESCE(u.first_name, '') ILIKE $1 OR COALESCE(u.last_name, '') ILIKE $1 OR o.name ILIKE $1)
          AND ($3::uuid[] = '{}'::uuid[] OR o.city_id = ANY($3::uuid[]) OR u.city_id = ANY($3::uuid[]) OR EXISTS (
            SELECT 1 FROM user_city_access ca WHERE ca.user_id = u.id AND ca.city_id = ANY($3::uuid[])
          ))
          AND ($4::uuid[] = '{}'::uuid[] OR o.id = ANY($4::uuid[]))
          AND ($5::text IS NULL OR o.type = $5)
        GROUP BY u.id, o.id, c.name ORDER BY u.first_name NULLS LAST, u.email LIMIT 500
      `, [userPattern, CLIENT_ROLES, cityIds, clientIds, organizationType]),
    ]);
    return { cities, clients, users, truncated: users.length === 500 || clients.length === 500 };
  }

  async previewAudience(rawTarget: unknown) {
    const target = this.normalizeTarget(rawTarget);
    const audience = await this.resolveAudience(target);
    return {
      recipientCount: audience.length,
      registeredDevices: audience.reduce((sum, recipient) => sum + recipient.deviceCount, 0),
      usersWithoutPush: audience.filter(recipient => recipient.deviceCount === 0).length,
      audience: target,
    };
  }

  async createCampaign(user: User, input: { subject?: unknown; body?: unknown; target?: unknown; scheduledAt?: unknown; sendNow?: unknown }) {
    if (typeof input.subject !== 'string' || !input.subject.trim() || input.subject.trim().length > 120) {
      throw new BadRequestException('Enter a subject up to 120 characters');
    }
    if (typeof input.body !== 'string' || !input.body.trim() || input.body.trim().length > 5000) {
      throw new BadRequestException('Enter notification text up to 5,000 characters');
    }
    const subject = (input.subject as string).trim();
    const body = (input.body as string).trim();
    const target = this.normalizeTarget(input.target);
    const audience = await this.resolveAudience(target);
    if (!audience.length) throw new BadRequestException('No active client users match this audience');
    if (audience.length > 25_000) throw new BadRequestException('This campaign exceeds the 25,000 recipient limit');

    const sendNow = input.sendNow === true;
    const scheduledAt = sendNow ? new Date() : new Date(String(input.scheduledAt ?? ''));
    if (!Number.isFinite(scheduledAt.getTime())) throw new BadRequestException('Choose a valid send date and time');
    if (!sendNow && scheduledAt.getTime() < Date.now() + 60_000) throw new BadRequestException('Schedule the campaign at least one minute in the future');
    if (scheduledAt.getTime() > Date.now() + 366 * 24 * 60 * 60 * 1000) throw new BadRequestException('Campaigns can be scheduled up to one year ahead');

    const campaign = await this.dataSource.transaction(async manager => {
      const campaignRepo = manager.getRepository(PushCampaign);
      const recipientRepo = manager.getRepository(PushCampaignRecipient);
      const created = await campaignRepo.save(campaignRepo.create({
        subject, body, target,
        status: 'scheduled', scheduledAt, createdBy: user.id,
      }));
      const rows = audience.map(recipient => recipientRepo.create({
        campaignId: created.id, notificationType: 'campaign', userId: recipient.id,
        userName: [recipient.firstName, recipient.lastName].filter(Boolean).join(' ') || recipient.email,
        userEmail: recipient.email, organizationId: recipient.organizationId, organizationName: recipient.organizationName,
        organizationType: recipient.organizationType, cityId: recipient.cityId, cityName: recipient.cityName,
        deviceCount: 0, acceptedCount: 0, failedCount: 0, status: 'queued',
      }));
      await recipientRepo.save(rows);
      return created;
    });

    this.audit.log({ user }, { action: 'create', entityType: 'push_notification_campaign', entityId: campaign.id, entityName: campaign.subject }).catch(() => {});
    if (sendNow) void this.processDueCampaigns();
    return { ...campaign, recipientCount: audience.length, registeredDevices: audience.reduce((sum, item) => sum + item.deviceCount, 0) };
  }

  async listCampaigns() {
    const campaigns = await this.campaigns.find({ order: { createdAt: 'DESC' }, take: 100 });
    if (!campaigns.length) return [];
    const ids = campaigns.map(campaign => campaign.id);
    const summaries = await this.dataSource.query(`
      SELECT campaign_id AS "campaignId", COUNT(*)::int AS "recipientCount",
        COUNT(*) FILTER (WHERE status IN ('sent', 'partial'))::int AS "pushRecipients",
        COUNT(*) FILTER (WHERE status = 'failed')::int AS "failedRecipients",
        COUNT(*) FILTER (WHERE status = 'no_device')::int AS "noDeviceRecipients",
        COALESCE(SUM(device_count), 0)::int AS "targetDevices",
        COALESCE(SUM(accepted_count), 0)::int AS "acceptedDevices",
        COALESCE(SUM(failed_count), 0)::int AS "failedDevices",
        COUNT(*) FILTER (WHERE opened_at IS NOT NULL)::int AS "openedCount",
        COUNT(*) FILTER (WHERE read_at IS NOT NULL)::int AS "readCount"
      FROM push_notification_recipients WHERE campaign_id = ANY($1::uuid[]) GROUP BY campaign_id
    `, [ids]);
    const summaryMap = new Map(summaries.map((row: Record<string, unknown>) => [String(row['campaignId']), row]));
    return campaigns.map(campaign => ({ ...campaign, ...(summaryMap.get(campaign.id) ?? this.emptySummary()) }));
  }

  async campaignReport(idOrDisplayId: string) {
    const campaign = /^\d+$/.test(idOrDisplayId)
      ? await this.campaigns.findOne({ where: { displayId: Number(idOrDisplayId) } })
      : await this.campaigns.findOne({ where: { id: idOrDisplayId } });
    if (!campaign) throw new NotFoundException('Campaign not found');
    const [recipients, cities, clients, types] = await Promise.all([
      this.recipients.find({ where: { campaignId: campaign.id }, order: { organizationName: 'ASC', userName: 'ASC' }, take: 25_000 }),
      this.breakdown(campaign.id, 'city_name', 'City'),
      this.breakdown(campaign.id, 'organization_name', 'Client'),
      this.breakdown(campaign.id, 'organization_type', 'Client type'),
    ]);
    const summary = recipients.reduce((result, recipient) => {
      result.recipientCount++;
      result.targetDevices += recipient.deviceCount;
      result.acceptedDevices += recipient.acceptedCount;
      result.failedDevices += recipient.failedCount;
      if (recipient.acceptedCount > 0) result.pushRecipients++;
      if (recipient.status === 'failed') result.failedRecipients++;
      if (recipient.status === 'no_device') result.noDeviceRecipients++;
      if (recipient.openedAt) result.openedCount++;
      if (recipient.readAt) result.readCount++;
      return result;
    }, this.emptySummary());
    return {
      campaign,
      summary: { ...summary, clickRate: summary.recipientCount ? Number((summary.openedCount * 100 / summary.recipientCount).toFixed(1)) : 0 },
      breakdown: { cities, clients, clientTypes: types },
      recipients,
    };
  }

  async cancelCampaign(user: User, id: string) {
    const result = await this.campaigns.createQueryBuilder().update(PushCampaign)
      .set({ status: 'cancelled', completedAt: new Date() })
      .where('id = :id AND status = :status', { id, status: 'scheduled' }).execute();
    if (!result.affected) throw new BadRequestException('Only scheduled campaigns can be cancelled');
    this.audit.log({ user }, { action: 'update', entityType: 'push_notification_campaign', entityId: id, entityName: 'Cancelled campaign' }).catch(() => {});
    return { cancelled: true };
  }

  async mobileInbox(user: User, unreadOnly = false, limit = 100) {
    this.assertClientAccount(user);
    const take = Math.max(1, Math.min(Number.isFinite(limit) ? limit : 100, 200));
    const qb = this.recipients.createQueryBuilder('recipient')
      .leftJoin(PushCampaign, 'campaign', 'campaign.id = recipient.campaign_id')
      .where('recipient.user_id = :userId AND recipient.organization_id = :organizationId', { userId: user.id, organizationId: user.organizationId })
      .andWhere("(campaign.completed_at IS NOT NULL AND campaign.status IN ('sent', 'partial', 'failed') OR recipient.notification_type = 'alert' AND recipient.status IN ('sent', 'partial', 'failed', 'no_device'))");
    if (unreadOnly) qb.andWhere('recipient.read_at IS NULL');
    const rows = await qb.select([
      'recipient.id AS "id"', 'campaign.id AS "campaignId"', 'recipient.notification_type AS "notificationType"',
      'recipient.alert_log_id AS "alertLogId"', 'COALESCE(campaign.subject, recipient.subject) AS "subject"',
      'COALESCE(campaign.body, recipient.body) AS "body"', 'COALESCE(campaign.completed_at, recipient.sent_at, recipient.created_at) AS "sentAt"',
      'recipient.opened_at AS "openedAt"', 'recipient.read_at AS "readAt"', 'recipient.status AS "deliveryStatus"',
    ]).orderBy('COALESCE(campaign.completed_at, recipient.sent_at, recipient.created_at)', 'DESC').take(take).getRawMany();
    const unreadCount = await this.unreadCount(user);
    return { items: rows, unreadCount };
  }

  async unreadCount(user: User): Promise<number> {
    this.assertClientAccount(user);
    return this.recipients.createQueryBuilder('recipient')
      .leftJoin(PushCampaign, 'campaign', 'campaign.id = recipient.campaign_id')
      .where('recipient.user_id = :userId AND recipient.organization_id = :organizationId', { userId: user.id, organizationId: user.organizationId })
      .andWhere('recipient.read_at IS NULL')
      .andWhere("(campaign.completed_at IS NOT NULL AND campaign.status IN ('sent', 'partial', 'failed') OR recipient.notification_type = 'alert' AND recipient.status IN ('sent', 'partial', 'failed', 'no_device'))").getCount();
  }

  async openMobileNotification(user: User, id: string) {
    this.assertClientAccount(user);
    const organizationId = user.organizationId;
    if (!organizationId) throw new ForbiddenException('Client organization is required');
    const recipient = await this.recipients.findOne({ where: { id, userId: user.id, organizationId } });
    if (!recipient) throw new NotFoundException('Notification not found');
    const campaign = recipient.campaignId ? await this.campaigns.findOne({ where: { id: recipient.campaignId } }) : null;
    const alertVisible = recipient.notificationType === 'alert' && ['sent', 'partial', 'failed', 'no_device'].includes(recipient.status);
    if (recipient.notificationType === 'campaign' && (!campaign?.completedAt || !['sent', 'partial', 'failed'].includes(campaign.status))) throw new NotFoundException('Notification not found');
    if (recipient.notificationType === 'alert' && !alertVisible) throw new NotFoundException('Notification not found');
    const now = new Date();
    recipient.openedAt ??= now;
    recipient.readAt ??= now;
    await this.recipients.save(recipient);
    return {
      id: recipient.id, notificationType: recipient.notificationType, alertLogId: recipient.alertLogId,
      subject: campaign?.subject ?? recipient.subject, body: campaign?.body ?? recipient.body,
      sentAt: campaign?.completedAt ?? recipient.sentAt ?? recipient.createdAt, readAt: recipient.readAt, openedAt: recipient.openedAt,
    };
  }

  async markAllRead(user: User) {
    this.assertClientAccount(user);
    const result = await this.dataSource.query(`
      UPDATE push_notification_recipients recipient SET read_at = now()
      WHERE recipient.user_id = $1 AND recipient.organization_id = $2 AND recipient.read_at IS NULL AND (
        recipient.notification_type = 'alert' AND recipient.status IN ('sent', 'partial', 'failed', 'no_device')
        OR EXISTS (SELECT 1 FROM push_notification_campaigns campaign WHERE campaign.id = recipient.campaign_id
          AND campaign.completed_at IS NOT NULL AND campaign.status IN ('sent', 'partial', 'failed'))
      )
      RETURNING recipient.id
    `, [user.id, user.organizationId]);
    return { markedRead: result.length };
  }

  async createAlertInboxItem(user: User, organizationId: string, alertLogId: string, subject: string, body: string, deviceCount: number) {
    const row = await this.recipients.save(this.recipients.create({
      campaignId: null, notificationType: 'alert', alertLogId, subject: subject.slice(0, 120), body,
      userId: user.id, userName: [user.firstName, user.lastName].filter(Boolean).join(' ') || user.email, userEmail: user.email,
      organizationId, organizationName: null, organizationType: null, cityId: user.cityId, cityName: null,
      deviceCount, acceptedCount: 0, failedCount: 0, status: deviceCount ? 'queued' : 'no_device',
    }));
    return row;
  }

  async recordAlertDelivery(id: string, acceptedCount: number, failedCount: number, error: string | null = null) {
    const row = await this.recipients.findOne({ where: { id, notificationType: 'alert' } });
    if (!row) return;
    row.acceptedCount = acceptedCount;
    row.failedCount = failedCount;
    row.error = error;
    row.status = row.deviceCount === 0 ? 'no_device' : acceptedCount === 0 ? 'failed' : failedCount ? 'partial' : 'sent';
    row.sentAt = new Date();
    await this.recipients.save(row);
  }

  private normalizeTarget(raw: unknown): PushAudience {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new BadRequestException('Choose a notification audience');
    const target = raw as Record<string, unknown>;
    const rawMode = target['mode'];
    if (typeof rawMode !== 'string' || !['all', 'users', 'cities', 'clients', 'organization_type', 'filters'].includes(rawMode)) throw new BadRequestException('Choose a supported audience');
    const mode = rawMode as PushAudienceMode;
    if (mode === 'organization_type') {
      if (target['organizationType'] !== 'b2b' && target['organizationType'] !== 'b2c') throw new BadRequestException('Choose B2B or B2C');
      return { mode, organizationType: target['organizationType'] };
    }
    if (mode === 'filters') {
      const ids = (key: 'cityIds' | 'clientIds' | 'userIds') => {
        const value = target[key];
        if (value === undefined) return [];
        if (!Array.isArray(value) || value.length > 500 || value.some(id => typeof id !== 'string' || !UUID_RE.test(id))) {
          throw new BadRequestException('Select valid audience filters');
        }
        return [...new Set(value as string[])];
      };
      const organizationType = target['organizationType'];
      if (organizationType !== undefined && organizationType !== null && organizationType !== 'b2b' && organizationType !== 'b2c') {
        throw new BadRequestException('Choose All clients, B2B, or B2C');
      }
      return { mode, cityIds: ids('cityIds'), clientIds: ids('clientIds'), userIds: ids('userIds'), organizationType: organizationType ?? undefined };
    }
    if (mode === 'all') return { mode };
    if (!Array.isArray(target['ids']) || !target['ids'].length || target['ids'].length > 500 || target['ids'].some(id => typeof id !== 'string' || !UUID_RE.test(id))) {
      throw new BadRequestException('Select one or more valid audience items');
    }
    return { mode, ids: [...new Set(target['ids'] as string[])] };
  }

  private async resolveAudience(target: PushAudience): Promise<Array<{
    id: string; firstName: string | null; lastName: string | null; email: string; organizationId: string; organizationName: string;
    organizationType: string; cityId: string | null; cityName: string | null; deviceCount: number;
  }>> {
    const ids = target.ids ?? [];
    const rows = await this.dataSource.query(`
      SELECT u.id, u.first_name AS "firstName", u.last_name AS "lastName", u.email,
        o.id AS "organizationId", o.name AS "organizationName", o.type AS "organizationType",
          COALESCE(o.city_id, u.city_id, (array_agg(uca.city_id ORDER BY uca.city_id))[1]) AS "cityId",
          COALESCE(oc.name, uc.name, (array_agg(ac.name ORDER BY ac.name))[1]) AS "cityName",
        COUNT(DISTINCT p.id)::int AS "deviceCount"
      FROM users u
      JOIN organizations o ON o.id = u.organization_id AND o.is_active = true
      LEFT JOIN mobile_push_tokens p ON p.user_id = u.id AND p.organization_id = o.id
      LEFT JOIN cities oc ON oc.id = o.city_id
      LEFT JOIN cities uc ON uc.id = u.city_id
      LEFT JOIN user_city_access uca ON uca.user_id = u.id
      LEFT JOIN cities ac ON ac.id = uca.city_id
      WHERE u.is_active = true AND u.role::text = ANY($1::text[])
        AND (
          $2::text = 'all'
          OR ($2 = 'users' AND u.id = ANY($3::uuid[]))
          OR ($2 = 'clients' AND o.id = ANY($3::uuid[]))
          OR ($2 = 'cities' AND (o.city_id = ANY($3::uuid[]) OR u.city_id = ANY($3::uuid[]) OR EXISTS (
            SELECT 1 FROM user_city_access access WHERE access.user_id = u.id AND access.city_id = ANY($3::uuid[])
          )))
          OR ($2 = 'organization_type' AND o.type = $4)
          OR ($2 = 'filters'
            AND (cardinality($5::uuid[]) = 0 OR o.city_id = ANY($5::uuid[]) OR u.city_id = ANY($5::uuid[]) OR EXISTS (
              SELECT 1 FROM user_city_access access WHERE access.user_id = u.id AND access.city_id = ANY($5::uuid[])
            ))
            AND (cardinality($6::uuid[]) = 0 OR o.id = ANY($6::uuid[]))
            AND (cardinality($7::uuid[]) = 0 OR u.id = ANY($7::uuid[]))
            AND ($8::text IS NULL OR o.type = $8))
        )
      GROUP BY u.id, o.id, oc.name, uc.name
      ORDER BY u.id
    `, [CLIENT_ROLES, target.mode, ids, target.organizationType ?? null, target.cityIds ?? [], target.clientIds ?? [], target.userIds ?? [], target.organizationType ?? null]);
    return rows.map((row: Record<string, unknown>) => ({
      ...row,
      id: String(row['id']), email: String(row['email']), organizationId: String(row['organizationId']),
      organizationName: String(row['organizationName']), organizationType: String(row['organizationType']),
      cityId: row['cityId'] ? String(row['cityId']) : null, cityName: row['cityName'] ? String(row['cityName']) : null,
      deviceCount: Number(row['deviceCount'] ?? 0),
    })) as Array<{
      id: string; firstName: string | null; lastName: string | null; email: string; organizationId: string; organizationName: string;
      organizationType: string; cityId: string | null; cityName: string | null; deviceCount: number;
    }>;
  }

  private async processDueCampaigns(): Promise<void> {
    if (this.processing) return;
    this.processing = true;
    try {
      const claimedIds: string[] = await this.dataSource.transaction(async manager => {
        const rows: Array<{ id?: unknown }> = await manager.query(`
          SELECT campaign.id AS id FROM push_notification_campaigns campaign
          WHERE campaign.status = 'scheduled' AND campaign.scheduled_at <= now()
          ORDER BY campaign.scheduled_at LIMIT 10 FOR UPDATE SKIP LOCKED
        `);
        const ids = rows.flatMap(row => typeof row?.id === 'string' ? [row.id] : []);
        if (ids.length !== rows.length) {
          this.logger.error('Due campaign query returned a row without an id; leaving invalid rows scheduled');
        }
        if (ids.length) {
          await manager.query(`
            UPDATE push_notification_campaigns SET status = 'sending', started_at = now()
            WHERE id = ANY($1::uuid[]) AND status = 'scheduled'
          `, [ids]);
        }
        return ids;
      });
      for (const id of claimedIds) {
        try { await this.dispatchCampaign(id); }
        catch (error) { this.logger.error(`Could not dispatch push campaign ${id}`, error instanceof Error ? error.stack : undefined); }
      }
    } catch (error) {
      this.logger.error('Could not process due push campaigns', error instanceof Error ? error.stack : undefined);
    } finally {
      this.processing = false;
    }
  }

  private async dispatchCampaign(id: string): Promise<void> {
    const campaign = await this.campaigns.findOne({ where: { id, status: 'sending' } });
    if (!campaign) return;
    try {
      const rows = await this.recipients.find({ where: { campaignId: id, status: 'queued' } });
      const byId = new Map(rows.filter(row => row.userId).map(row => [row.userId!, row]));
      const tokenRows = byId.size ? await this.pushTokens.find({ where: { userId: In([...byId.keys()]) } }) : [];
      const messages: Array<{ to: string; title: string; body: string; sound: string; channelId: string; priority: 'high'; data: Record<string, string> }> = [];
      const outcome = new Map<string, { deviceCount: number; acceptedCount: number; failedCount: number; errors: string[] }>();
      for (const row of rows) {
        const entry = { deviceCount: 0, acceptedCount: 0, failedCount: 0, errors: [] as string[] };
        outcome.set(row.id, entry);
        for (const token of tokenRows) {
          if (token.userId !== row.userId || token.organizationId !== row.organizationId) continue;
          entry.deviceCount++;
          messages.push({
            to: token.token, title: campaign.subject, body: campaign.body.length > 500 ? `${campaign.body.slice(0, 497)}…` : campaign.body,
            sound: 'trackvee_alert.wav', channelId: 'trackvee-alerts-custom-v1', priority: 'high',
            data: { path: `/notifications/${row.id}`, campaignRecipientId: row.id },
          });
        }
      }

      for (let offset = 0; offset < messages.length; offset += 100) {
        const batch = messages.slice(offset, offset + 100);
        try {
          const response = await fetch('https://exp.host/--/api/v2/push/send', {
            method: 'POST', headers: { Accept: 'application/json', 'Accept-Encoding': 'gzip, deflate', 'Content-Type': 'application/json' },
            body: JSON.stringify(batch), signal: AbortSignal.timeout(10_000),
          });
          if (!response.ok) throw new Error(`Expo push returned HTTP ${response.status}`);
          const payload = await response.json() as { data?: Array<{ status?: string; details?: { error?: string }; message?: string }> };
          const tickets = Array.isArray(payload.data) ? payload.data : [];
          for (let i = 0; i < batch.length; i++) {
            const recipientId = batch[i]!.data['campaignRecipientId']!;
            const entry = outcome.get(recipientId)!;
            const ticket = tickets[i];
            if (ticket?.status === 'ok') entry.acceptedCount++;
            else {
              entry.failedCount++;
              entry.errors.push(ticket?.details?.error ?? ticket?.message ?? 'Expo did not accept the push');
              if (ticket?.details?.error === 'DeviceNotRegistered') {
                const badToken = batch[i]!.to;
                await this.pushTokens.delete({ token: badToken }).catch(() => {});
              }
            }
          }
          for (let i = tickets.length; i < batch.length; i++) {
            const recipientId = batch[i]!.data['campaignRecipientId']!;
            const entry = outcome.get(recipientId)!;
            entry.failedCount++;
            entry.errors.push('Expo returned an incomplete ticket list');
          }
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Expo push request failed';
          for (const item of batch) {
            const entry = outcome.get(item.data['campaignRecipientId']!)!;
            entry.failedCount++;
            entry.errors.push(message.slice(0, 300));
          }
        }
      }

      const now = new Date();
      for (const row of rows) {
        const result = outcome.get(row.id)!;
        row.deviceCount = result.deviceCount;
        row.acceptedCount = result.acceptedCount;
        row.failedCount = result.failedCount;
        row.error = result.errors[0] ?? null;
        row.sentAt = result.acceptedCount ? now : null;
        row.status = result.deviceCount === 0 ? 'no_device'
          : result.acceptedCount === 0 ? 'failed'
            : result.failedCount > 0 ? 'partial' : 'sent';
      }
      if (rows.length) await this.recipients.save(rows);
      const anyAccepted = rows.some(row => row.acceptedCount > 0);
      const allSent = rows.every(row => row.status === 'sent');
      campaign.status = !anyAccepted ? 'failed' : allSent ? 'sent' : 'partial';
      campaign.completedAt = now;
      await this.campaigns.save(campaign);
    } catch (error) {
      this.logger.error(`Push campaign ${id} failed`, error instanceof Error ? error.stack : undefined);
      campaign.status = 'failed';
      campaign.completedAt = new Date();
      await this.campaigns.save(campaign);
    }
  }

  private async breakdown(campaignId: string, column: 'city_name' | 'organization_name' | 'organization_type', label: string) {
    const rows = await this.dataSource.query(`
      SELECT COALESCE(${column}, 'Unassigned') AS name, COUNT(*)::int AS recipients,
        COUNT(*) FILTER (WHERE accepted_count > 0)::int AS sent,
        COUNT(*) FILTER (WHERE opened_at IS NOT NULL)::int AS opened,
        COUNT(*) FILTER (WHERE read_at IS NOT NULL)::int AS read
      FROM push_notification_recipients WHERE campaign_id = $1 GROUP BY ${column} ORDER BY recipients DESC, name ASC
    `, [campaignId]);
    return rows.map((row: Record<string, unknown>) => ({ label, ...row }));
  }

  private emptySummary() {
    return { recipientCount: 0, pushRecipients: 0, failedRecipients: 0, noDeviceRecipients: 0, targetDevices: 0, acceptedDevices: 0, failedDevices: 0, openedCount: 0, readCount: 0 };
  }

  private assertClientAccount(user: User): void {
    if (INTERNAL_STAFF_ROLES.includes(user.role as InternalStaffRole) || !user.role.startsWith('client_') || !user.organizationId) {
      throw new ForbiddenException('A client account is required');
    }
  }
}
