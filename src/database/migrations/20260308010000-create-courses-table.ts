import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateCoursesTable20260308010000 implements MigrationInterface {
  name = 'CreateCoursesTable20260308010000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "course_category_enum" AS ENUM ('science', 'technology', 'mathematics', 'business', 'arts_humanities', 'languages')`,
    );
    await queryRunner.query(`
      CREATE TABLE "courses" (
        "id" uuid NOT NULL,
        "title" character varying(255) NOT NULL,
        "description" text NOT NULL,
        "category" "course_category_enum" NOT NULL,
        "level" "learning_level_enum" NOT NULL,
        "cover_image_url" character varying(2048),
        "is_published" boolean NOT NULL DEFAULT false,
        "created_by_id" uuid NOT NULL,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMPTZ,
        CONSTRAINT "PK_courses_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_courses_created_by_id_users_id" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_courses_category" ON "courses" ("category")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_courses_level" ON "courses" ("level")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_courses_is_published" ON "courses" ("is_published")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_courses_created_by_id" ON "courses" ("created_by_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_courses_created_by_id"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_courses_is_published"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_courses_level"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_courses_category"`);
    await queryRunner.query(`DROP TABLE "courses"`);
    await queryRunner.query(`DROP TYPE "course_category_enum"`);
  }
}
