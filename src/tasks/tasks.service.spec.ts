import { BadRequestException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { ActivitiesService } from '../activities/activities.service';
import { ActivityAction, TaskStatus } from '../common/enums';
import { ProjectAccessService } from '../projects/project-access.service';
import { Task } from './entities/task.entity';
import { TaskAccessService } from './task-access.service';
import { TasksService } from './tasks.service';

describe('TasksService', () => {
  let service: TasksService;

  const manager = {
    findOne: jest.fn(),
    create: jest.fn((_entity: unknown, data: object) => data),
    save: jest.fn(),
    update: jest.fn(),
  };
  const dataSource = { transaction: jest.fn((cb: (m: typeof manager) => unknown) => cb(manager)) };
  const tasksRepo = { findOne: jest.fn() };
  const projectAccess = { assertMember: jest.fn() };
  const taskAccess = { assertMember: jest.fn() };
  const activities = { log: jest.fn() };

  const project = { id: 1, workspaceId: 10 };

  beforeEach(async () => {
    jest.clearAllMocks();
    projectAccess.assertMember.mockResolvedValue({ project });
    taskAccess.assertMember.mockResolvedValue({ project });
    tasksRepo.findOne.mockResolvedValue({ id: 7, assignee: null });

    const moduleRef = await Test.createTestingModule({
      providers: [
        TasksService,
        { provide: getRepositoryToken(Task), useValue: tasksRepo },
        { provide: ProjectAccessService, useValue: projectAccess },
        { provide: TaskAccessService, useValue: taskAccess },
        { provide: ActivitiesService, useValue: activities },
        { provide: DataSource, useValue: dataSource },
      ],
    }).compile();
    service = moduleRef.get(TasksService);
  });

  describe('create', () => {
    it('rejects an assignee who is not a member of the workspace', async () => {
      manager.findOne.mockResolvedValue(null); // no membership row
      await expect(service.create(1, 5, { title: 'T', assigneeId: 99 }))
        .rejects.toBeInstanceOf(BadRequestException);
      expect(manager.save).not.toHaveBeenCalled();
      expect(activities.log).not.toHaveBeenCalled();
    });

    it('uses the caller as creator and logs creation and assignment', async () => {
      manager.findOne.mockResolvedValue({ user: { id: 99, name: 'Sara' } });
      manager.save.mockResolvedValue({ id: 7, title: 'T' });

      await service.create(1, 5, { title: 'T', assigneeId: 99 });

      expect(manager.create).toHaveBeenCalledWith(
        Task,
        expect.objectContaining({ createdById: 5, assigneeId: 99, projectId: 1 }),
      );
      const actions = activities.log.mock.calls.map((c) => c[0].action);
      expect(actions).toEqual([ActivityAction.TASK_CREATED, ActivityAction.TASK_ASSIGNED]);
    });
  });

  describe('update', () => {
    const existing = { id: 7, projectId: 1, status: TaskStatus.TODO, assigneeId: null };

    it('logs a status change when the status actually changes', async () => {
      manager.findOne.mockResolvedValue(existing);
      await service.update(7, 5, { status: TaskStatus.DONE });
      expect(activities.log).toHaveBeenCalledWith(
        expect.objectContaining({ action: ActivityAction.TASK_STATUS_CHANGED }),
        manager,
      );
    });

    it('logs nothing when the status is unchanged', async () => {
      manager.findOne.mockResolvedValue(existing);
      await service.update(7, 5, { status: TaskStatus.TODO });
      expect(activities.log).not.toHaveBeenCalled();
    });

    it('rejects null for NOT NULL fields', async () => {
      await expect(service.update(7, 5, { status: null as any }))
        .rejects.toBeInstanceOf(BadRequestException);
    });
  });
});