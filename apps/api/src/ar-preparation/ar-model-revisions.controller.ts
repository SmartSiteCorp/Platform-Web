import {
  Body,
  Controller,
  Get,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiParam,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from "@nestjs/swagger";
import type { IfcImportMetadata } from "@smartsite/shared";
import { createHttpValidationPipe } from "../app-http.js";
import type { AuthenticatedRequest } from "../auth/authenticated-request.js";
import { JwtAuthGuard } from "../auth/jwt-auth.guard.js";
import { RegisterPhysicalRevisionDto, IfcImportResponseDto } from "./ar-physical-markers.dto.js";
import { ArModelRevisionsService } from "./ar-model-revisions.service.js";

class PhysicalRevisionResponseDto {
  @ApiProperty({ type: String }) public id!: string;
  @ApiProperty({ type: String }) public siteId!: string;
  @ApiPropertyOptional({ type: String }) public siteName?: string;
  @ApiProperty({ type: String }) public modelId!: string;
  @ApiProperty({ type: String }) public lineageId!: string;
  @ApiProperty({ type: Number }) public revisionNumber!: number;
  @ApiProperty({ type: String, nullable: true }) public previousRevisionId!: string | null;
  @ApiProperty({ type: String, nullable: true }) public supersededByRevisionId!: string | null;
  @ApiProperty({ type: String }) public fileSha256!: string;
  @ApiProperty({ type: IfcImportResponseDto }) public metadata!: IfcImportMetadata;
  @ApiProperty({ type: String }) public createdAt!: string;
}
const uuid = () => new ParseUUIDPipe({ version: "4" });

@ApiTags("Marqueurs physiques AR")
@ApiBearerAuth()
@ApiParam({ name: "siteId", type: String })
@ApiParam({ name: "modelId", type: String })
@UseGuards(JwtAuthGuard)
@Controller("sites/:siteId/ar-preparation/models/:modelId/physical-revision")
export class ArModelRevisionsController {
  public constructor(
    @Inject(ArModelRevisionsService) private readonly service: ArModelRevisionsService,
  ) {}
  @Get()
  @ApiOkResponse({ type: PhysicalRevisionResponseDto })
  public get(
    @Param("siteId", uuid()) site: string,
    @Param("modelId", uuid()) model: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.service.get(site, model, req.auth);
  }
  @Post()
  @ApiBody({ type: RegisterPhysicalRevisionDto })
  @ApiCreatedResponse({ type: PhysicalRevisionResponseDto })
  public register(
    @Param("siteId", uuid()) site: string,
    @Param("modelId", uuid()) model: string,
    @Req() req: AuthenticatedRequest,
    @Body(createHttpValidationPipe(RegisterPhysicalRevisionDto)) body: RegisterPhysicalRevisionDto,
  ) {
    return this.service.register(site, model, req.auth, body.previousRevisionId);
  }
}
