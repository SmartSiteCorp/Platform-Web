import { Type } from "class-transformer";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import {
  ArrayMaxSize,
  IsArray,
  Equals,
  IsDefined,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsPositive,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from "class-validator";
import { markerDimensionOrigins, type MarkerInstallationDimension } from "@smartsite/shared";
import type {
  ArRigidPose,
  IfcSupportMetadata,
  IfcImportMetadata,
  IfcLevelMetadata,
  PhysicalMarkerInstallationStatus,
} from "@smartsite/shared";

export class RegisterPhysicalRevisionDto {
  @ApiPropertyOptional({ type: String })
  @IsOptional()
  @IsUUID("4")
  public previousRevisionId?: string;
}

class VectorDto {
  @ApiProperty({ type: Number }) @IsNumber() public x!: number;
  @ApiProperty({ type: Number }) @IsNumber() public y!: number;
  @ApiProperty({ type: Number }) @IsNumber() public z!: number;
}
class QuaternionDto extends VectorDto {
  @ApiProperty({ type: Number }) @IsNumber() public w!: number;
}
class PoseDto implements ArRigidPose {
  @ApiProperty({ type: VectorDto })
  @IsObject()
  @IsDefined()
  @ValidateNested()
  @Type(() => VectorDto)
  public position!: VectorDto;
  @ApiProperty({ type: QuaternionDto })
  @IsObject()
  @IsDefined()
  @ValidateNested()
  @Type(() => QuaternionDto)
  public rotation!: QuaternionDto;
}
class SymbolDto {
  @ApiProperty({ type: Number }) @IsNumber() @IsPositive() public widthMeters!: number;
  @ApiProperty({ type: Number }) @IsNumber() @IsPositive() public heightMeters!: number;
}
class PatternDto {
  @ApiProperty({ enum: ["qr", "apriltag"] }) @IsIn(["qr", "apriltag"]) public type!:
    | "qr"
    | "apriltag";
  @ApiPropertyOptional({ type: String, maxLength: 512 })
  @ValidateIf((p: PatternDto) => p.type === "qr")
  @IsString()
  @MinLength(1)
  @MaxLength(512)
  public content?: string;
  @ApiPropertyOptional({ enum: ["tag36h11"] })
  @ValidateIf((p: PatternDto) => p.type === "apriltag")
  @Equals("tag36h11")
  public family?: "tag36h11";
  @ApiPropertyOptional({ type: Number })
  @ValidateIf((p: PatternDto) => p.type === "apriltag")
  @IsInt()
  @Min(0)
  @Max(586)
  public tagId?: number;
}
class CoordinateDto {
  @ApiProperty({ enum: ["ifc-world-y-up-v1"] })
  @Equals("ifc-world-y-up-v1")
  public frame!: "ifc-world-y-up-v1";
  @ApiProperty({ enum: ["meter"] }) @Equals("meter") public unit!: "meter";
  @ApiProperty({ enum: ["Y"] }) @Equals("Y") public upAxis!: "Y";
  @ApiProperty({ enum: ["right"] }) @Equals("right") public handedness!: "right";
}
class InstallationDimensionDto implements MarkerInstallationDimension {
  @ApiProperty({ enum: [...markerDimensionOrigins] })
  @IsIn([...markerDimensionOrigins])
  public origin!: MarkerInstallationDimension["origin"];
  @ApiProperty({
    enum: ["floor", "ceiling", "bottom-edge", "top-edge", "edge", "opening", "custom"],
  })
  @IsIn(["floor", "ceiling", "bottom-edge", "top-edge", "edge", "opening", "custom"])
  public kind!: MarkerInstallationDimension["kind"];
  @ApiProperty({ type: Number }) @IsInt() @Min(1) public expressId!: number;
  @ApiProperty({ type: VectorDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => VectorDto)
  public reference!: VectorDto;
  @ApiProperty({ type: VectorDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => VectorDto)
  public axis!: VectorDto;
  @ApiPropertyOptional({ type: Number })
  @ValidateIf((value: InstallationDimensionDto) => value.lockedMeters !== undefined)
  @IsNumber()
  @Min(0)
  public lockedMeters?: number;
}
export class MarkerSpatialDto {
  @ApiPropertyOptional({ type: [InstallationDimensionDto] })
  @ValidateIf((value: MarkerSpatialDto) => value.installationDimensions !== undefined)
  @IsArray()
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => InstallationDimensionDto)
  public installationDimensions?: InstallationDimensionDto[];
  @ApiProperty({ enum: ["smartsite.physical-marker-placement"] })
  @Equals("smartsite.physical-marker-placement")
  public contract!: "smartsite.physical-marker-placement";
  @ApiProperty({ enum: [1] }) @Equals(1) public schemaVersion!: 1;
  @ApiProperty({ type: String }) @IsUUID("4") public modelRevisionId!: string;
  @ApiProperty({ type: CoordinateDto })
  @IsObject()
  @IsDefined()
  @ValidateNested()
  @Type(() => CoordinateDto)
  public coordinateSystem!: CoordinateDto;
  @ApiProperty({ type: PoseDto })
  @IsObject()
  @IsDefined()
  @ValidateNested()
  @Type(() => PoseDto)
  public bimMarker!: PoseDto;
  @ApiProperty({ type: SymbolDto })
  @IsObject()
  @IsDefined()
  @ValidateNested()
  @Type(() => SymbolDto)
  public symbol!: SymbolDto;
  @ApiProperty({ type: PatternDto })
  @IsObject()
  @IsDefined()
  @ValidateNested()
  @Type(() => PatternDto)
  public pattern!: PatternDto;
}
export class MarkerWriteDto {
  @ApiProperty({ type: String }) @IsString() @MinLength(1) @MaxLength(150) public name!: string;
  @ApiProperty({ type: MarkerSpatialDto })
  @IsObject()
  @IsDefined()
  @ValidateNested()
  @Type(() => MarkerSpatialDto)
  public spatial!: MarkerSpatialDto;
  @ApiProperty({ type: Number }) @IsInt() @Min(1) public supportExpressId!: number;
  @ApiProperty({ enum: ["planned", "installed", "removed"] })
  @IsIn(["planned", "installed", "removed"])
  public installationStatus!: PhysicalMarkerInstallationStatus;
}
export class CreatePhysicalMarkerDto extends MarkerWriteDto {
  @ApiPropertyOptional({ type: String })
  @IsOptional()
  @IsUUID("4")
  public existingMarkerId?: string;
}
export class UpdatePhysicalMarkerDto extends MarkerWriteDto {
  @ApiProperty({ type: Number }) @IsInt() @Min(1) public expectedVersion!: number;
}

class IfcLevelResponseDto implements IfcLevelMetadata {
  @ApiProperty({ type: Number }) public expressId!: number;
  @ApiProperty({ type: String, nullable: true }) public globalId!: string | null;
  @ApiProperty({ type: String, nullable: true }) public name!: string | null;
  @ApiProperty({ type: Number, nullable: true }) public elevationMeters!: number | null;
}
class IfcSupportResponseDto implements IfcSupportMetadata {
  @ApiProperty({ type: Number }) public expressId!: number;
  @ApiProperty({ type: String, nullable: true }) public globalId!: string | null;
  @ApiProperty({ type: String }) public ifcClass!: string;
  @ApiProperty({ type: String, nullable: true }) public name!: string | null;
  @ApiProperty({ type: IfcLevelResponseDto, nullable: true })
  public level!: IfcLevelMetadata | null;
}
export class IfcImportResponseDto {
  @ApiProperty({ enum: ["web-ifc@0.0.77"] }) public importer!: IfcImportMetadata["importer"];
  @ApiProperty({ type: String }) public ifcSchema!: string;
  @ApiProperty({ type: Number }) public metersPerSourceUnit!: number;
  @ApiProperty({ enum: ["ifc-world-y-up-v1"] })
  public canonicalFrame!: IfcImportMetadata["canonicalFrame"];
  @ApiProperty({ type: [Number], minItems: 16, maxItems: 16 }) public bimToViewerMatrix!: number[];
  @ApiProperty({ type: PoseDto }) public bimToViewer!: ArRigidPose;
  @ApiProperty({ type: [IfcSupportResponseDto] }) public supports!: IfcSupportMetadata[];
}
export class PhysicalMarkerResponseDto {
  @ApiProperty({ type: String }) public id!: string;
  @ApiProperty({ type: String }) public markerId!: string;
  @ApiProperty({ type: String }) public siteId!: string;
  @ApiProperty({ type: String }) public modelRevisionId!: string;
  @ApiProperty({ type: String }) public name!: string;
  @ApiProperty({ type: MarkerSpatialDto }) public spatial!: MarkerSpatialDto;
  @ApiProperty({ type: IfcSupportResponseDto }) public support!: IfcSupportMetadata;
  @ApiProperty({ enum: ["planned", "installed", "removed"] })
  public installationStatus!: PhysicalMarkerInstallationStatus;
  @ApiProperty({ enum: ["current", "needs-review"] }) public reviewStatus!: string;
  @ApiProperty({ type: String, nullable: true }) public reviewReason!: string | null;
  @ApiProperty({ type: Number }) public version!: number;
  @ApiProperty({ type: String }) public createdAt!: string;
  @ApiProperty({ type: String }) public updatedAt!: string;
}
