import { InjectRepository } from '@nestjs/typeorm';
import { WorkspaceMember } from './entities/workspace-member.entity';
import { Repository } from 'typeorm';
import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { WorkspaceRole } from '../common/enums';

@Injectable()
export class WorkspaceAccessService {
  constructor(
    @InjectRepository(WorkspaceMember)
    private workspaceMemberRepo: Repository<WorkspaceMember>,
  ) {}

  async assertMember(workspaceId: number, userId: number) {

    const membership = await this.workspaceMemberRepo.findOne({
      where: { userId, workspaceId },
    });

    if (!membership) throw new ForbiddenException('Workspace not found');
    return membership;
  }

  async assertOwner(workspaceId: number, userId: number) {
    const membership = await this.assertMember(workspaceId, userId);
    if (membership.role !== WorkspaceRole.OWNER)
      throw new ForbiddenException('Only the workspace owner can do this');
    return membership;
  }
}
