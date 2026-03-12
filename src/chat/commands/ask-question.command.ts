import type { AuthenticatedUser } from '../../common/types/auth.types';

export class AskQuestionCommand {
  constructor(
    public readonly sessionId: string,
    public readonly question: string,
    public readonly currentUser: AuthenticatedUser,
  ) {}
}
