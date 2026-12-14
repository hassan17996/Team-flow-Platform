import { MigrationInterface, QueryRunner } from "typeorm";

export class AddOtpAttempts1794939371156 implements MigrationInterface {
    name = 'AddOtpAttempts1794939371156'

    public async up(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "otps" ADD "attempts" integer NOT NULL DEFAULT '0'`);
    }

    public async down(queryRunner: QueryRunner): Promise<void> {
        await queryRunner.query(`ALTER TABLE "otps" DROP COLUMN "attempts"`);
    }

}
