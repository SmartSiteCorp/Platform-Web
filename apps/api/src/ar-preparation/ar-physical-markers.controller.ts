import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiBody,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiParam,
  ApiQuery,
  ApiTags,
} from "@nestjs/swagger";
import { createHttpValidationPipe } from "../app-http.js";
import type { AuthenticatedRequest } from "../auth/authenticated-request.js";
import { JwtAuthGuard } from "../auth/jwt-auth.guard.js";
import {
  CreatePhysicalMarkerDto,
  PhysicalMarkerResponseDto,
  UpdatePhysicalMarkerDto,
} from "./ar-physical-markers.dto.js";
import { ArPhysicalMarkersService } from "./ar-physical-markers.service.js";

const uuid = () => new ParseUUIDPipe({ version: "4" });

@ApiTags("Marqueurs physiques AR")
@ApiBearerAuth()
@ApiParam({ name: "siteId", type: String })
@ApiParam({ name: "modelId", type: String })
@UseGuards(JwtAuthGuard)
@Controller("sites/:siteId/ar-preparation/models/:modelId/physical-markers")
export class ArPhysicalMarkersController {
  public constructor(
    @Inject(ArPhysicalMarkersService) private readonly service: ArPhysicalMarkersService,
  ) {}

  @Get()
  @ApiOkResponse({ type: [PhysicalMarkerResponseDto] })
  public list(
    @Param("siteId", uuid()) site: string,
    @Param("modelId", uuid()) model: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.service.list(site, model, req.auth);
  }
  @Get(":placementId")
  @ApiOkResponse({ type: PhysicalMarkerResponseDto })
  @ApiParam({ name: "placementId", type: String })
  public get(
    @Param("siteId", uuid()) site: string,
    @Param("modelId", uuid()) model: string,
    @Param("placementId", uuid()) id: string,
    @Req() req: AuthenticatedRequest,
  ) {
    return this.service.get(site, model, id, req.auth);
  }
  @Post()
  @ApiBody({ type: CreatePhysicalMarkerDto })
  @ApiCreatedResponse({ type: PhysicalMarkerResponseDto })
  public create(
    @Param("siteId", uuid()) site: string,
    @Param("modelId", uuid()) model: string,
    @Req() req: AuthenticatedRequest,
    @Body(createHttpValidationPipe(CreatePhysicalMarkerDto)) body: CreatePhysicalMarkerDto,
  ) {
    return this.service.create(site, model, req.auth, body);
  }
  @Put(":placementId")
  @ApiBody({ type: UpdatePhysicalMarkerDto })
  @ApiOkResponse({ type: PhysicalMarkerResponseDto })
  @ApiParam({ name: "placementId", type: String })
  public update(
    @Param("siteId", uuid()) site: string,
    @Param("modelId", uuid()) model: string,
    @Param("placementId", uuid()) id: string,
    @Req() req: AuthenticatedRequest,
    @Body(createHttpValidationPipe(UpdatePhysicalMarkerDto)) body: UpdatePhysicalMarkerDto,
  ) {
    return this.service.update(site, model, id, req.auth, body);
  }
  @Delete(":placementId")
  @HttpCode(204)
  @ApiNoContentResponse()
  @ApiParam({ name: "placementId", type: String })
  @ApiQuery({ name: "expectedVersion", type: Number })
  public delete(
    @Param("siteId", uuid()) site: string,
    @Param("modelId", uuid()) model: string,
    @Param("placementId", uuid()) id: string,
    @Req() req: AuthenticatedRequest,
    @Query("expectedVersion", new ParseIntPipe()) version: number,
  ) {
    return this.service.delete(site, model, id, req.auth, version);
  }
}
