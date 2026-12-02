import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { DatabaseModule } from "../database/database.module.js";
import { OrganizationsModule } from "../organizations/organizations.module.js";
import { ArPreparationController } from "./ar-preparation.controller.js";
import { ArPreparationService } from "./ar-preparation.service.js";
import { ArPreparationRepository } from "./ar-preparation.repository.js";

@Module({
  imports: [AuthModule, DatabaseModule, OrganizationsModule],
  controllers: [ArPreparationController],
  providers: [ArPreparationRepository, ArPreparationService],
})
export class ArPreparationModule {}
