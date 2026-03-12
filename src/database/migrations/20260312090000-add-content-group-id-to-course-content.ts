import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddContentGroupIdToCourseContent20260312090000 implements MigrationInterface {
  name = 'AddContentGroupIdToCourseContent20260312090000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "course_content" ADD "content_group_id" uuid`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_course_content_group_id" ON "course_content" ("content_group_id")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_course_content_group_chunk" ON "course_content" ("content_group_id", "chunk_index") WHERE "content_group_id" IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."UQ_course_content_group_chunk"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_course_content_group_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "course_content" DROP COLUMN "content_group_id"`,
    );
  }
}
