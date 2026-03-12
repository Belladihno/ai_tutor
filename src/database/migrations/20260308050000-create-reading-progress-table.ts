import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateReadingProgressTable20260308050000 implements MigrationInterface {
  name = 'CreateReadingProgressTable20260308050000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "reading_progress" (
        "id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "course_id" uuid NOT NULL,
        "content_id" uuid NOT NULL,
        "chunk_index" integer NOT NULL,
        "read_at" TIMESTAMPTZ,
        CONSTRAINT "PK_reading_progress_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_reading_progress_user_id_users_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_reading_progress_course_id_courses_id" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_reading_progress_content_id_course_content_id" FOREIGN KEY ("content_id") REFERENCES "course_content"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_reading_progress_course_id" ON "reading_progress" ("course_id")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_reading_progress_user_content" ON "reading_progress" ("user_id", "content_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."UQ_reading_progress_user_content"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_reading_progress_course_id"`,
    );
    await queryRunner.query(`DROP TABLE "reading_progress"`);
  }
}
