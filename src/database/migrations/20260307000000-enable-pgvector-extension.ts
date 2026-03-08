import { MigrationInterface, QueryRunner } from 'typeorm';

export class EnablePgvectorExtension20260307000000 implements MigrationInterface {
  name = 'EnablePgvectorExtension20260307000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('CREATE EXTENSION IF NOT EXISTS vector');
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP EXTENSION IF EXISTS vector');
  }
}
