export type EmbedContentJobPayload =
  | {
      reason: 'course.published';
      courseId: string;
    }
  | {
      reason: 'content.added';
      courseId: string;
      contentIds: string[];
    };
