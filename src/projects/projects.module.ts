import { Module } from '@nestjs/common';
import { ProjectsService } from './projects.service';
import { ProjectsController } from './projects.controller';
import { ProjectAccessService } from './project-access.service';
import { WorkspaceProjectsController } from './workspace-projects.controller';
import { Project } from './entities/project.entity';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UsersModule } from '../users/users.module';
import { ActivitiesModule } from '../activities/activities.module';
import { WorkspacesModule } from '../workspaces/workspaces.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Project]),
     WorkspacesModule, // exports WorkspaceAccessService (needed by the guard and ProjectAccessService)
    UsersModule, // JwtAuthGuard needs UsersService
    ActivitiesModule,
  ],
  controllers: [WorkspaceProjectsController, ProjectsController],
  providers: [ProjectsService, ProjectAccessService],
  exports: [ProjectsService, ProjectAccessService],
})
export class ProjectsModule {}
