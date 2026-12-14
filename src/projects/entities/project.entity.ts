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
import { Workspace } from '../../workspaces/entities/workspace.entity';
import { Task } from '../../tasks/entities/task.entity';

@Entity('projects')
@Index('IDX_projects_workspace', ['workspaceId'])
export class Project {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ type: 'varchar', length: 150 })
  name: string;

  @Column({ type: 'text', nullable: true})
  description: string| null;

  @Column({name: 'workspace_id', type: 'int'})
  workspaceId: number

  @ManyToOne(()=> Workspace, (workspace)=> workspace.projects, {onDelete: 'CASCADE', onUpdate: 'CASCADE'})
  @JoinColumn({name: 'workspace_id'})
  workspace: Workspace

  @OneToMany(()=> Task, (task)=>task.project)
  tasks: Task[]

  @Column({name: 'start_date', type: 'date', nullable: true})
  startDate: string | null

  @Column({name: 'due_date', type: 'date', nullable: true})
  dueDate: string | null

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updatted_at', type: 'timestamptz' })
  updatedAt: Date;
}
