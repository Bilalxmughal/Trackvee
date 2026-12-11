import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { SpeedZone } from './entities/speed-zone.entity.js';
import { User } from '../users/entities/user.entity.js';

const ADMIN_ROLES = ['super_admin', 'admin', 'ops', 'live_ops', 'agent', 'chat_support', 'viewer'];

@Injectable()
export class SpeedZonesService {
  constructor(@InjectRepository(SpeedZone) private repo: Repository<SpeedZone>) {}

  findAll(user: User, orgId?: string): Promise<SpeedZone[]> {
    if (ADMIN_ROLES.includes(user.role)) {
      if (orgId) return this.repo.find({ where: { orgId }, order: { createdAt: 'DESC' } });
      return this.repo.find({ order: { createdAt: 'DESC' } });
    }
    const resolvedOrgId = user.organizationId;
    if (!resolvedOrgId) throw new ForbiddenException('Organization access required');
    return this.repo.find({ where: { orgId: resolvedOrgId }, order: { createdAt: 'DESC' } });
  }

  findAllForOrg(orgId: string | null): Promise<SpeedZone[]> {
    return this.repo.find({ where: { orgId: orgId ?? IsNull() }, order: { createdAt: 'DESC' } });
  }

  async create(user: User, dto: Partial<SpeedZone>, orgId?: string): Promise<SpeedZone> {
    const resolvedOrgId = ADMIN_ROLES.includes(user.role) ? (orgId ?? null) : (user.organizationId ?? null);
    const z = this.repo.create({ ...dto, orgId: resolvedOrgId });
    return this.repo.save(z);
  }

  async update(id: string, dto: Partial<SpeedZone>, user: User): Promise<SpeedZone> {
    const z = await this.findAccessible(id, user);
    const changes = Object.fromEntries(Object.entries({
      name: dto.name,
      type: dto.type,
      coordinates: dto.coordinates,
      speedLimit: dto.speedLimit,
      color: dto.color,
    }).filter(([, value]) => value !== undefined));
    Object.assign(z, changes);
    await this.repo.save(z);
    return z;
  }

  async remove(id: string, user: User): Promise<void> {
    const zone = await this.findAccessible(id, user);
    await this.repo.remove(zone);
  }

  private async findAccessible(id: string, user: User): Promise<SpeedZone> {
    if (!ADMIN_ROLES.includes(user.role) && !user.organizationId) throw new ForbiddenException('Organization access required');
    const where = ADMIN_ROLES.includes(user.role) ? { id } : { id, orgId: user.organizationId! };
    const zone = await this.repo.findOne({ where });
    if (!zone) throw new NotFoundException('Speed zone not found');
    return zone;
  }
}
