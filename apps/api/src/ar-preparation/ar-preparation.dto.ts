import { Type } from "class-transformer";
import {
  ArrayMaxSize,
  ArrayMinSize,
  Equals,
  IsArray,
  IsDefined,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

class ArPositionDto {
  @ApiProperty({ type: Number }) @IsNumber() public x!: number;
  @ApiProperty({ type: Number }) @IsNumber() public y!: number;
  @ApiProperty({ type: Number }) @IsNumber() public z!: number;
}

class ArReferencePointDto {
  @ApiProperty({ enum: ["A", "B", "C"] }) @IsIn(["A", "B", "C"]) public label!: "A" | "B" | "C";
  @ApiProperty({ type: String }) @IsString() @MaxLength(500) public description!: string;
  @ApiProperty({ type: ArPositionDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => ArPositionDto)
  public position!: ArPositionDto;
  @ApiProperty({ type: Number }) @IsInt() @Min(1) public expressId!: number;
  @ApiProperty({ type: Number }) @IsInt() @Min(-1) public vertexIndex!: number;
  @ApiPropertyOptional({ enum: ["vertex", "intersection"] })
  @IsOptional()
  @IsIn(["vertex", "intersection"])
  public snapKind?: "vertex" | "intersection";
  @ApiPropertyOptional({ type: Number })
  @IsOptional()
  @IsInt()
  @Min(1)
  public otherExpressId?: number;
}

class ArCoordinateSystemDto {
  @ApiProperty({ enum: ["meter"] }) @Equals("meter") public unit!: "meter";
  @ApiProperty({ enum: ["Y"] }) @Equals("Y") public upAxis!: "Y";
  @ApiProperty({ enum: ["right"] }) @Equals("right") public handedness!: "right";
  @ApiProperty({ type: [Number] })
  @IsArray()
  @ArrayMinSize(16)
  @ArrayMaxSize(16)
  @IsNumber({}, { each: true })
  public modelToViewer!: number[];
}

export class CreateArConfigurationDto {
  @ApiProperty({ enum: [1] }) @Equals(1) public schemaVersion!: 1;
  @ApiProperty({ type: String }) @IsUUID("4") public modelId!: string;
  @ApiProperty({ type: String }) @IsString() @MinLength(1) @MaxLength(150) public name!: string;
  @ApiProperty({ type: ArCoordinateSystemDto })
  @IsDefined()
  @ValidateNested()
  @Type(() => ArCoordinateSystemDto)
  public coordinateSystem!: ArCoordinateSystemDto;
  @ApiProperty({ type: [ArReferencePointDto] })
  @IsArray()
  @ArrayMinSize(3)
  @ArrayMaxSize(3)
  @ValidateNested({ each: true })
  @Type(() => ArReferencePointDto)
  public points!: ArReferencePointDto[];
}

export class ArModelResponseDto {
  @ApiProperty({ type: String }) public id!: string;
  @ApiProperty({ type: String }) public name!: string;
  @ApiProperty({ type: String }) public createdAt!: string;
}

export class ArConfigurationResponseDto {
  @ApiProperty({ type: String }) public id!: string;
  @ApiProperty({ type: String }) public name!: string;
  @ApiProperty({ type: String }) public createdAt!: string;
  @ApiProperty({ type: CreateArConfigurationDto }) public payload!: CreateArConfigurationDto;
}
