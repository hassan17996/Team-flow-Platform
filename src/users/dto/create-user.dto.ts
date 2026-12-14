import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateUserDto {
  @ApiProperty({ example: 'hassan@gmail.com' })
  @IsEmail()
  @Transform(({value})=> typeof value === 'string' ? value.trim().toLowerCase() : value)
  email: string;
  
  @ApiProperty({ example: 'hassan sherif' })
  @IsString()
  @Transform(({value})=> typeof value === 'string' ? value.trim(): value)
  name: string;

  @ApiProperty({ example: 'StrongPass123', minLength: 8 })
  @IsString()
  @MinLength(8)
  @MaxLength(72) 
  password: string;
}
