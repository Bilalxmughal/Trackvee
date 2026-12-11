import { Controller, Get, Post, Patch, Delete, Body, Param, UseGuards } from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { CitiesService } from './cities.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { INTERNAL_STAFF_ROLES } from '@yotrack/types';
import { Roles } from '../auth/decorators/roles.decorator.js';
import { RolesGuard } from '../auth/guards/roles.guard.js';
import { CreateCityDto, UpdateCityDto } from './dto/city-request.dto.js';

@ApiTags('cities')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('cities')
export class CitiesController {
  constructor(private citiesService: CitiesService) {}

  @Get()
  findAll() {
    return this.citiesService.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.citiesService.findOne(id);
  }

  @Post()
  @UseGuards(RolesGuard)
  @Roles(...INTERNAL_STAFF_ROLES)
  create(@Body() body: CreateCityDto) {
    return this.citiesService.create(body);
  }

  @Patch(':id')
  @UseGuards(RolesGuard)
  @Roles(...INTERNAL_STAFF_ROLES)
  update(@Param('id') id: string, @Body() body: UpdateCityDto) {
    return this.citiesService.update(id, body);
  }

  @Delete(':id')
  @UseGuards(RolesGuard)
  @Roles(...INTERNAL_STAFF_ROLES)
  remove(@Param('id') id: string) {
    return this.citiesService.remove(id);
  }
}
