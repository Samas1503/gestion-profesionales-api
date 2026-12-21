import {
  PanelResumenEntity,
  ProfesionalDocumentacionPendienteEntity,
} from '../entities/panel.entity';
import { PanelResumenDto, ProfesionalDocumentacionPendienteDto } from '../dto/panel.dto';

export function mapearPanelResumen(e: PanelResumenEntity): PanelResumenDto {
  return e;
}

export function mapearDocumentacionPendiente(
  e: ProfesionalDocumentacionPendienteEntity,
): ProfesionalDocumentacionPendienteDto {
  return e;
}
