import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Workspace } from './entities/workspace.entity';
import { Repository, DataSource } from 'typeorm';
// import { DataSource } from 'typeorm/browser';
import { CreateWorkspaceDto } from './dto/create-workspace.dto';
import { WorkspaceRole } from '../common/enums';
import { WorkspaceMember } from './entities/workspace-member.entity';
import { UpdateWorkspaceDto } from './dto/update-workspace.dto';

@Injectable()
export class WorkspacesService {
  constructor(
    private dataSource: DataSource,
    @InjectRepository(Workspace)
    private workspacesRepo: Repository<Workspace>,
    @InjectRepository(WorkspaceMember)
    private workspacesMemberRepo: Repository<WorkspaceMember>,
  ) {}

  private toResponse(w: Workspace, role: WorkspaceRole) {
    return {
      id: w.id,
      name: w.name,
      ownerId: w.ownerId,
      role,
      createdAt: w.createdAt,
      updatedAt: w.updatedAt,
    };
  }

  async create(userId: number, dto: CreateWorkspaceDto) {
    const workspace = await this.dataSource.transaction(async (manager) => {
      const createdWorkspace = await manager.save(
        manager.create(Workspace, { name: dto.name, ownerId: userId }),
      );

      await manager.save(
        manager.create(WorkspaceMember, {
          userId,
          workspaceId: createdWorkspace.id,
          role: WorkspaceRole.OWNER,
        }),
      );
      return createdWorkspace;
    });
    return this.toResponse(workspace, WorkspaceRole.OWNER);
  }

  async findAllWorkspacesForUser(userId: number) {
    const memberships = await this.workspacesMemberRepo.find({
      where: { userId },
      relations: { workspace: true },
      order: { joinedAt: 'DESC' },
    });

    return memberships.map((m) => this.toResponse(m.workspace, m.role));
  }

  async findOne(workspaceId: number, membership: WorkspaceMember) {
    const workspace = await this.workspacesRepo.findOne({
      where: { id: workspaceId },
    });
    if (!workspace) throw new NotFoundException('Workspace not found');

    const memberCount = await this.workspacesMemberRepo.count({
      where: { workspaceId },
    });
    return { ...this.toResponse(workspace, membership.role), memberCount };
  }

  async update(workspaceId: number, dto: UpdateWorkspaceDto) {
    if (dto.name !== undefined) {
      await this.workspacesRepo.update(workspaceId, { name: dto.name });
    }

    const workspace = await this.workspacesRepo.findOne({
      where: { id: workspaceId },
    });
    if (!workspace) throw new NotFoundException('Workspace not found');
    return this.toResponse(workspace, WorkspaceRole.OWNER);
  }

  async remove(workspaceId: number) {
    const workspace = await this.workspacesRepo.findOne({
      where: { id: workspaceId },
    });
    if (!workspace) throw new NotFoundException('Workspace not found');

    await this.workspacesRepo.delete(workspace.id);
    return "Deleted Successfully";
  }
}
