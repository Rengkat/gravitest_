import { Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn } from 'typeorm';

// One state/region of the map: its real boundary as an SVG path, and a point
// to drop the pin on. The game is drawn from these rows, so nothing about the
// map is hard-coded in the client.
@Entity('karmen_regions')
export class KarmenRegion {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 60 })
  key!: string; // slug, e.g. "akwa-ibom"

  @Index({ unique: true })
  @Column({ type: 'varchar', length: 100 })
  name!: string;

  @Column({ type: 'varchar', length: 2 })
  zone!: string; // nw | ne | nc | sw | se | ss

  @Column({ type: 'text' })
  path!: string; // SVG path data ("d")

  @Column({ type: 'float' })
  cx!: number;

  @Column({ type: 'float' })
  cy!: number;

  @CreateDateColumn()
  createdAt!: Date;

  @UpdateDateColumn()
  updatedAt!: Date;
}
