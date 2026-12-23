import * as bcrypt from 'bcrypt';

import { User } from './user.entity';

describe('User.validatePassword', () => {
  const userWith = (salt: string, password: string) =>
    Object.assign(new User(), { salt, password }) as User;

  it('matches only the right password', async () => {
    const salt = await bcrypt.genSalt(4);
    const user = userWith(salt, await bcrypt.hash('right', salt));
    expect(await user.validatePassword('right')).toBe(true);
    expect(await user.validatePassword('wrong')).toBe(false);
  });

  it.each(['n/a', '', null])('treats salt %p as a wrong password', async (salt) => {
    expect(await userWith(salt, '').validatePassword('')).toBe(false);
    expect(await userWith(salt, 'n/a').validatePassword('n/a')).toBe(false);
  });
});
