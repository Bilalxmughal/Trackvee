import { BadRequestException, Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import { ApiBearerAuth, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { User } from '../users/entities/user.entity.js';
import { AirlineAccessGuard } from './airline-access.guard.js';
import { AirlineDutySheetsService } from './airline-duty-sheets.service.js';

@ApiTags('airline-duty-sheets')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, AirlineAccessGuard)
@Controller('airlines/:airlineId/duty-sheets')
export class AirlineDutySheetsController {
  constructor(private readonly dutySheets: AirlineDutySheetsService) {}

  @Get('imports')
  list(@CurrentUser() user: User, @Param('airlineId', ParseUUIDPipe) airlineId: string) {
    return this.dutySheets.listImports(user, airlineId);
  }

  @Post('imports')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 20 * 1024 * 1024, files: 1 } }))
  upload(@CurrentUser() user: User, @Param('airlineId', ParseUUIDPipe) airlineId: string, @UploadedFile() file?: Express.Multer.File) {
    return this.dutySheets.upload(user, airlineId, file);
  }

  @Get('imports/:importId')
  get(@CurrentUser() user: User, @Param('airlineId', ParseUUIDPipe) airlineId: string, @Param('importId', ParseUUIDPipe) importId: string) {
    return this.dutySheets.getImport(user, airlineId, importId);
  }

  @Patch('imports/:importId/rows/:rowId')
  updateRow(
    @CurrentUser() user: User,
    @Param('airlineId', ParseUUIDPipe) airlineId: string,
    @Param('importId', ParseUUIDPipe) importId: string,
    @Param('rowId', ParseUUIDPipe) rowId: string,
    @Body() body: Record<string, unknown>,
  ) {
    return this.dutySheets.updateRow(user, airlineId, importId, rowId, body);
  }

  @Post('imports/:importId/approve')
  approve(@CurrentUser() user: User, @Param('airlineId', ParseUUIDPipe) airlineId: string, @Param('importId', ParseUUIDPipe) importId: string) {
    return this.dutySheets.approve(user, airlineId, importId);
  }
}
