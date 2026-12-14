import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Project } from './entities/project.entity';
import { WorkspaceMember } from '../workspaces/entities/workspace-member.entity';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { WorkspaceAccessService } from '../workspaces/workspace-access.service';
import { WorkspaceRole } from '../common/enums';

@Injectable()
export class ProjectAccessService {
  constructor(
    @InjectRepository(Project) private projectsRepo: Repository<Project>,
    private workspaceAccessService: WorkspaceAccessService,
  ) {}

  async assertMember(
    projectId: number,
    userId: number,
  ): Promise<{ project: Project; membership: WorkspaceMember }> {
    const project = await this.projectsRepo.findOne({
      where: { id: projectId },
    });
    if (!project) throw new NotFoundException('Project not found');

    let membership: WorkspaceMember;
    try {
      membership = await this.workspaceAccessService.assertMember(
        project.workspaceId,
        userId,
      );
    } catch (error) {
      if (error instanceof ForbiddenException) {
        throw new NotFoundException('Project not found');
      }

      throw error;
    }

    return { project, membership };
  }

  async assertOwner(projectId: number, userId: number) {
    const result = await this.assertMember(projectId, userId);
    if (result.membership.role !== WorkspaceRole.OWNER)
      throw new ForbiddenException('Only the workspace owner can do this');
    return result;
  }
}
