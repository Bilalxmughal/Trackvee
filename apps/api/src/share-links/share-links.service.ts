import { Injectable, NotFoundException, ForbiddenException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { randomBytes } from 'node:crypto';
import { ShareLink } from './entities/share-link.entity.js';
import { TelemetryService } from '../telemetry/telemetry.service.js';
import { DevicesService } from '../devices/devices.service.js';
import { User } from '../users/entities/user.entity.js';

const ADMIN_ROLES = ['super_admin', 'admin', 'ops', 'live_ops', 'agent', 'chat_support', 'viewer'];

@Injectable()
export class ShareLinksService {
  constructor(
    @InjectRepository(ShareLink) private repo: Repository<ShareLink>,
    private telemetryService: TelemetryService,
    private devicesService: DevicesService,
  ) {}

  private generateToken(): string {
    return randomBytes(8).toString('base64url').slice(0, 10);
  }

  private parseLink(link: ShareLink): ShareLink & { schedulesParsed: Array<{ start: string; end: string }> | null } {
    let schedulesParsed: Array<{ start: string; end: string }> | null = null;
    if (link.schedules) {
      try { schedulesParsed = JSON.parse(link.schedules); } catch { /* ignore */ }
    }
    return { ...link, schedules: schedulesParsed as unknown as string, schedulesParsed };
  }

  async findAll(user: User): Promise<any[]> {
    const where = ADMIN_ROLES.includes(user.role)
      ? {}
      : { orgId: user.organizationId ?? undefined };
    const links = await this.repo.find({ where, order: { createdAt: 'DESC' } });
    return links.map(l => this.parseLink(l));
  }

  async create(user: User, dto: { name: string; imei: string; expiresAt?: string | null; schedules?: Array<{ start: string; end: string }> | null; scheduleStart?: string | null; scheduleEnd?: string | null }): Promise<ShareLink> {
    let organizationId: string;
    if (ADMIN_ROLES.includes(user.role)) {
      const device = await this.devicesService.findByImei(dto.imei);
      if (!device?.vehicle) throw new NotFoundException('An assigned vehicle is required to create a share link');
      if (!device.vehicle.organizationId) throw new BadRequestException('Selected vehicle is not assigned to a client organization');
      organizationId = device.vehicle.organizationId;
    } else {
      if (!user.organizationId) throw new ForbiddenException('Organization access required');
      const accessibleDevices = await this.devicesService.findAll(user);
      const selectedDevice = accessibleDevices.find(device => device.imei === dto.imei);
      if (!selectedDevice || selectedDevice.vehicle?.organizationId !== user.organizationId) {
        throw new ForbiddenException('Vehicle is outside your access');
      }
      organizationId = user.organizationId;
    }
    let token: string;
    let tries = 0;
    do {
      token = this.generateToken();
      tries++;
      if (tries > 20) throw new Error('Failed to generate unique token');
    } while (await this.repo.findOne({ where: { token } }));

    const schedulesJson = dto.schedules?.length ? JSON.stringify(dto.schedules) : null;
    const link = this.repo.create({
      token,
      name: dto.name,
      imei: dto.imei,
      orgId: organizationId,
      createdById: user.id,
      expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
      isActive: true,
      viewCount: 0,
      schedules: schedulesJson,
      scheduleStart: dto.scheduleStart?.trim() || null,
      scheduleEnd: dto.scheduleEnd?.trim() || null,
    });
    return this.parseLink(await this.repo.save(link));
  }

  async update(id: string, user: User, dto: { name?: string; expiresAt?: string | null; isActive?: boolean; schedules?: Array<{ start: string; end: string }> | null; scheduleStart?: string | null; scheduleEnd?: string | null }): Promise<ShareLink> {
    const link = await this.findOneOwned(id, user);
    if (dto.name !== undefined) link.name = dto.name;
    if ('expiresAt' in dto) link.expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null;
    if (dto.isActive !== undefined) link.isActive = dto.isActive;
    if ('schedules' in dto) link.schedules = dto.schedules?.length ? JSON.stringify(dto.schedules) : null;
    if ('scheduleStart' in dto) link.scheduleStart = dto.scheduleStart?.trim() || null;
    if ('scheduleEnd' in dto) link.scheduleEnd = dto.scheduleEnd?.trim() || null;
    return this.parseLink(await this.repo.save(link));
  }

  async remove(id: string, user: User): Promise<void> {
    const link = await this.findOneOwned(id, user);
    await this.repo.remove(link);
  }

  async getLiveData(token: string, track = false) {
    const link = await this.repo.findOne({ where: { token } });
    if (!link) return { status: 'not_found', vehicle: null, schedules: null, point: null };

    // Parse schedules
    let schedules: Array<{ start: string; end: string }> | null = null;
    if (link.schedules) {
      try { schedules = JSON.parse(link.schedules); } catch { /* ignore */ }
    }
    if (!schedules?.length && link.scheduleStart && link.scheduleEnd) {
      schedules = [{ start: link.scheduleStart, end: link.scheduleEnd }];
    }

    const device = await this.devicesService.findByImei(link.imei);
    const vehicle = device?.vehicle
      ? { id: device.vehicle.id, licensePlate: device.vehicle.licensePlate, name: device.vehicle.name, make: device.vehicle.make, model: device.vehicle.model }
      : null;

    if (!link.isActive) return { status: 'inactive', vehicle, schedules: schedules?.length ? schedules : null, point: null };
    if (link.expiresAt && new Date() > link.expiresAt) return { status: 'expired', vehicle, schedules: schedules?.length ? schedules : null, point: null };

    if (track) await this.repo.increment({ id: link.id }, 'viewCount', 1);
    const latest = await this.telemetryService.getLatest(link.imei);

    return {
      status: 'ok',
      name: link.name,
      schedules: schedules?.length ? schedules : null,
      scheduleStart: link.scheduleStart,
      scheduleEnd: link.scheduleEnd,
      vehicle,
      point: latest,
    };
  }

  private async findOneOwned(id: string, user: User): Promise<ShareLink> {
    const link = await this.repo.findOne({ where: { id } });
    if (!link) throw new NotFoundException('Share link not found');
    if (!ADMIN_ROLES.includes(user.role) && link.orgId !== user.organizationId) {
      throw new ForbiddenException();
    }
    return link;
  }
}
