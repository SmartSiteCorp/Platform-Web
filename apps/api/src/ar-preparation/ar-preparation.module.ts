import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module.js";
import { DatabaseModule } from "../database/database.module.js";
import { OrganizationsModule } from "../organizations/organizations.module.js";
import { ArPreparationController } from "./ar-preparation.controller.js";
import { ArPreparationService } from "./ar-preparation.service.js";
import { ArPreparationRepository } from "./ar-preparation.repository.js";
import { ArModelRevisionsRepository } from "./ar-model-revisions.repository.js";
import { ArModelRevisionsService } from "./ar-model-revisions.service.js";
import { ArModelRevisionsController } from "./ar-model-revisions.controller.js";
import { ArPhysicalMarkersRepository } from "./ar-physical-markers.repository.js";
import { ArPhysicalMarkersService } from "./ar-physical-markers.service.js";
import { ArPhysicalMarkersController } from "./ar-physical-markers.controller.js";

@Module({
  imports: [AuthModule, DatabaseModule, OrganizationsModule],
  controllers: [ArPreparationController, ArModelRevisionsController, ArPhysicalMarkersController],
  providers: [
    ArPreparationRepository,
    ArPreparationService,
    ArModelRevisionsRepository,
    ArModelRevisionsService,
    ArPhysicalMarkersRepository,
    ArPhysicalMarkersService,
  ],
})
export class ArPreparationModule {}
