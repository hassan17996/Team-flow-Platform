import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { WorkspaceMember } from '../entities/workspace-member.entity';

// read the workspaceMember (membership) from req
export const CurrentMembership = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): WorkspaceMember => {
    return ctx.switchToHttp().getRequest().workspaceMember;
  },
);
