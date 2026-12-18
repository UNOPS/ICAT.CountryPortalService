import { ApiProperty } from '@nestjs/swagger';

// Field names, typo in projecrAnnualCost included, must match the engine's POST /mac.
export class MacBaselineDto {
  @ApiProperty() bsTotalInvestment: number;
  @ApiProperty() bsOtherAnnualCost: number;
  @ApiProperty() bsAnnualFuel: number;
  @ApiProperty() bsAnnualOM: number;
  @ApiProperty() bsProjectLife: number;
}

export class MacProjectDto {
  @ApiProperty() psTotalInvestment: number;
  @ApiProperty() psOtherAnnualCost: number;
  @ApiProperty() psAnnualOM: number;
  @ApiProperty() psAnnualFuel: number;
  @ApiProperty() psProjectLife: number;
}

export class MacCalculationRequestDto {
  @ApiProperty() year: number;
  @ApiProperty() DiscountRate: number;
  @ApiProperty() reduction: number;
  @ApiProperty({ type: MacProjectDto }) project: MacProjectDto;
  @ApiProperty({ type: MacBaselineDto }) baseline: MacBaselineDto;
}

export class MacCalculationResultDto {
  @ApiProperty() year: number;
  @ApiProperty() totalAnnualCost: number;
  @ApiProperty() baseLineAnnualCost: number;
  @ApiProperty() projecrAnnualCost: number;
  @ApiProperty() mac: number;
}
