import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn, UpdateDateColumn } from "typeorm";

@Entity('users') // refer to users table in db
export class User {
    @PrimaryGeneratedColumn()
    id: number;

    @Column({type: 'varchar' , length : 100})
    name: string
    
    @Column({type: 'varchar', length: 255, unique: true})
    email: string

    @Column({type: 'varchar', length: 255, select: false})
    password: string

    @Column({ name: 'is_verified', type: 'boolean', default: false })
    isVerified: boolean

    @CreateDateColumn({ name: 'created_at', type: 'timestamptz'})
    createdAt: Date

    @UpdateDateColumn({name: 'updatted_at', type: 'timestamptz'})
    updatedAt: Date
}
