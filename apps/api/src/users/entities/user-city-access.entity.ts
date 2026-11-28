import { Entity, PrimaryColumn, CreateDateColumn } from 'typeorm';

@Entity('user_city_access')
export class UserCityAccess {
  @PrimaryColumn({ name: 'user_id', type: 'uuid' })
  userId: string;

  @PrimaryColumn({ name: 'city_id', type: 'uuid' })
  cityId: string;

  @CreateDateColumn({ name: 'created_at' })
  createdAt: Date;
}
