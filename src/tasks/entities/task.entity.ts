import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { TaskPriority, TaskStatus } from '../../common/enums';
import { Project } from '../../projects/entities/project.entity';
import { User } from '../../users/entities/user.entity';
import { Comment } from '../../comments/entities/comment.entity';

@Entity('tasks')
@Index('IDX_tasks_project_status', ['projectId', 'status'])
@Index('IDX_tasks_project', ['projectId'])
@Index('IDX_tasks_assignee', ['assigneeId'])
export class Task {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 200 })
  title: string;

  @Column({ type: 'text', nullable: true})
  description: string | null;

  @Column({type: 'enum', enum: TaskStatus ,enumName: 'Task_status', default: TaskStatus.TODO})
  status: TaskStatus

  @Column({type: 'enum', enum: TaskPriority ,enumName: 'Task_priority', default: TaskPriority.MEDIUM})
  priority: TaskPriority


  @Column({type: 'date', name: 'due_date', nullable: true})
  dueDate: string | null

  @Column({type: 'int', name: 'project_id'})
  projectId: number

  @ManyToOne(()=> Project, (project)=> project.tasks, {onDelete: 'CASCADE', onUpdate: 'CASCADE'})
  @JoinColumn({name: 'project_id'})
  project: Project

  @Column({type: 'int', name: 'created_by_id'})
  createdById: number

  @ManyToOne(()=> User, {onDelete: 'RESTRICT', onUpdate: 'CASCADE'})
  @JoinColumn({name: 'created_by_id'})
  createdBy: User

  @Column({ name: 'assignee_id', type: 'int', nullable: true })
  assigneeId: number | null;

  @ManyToOne(() => User, { nullable: true, onDelete: 'SET NULL', onUpdate: 'CASCADE' })
  @JoinColumn({ name: 'assignee_id' })
  assignee: User | null;

  @OneToMany(() => Comment, (comment) => comment.task)
  comments: Comment[];

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatted_at', type: 'timestamptz' })
  updatedAt: Date;
}
