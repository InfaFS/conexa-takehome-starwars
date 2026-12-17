import { Module } from '@nestjs/common';
import { HolonetScheduler } from './holonet.scheduler.js';

@Module({ providers: [HolonetScheduler] })
export class HolonetModule {}
