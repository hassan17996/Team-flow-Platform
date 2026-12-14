import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Task } from './entities/task.entity';
import {
  DataSource,
  EntityManager,
  FindOptionsOrder,
  FindOptionsWhere,
  Repository,
} from 'typeorm';
import { TaskAccessService } from './task-access.service';
import { CreateTaskDto } from './dto/create-task.dto';
import { ProjectAccessService } from '../projects/project-access.service';
import {
  ActivityAction,
  TaskPriority,
  TaskStatus,
  WorkspaceRole,
} from '../common/enums';
import { User } from '../users/entities/user.entity';
import { WorkspaceMember } from '../workspaces/entities/workspace-member.entity';
import { ActivitiesService } from '../activities/activities.service';
import { ListTasksQueryDto } from './dto/list-tasks-query.dto';
import { paginate } from '../common/dto/pagination-query.dto';
import { UpdateTaskDto } from './dto/update-task.dto';

@Injectable()
export class TasksService {
  constructor(
    @InjectRepository(Task) private readonly tasksRepo: Repository<Task>,
    private projectAccessService: ProjectAccessService,
    private readonly taskAccess: TaskAccessService,
    private readonly activitiesService: ActivitiesService,
    private readonly dataSource: DataSource,
  ) {}

  /** Assignee rule: must belong to the task's workspace. Never trust the client's id. */
  private async requireWorkspaceMember(
    manager: EntityManager,
    workspaceId: number,
    userId: number,
  ): Promise<User> {
    const membership = await manager.findOne(WorkspaceMember, {
      where: { workspaceId, userId },
      relations: { user: true },
    });
    if (!membership) {
      throw new BadRequestException(
        'Assignee must be a member of this workspace',
      );
    }
    return membership.user;
  }

  private toResponse(t: Task) {
    return {
      id: t.id,
      projectId: t.projectId,
      title: t.title,
      description: t.description,
      status: t.status,
      priority: t.priority,
      dueDate: t.dueDate,
      assignee: t.assignee
        ? { id: t.assignee.id, name: t.assignee.name }
        : null,
      createdById: t.createdById,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
    };
  }

  private async findResponse(taskId: number) {
    const task = await this.tasksRepo.findOne({
      where: { id: taskId },
      relations: { assignee: true },
    });
    if (!task) throw new NotFoundException('Task not found');
    return this.toResponse(task);
  }

  async create(projectId: number, userId: number, dto: CreateTaskDto) {
    const { project } = await this.projectAccessService.assertMember(
      projectId,
      userId,
    );

    if (dto.dueDate && dto.dueDate < new Date().toISOString().split('T')[0]) {
      throw new BadRequestException('dueDate cannot be earlier than today');
    }

    const taskId = await this.dataSource.transaction(async (manager) => {
      const assignee =
        dto.assigneeId != null
          ? await this.requireWorkspaceMember(
              manager,
              project.workspaceId,
              dto.assigneeId,
            )
          : null;

      const task = await manager.save(
        manager.create(Task, {
          projectId,
          title: dto.title,
          description: dto.description ?? null,
          status: dto.status ?? TaskStatus.TODO,
          priority: dto.priority ?? TaskPriority.MEDIUM,
          dueDate: dto.dueDate ?? null,
          assigneeId: assignee?.id ?? null,
          createdById: userId, // always the caller, never taken from the body
        }),
      );

      await this.activitiesService.log(
        {
          projectId,
          actorId: userId,
          action: ActivityAction.TASK_CREATED,
          taskId: task.id,
          details: `Task "${task.title}" was created`,
        },
        manager,
      );

      if (assignee) {
        await this.activitiesService.log(
          {
            projectId,
            actorId: userId,
            taskId: task.id,
            action: ActivityAction.TASK_ASSIGNED,
            details: `Assigned to ${assignee.name}`,
          },
          manager,
        );
      }

      return task.id;
    });
    return this.findResponse(taskId);
  }

  async findAllInProject(
    projectId: number,
    userId: number,
    query: ListTasksQueryDto,
  ) {
    await this.projectAccessService.assertMember(projectId, userId);

    const { sortBy, order, limit, page, status, priority, assigneeId } = query;

    const where: FindOptionsWhere<Task> = { projectId };
    if (status) where.status = status;
    if (priority) where.priority = priority;
    if (assigneeId !== undefined) where.assigneeId = assigneeId;

    const [tasks, count] = await this.tasksRepo.findAndCount({
      where,

      // sortBy ==> the column we depend on to order
      // [sortBy] will equal to dueDate directly, if sortBy = 'dueDate'
      // direction => ASC or DESC from order
      // nulls => if the task hasn't a dueDate, it should be the last task

      order: {
        [sortBy]: { direction: order, nulls: 'LAST' },
        id: 'ASC',
      } as FindOptionsOrder<Task>,
      take: limit,
      skip: (page - 1) * limit,
    });

    return paginate(
      tasks.map((task) => this.toResponse(task)),
      count,
      page,
      limit,
    );
  }

  async findOne(taskId: number, userId: number) {
    await this.taskAccess.assertMember(taskId, userId);
    return this.findResponse(taskId);
  }

  async update(taskId: number, userId: number, dto: UpdateTaskDto) {
    const { project } = await this.taskAccess.assertMember(taskId, userId);

    // PartialType allows null everywhere, but these columns are NOT NULL
    if (dto.title === null || dto.status === null || dto.priority === null) {
      throw new BadRequestException(
        'title, status and priority cannot be null',
      );
    }

    await this.dataSource.transaction(async (manager) => {
      // Lock the row so concurrent updates can't log a wrong "from → to"
      const task = await manager.findOne(Task, {
        where: { id: taskId },
        lock: { mode: 'pessimistic_write' },
      });
      if (!task) throw new NotFoundException('Task not found');

      const assigneeChanged =
        dto.assigneeId !== undefined && dto.assigneeId !== task.assigneeId;

      const newAssignee =
        assigneeChanged && dto.assigneeId != null
          ? await this.requireWorkspaceMember(
              manager,
              project.workspaceId,
              dto.assigneeId,
            )
          : null;

      const patch: Partial<
        Pick<
          Task,
          | 'title'
          | 'description'
          | 'status'
          | 'priority'
          | 'dueDate'
          | 'assigneeId'
        >
      > = {};
      if (dto.title !== undefined) patch.title = dto.title;
      if (dto.description !== undefined) patch.description = dto.description;
      if (dto.status !== undefined) patch.status = dto.status;
      if (dto.priority !== undefined) patch.priority = dto.priority;
      if (dto.dueDate !== undefined) patch.dueDate = dto.dueDate;
      if (assigneeChanged) patch.assigneeId = dto.assigneeId ?? null;

      if (Object.keys(patch).length > 0) {
        await manager.update(Task, taskId, patch);
      }

      if (dto.status !== undefined && dto.status !== task.status) {
        await this.activitiesService.log(
          {
            projectId: task.projectId,
            actorId: userId,
            taskId,
            action: ActivityAction.TASK_STATUS_CHANGED,
            details: `Status changed from ${task.status} to ${dto.status}`,
          },
          manager,
        );
      }

      if (newAssignee) {
        await this.activitiesService.log(
          {
            projectId: task.projectId,
            actorId: userId,
            taskId,
            action: ActivityAction.TASK_ASSIGNED,
            details: `Assigned to ${newAssignee.name}`,
          },
          manager,
        );
      }

      return this.findResponse(taskId);
    });
  }

  async remove(taskId: number, userId: number) {
    const { task, membership } = await this.taskAccess.assertMember(
      taskId,
      userId,
    );

    if (
      membership.role !== WorkspaceRole.OWNER &&
      task.createdById !== userId
    ) {
      throw new ForbiddenException(
        'Only the workspace owner or the task creator can delete this task',
      );
    }
    await this.tasksRepo.delete(taskId);
    return {message: 'Deleted Successfully'};
  }
}
