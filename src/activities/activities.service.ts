import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Activity } from './entities/activity.entity';
import { EntityManager, Repository } from 'typeorm';
import { ActivityAction } from '../common/enums';
import { paginate } from '../common/dto/pagination-query.dto';

@Injectable()
export class ActivitiesService {
  constructor(
    @InjectRepository(Activity) private activitiesRepo: Repository<Activity>,
  ) {}

  async log(
    data: {
      projectId: number;
      actorId: number;
      action: ActivityAction;
      taskId?: number | null;
      details?: string | null;
    },
    manager?: EntityManager,
  ) {
    // if there is a manager use the repo related to the transaction
    const repo = manager
      ? manager.getRepository(Activity)
      : this.activitiesRepo;
    await repo.insert({
      projectId: data.projectId,
      actorId: data.actorId,
      action: data.action,
      taskId: data.taskId ?? null,
      details: data.details ?? null,
    });
  }

  // get all activities in the project
  async listForProject(projectId: number, page: number, limit: number) {
    const [rows, total] = await this.activitiesRepo.findAndCount({
      where: { projectId },
      relations: { actor: true },
      order: { createdAt: 'DESC', id: 'DESC' }, // newest first; served by the (project_id, created_at) index
      skip: (page - 1) * limit,
      take: limit,
    });

    const data = rows.map((a) => ({
      id: a.id,
      action: a.action,
      details: a.details,
      taskId: a.taskId, // null if the task was deleted
      actor: { id: a.actor.id, name: a.actor.name },
      createdAt: a.createdAt,
    }));
    return paginate(data, total, page, limit);
  }
}
