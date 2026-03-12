import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateChatMessagesTable20260308070000 implements MigrationInterface {
  name = 'CreateChatMessagesTable20260308070000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "chat_message_role_enum" AS ENUM ('user', 'assistant')`,
    );
    await queryRunner.query(`
      CREATE TABLE "chat_messages" (
        "id" uuid NOT NULL,
        "session_id" uuid NOT NULL,
        "role" "chat_message_role_enum" NOT NULL,
        "content" text NOT NULL,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "PK_chat_messages_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_chat_messages_session_id_chat_sessions_id" FOREIGN KEY ("session_id") REFERENCES "chat_sessions"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_chat_messages_session_id" ON "chat_messages" ("session_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_chat_messages_session_id"`,
    );
    await queryRunner.query(`DROP TABLE "chat_messages"`);
    await queryRunner.query(`DROP TYPE "chat_message_role_enum"`);
  }
}
