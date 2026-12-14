import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { CreateCommentDto } from './dto/create-comment.dto';
import { UpdateCommentDto } from './dto/update-comment.dto';
import { TaskAccessService } from '../tasks/task-access.service';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Comment } from './entities/comment.entity';
import {
  paginate,
  PaginationQueryDto,
} from '../common/dto/pagination-query.dto';

@Injectable()
export class CommentsService {
  constructor(
    @InjectRepository(Comment) private commentsRepo: Repository<Comment>,
    private taskAccess: TaskAccessService,
  ) {}

  private toResponse(c: Comment) {
    return {
      id: c.id,
      taskId: c.taskId,
      body: c.body,
      author: { id: c.author.id, name: c.author.name },
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    };
  }

  private async findResponse(commentId: number) {
    const comment = await this.commentsRepo.findOne({
      where: { id: commentId },
      relations: { author: true },
    });
    if (!comment) throw new NotFoundException('Comment not found');
    return this.toResponse(comment);
  }

  private async loadOwnComment(commentId: number, userId: number) {
    const comment = await this.commentsRepo.findOne({
      where: { id: commentId },
    });
    if (!comment) throw new NotFoundException('Comment not found');

    try {
      await this.taskAccess.assertMember(comment.taskId, userId);
    } catch (err) {
      if (err instanceof NotFoundException)
        throw new NotFoundException('Comment not found');
      throw err;
    }

    if (comment.authorId !== userId) {
      throw new ForbiddenException('You can only modify your own comments');
    }
    return comment;
  }

  async create(taskId: number, userId: number, dto: CreateCommentDto) {
    await this.taskAccess.assertMember(taskId, userId);

    let newComment: Comment;
    try {
      newComment = await this.commentsRepo.save(
        this.commentsRepo.create({
          taskId,
          body: dto.body,
          authorId: userId,
        }),
      );
    } catch (err: any) {
      throw err;
    }

    return this.findResponse(newComment.id);
  }

  async list(taskId: number, userId: number, query: PaginationQueryDto) {
    await this.taskAccess.assertMember(taskId, userId);
    const { page, limit } = query;

    const [comments, count] = await this.commentsRepo.findAndCount({
      where: { taskId },
      relations: { author: true },
      order: { createdAt: 'DESC', id: 'ASC' },
      take: limit,
      skip: (page - 1) * limit,
    });

    return paginate(
      comments.map((c) => this.toResponse(c)),
      count,
      page,
      limit,
    );
  }

  async update(commentId: number, userId: number, dto: UpdateCommentDto) {
    await this.loadOwnComment(commentId, userId);
    await this.commentsRepo.update(commentId, { body: dto.body });
    return this.findResponse(commentId);
  }

  async remove(commentId: number, userId: number) {
    await this.loadOwnComment(commentId, userId);
    await this.commentsRepo.delete(commentId);
    return { message: 'Deleted Successfully' };
  }
}
