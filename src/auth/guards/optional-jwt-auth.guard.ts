import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/** For @Public() routes that do more for signed-in users: sets `request.user`, or null without a valid token. */
@Injectable()
export class OptionalJwtAuthGuard extends AuthGuard('jwt') {
  handleRequest<TUser>(_err: Error | null, user: TUser | false): TUser {
    return user || null;
  }
}
