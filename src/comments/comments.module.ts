import { Module } from '@nestjs/common';
import { CommentsService } from './comments.service';
import { CommentsController } from './comments.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Comment } from './entities/comment.entity';
import { UsersModule } from '../users/users.module';
import { TaskCommentsController } from './task-comments.controller';
import { TasksModule } from '../tasks/tasks.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([Comment]),
    TasksModule, // exports TaskAccessService
    UsersModule
  ],
  controllers: [CommentsController, TaskCommentsController],
  providers: [CommentsService],
})
export class CommentsModule {}
