import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Task } from './entities/task.entity';
import { Repository } from 'typeorm';
import { ProjectAccessService } from '../projects/project-access.service';

@Injectable()
export class TaskAccessService {
  constructor(
    @InjectRepository(Task) private readonly tasksRepo: Repository<Task>,
    private readonly projectAccessService: ProjectAccessService,
  ) {}

  async assertMember(taskId: number, userId: number) {
    const task = await this.tasksRepo.findOne({ where: { id: taskId } });
    if (!task) throw new NotFoundException('Task not found');

    try {
        const { project, membership } = await this.projectAccessService.assertMember(task.projectId, userId);
        return { task, project, membership };
    } catch {
      throw new NotFoundException('Task not found');
    }
  }
}
