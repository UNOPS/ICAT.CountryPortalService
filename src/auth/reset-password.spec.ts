import { AuthController } from './auth.controller';
import { UsersService } from 'src/users/users.service';

describe('PUT auth/reset-password', () => {
  let user: any;
  let controller: AuthController;

  beforeEach(() => {
    user = { email: 'user@example.org', salt: 's', password: 'old', resetToken: '' };
    const repository = { findOne: jest.fn(async () => user), save: jest.fn(async (u) => u) };
    const users = Object.create(UsersService.prototype);
    Object.assign(users, { usersRepository: repository, emaiService: { sendMail: jest.fn() } });
    controller = new AuthController(null, users, null, null, null);
  });

  const reset = (token: string | undefined, signedInAs: string | null = null) =>
    controller.resetPassword(
      { email: user.email, password: 'New1234!', token, code: undefined } as any,
      { user: signedInAs ? { username: signedInAs } : null },
    );

  it.each(['', undefined, null, 'wrong'])('refuses token %p when no reset is pending', async (t) => {
    expect(await reset(t as string)).toBe(false);
    expect(user.password).toBe('old');
  });

  it('accepts a pending token once', async () => {
    user.resetToken = 'pending';
    expect(await reset('')).toBe(false);
    expect(await reset('pending')).toBe(true);
    expect(user.password).not.toBe('old');
    expect(await reset('pending')).toBe(false);
  });

  it('lets signed-in users change only their own password without a token', async () => {
    expect(await reset('', 'someone@example.org')).toBe(false);
    expect(await reset('', user.email)).toBe(true);
  });
});
