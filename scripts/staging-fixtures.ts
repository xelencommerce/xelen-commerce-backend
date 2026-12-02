import type pg from 'pg';

const examples = [
  ['Apex Retail Solutions', 'Multiple Categories'],
  ['CloudStream Media', 'Creators & Communities'],
  ['Zenith Gadgets', 'Electronics & Gadgets'],
  ['Urban Outfitters Plus', 'Fashion & Accessories'],
  ['Titan Logistics', 'Services & Consulting'],
  ['Nova Softwares', 'Digital Products & Software'],
  ['Demo Merchant 07', 'Home & Lifestyle'],
  ['Demo Merchant 08', 'Food & Beverages'],
  ['Demo Merchant 09', 'Beauty & Personal Care'],
  ['Demo Merchant 10', 'Arts, Crafts & Handmade'],
  ['Demo Merchant 11', 'Education & Coaching'],
  ['Demo Merchant 12', 'Events & Experiences'],
] as const;
export const stagingFixtures = examples.map(([name, industry], index) => {
  const suffix = String(index + 1).padStart(12, '0');
  return {
    id: `d3e00000-0000-4000-8000-${suffix}`,
    profileId: `d3e10000-0000-4000-8000-${suffix}`,
    auditId: `d3e20000-0000-4000-8000-${suffix}`,
    name: `[STAGING DEMO] ${name}`,
    industry,
    status: index < 8 ? 'ACTIVE' : index < 11 ? 'PENDING' : 'SUSPENDED',
  };
});

/** Operator-only fixtures; no users, memberships, authentication or financial records. */
export async function seedStagingFixtures(client: pg.Client, now = new Date()) {
  let inserted = 0;
  let existing = 0;
  const midnight = new Date(now.toISOString().slice(0, 10) + 'T00:00:00Z').getTime();
  for (const [index, fixture] of stagingFixtures.entries()) {
    await client.query('BEGIN');
    try {
      await client.query("SET LOCAL lock_timeout = '5s'");
      await client.query(
        "SELECT set_config('app.tenant_id', $1, true), set_config('app.actor_id', '', true), set_config('app.platform_access', 'false', true)",
        [fixture.id],
      );
      await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [fixture.id]);
      const merchant = await client.query<{ name: string; status: string }>(
        'SELECT name, status FROM "Merchant" WHERE id=$1',
        [fixture.id],
      );
      const profile = await client.query<{ id: string; businessName: string; industry: string }>(
        'SELECT id,"businessName",industry FROM "BusinessProfile" WHERE "tenantId"=$1',
        [fixture.id],
      );
      const audit = await client.query<{ tenantId: string; action: string }>(
        'SELECT "tenantId",action FROM "AuditLog" WHERE id=$1',
        [fixture.auditId],
      );
      if (merchant.rowCount) {
        if (
          merchant.rows[0]?.name !== fixture.name ||
          merchant.rows[0]?.status !== fixture.status ||
          profile.rows[0]?.id !== fixture.profileId ||
          profile.rows[0]?.businessName !== fixture.name ||
          profile.rows[0]?.industry !== fixture.industry ||
          audit.rows[0]?.tenantId !== fixture.id ||
          audit.rows[0]?.action !== 'DEMO_SEEDED'
        )
          throw new Error(
            'Fixture ID collision or changed fixture detected; no existing record will be overwritten.',
          );
        existing++;
      } else {
        if (profile.rowCount || audit.rowCount) throw new Error('Fixture ID collision detected.');
        const createdAt = new Date(
          midnight +
            Math.floor(((now.getTime() - midnight) * (index + 1)) / (stagingFixtures.length + 1)),
        );
        await client.query(
          'INSERT INTO "Merchant" (id,name,status,"createdAt","updatedAt") VALUES ($1,$2,$3,$4,$4)',
          [fixture.id, fixture.name, fixture.status, createdAt],
        );
        await client.query(
          'INSERT INTO "BusinessProfile" (id,"tenantId","businessName",industry,"createdAt","updatedAt") VALUES ($1,$2,$3,$4,$5,$5)',
          [fixture.profileId, fixture.id, fixture.name, fixture.industry, createdAt],
        );
        await client.query(
          'INSERT INTO "AuditLog" (id,"tenantId",action,"entityId","requestId","createdAt") VALUES ($1,$2,$3,$2,$4,$5)',
          [fixture.auditId, fixture.id, 'DEMO_SEEDED', 'staging-demo-v1', createdAt],
        );
        inserted++;
      }
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }
  }
  return { inserted, existing, total: stagingFixtures.length };
}
