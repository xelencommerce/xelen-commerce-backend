import { prismaMigrationUrl } from '../../src/config/database-urls.js';
describe('Migration transport configuration', () => {
  test('maps pg verified TLS to the native Prisma engine strict mode without changing credentials or hostname', () => {
    const input =
      'postgresql://operator:example@ep-example.neon.tech/neondb?sslmode=verify-full&channel_binding=require';
    const result = new URL(prismaMigrationUrl(input));
    expect(result.hostname).toBe('ep-example.neon.tech');
    expect(result.username).toBe('operator');
    expect(result.searchParams.get('sslmode')).toBe('require');
    expect(result.searchParams.get('sslaccept')).toBe('strict');
    expect(result.searchParams.get('channel_binding')).toBe('require');
  });
  test('preserves the local non-TLS development connection', () => {
    const input = 'postgresql://local:example@127.0.0.1:55432/xelen_dev';
    expect(prismaMigrationUrl(input)).toBe(input);
  });
});
