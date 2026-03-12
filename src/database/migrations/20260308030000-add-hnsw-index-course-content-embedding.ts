import { MigrationInterface, QueryRunner } from 'typeorm';

export class AddHnswIndexCourseContentEmbedding20260308030000 implements MigrationInterface {
  name = 'AddHnswIndexCourseContentEmbedding20260308030000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX "IDX_course_content_embedding_hnsw" ON "course_content" USING hnsw ("embedding" vector_cosine_ops)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX "public"."IDX_course_content_embedding_hnsw"`,
    );
  }
}
