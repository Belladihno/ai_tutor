import type { AuthenticatedUser } from '../../common/types/auth.types';

export class GetChatSessionsQuery {
  constructor(public readonly currentUser: AuthenticatedUser) {}
}
