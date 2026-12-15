import { Module } from '@nestjs/common';
import { CursorService } from '../../common/pagination/cursor.service';
import { PanelController } from './controllers/panel.controller';
import { PanelRepository } from './repositories/panel.repository';
import { PanelService } from './services/panel.service';

@Module({
  controllers: [PanelController],
  providers: [PanelService, PanelRepository, CursorService],
})
export class PanelModule {}
