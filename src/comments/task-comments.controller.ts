import { Body, Controller, Get, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { CommentsService } from './comments.service';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { type AuthUser } from '../auth/auth.types';
import { ParseIdPipe } from '../common/pipes/parse-id.pipe';
import { CreateCommentDto } from './dto/create-comment.dto';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';

@ApiTags('Comments')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('tasks/:id/comments')
export class TaskCommentsController {
  constructor(private readonly commentsService: CommentsService) {}

  @Post()
  create(
    @Param('id', ParseIdPipe) taskId: number,
    @CurrentUser() user: AuthUser,
    @Body() dto: CreateCommentDto,
  ) {
    return this.commentsService.create(taskId, user.id, dto);
  }

  @Get()
  list(
    @Param('id', ParseIdPipe) taskId: number,
    @CurrentUser() user: AuthUser,
    @Query() query: PaginationQueryDto,
  ) {
    return this.commentsService.list(taskId, user.id, query);
  }
}
