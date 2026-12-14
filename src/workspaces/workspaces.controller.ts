import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { WorkspacesService } from './workspaces.service';
import { CreateWorkspaceDto } from './dto/create-workspace.dto';
import { UpdateWorkspaceDto } from './dto/update-workspace.dto';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { type AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import {
  WorkspaceMemberGuard,
  WorkspaceRoles,
} from './guards/workspace-member.guard';
import { CurrentMembership } from './decorators/current-membership.decorator';
import { WorkspaceMember } from './entities/workspace-member.entity';
import { ParseIdPipe } from '../common/pipes/parse-id.pipe';
import { WorkspaceRole } from '../common/enums';

@ApiTags('Workspaces')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('workspaces')
export class WorkspacesController {
  constructor(private readonly workspacesService: WorkspacesService) {}

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateWorkspaceDto) {
    return this.workspacesService.create(user.id, dto);
  }

  @Get()
  findAll(@CurrentUser() user: AuthUser) {
    return this.workspacesService.findAllWorkspacesForUser(user.id);
  }

  @Get(':id')
  @UseGuards(WorkspaceMemberGuard)
  findOne(
    @Param('id', ParseIdPipe) id: number,
    @CurrentMembership() membership: WorkspaceMember,
  ) {
    return this.workspacesService.findOne(id, membership);
  }

  @Patch(':id')
  @UseGuards(WorkspaceMemberGuard)
  @WorkspaceRoles(WorkspaceRole.OWNER)
  update(
    @Param('id', ParseIdPipe) id: number,
    @Body() dto: UpdateWorkspaceDto,
  ) {
    return this.workspacesService.update(id, dto);
  }

  @Delete(':id')
  @UseGuards(WorkspaceMemberGuard)
  @WorkspaceRoles(WorkspaceRole.OWNER)
  remove(@Param('id', ParseIdPipe) id: number) {
    return this.workspacesService.remove(id);
  }
}
