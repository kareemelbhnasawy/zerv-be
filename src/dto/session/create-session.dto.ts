import {
  IsString,
  IsOptional,
  IsInt,
  IsDateString,
  Min,
  Max,
  IsNumber,
  IsBoolean,
} from 'class-validator';

export class CreateSessionDto {
  @IsString()
  name: string;

  @IsOptional()
  @IsString()
  description?: string;

  // Either date (one-time) OR dayOfWeek (recurring)
  @IsOptional()
  @IsDateString()
  date?: string; // For one-time sessions

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(6)
  dayOfWeek?: number; // 0-6 for recurring sessions

  @IsString()
  startTime: string; // "14:00"

  @IsString()
  endTime: string; // "16:00"

  @IsOptional()
  @IsInt()
  @Min(1)
  maxParticipants?: number = 1;

  @IsString()
  resourceId: string;

  @IsOptional()
  @IsString()
  serviceId?: string;

  @IsOptional()
  @IsNumber()
  @Min(0)
  price?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean = true;
}
