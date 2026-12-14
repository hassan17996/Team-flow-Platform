import { Injectable } from '@nestjs/common';
import { CreateUserDto } from './dto/create-user.dto';
import { Repository } from 'typeorm';
import { User } from './entities/user.entity';
import { InjectRepository } from '@nestjs/typeorm';

@Injectable()
export class UsersService {
  constructor(@InjectRepository(User) private usersRepo: Repository<User>) {}

  create(createUserDto: CreateUserDto) {
    const user = this.usersRepo.create(createUserDto);
    return this.usersRepo.save(user);
  }

  findAll() {
    return this.usersRepo.find();
  }

  findById(id: number) {
    return this.usersRepo.findOne({ where: { id } });
  }

  findByEmail(email: string) {
    return this.usersRepo.findOne({ where: { email } });
  }

  // password has select:false in the entity
  findByEmailWithPassword(email: string) {
    return this.usersRepo
      .createQueryBuilder('user')
      .addSelect('user.password')
      .where('user.email = :email', { email })
      .getOne();
  }

  markVerified(id: number) {
    return this.usersRepo.update(id, { isVerified: true });
  }

  updatePassword(id: number, hashedPassword: string) {
    return this.usersRepo.update(id, { password: hashedPassword });
  }

  async updateProfile(id: number, data: { name?: string }) {
    if (data.name !== undefined)
      await this.usersRepo.update(id, { name: data.name });
    return this.findById(id);
  }
}
