import {
  Body,
  Controller,
  Get,
  Header,
  Inject,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  StreamableFile,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiParam,
  ApiTags,
} from "@nestjs/swagger";
import { createHttpValidationPipe } from "../app-http.js";
import type { AuthenticatedRequest } from "../auth/authenticated-request.js";
import { JwtAuthGuard } from "../auth/jwt-auth.guard.js";
import {
  ArConfigurationResponseDto,
  ArModelResponseDto,
  CreateArConfigurationDto,
} from "./ar-preparation.dto.js";
import { ArPreparationService } from "./ar-preparation.service.js";

@ApiTags("Préparation AR")
@ApiBearerAuth()
@ApiParam({ name: "siteId", type: String })
@UseGuards(JwtAuthGuard)
@Controller("sites/:siteId/ar-preparation/models")
export class ArPreparationController {
  public constructor(
    @Inject(ArPreparationService) private readonly service: ArPreparationService,
  ) {}

  @Get()
  @ApiOkResponse({ type: [ArModelResponseDto] })
  public list(
    @Param("siteId", new ParseUUIDPipe({ version: "4" })) siteId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.service.list(siteId, req.auth);
  }

  @Post()
  @UseInterceptors(FileInterceptor("file", { limits: { fileSize: 100 * 1024 * 1024, files: 1 } }))
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      required: ["file"],
      properties: { file: { type: "string", format: "binary" } },
    },
  })
  @ApiCreatedResponse({ type: ArModelResponseDto })
  public upload(
    @Param("siteId", new ParseUUIDPipe({ version: "4" })) siteId: string,
    @Req() req: AuthenticatedRequest,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    return this.service.upload(siteId, req.auth, file);
  }

  @Get(":modelId/file")
  @ApiParam({ name: "modelId", type: String })
  @Header("Cache-Control", "no-store")
  public async file(
    @Param("siteId", new ParseUUIDPipe({ version: "4" })) siteId: string,
    @Param("modelId", new ParseUUIDPipe({ version: "4" })) modelId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    const file = await this.service.file(siteId, modelId, req.auth);
    return new StreamableFile(file.buffer, {
      type: "application/octet-stream",
      length: file.buffer.length,
      disposition: `attachment; filename="${encodeURIComponent(file.name)}"`,
    });
  }

  @Get(":modelId/configurations")
  @ApiParam({ name: "modelId", type: String })
  @ApiOkResponse({ type: [ArConfigurationResponseDto] })
  public configurations(
    @Param("siteId", new ParseUUIDPipe({ version: "4" })) siteId: string,
    @Param("modelId", new ParseUUIDPipe({ version: "4" })) modelId: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.service.configurations(siteId, modelId, req.auth);
  }

  @Post(":modelId/configurations")
  @ApiParam({ name: "modelId", type: String })
  @ApiBody({ type: CreateArConfigurationDto })
  @ApiCreatedResponse({ type: ArConfigurationResponseDto })
  public save(
    @Param("siteId", new ParseUUIDPipe({ version: "4" })) siteId: string,
    @Param("modelId", new ParseUUIDPipe({ version: "4" })) modelId: string,
    @Req() req: AuthenticatedRequest,
    @Body(createHttpValidationPipe(CreateArConfigurationDto)) body: CreateArConfigurationDto,
  ) {
    return this.service.save(siteId, modelId, req.auth, body);
  }
}
