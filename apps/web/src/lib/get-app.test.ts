import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const pub = (name: string) => join(__dirname, '../../public', name);

describe('the Android app', () => {
  it('is on the site, with the proof that it is ours', () => {
    expect(readFileSync(pub('maate.apk')).subarray(0, 2).toString()).toBe('PK');
    expect(statSync(pub('maate.apk')).size).toBeGreaterThan(100_000);
    const [link] = JSON.parse(readFileSync(pub('.well-known/assetlinks.json'), 'utf8'));
    expect(link.target.package_name).toBe('health.maate.app');
    expect(link.target.sha256_cert_fingerprints[0]).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
  });
});
