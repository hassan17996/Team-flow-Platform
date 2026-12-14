import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtPayload } from '../auth.types';
import { JwtService } from '@nestjs/jwt';
import { UsersService } from '../../users/users.service';


// extract token from headers 
// verify it 
// extract the data from the token (sub include id)
// put the user info into the request 
// so decorator will access it easily

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private jwtService: JwtService,
    private usersService: UsersService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const authHeader = request.headers['authorization'];

    if (typeof authHeader !== 'string') throw new UnauthorizedException('Authentication required');
    if (!authHeader || !authHeader.startsWith('Bearer '))
      throw new UnauthorizedException('Authentication required');

    const [type, token] = authHeader.split(' ');
    if (!token) throw new UnauthorizedException('Missing access token');

    let payload: JwtPayload;
    try {
      payload = await this.jwtService.verifyAsync<JwtPayload>(token, {algorithms: ['HS256']});
    } catch (err: any) {
      throw new UnauthorizedException('Invalid or expired access token');
    }

    const user = await this.usersService.findById(payload.sub);
    if (!user || !user.isVerified)
      throw new UnauthorizedException('Invalid or expired access token');

    request.currentUser = { id: user.id, email: user.email, name: user.name };
    return true;
  }
}
