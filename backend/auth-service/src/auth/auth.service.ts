import { ConflictException, Injectable, OnModuleInit, UnauthorizedException, BadRequestException, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import bcrypt from 'bcryptjs';
import { DatabaseService } from '../database.js';
import type { CreateUserDto } from './dto/create-user.dto.js';
import type { LoginDto } from './dto/login.dto.js';
import type { RegisterDto } from './dto/register.dto.js';
import type { PublicUser, UserDoc } from './user.types.js';

// SERVICE: the business logic of M-Auth: create accounts, check passwords, sign the JWT.
@Injectable()
export class AuthService implements OnModuleInit {
  constructor(
    private readonly db: DatabaseService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  private get users() {
    return this.db.collection<UserDoc>('users');
  }

  // Optional first admin from ADMIN_EMAIL / ADMIN_PASSWORD (only if there is no admin yet).
  async onModuleInit() {
    const email = this.config.get<string>('ADMIN_EMAIL')?.trim().toLowerCase();
    const password = this.config.get<string>('ADMIN_PASSWORD');
    if (!email || !password) return;
    if (password.length < 8) { console.warn('ADMIN_PASSWORD is shorter than 8 characters: admin not created'); return; }
    if (await this.users.findOne({ role: 'admin' })) return;
    try {
      await this.insert({ name: 'Admin', email, password, role: 'admin' });
      console.log(`First admin created: ${email}`);
    } catch {
      /* another instance created it at the same time */
    }
  }

  async register(dto: RegisterDto) {
    const user = await this.insert({ name: dto.name.trim(), email: dto.email, password: dto.password, role: 'patient' });
    return this.session(user);
  }

  async login(dto: LoginDto) {
    const user = await this.users.findOne({ email: dto.email.trim().toLowerCase() }, { projection: { _id: 0 } });
    // Same answer for "no such e-mail" and "wrong password": do not reveal which e-mails exist.
    const ok = user ? await bcrypt.compare(dto.password, user.passwordHash) : await bcrypt.compare(dto.password, DUMMY_HASH).then(() => false);
    if (!user || !ok) throw new UnauthorizedException('Wrong e-mail or password');
    return this.session(user);
  }

  async me(userId: number) {
    const user = await this.users.findOne({ id: userId }, { projection: { _id: 0 } });
    if (!user) throw new NotFoundException('Account not found (this token was not issued by the Auth Service)');
    return this.publicUser(user);
  }

  // Admin only.
  async createUser(dto: CreateUserDto) {
    if (dto.role === 'doctor' && !dto.doctorId) throw new BadRequestException('A doctor account needs doctorId');
    if (dto.role !== 'doctor' && dto.doctorId) throw new BadRequestException('doctorId is only for doctor accounts');
    const user = await this.insert(dto);
    return this.publicUser(user);
  }

  async list() {
    const rows = await this.users.find({}, { projection: { _id: 0 } }).sort({ id: 1 }).toArray();
    return rows.map(u => this.publicUser(u));
  }

  private async insert(input: { name: string; email: string; password: string; role: UserDoc['role']; doctorId?: number }) {
    const email = input.email.trim().toLowerCase();
    if (await this.users.findOne({ email })) throw new ConflictException('This e-mail is already registered');
    const doc: UserDoc = {
      id: await this.db.nextId('users'),
      name: input.name,
      email,
      passwordHash: await bcrypt.hash(input.password, 10),
      role: input.role,
      ...(input.doctorId ? { doctorId: input.doctorId } : {}),
      createdAt: new Date().toISOString(),
    };
    try {
      await this.users.insertOne({ ...doc });
    } catch (err) {
      if ((err as { code?: number }).code === 11000) throw new ConflictException('This e-mail is already registered');
      throw err;
    }
    return doc;
  }

  // The payload has exactly what the other services read: sub, name, email, role, doctorId.
  private async session(user: UserDoc) {
    const token = await this.jwt.signAsync({
      sub: user.id, name: user.name, email: user.email, role: user.role,
      ...(user.doctorId ? { doctorId: user.doctorId } : {}),
    });
    return { token, user: this.publicUser(user) };
  }

  private publicUser(user: UserDoc): PublicUser {
    const { passwordHash: _hash, ...rest } = user;
    return rest;
  }
}

// Used to spend the same time on an unknown e-mail as on a real one.
const DUMMY_HASH = '$2b$10$CwTycUXWue0Thq9StjUM0uJ8.4zQbqmGnYhX0M7v9oKQXqVwWQxIu';
