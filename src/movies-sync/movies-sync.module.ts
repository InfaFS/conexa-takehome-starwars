import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { MovieEntity } from '../movies/movie.entity.js';
import { MoviesModule } from '../movies/movies.module.js';
import { SwapiModule } from '../swapi/swapi.module.js';
import { MoviesSyncController } from './movies-sync.controller.js';
import { MoviesSyncRepository } from './movies-sync.repository.js';
import { MoviesSyncScheduler } from './movies-sync.scheduler.js';
import { MoviesSyncService } from './movies-sync.service.js';

@Module({
  imports: [TypeOrmModule.forFeature([MovieEntity]), MoviesModule, SwapiModule],
  controllers: [MoviesSyncController],
  providers: [MoviesSyncRepository, MoviesSyncService, MoviesSyncScheduler],
})
export class MoviesSyncModule {}
