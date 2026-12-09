import { Body, Controller, Delete, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard, RolesGuard, Roles } from '../../common/auth';
import { IntegrationsService } from './integrations.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('CENTRAL_ADMIN')
@Controller('integrations')
export class IntegrationsController {
  constructor(private readonly integrations: IntegrationsService) {}
  @Get() list() { return this.integrations.list(); }
  @Post() create(@Body() body: any) { return this.integrations.create(body); }
  @Patch(':id') update(@Param('id') id: string, @Body() body: any) { return this.integrations.update(id, body); }
  @Patch(':id/status') status(@Param('id') id: string, @Body() body: { isActive: boolean }) { return this.integrations.setActive(id, Boolean(body.isActive)); }
  @Post(':id/sync') sync(@Param('id') id: string) { return this.integrations.syncNow(id); }
  @Get(':id/runs') runs(@Param('id') id: string) { return this.integrations.runs(id); }
  @Delete(':id') remove(@Param('id') id: string) { return this.integrations.remove(id); }
}
