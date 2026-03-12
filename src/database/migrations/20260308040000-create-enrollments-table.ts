import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateEnrollmentsTable20260308040000 implements MigrationInterface {
  name = 'CreateEnrollmentsTable20260308040000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "enrollments" (
        "id" uuid NOT NULL,
        "user_id" uuid NOT NULL,
        "course_id" uuid NOT NULL,
        "progress_percentage" numeric(5,2) NOT NULL DEFAULT 0,
        "enrolled_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "deleted_at" TIMESTAMPTZ,
        CONSTRAINT "PK_enrollments_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_enrollments_user_id_users_id" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
        CONSTRAINT "FK_enrollments_course_id_courses_id" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE NO ACTION
      )
    `);
    await queryRunner.query(
      `CREATE INDEX "IDX_enrollments_user_id" ON "enrollments" ("user_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_enrollments_course_id" ON "enrollments" ("course_id")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_enrollments_user_course_active" ON "enrollments" ("user_id", "course_id") WHERE "deleted_at" IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."UQ_enrollments_user_course_active"`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_enrollments_course_id"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_enrollments_user_id"`);
    await queryRunner.query(`DROP TABLE "enrollments"`);
  }
}
