import type { AuthenticatedUser } from '../../common/types/auth.types';

export class GetChatMessagesQuery {
  constructor(
    public readonly sessionId: string,
    public readonly currentUser: AuthenticatedUser,
  ) {}
}
