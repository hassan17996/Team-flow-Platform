import { BadRequestException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { ProjectAccessService } from './project-access.service';
import { DataSource, FindOptionsOrder, Repository } from 'typeorm';
import { Project } from './entities/project.entity';
import { CreateProjectDto } from './dto/create-project.dto';
import { ActivitiesService } from '../activities/activities.service';
import { ActivityAction } from '../common/enums';
import { ListProjectsQueryDto } from './dto/list-projects-query.dto';
import { paginate, PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { UpdateProjectDto } from './dto/update-project.dto';

@Injectable()
export class ProjectsService {
  constructor(
    @InjectRepository(Project)
    private readonly projectsRepo: Repository<Project>,
    private readonly projectAccessService: ProjectAccessService,
    private readonly activitiesService: ActivitiesService,
    private readonly dataSource: DataSource,
  ) {}

  private toResponse(p: Project) {
    return {
      id: p.id,
      workspaceId: p.workspaceId,
      name: p.name,
      description: p.description,
      startDate: p.startDate,
      dueDate: p.dueDate,
      createdAt: p.createdAt,
      updatedAt: p.updatedAt,
    };
  };

  private assertDateOrder(start?: string | null, due?: string | null) {
    if (start && due && due < start) {
      throw new BadRequestException('dueDate must not be before startDate');
    }
  };

  // workspaceId was already checked by WorkspaceMemberGuard in the controller.
  async create(workspaceId: number, userId: number, dto: CreateProjectDto) {
    this.assertDateOrder(dto.startDate, dto.dueDate);

    const project = await this.dataSource.transaction(async (manager) => {
      const createdProject = await manager.save(
        manager.create(Project, {
          workspaceId,
          name: dto.name,
          description: dto.description ?? null,
          startDate: dto.startDate ?? null,
          dueDate: dto.dueDate ?? null,
        }),
      );

      await this.activitiesService.log(
        {
          projectId: createdProject.id,
          actorId: userId,
          action: ActivityAction.PROJECT_CREATED,
          details: `Project "${createdProject.name}" was created`,
        },
        manager,
      );
      return createdProject;
    });

    return this.toResponse(project);
  };

  async findAllInWorkspace(workspaceId: number, query: ListProjectsQueryDto) {
    const {order, sortBy, limit, page} = query;

    const [projects, count] = await this.projectsRepo.findAndCount({
      where: {workspaceId},
      take: limit,
      skip: (page - 1) * limit,

      // sortBy = 'createdAt and order = 'DESC', result will be => order: {createdAt: 'DESC',id: 'ASC'}
      order: {[sortBy]: order, id: 'ASC'} as FindOptionsOrder<Project>
    });

    return paginate(projects.map((p)=> this.toResponse(p)),count, page, limit);
  };

  async findOne(projectId: number, userId: number) {
    const { project } = await this.projectAccessService.assertMember(projectId, userId);
    return this.toResponse(project);
  };
  
  // any member can update
  async update(projectId: number, userId: number, dto: UpdateProjectDto) {
    const { project } = await this.projectAccessService.assertMember(projectId, userId);

    // PartialType allows null on every field, but `name` is NOT NULL in the DB
    if (dto.name === null) throw new BadRequestException('name cannot be null');

    const startDate = dto.startDate !== undefined ? dto.startDate : project.startDate;
    const dueDate = dto.dueDate !== undefined ? dto.dueDate : project.dueDate;
    this.assertDateOrder(startDate, dueDate);

    // partial => optional properties
    // pick => to choose some specific properties of the entities
    // use | not , between properties
    const patch: Partial<Pick<Project, 'name' | 'description' | 'startDate' | 'dueDate'>> = {};
    if (dto.name !== undefined) patch.name = dto.name;
    if (dto.description !== undefined) patch.description = dto.description;
    if (dto.startDate !== undefined) patch.startDate = dto.startDate;
    if (dto.dueDate !== undefined) patch.dueDate = dto.dueDate;

    if(Object.keys(patch).length > 0) await this.projectsRepo.update(projectId, patch)
    const updatedProject = await this.projectsRepo.findOneByOrFail({id: projectId});
  
    return this.toResponse(updatedProject);
  }

  // only owners can delete
  async remove(projectId: number, userId: number) {
    await this.projectAccessService.assertOwner(projectId, userId);
    await this.projectsRepo.delete(projectId);
  }

  async listActivities(projectId: number, userId: number, query: PaginationQueryDto){

    await this.projectAccessService.assertMember(projectId, userId);
    return this.activitiesService.listForProject(projectId, query.page, query.limit);
  }

}
