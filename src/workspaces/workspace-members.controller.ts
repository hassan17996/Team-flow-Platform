import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import {
  WorkspaceMemberGuard,
  WorkspaceRoles,
} from './guards/workspace-member.guard';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { WorkspaceMembersService } from './workspace-members.service';
import { ParseIdPipe } from '../common/pipes/parse-id.pipe';
import { AddMemberDto } from './dto/add-member.dto';
import { WorkspaceRole } from '../common/enums';
import { UpdateMemberRoleDto } from './dto/update-member-role.dto';
import { type AuthUser } from '../auth/auth.types';
import { CurrentUser } from '../common/decorators/current-user.decorator';

@ApiTags('Workspace members')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, WorkspaceMemberGuard) // order matters: auth first
@Controller('workspaces/:id/members')
export class WorkspaceMembersController {
  constructor(
    private readonly workspaceMembersService: WorkspaceMembersService,
  ) {}

  @Get()
  list(@Param('id', ParseIdPipe) id: number) {
    return this.workspaceMembersService.list(id);
  }

  @Post()
  @WorkspaceRoles(WorkspaceRole.OWNER)
  add(@Param('id', ParseIdPipe) id: number, @Body() dto: AddMemberDto) {
    return this.workspaceMembersService.add(id, dto);
  }

  @Patch(':userId')
  @WorkspaceRoles(WorkspaceRole.OWNER)
  changeRole(
    @Param('id', ParseIdPipe) id: number,
    @Param('userId', ParseIdPipe) userId: number,
    @CurrentUser() user: AuthUser,
    @Body() dto: UpdateMemberRoleDto,
  ) {
    return this.workspaceMembersService.changeRole(id, userId, user.id, dto);
  }

  @Delete(':userId')
  @WorkspaceRoles(WorkspaceRole.OWNER)
  remove(
    @Param('id', ParseIdPipe) id: number,
    @Param('userId', ParseIdPipe) userId: number,
  ) {
    return this.workspaceMembersService.remove(id, userId);
  }
}
