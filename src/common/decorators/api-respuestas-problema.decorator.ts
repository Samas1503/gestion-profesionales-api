import { applyDecorators } from '@nestjs/common';
import { ApiExtraModels, ApiResponse } from '@nestjs/swagger';
import { ProblemaDto } from '../errors/problema.dto';
export const ApiRespuestasProblema = (...status: number[]) =>
  applyDecorators(
    ApiExtraModels(ProblemaDto),
    ...status.map((s) => ApiResponse({ status: s, description: 'Problema', type: ProblemaDto })),
  );
