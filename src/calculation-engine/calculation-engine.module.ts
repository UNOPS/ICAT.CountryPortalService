import { HttpModule } from '@nestjs/axios';
import { Module } from '@nestjs/common';

import { CalculationEngineClient } from './calculation-engine.client';
import { CalculationEngineController } from './calculation-engine.controller';

@Module({
  imports: [HttpModule],
  controllers: [CalculationEngineController],
  providers: [CalculationEngineClient],
  exports: [CalculationEngineClient],
})
export class CalculationEngineModule {}
