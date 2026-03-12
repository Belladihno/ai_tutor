import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateCourseContentTable20260308020000 implements MigrationInterface {
  name = 'CreateCourseContentTable20260308020000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "content_source_type_enum" AS ENUM ('manual', 'url', 'pdf')`,
    );
    await queryRunner.query(`
      CREATE TABLE "course_content" (
        "id" uuid NOT NULL,
        "course_id" uuid NOT NULL,
        "title" character varying(255) NOT NULL,
        "body" text NOT NULL,
        "embedding" vector(768),
        "source_type" "content_source_type_enum" NOT NULL,
        "source_url" character varying(2048),
        "chunk_index" integer NOT NULL,
        "total_chunks" integer NOT NULL,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMPTZ,
        CONSTRAINT "PK_course_content_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_course_content_course_id_courses_id" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_course_content_course_id" ON "course_content" ("course_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_course_content_chunk_index" ON "course_content" ("chunk_index")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_course_content_chunk_index"`,
    );
    await queryRunner.query(
      `DROP INDEX "public"."IDX_course_content_course_id"`,
    );
    await queryRunner.query(`DROP TABLE "course_content"`);
    await queryRunner.query(`DROP TYPE "content_source_type_enum"`);
  }
}
