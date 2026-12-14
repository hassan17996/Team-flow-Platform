import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  NotFoundException,
  SetMetadata,
} from '@nestjs/common';
import { parseId } from '../../common/pipes/parse-id.pipe';
import { WorkspaceAccessService } from '../workspace-access.service';
import { WorkspaceRole } from '../../common/enums';
import { Reflector } from '@nestjs/core';

// metadata key
export const ROLES_KEY = 'workspaceRoles';

// decorator to define roles in the controller
export const WorkspaceRoles = (...roles: WorkspaceRole[]) =>
  SetMetadata(ROLES_KEY, roles);

// add the workspaceMember (membership) to req
@Injectable()
export class WorkspaceMemberGuard implements CanActivate {
  constructor(
    private workspaceAccessService: WorkspaceAccessService,
    private reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {

    const request = context.switchToHttp().getRequest();


    const workspaceId = parseId(request.params?.id);

    if (workspaceId === null)
      throw new NotFoundException('Workspace not found');

    const membership = await this.workspaceAccessService.assertMember(
      workspaceId,
      request.currentUser.id,
    );

    const roles = this.reflector.getAllAndOverride<WorkspaceRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (roles?.length && !roles.includes(membership.role)) {
      throw new ForbiddenException('Only the workspace owner can do this');
    }

    request.workspaceMember = membership;
    return true;
  }
}
