import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserService } from './user.service';

const read = (phone: unknown) => {
  const dto = plainToInstance(UpdateUserDto, { phone });
  return validateSync(dto).length ? 'refused' : dto.phone;
};

describe('Saving the profile', () => {
  it.each([
    ['+91 98765 43210', '+919876543210'],
    ['98765-43210', '+919876543210'],
    ['', null],
    [null, null],
    ['12345', 'refused'],
  ])('reads the phone number %s as %s', (typed, kept) => expect(read(typed)).toBe(kept));

  it('stores the birthday as a date and never returns the password', async () => {
    const update = jest.fn().mockResolvedValue({ id: 'u', passwordHash: 'h' });
    const service = new UserService({ user: { update } } as any);
    expect(await service.update('u', { dateOfBirth: '1965-02-01' })).toEqual({ data: { id: 'u' } });
    expect(update.mock.calls[0][0].data.dateOfBirth).toEqual(new Date('1965-02-01'));
  });

  it('says so when the phone number is taken', async () => {
    const service = new UserService({ user: { update: jest.fn().mockRejectedValue({ code: 'P2002' }) } } as any);
    await expect(service.update('u', { phone: '+919876543210' })).rejects.toThrow('already uses this phone');
  });
});
