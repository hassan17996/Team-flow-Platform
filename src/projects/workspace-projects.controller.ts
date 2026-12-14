import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  Query,
} from '@nestjs/common';
import { ProjectsService } from './projects.service';
import { CreateProjectDto } from './dto/create-project.dto';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { WorkspaceMemberGuard } from '../workspaces/guards/workspace-member.guard';
import { ParseIdPipe } from '../common/pipes/parse-id.pipe';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { type AuthUser } from '../auth/auth.types';
import { ListProjectsQueryDto } from './dto/list-projects-query.dto';

@ApiTags('Projects')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, WorkspaceMemberGuard)
@Controller('workspaces/:id/projects')
export class WorkspaceProjectsController {
  constructor(private projectsService: ProjectsService) {}

  @Post()
  create(
    @Param('id', ParseIdPipe) workspaceId: number,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateProjectDto,
  ) {
    return this.projectsService.create(workspaceId, user.id, dto);
  }

  @Get()
  list(
    @Param('id', ParseIdPipe) workspaceId: number,
    @Query() query: ListProjectsQueryDto,
  ) {
    return this.projectsService.findAllInWorkspace(workspaceId, query);
  }
}
