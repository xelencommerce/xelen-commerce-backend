/** Prisma's native migration engine uses require+strict, unlike pg's verify-full spelling. */
export function prismaMigrationUrl(value: string): string {
  const url = new URL(value);
  if (url.searchParams.get('sslmode') === 'verify-full') {
    url.searchParams.set('sslmode', 'require');
    url.searchParams.set('sslaccept', 'strict');
  }
  return url.toString();
}
