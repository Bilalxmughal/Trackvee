import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource, In } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { User } from './entities/user.entity.js';
import { UserCityAccess } from './entities/user-city-access.entity.js';
import type { UserRole } from '@yotrack/types';

export type UserWithOrg = User & { organizationName?: string; organizationType?: string };
export type UserWithCities = User & { cityIds: string[]; organizationName?: string; organizationType?: string };

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private repo: Repository<User>,
    @InjectRepository(UserCityAccess)
    private cityAccessRepo: Repository<UserCityAccess>,
    private dataSource: DataSource,
  ) {}

  async findById(id: string): Promise<User | null> {
    return this.repo.findOne({ where: { id } });
  }

  async findByIdWithOrg(id: string): Promise<UserWithOrg | null> {
    const user = await this.findById(id);
    if (!user || !user.organizationId) return user;
    const [org] = await this.dataSource.query(
      'SELECT name, type FROM organizations WHERE id = $1',
      [user.organizationId],
    );
    if (!org) return user;
    return { ...user, organizationName: org.name as string, organizationType: org.type as string };
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.repo.findOne({ where: { email }, select: { id: true, email: true, password: true, role: true, firstName: true, lastName: true, isActive: true, organizationId: true, tokenVersion: true, lastLoginAt: true, createdAt: true, updatedAt: true } });
  }

  async getCityIds(userId: string): Promise<string[]> {
    const rows = await this.cityAccessRepo.find({ where: { userId } });
    return rows.map(r => r.cityId);
  }

  async setCityIds(userId: string, cityIds: string[]): Promise<void> {
    await this.cityAccessRepo.delete({ userId });
    if (cityIds.length > 0) {
      const rows = cityIds.map(cityId => this.cityAccessRepo.create({ userId, cityId }));
      await this.cityAccessRepo.save(rows);
    }
  }

  private async attachCityIds(users: User[]): Promise<UserWithCities[]> {
    if (!users.length) return [];
    const userIds = users.map(u => u.id);
    const accesses = await this.cityAccessRepo.find({ where: { userId: In(userIds) } });
    const map = new Map<string, string[]>();
    for (const a of accesses) {
      const arr = map.get(a.userId) ?? [];
      arr.push(a.cityId);
      map.set(a.userId, arr);
    }
    return users.map(u => ({ ...u, cityIds: map.get(u.id) ?? [] }));
  }

  async create(data: {
    email: string;
    password: string;
    firstName?: string;
    lastName?: string;
    role?: UserRole;
    organizationId?: string;
    cityId?: string | null;
    isActive?: boolean;
    cityIds?: string[];
  }): Promise<UserWithCities> {
    const existing = await this.repo.findOne({ where: { email: data.email } });
    if (existing) throw new ConflictException('Email already in use');

    const { cityIds, ...rest } = data;
    const hashed = await bcrypt.hash(rest.password, 12);
    const user = this.repo.create({
      ...rest,
      password: hashed,
      role: rest.role ?? 'client_user',
    });
    const saved = await this.repo.save(user);
    const ids = cityIds ?? [];
    await this.setCityIds(saved.id, ids);
    return { ...saved, cityIds: ids };
  }

  async findAll(role?: string, cityId?: string): Promise<UserWithCities[]> {
    const where: Record<string, unknown> = {};
    if (role) where['role'] = role as UserRole;
    if (cityId) where['cityId'] = cityId;
    const users = await this.repo.find({ where: Object.keys(where).length ? where : {} });
    return this.attachCityIds(users);
  }

  async update(id: string, data: Partial<{ email: string; password: string; firstName: string | null; lastName: string | null; role: UserRole; isActive: boolean; organizationId: string | null; cityId: string | null; cityIds: string[] }>): Promise<UserWithCities> {
    const user = await this.repo.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    const { cityIds, ...rest } = data;
    if (rest.password) {
      rest.password = await bcrypt.hash(rest.password, 12);
    }
    Object.assign(user, rest);
    const saved = await this.repo.save(user);
    if (cityIds !== undefined) {
      await this.setCityIds(id, cityIds);
    }
    const ids = cityIds !== undefined ? cityIds : await this.getCityIds(id);
    return { ...saved, cityIds: ids };
  }

  async remove(id: string): Promise<void> {
    const user = await this.repo.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    await this.repo.remove(user);
  }

  async findByOrgRole(organizationId: string, role: UserRole): Promise<User | null> {
    return this.repo.findOne({ where: { organizationId, role } });
  }

  async updateRole(id: string, role: UserRole): Promise<User> {
    const user = await this.repo.findOne({ where: { id } });
    if (!user) throw new NotFoundException('User not found');
    user.role = role;
    return this.repo.save(user);
  }

  async updateLastLogin(id: string): Promise<void> {
    await this.repo.update(id, { lastLoginAt: new Date() });
  }

  async revoke(id: string): Promise<void> {
    await this.repo.increment({ id }, 'tokenVersion', 1);
  }

  async findOrgUsers(organizationId?: string): Promise<User[]> {
    const CLIENT_ROLES: UserRole[] = ['client_owner', 'client_super_admin', 'client_admin', 'client_user'];
    if (organizationId) {
      return this.repo.find({ where: CLIENT_ROLES.map(r => ({ organizationId, role: r })) });
    }
    return this.repo.find({ where: CLIENT_ROLES.map(r => ({ role: r })) });
  }
}
