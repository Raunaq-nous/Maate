import { AccessLevel } from '@maate/database';
import { JwtAuthGuard } from './jwt-auth.guard';

const HELPER = '11111111-1111-4111-8111-111111111111';
const FATHER = '22222222-2222-4222-8222-222222222222';

function open(method: string, level: AccessLevel | 'OWNER' | null, ownAccount = false) {
  const request: any = { method, url: '/x', headers: { authorization: 'Bearer t', 'x-patient-id': FATHER } };
  const guard = new JwtAuthGuard(
    { verifyAsync: async () => ({ sub: HELPER, role: 'PATIENT' }) } as any,
    { get: () => 'secret' } as any,
    { getAllAndOverride: (key: string) => key === 'ownAccount' && ownAccount } as any,
    {
      familyMember: { findFirst: async () => (level === 'OWNER' ? { id: FATHER } : null) },
      accessPermission: { findUnique: async () => (level && level !== 'OWNER' ? { accessLevel: level } : null) },
    } as any,
    { record: async () => undefined } as any,
  );
  const context: any = {
    getHandler: () => null,
    getClass: () => null,
    switchToHttp: () => ({ getRequest: () => request }),
  };
  return guard.canActivate(context).then(() => request.user.sub);
}

describe('A helper on a shared family profile', () => {
  it.each([
    ['GET', 'VIEW'],
    ['GET', 'EDIT'],
    ['POST', 'EDIT'],
    ['DELETE', 'FULL'],
    ['DELETE', 'OWNER'],
  ])('%s is allowed with %s', async (method, level) => {
    expect(await open(method, level as AccessLevel)).toBe(FATHER);
  });

  it.each([
    ['POST', 'VIEW'],
    ['DELETE', 'VIEW'],
    ['PATCH', 'VIEW'],
    ['GET', 'EMERGENCY'],
    ['GET', null],
  ])('%s is refused with %s', async (method, level) => {
    await expect(open(method, level as AccessLevel)).rejects.toThrow('ou');
  });

  it('never points account routes at the family profile', async () => {
    expect(await open('DELETE', 'OWNER', true)).toBe(HELPER);
  });
});
