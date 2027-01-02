import { Module } from '@nestjs/common';
import { ProjectsModule } from '../projects/projects.module.js';
import { DocumentImagesController } from './document-images.controller.js';
import { DocumentsController } from './documents.controller.js';
import { DocumentsRepository } from './documents.repository.js';
import { DocumentsService } from './documents.service.js';

@Module({
  imports: [ProjectsModule],
  controllers: [DocumentsController, DocumentImagesController],
  providers: [DocumentsRepository, DocumentsService],
  exports: [DocumentsService],
})
export class DocumentsModule {}
