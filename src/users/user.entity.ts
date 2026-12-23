import {
  Column,
  DeleteDateColumn,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import * as bcript from 'bcrypt';
import { UserType } from './user.type.entity';
import { Exclude } from 'class-transformer';
import { BaseTrackingEntity } from 'src/shared/entities/base.tracking.entity';
import { Institution } from 'src/institution/institution.entity';
import { Country } from 'src/country/entity/country.entity';
import { Assessment } from 'src/assessment/entity/assessment.entity';

@Entity()
export class User extends BaseTrackingEntity {
  constructor() {
    super();
    this.salt = 'n/a';
    this.status = 0;
    this.password = '';
    this.resetToken = '';
  }

  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'userTypeId' })
  userTypeId: number;

  @ManyToOne((type) => UserType, { eager: true })
  @JoinColumn()
  userType: UserType;

  @Column()
  firstName: string;

  @Column()
  lastName: string;

  @Column({ unique: true })
  username: string;

  @Column({ unique: true })
  email: string;

  @ManyToOne((type) => Institution, { eager: true })
  @JoinColumn()
  institution: Institution;

  @OneToMany(() => Assessment, (assessment) => assessment.user)
  assessments: Assessment[];

  @Column()
  telephone: string;

  @Column()
  mobile: string;

  @Column({ nullable: true })
  designation: string;

  @ManyToOne((type) => Country, { eager: true })
  @JoinColumn()
  country: Country;

  @Exclude()
  @Column()
  salt: string;

  @Exclude()
  @Column()
  password: string;

  @Exclude()
  @Column()
  resetToken: string;

  @DeleteDateColumn()
  deletedAt?: Date;

  @Column({ default: 0 })
  canNotDelete?: boolean;

  @Column({ default: null })
  uniqueIdentification: string;

  fullName: string;

  updateFullName() {
    this.fullName = this.firstName + (this.lastName ? ' ' + this.lastName : '');
  }

  get fullname2() {
    return this.firstName;
  }

  private _fullname: string;
  get fullname(): string {
    this._fullname =
      this.firstName + (this.lastName ? ' ' + this.lastName : '');
    return this._fullname;
  }

  set fullname(value: string) {}

  async validatePassword(password: string): Promise<boolean> {
    try {
      return (await bcript.hash(password, this.salt)) === this.password;
    } catch {
      // bcrypt throws on an unusable salt, such as the default 'n/a': no password can match.
      return false;
    }
  }

  async validateResetToken(token: string): Promise<boolean> {
    return token === this.resetToken;
  }
}
