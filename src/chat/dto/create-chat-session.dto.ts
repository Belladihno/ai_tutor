import { IsUUID } from 'class-validator';

export class CreateChatSessionDto {
  @IsUUID()
  courseId: string;
}
