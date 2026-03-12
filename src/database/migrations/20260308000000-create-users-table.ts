import { MigrationInterface, QueryRunner } from 'typeorm';

export class CreateUsersTable20260308000000 implements MigrationInterface {
  name = 'CreateUsersTable20260308000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TYPE "user_role_enum" AS ENUM ('admin', 'user')`,
    );
    await queryRunner.query(
      `CREATE TYPE "user_plan_enum" AS ENUM ('free', 'pro')`,
    );
    await queryRunner.query(
      `CREATE TYPE "learning_level_enum" AS ENUM ('high_school', 'undergraduate', 'postgraduate', 'professional')`,
    );
    await queryRunner.query(`
      CREATE TABLE "users" (
        "id" uuid NOT NULL,
        "name" character varying(120) NOT NULL,
        "email" character varying(255) NOT NULL,
        "password_hash" character varying(255) NOT NULL,
        "role" "user_role_enum" NOT NULL DEFAULT 'user',
        "plan" "user_plan_enum" NOT NULL DEFAULT 'free',
        "learning_level" "learning_level_enum" NOT NULL,
        "refresh_token_hash" character varying(255),
        "password_reset_token_hash" character varying(64),
        "password_reset_expires_at" TIMESTAMPTZ,
        "created_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT "PK_users_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_users_email" UNIQUE ("email")
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "users"`);
    await queryRunner.query(`DROP TYPE "learning_level_enum"`);
    await queryRunner.query(`DROP TYPE "user_plan_enum"`);
    await queryRunner.query(`DROP TYPE "user_role_enum"`);
  }
}
