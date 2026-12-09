import {
  BadRequestException, Injectable, Logger, NotFoundException,
  OnModuleDestroy, OnModuleInit,
} from '@nestjs/common';
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'crypto';
import { PrismaService } from '../../prisma.service';

type SourceInput = {
  name?: string; description?: string; endpointUrl?: string; method?: string;
  authType?: 'NONE' | 'BEARER' | 'API_KEY' | 'BASIC'; authSecret?: string;
  authUsername?: string; authHeaderName?: string; authPrefix?: string;
  requestHeaders?: Record<string, string>; queryParams?: Record<string, string>;
  dataPath?: string; fieldMapping?: Record<string, string>;
  syncIntervalMinutes?: number; sinceParam?: string;
};

@Injectable()
export class IntegrationsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(IntegrationsService.name);
  private timer?: NodeJS.Timeout;
  private readonly running = new Set<string>();

  constructor(private readonly db: PrismaService) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.runDueSources(), 60_000);
    this.timer.unref?.();
  }
  onModuleDestroy() { if (this.timer) clearInterval(this.timer); }

  async list() {
    const rows = await this.db.externalDataSource.findMany({
      where: { isDeleted: false }, orderBy: { createdAt: 'desc' },
      include: { syncRuns: { orderBy: { startedAt: 'desc' }, take: 1, select: {
        id: true, status: true, startedAt: true, completedAt: true,
        recordsFetched: true, recordsCreated: true, recordsUpdated: true,
        recordsSkipped: true, errorMessage: true, triggeredBy: true,
      } } },
    });
    return rows.map(row => this.publicSource(row));
  }

  async create(input: SourceInput) {
    this.validateInput(input, true);
    const secret = input.authSecret?.trim();
    if (input.authType && input.authType !== 'NONE' && !secret) throw new BadRequestException('Authentication secret is required for this authentication type');
    const interval = this.interval(input.syncIntervalMinutes);
    const row = await this.db.externalDataSource.create({ data: {
      name: input.name!.trim(), description: input.description?.trim() ?? '', endpointUrl: input.endpointUrl!,
      method: 'GET', authType: input.authType ?? 'NONE',
      authSecretEncrypted: secret ? this.encrypt(secret) : null,
      authUsername: input.authUsername?.trim() || null,
      authHeaderName: input.authHeaderName?.trim() || null,
      authPrefix: input.authPrefix ?? (input.authType === 'BEARER' ? 'Bearer ' : ''),
      requestHeaders: input.requestHeaders ?? {}, queryParams: input.queryParams ?? {},
      dataPath: input.dataPath ?? '', fieldMapping: input.fieldMapping ?? this.defaultMapping(),
      syncIntervalMinutes: interval, sinceParam: input.sinceParam === undefined ? 'updated_since' : input.sinceParam.trim(),
      nextSyncAt: new Date(Date.now() + interval * 60_000),
    } });
    return this.publicSource(row);
  }

  async update(id: string, input: SourceInput) {
    const existing = await this.findSource(id);
    this.validateInput(input, false);
    const interval = input.syncIntervalMinutes === undefined ? existing.syncIntervalMinutes : this.interval(input.syncIntervalMinutes);
    const authType = input.authType ?? existing.authType;
    const secret = input.authSecret?.trim();
    if (authType !== 'NONE' && !secret && !existing.authSecretEncrypted) throw new BadRequestException('Authentication secret is required for this authentication type');
    const data: any = {
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.description !== undefined ? { description: input.description.trim() } : {}),
      ...(input.endpointUrl !== undefined ? { endpointUrl: input.endpointUrl } : {}),
      ...(input.authType !== undefined ? { authType: input.authType } : {}),
      ...(input.authUsername !== undefined ? { authUsername: input.authUsername || null } : {}),
      ...(input.authHeaderName !== undefined ? { authHeaderName: input.authHeaderName || null } : {}),
      ...(input.authPrefix !== undefined ? { authPrefix: input.authPrefix } : {}),
      ...(input.requestHeaders !== undefined ? { requestHeaders: input.requestHeaders } : {}),
      ...(input.queryParams !== undefined ? { queryParams: input.queryParams } : {}),
      ...(input.dataPath !== undefined ? { dataPath: input.dataPath } : {}),
      ...(input.fieldMapping !== undefined ? { fieldMapping: input.fieldMapping } : {}),
      ...(input.sinceParam !== undefined ? { sinceParam: input.sinceParam } : {}),
      ...(input.syncIntervalMinutes !== undefined ? { syncIntervalMinutes: interval, nextSyncAt: new Date(Date.now() + interval * 60_000) } : {}),
      ...(authType === 'NONE' ? { authSecretEncrypted: null } : secret ? { authSecretEncrypted: this.encrypt(secret) } : {}),
    };
    const row = await this.db.externalDataSource.update({ where: { id }, data });
    return this.publicSource(row);
  }

  async setActive(id: string, isActive: boolean) {
    await this.findSource(id);
    const row = await this.db.externalDataSource.update({ where: { id }, data: {
      isActive, nextSyncAt: isActive ? new Date() : null,
    } });
    return this.publicSource(row);
  }

  async remove(id: string) {
    await this.findSource(id);
    await this.db.externalDataSource.update({ where: { id }, data: { isActive: false, isDeleted: true, nextSyncAt: null } });
    return { removed: true, id };
  }

  async runs(id: string) {
    await this.findSource(id);
    return this.db.integrationSyncRun.findMany({ where: { sourceId: id }, orderBy: { startedAt: 'desc' }, take: 30 });
  }

  async syncNow(id: string) {
    const source = await this.findSource(id);
    if (this.running.has(id)) throw new BadRequestException('A sync is already running for this connection');
    return this.performSync(source, 'MANUAL');
  }

  private async runDueSources() {
    const due = await this.db.externalDataSource.findMany({
      where: { isActive: true, isDeleted: false, OR: [{ nextSyncAt: null }, { nextSyncAt: { lte: new Date() } }] },
      take: 10, orderBy: { nextSyncAt: 'asc' },
    }).catch(error => { this.logger.error(`Unable to load due integrations: ${error.message}`); return []; });
    for (const source of due) {
      if (!this.running.has(source.id)) void this.performSync(source, 'SCHEDULED').catch(error => this.logger.error(error.message));
    }
  }

  private async performSync(source: any, triggeredBy: string) {
    this.running.add(source.id);
    const run = await this.db.integrationSyncRun.create({ data: { sourceId: source.id, triggeredBy, status: 'RUNNING' } });
    let fetched = 0, created = 0, updated = 0, skipped = 0;
    try {
      const url = new URL(source.endpointUrl);
      const params = source.queryParams && typeof source.queryParams === 'object' ? source.queryParams as Record<string, unknown> : {};
      Object.entries(params).forEach(([key, value]) => { if (value !== undefined && value !== null) url.searchParams.set(key, String(value)); });
      if (source.sinceParam && source.lastSyncAt) url.searchParams.set(source.sinceParam, source.lastSyncAt.toISOString());
      const headers: Record<string, string> = { Accept: 'application/json' };
      if (source.requestHeaders && typeof source.requestHeaders === 'object') Object.assign(headers, source.requestHeaders);
      const secret = source.authSecretEncrypted ? this.decrypt(source.authSecretEncrypted) : '';
      if (source.authType === 'BEARER') headers.Authorization = `${source.authPrefix || 'Bearer '}${secret}`;
      if (source.authType === 'API_KEY') headers[source.authHeaderName || 'X-API-Key'] = `${source.authPrefix || ''}${secret}`;
      if (source.authType === 'BASIC') headers.Authorization = `Basic ${Buffer.from(`${source.authUsername || ''}:${secret}`).toString('base64')}`;
      const response = await fetch(url, { method: 'GET', headers, signal: AbortSignal.timeout(30_000) });
      const text = await response.text();
      if (!response.ok) throw new Error(`External API returned HTTP ${response.status}`);
      if (text.length > 10_000_000) throw new Error('External API response exceeds the 10 MB safety limit');
      let payload: any;
      try { payload = JSON.parse(text); } catch { throw new Error('External API response is not valid JSON'); }
      const records = this.readPath(payload, source.dataPath || '');
      if (!Array.isArray(records)) throw new Error('Configured data path must resolve to an array of beneficiary records');
      fetched = records.length;
      const mapping = source.fieldMapping as Record<string, string>;
      for (const record of records) {
        try {
          const mapped = this.mapRecord(record, mapping);
          if (!mapped.sourceRecordId || !mapped.firstName || !mapped.lastName) { skipped++; continue; }
          const existingRef = await this.db.externalBeneficiaryRef.findUnique({ where: { sourceId_sourceRecordId: { sourceId: source.id, sourceRecordId: mapped.sourceRecordId } } });
          const parsedSourceUpdatedAt = mapped.sourceUpdatedAt ? new Date(mapped.sourceUpdatedAt) : null;
          if (parsedSourceUpdatedAt && Number.isNaN(parsedSourceUpdatedAt.getTime())) mapped.sourceUpdatedAt = undefined;
          const normalizedPayload = JSON.parse(JSON.stringify({ ...mapped, sourceRecordId: mapped.sourceRecordId }));
          if (existingRef) {
            const data = this.beneficiaryData(mapped, false);
            await this.db.$transaction([
              this.db.beneficiary.update({ where: { id: existingRef.beneficiaryId }, data }),
              this.db.externalBeneficiaryRef.update({ where: { id: existingRef.id }, data: { rawPayload: normalizedPayload, sourceUpdatedAt: mapped.sourceUpdatedAt ? new Date(mapped.sourceUpdatedAt) : null, lastSeenAt: new Date() } }),
            ]);
            updated++;
          } else {
            // Reuse a central beneficiary only when exact email/phone matching is unambiguous.
            const matchedBeneficiary = await this.findUnambiguousBeneficiary(mapped);
            if (matchedBeneficiary) {
              await this.db.$transaction([
                this.db.beneficiary.update({ where: { id: matchedBeneficiary.id }, data: this.beneficiaryData(mapped, false) }),
                this.db.externalBeneficiaryRef.create({ data: { sourceId: source.id, sourceRecordId: mapped.sourceRecordId, beneficiaryId: matchedBeneficiary.id, rawPayload: normalizedPayload, sourceUpdatedAt: mapped.sourceUpdatedAt ? new Date(mapped.sourceUpdatedAt) : null } }),
              ]);
              updated++;
            } else {
              const beneficiary = await this.db.beneficiary.create({ data: {
                ...this.beneficiaryData(mapped, true),
                beneficiaryCode: `NIR-EXT-${Date.now()}-${randomBytes(3).toString('hex')}`,
                events: { create: { type: 'BENEFICIARY_CREATED', title: `Imported from ${source.name}`, description: 'Beneficiary record imported from an external data source.', metadata: { sourceId: source.id, sourceName: source.name } } },
              } });
              await this.db.externalBeneficiaryRef.create({ data: { sourceId: source.id, sourceRecordId: mapped.sourceRecordId, beneficiaryId: beneficiary.id, rawPayload: normalizedPayload, sourceUpdatedAt: mapped.sourceUpdatedAt ? new Date(mapped.sourceUpdatedAt) : null } });
              created++;
            }
          }
        } catch (error: any) {
          skipped++;
          this.logger.warn(`Skipped one record from ${source.name}: ${error.message}`);
        }
      }
      const status = skipped ? (created + updated ? 'PARTIAL' : 'FAILED') : 'SUCCESS';
      await this.db.$transaction([
        this.db.integrationSyncRun.update({ where: { id: run.id }, data: { status, completedAt: new Date(), recordsFetched: fetched, recordsCreated: created, recordsUpdated: updated, recordsSkipped: skipped } }),
        this.db.externalDataSource.update({ where: { id: source.id }, data: { ...(status === 'SUCCESS' ? { lastSyncAt: new Date() } : {}), nextSyncAt: new Date(Date.now() + source.syncIntervalMinutes * 60_000) } }),
      ]);
      return { runId: run.id, status, recordsFetched: fetched, recordsCreated: created, recordsUpdated: updated, recordsSkipped: skipped };
    } catch (error: any) {
      await this.db.$transaction([
        this.db.integrationSyncRun.update({ where: { id: run.id }, data: { status: 'FAILED', completedAt: new Date(), recordsFetched: fetched, recordsCreated: created, recordsUpdated: updated, recordsSkipped: skipped, errorMessage: String(error.message || 'Sync failed').slice(0, 2000) } }),
        this.db.externalDataSource.update({ where: { id: source.id }, data: { nextSyncAt: new Date(Date.now() + source.syncIntervalMinutes * 60_000) } }),
      ]);
      throw new BadRequestException(`Sync failed: ${error.message}`);
    } finally { this.running.delete(source.id); }
  }


  private async findUnambiguousBeneficiary(mapped: any) {
    const email = mapped.email?.trim();
    const phone = mapped.phone?.trim();
    if (!email && !phone) return null;
    const [byEmail, byPhone] = await Promise.all([
      email ? this.db.beneficiary.findMany({ where: { email: { equals: email, mode: 'insensitive' } }, take: 2 }) : Promise.resolve([]),
      phone ? this.db.beneficiary.findMany({ where: { phone }, take: 2 }) : Promise.resolve([]),
    ]);
    if (email && phone) {
      if (byEmail.length === 1 && byPhone.length === 1 && byEmail[0].id === byPhone[0].id) return byEmail[0];
      return null;
    }
    if (email && byEmail.length === 1) return byEmail[0];
    if (phone && byPhone.length === 1) return byPhone[0];
    return null;
  }

  private mapRecord(record: any, mapping: Record<string, string>) {
    const get = (key: string) => mapping?.[key] ? this.readPath(record, mapping[key]) : undefined;
    return {
      sourceRecordId: String(get('externalId') ?? '').trim(),
      firstName: String(get('firstName') ?? '').trim(), lastName: String(get('lastName') ?? '').trim(),
      dateOfBirth: get('dateOfBirth') ? String(get('dateOfBirth')) : undefined,
      gender: get('gender') ? String(get('gender')) : undefined,
      phone: get('phone') ? String(get('phone')) : undefined,
      email: get('email') ? String(get('email')) : undefined,
      location: get('location') ? String(get('location')) : undefined,
      educationLevel: get('educationLevel') ? String(get('educationLevel')) : undefined,
      consentRecorded: this.parseBoolean(get('consentRecorded')),
      guardianConsent: this.parseBoolean(get('guardianConsent')),
      identityStatus: get('identityStatus') ? String(get('identityStatus')) : undefined,
      sourceUpdatedAt: get('sourceUpdatedAt') ? String(get('sourceUpdatedAt')) : undefined,
    };
  }

  private beneficiaryData(mapped: any, creating: boolean) {
    const data: any = {};
    for (const key of ['firstName','lastName','gender','phone','email','location','educationLevel','identityStatus']) if (mapped[key] !== undefined && mapped[key] !== '') data[key] = mapped[key];
    if (mapped.dateOfBirth) { const date = new Date(mapped.dateOfBirth); if (!Number.isNaN(date.getTime())) data.dateOfBirth = date; }
    if (mapped.consentRecorded !== undefined) data.consentRecorded = mapped.consentRecorded;
    if (mapped.guardianConsent !== undefined) data.guardianConsent = mapped.guardianConsent;
    if (creating && data.identityStatus === undefined) data.identityStatus = 'PENDING_VERIFICATION';
    return data;
  }

  private parseBoolean(value: any): boolean | undefined {
    if (value === undefined || value === null || value === '') return undefined;
    if (typeof value === 'boolean') return value;
    const normalized = String(value).trim().toLowerCase();
    if (['true', '1', 'yes', 'y'].includes(normalized)) return true;
    if (['false', '0', 'no', 'n'].includes(normalized)) return false;
    return undefined;
  }

  private readPath(value: any, path: string) {
    if (!path) return value;
    return path.split('.').filter(Boolean).reduce((current, part) => current == null ? undefined : current[part], value);
  }

  private validateInput(input: SourceInput, creating: boolean) {
    if (creating && (!input.name?.trim() || !input.endpointUrl?.trim())) throw new BadRequestException('Connection name and API endpoint URL are required');
    if (input.name !== undefined && !input.name.trim()) throw new BadRequestException('Connection name cannot be empty');
    if (input.endpointUrl !== undefined) {
      let url: URL;
      try { url = new URL(input.endpointUrl); } catch { throw new BadRequestException('Enter a valid API endpoint URL'); }
      if (url.protocol !== 'https:' || url.username || url.password || ['localhost','127.0.0.1','::1','169.254.169.254'].includes(url.hostname)) throw new BadRequestException('Use a trusted HTTPS API URL without embedded credentials');
    }
    if (input.method && input.method !== 'GET') throw new BadRequestException('Only GET APIs are supported in this MVP');
    if (input.authType && !['NONE', 'BEARER', 'API_KEY', 'BASIC'].includes(input.authType)) throw new BadRequestException('Unsupported authentication type');
    if (input.syncIntervalMinutes !== undefined) this.interval(input.syncIntervalMinutes);
    if (input.requestHeaders && Object.values(input.requestHeaders).some(v => typeof v !== 'string')) throw new BadRequestException('Request headers must contain string values');
    if (input.requestHeaders && Object.keys(input.requestHeaders).some(k => /authorization|api[-_]?key|token|secret|password/i.test(k))) throw new BadRequestException('Store credentials in the dedicated authentication fields, not custom headers');
    if (input.endpointUrl) { const parsed = new URL(input.endpointUrl); if ([...parsed.searchParams.keys()].some(k => /api[-_]?key|token|secret|password|auth/i.test(k))) throw new BadRequestException('Do not put credentials in the endpoint URL; use the authentication settings'); }
    if (input.queryParams && Object.keys(input.queryParams).some(k => /api[-_]?key|token|secret|password|auth/i.test(k))) throw new BadRequestException('Do not put credentials in query parameters; use the authentication settings');
    if (input.queryParams && Object.values(input.queryParams).some(v => typeof v !== 'string')) throw new BadRequestException('Query parameters must contain string values');
    if (input.fieldMapping && (!input.fieldMapping.externalId || !input.fieldMapping.firstName || !input.fieldMapping.lastName)) throw new BadRequestException('Field mapping must include externalId, firstName and lastName');
    if (input.fieldMapping && Object.values(input.fieldMapping).some(v => typeof v !== 'string')) throw new BadRequestException('Every field mapping value must be a JSON path string');
  }

  private interval(value?: number) {
    const minutes = Number(value ?? 1440);
    if (!Number.isInteger(minutes) || minutes < 15 || minutes > 43200) throw new BadRequestException('Refresh interval must be between 15 minutes and 30 days');
    return minutes;
  }
  private defaultMapping() { return { externalId: 'id', firstName: 'first_name', lastName: 'last_name', dateOfBirth: 'date_of_birth', gender: 'gender', phone: 'phone', email: 'email', location: 'location', educationLevel: 'education_level', consentRecorded: 'consent', guardianConsent: 'guardian_consent', identityStatus: 'identity_status', sourceUpdatedAt: 'updated_at' }; }
  private async findSource(id: string) { const row = await this.db.externalDataSource.findFirst({ where: { id, isDeleted: false } }); if (!row) throw new NotFoundException('External data connection not found'); return row; }
  private publicSource(row: any) { const { authSecretEncrypted, requestHeaders, ...safe } = row; return { ...safe, hasCredential: Boolean(authSecretEncrypted), hasCustomHeaders: Boolean(requestHeaders && Object.keys(requestHeaders).length) }; }
  private encryptionKey() { const value = process.env.INTEGRATION_ENCRYPTION_KEY; if (!value) throw new Error('INTEGRATION_ENCRYPTION_KEY must be configured'); return scryptSync(value, 'nirmaan-external-api-v1', 32); }
  private encrypt(value: string) { const iv = randomBytes(12); const cipher = createCipheriv('aes-256-gcm', this.encryptionKey(), iv); const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]); return `${iv.toString('base64')}.${cipher.getAuthTag().toString('base64')}.${encrypted.toString('base64')}`; }
  private decrypt(value: string) { const [iv, tag, encrypted] = value.split('.'); const decipher = createDecipheriv('aes-256-gcm', this.encryptionKey(), Buffer.from(iv, 'base64')); decipher.setAuthTag(Buffer.from(tag, 'base64')); return Buffer.concat([decipher.update(Buffer.from(encrypted, 'base64')), decipher.final()]).toString('utf8'); }
}
