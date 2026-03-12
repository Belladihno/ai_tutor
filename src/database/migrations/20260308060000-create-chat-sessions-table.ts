import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateChatSessionsTable20260308060000 implements MigrationInterface {
  name = 'CreateChatSessionsTable20260308060000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "chat_sessions" (
        "id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "course_id" uuid NOT NULL,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "PK_chat_sessions_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_chat_sessions_user_id_users_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_chat_sessions_course_id_courses_id" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_chat_sessions_user_id" ON "chat_sessions" ("user_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_chat_sessions_course_id" ON "chat_sessions" ("course_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_chat_sessions_course_id"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_chat_sessions_user_id"`);
    await queryRunner.query(`DROP TABLE "chat_sessions"`);
  }
}
