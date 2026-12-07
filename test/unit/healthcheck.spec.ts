import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

test.each([200, 503])(
  'the container probe uses PORT and exits correctly for HTTP %s',
  async (status) => {
    const paths: string[] = [];
    const server = createServer((request, response) => {
      paths.push(request.url ?? '');
      response.writeHead(status);
      response.end();
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Expected a local test port.');
    try {
      const code = await new Promise<number | null>((resolve, reject) => {
        const child = spawn(process.execPath, [resolveScript()], {
          env: { ...process.env, PORT: String(address.port) },
          stdio: 'ignore',
        });
        child.once('error', reject);
        child.once('close', resolve);
      });
      expect(code).toBe(status === 200 ? 0 : 1);
      expect(paths).toEqual(['/api/v1/health/ready']);
    } finally {
      await new Promise<void>((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve())),
      );
    }
  },
);
function resolveScript() {
  return resolve('scripts/healthcheck.mjs');
}
