import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  Entity,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity({ name: 'movies' })
export class MovieEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  /** Id en la fuente externa (SWAPI). `null` = creada manualmente por un admin. */
  @Column({
    name: 'external_id',
    type: 'varchar',
    nullable: true,
    unique: true,
  })
  externalId: string | null;

  /** `true` = la sincronización no modifica esta película (ADR 0003). */
  @Column({ name: 'sync_locked', type: 'boolean', default: false })
  syncLocked: boolean;

  @Column({ type: 'varchar' })
  title: string;

  @Column({ name: 'episode_id', type: 'int', nullable: true })
  episodeId: number | null;

  @Column({ type: 'varchar' })
  director: string;

  @Column({ type: 'varchar' })
  producer: string;

  /** Fecha en formato ISO `YYYY-MM-DD`. */
  @Column({ name: 'release_date', type: 'date' })
  releaseDate: string;

  @Column({ name: 'opening_crawl', type: 'text', nullable: true })
  openingCrawl: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @DeleteDateColumn({ name: 'deleted_at', type: 'timestamptz', nullable: true })
  deletedAt: Date | null;
}
