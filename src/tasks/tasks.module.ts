import { Module } from '@nestjs/common';
import { TasksService } from './tasks.service';
import { TasksController } from './tasks.controller';
import { TaskAccessService } from './task-access.service';
import { UsersModule } from '../users/users.module';
import { ProjectTasksController } from './project-tasks.controller';
import { ActivitiesModule } from '../activities/activities.module';
import { ProjectsModule } from '../projects/projects.module';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Task } from './entities/task.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([Task]),
    ProjectsModule, 
    ActivitiesModule, 
    UsersModule
  ],
  controllers: [ProjectTasksController, TasksController],
  providers: [TasksService, TaskAccessService],
  exports: [TaskAccessService],
})
export class TasksModule {}
