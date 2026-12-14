import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { WorkspaceMember } from './entities/workspace-member.entity';
import { Repository, DataSource } from 'typeorm';
// import { DataSource } from 'typeorm/browser';
import { AddMemberDto } from './dto/add-member.dto';
import { UsersService } from '../users/users.service';
import { WorkspaceRole } from '../common/enums';
import { UpdateMemberRoleDto } from './dto/update-member-role.dto';
import { Workspace } from './entities/workspace.entity';
import { Task } from '../tasks/entities/task.entity';

@Injectable()
export class WorkspaceMembersService {
  constructor(
    @InjectRepository(WorkspaceMember)
    private workspaceMembersRepo: Repository<WorkspaceMember>,
    private readonly usersService: UsersService,
    private readonly dataSource: DataSource,
  ) {}

  private toResponse(m: WorkspaceMember) {
    return {
      userId: m.userId,
      name: m.user.name,
      email: m.user.email,
      role: m.role,
      joinedAt: m.joinedAt,
    };
  }

  async list(workspaceId: number) {
    const members = await this.workspaceMembersRepo.find({
      where: { workspaceId },
      relations: { user: true },
      order: { joinedAt: 'DESC' },
    });

    return members.map((m) => this.toResponse(m));
  }

  async add(workspaceId: number, dto: AddMemberDto) {
    const user = await this.usersService.findByEmail(dto.email);
    if (!user || !user.isVerified) {
      throw new NotFoundException('No registered user with that email');
    }

    try {
      const member = await this.workspaceMembersRepo.save(
        this.workspaceMembersRepo.create({
          userId: user.id,
          workspaceId,
          role: WorkspaceRole.MEMBER,
        }),
      );

      member.user = user;
      return this.toResponse(member);
    } catch (err: any) {
      throw err;
    }
  }

  async changeRole(
    workspaceId: number,
    targetUserId: number,
    requesterId: number, // ownerId
    dto: UpdateMemberRoleDto,
  ) {
    if (dto.role !== WorkspaceRole.OWNER) {
      throw new BadRequestException(
        'A workspace has exactly one owner. Promote another member to OWNER to transfer ownership.',
      );
    }
    if (targetUserId === requesterId) {
      throw new BadRequestException('You are already the owner');
    }

    await this.dataSource.transaction(async (manager) => {
      const workspace = await manager.findOne(Workspace, {
        where: { id: workspaceId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!workspace || workspace?.ownerId !== requesterId)
        throw new ForbiddenException('Only the workspace owner can do this');

      const target = await manager.findOne(WorkspaceMember, {
        where: { userId: targetUserId, workspaceId },
      });
      if (!target) throw new NotFoundException('Member not found');

      await manager.update(
        WorkspaceMember,
        { workspaceId, userId: requesterId },
        { role: WorkspaceRole.MEMBER },
      );
      await manager.update(
        WorkspaceMember,
        { id: target.id },
        { role: WorkspaceRole.OWNER },
      );
      await manager.update(
        Workspace,
        { id: workspaceId },
        { ownerId: targetUserId },
      );
    });

    return this.list(workspaceId);
  }

  async remove(workspaceId: number, targetUserId: number) {
    // transaction to delete user and his tasks too in the same operation
    await this.dataSource.transaction(async (manager) => {
      const target = await manager.findOne(WorkspaceMember, {
        where: { workspaceId, userId: targetUserId },
      });

      if (!target) throw new NotFoundException('Member not found');
      if (target.role === WorkspaceRole.OWNER) {
        throw new BadRequestException(
          'The owner cannot be removed. Transfer ownership or delete the workspace.',
        );
      }

      await manager
        .createQueryBuilder()
        .update(Task)
        .set({ assigneeId: null })
        .where('assignee_id = :userId', { userId: targetUserId })
        .andWhere(
          'project_id IN (SELECT id from projects WHERE workspace_id = :workspaceId )',
          { workspaceId },
        )
        .execute();

      await manager.delete(WorkspaceMember, {
        workspaceId,
        userId: targetUserId,
      });
    });

    return {message: "Deleted Successfully", members: await this.list(workspaceId)};
  }
}
