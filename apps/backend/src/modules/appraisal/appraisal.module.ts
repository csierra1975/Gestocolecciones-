import { Module } from '@nestjs/common';
import { CLOCK, type Clock } from '../../shared-kernel/application/ports/clock.js';
import { CollectionsModule, GetCollection, ListItems } from '../collections/index.js';
import { GenerateAppraisal } from './application/generate-appraisal.use-case.js';
import {
  APPRAISAL_SOURCE,
  REPORT_RENDERER,
  type AppraisalSource,
  type ReportRenderer,
} from './application/ports/ports.js';
import { CollectionsAppraisalSource } from './infrastructure/appraisal-adapters.js';
import { PdfKitReportRenderer } from './infrastructure/pdfkit-report-renderer.js';
import { AppraisalController } from './interface/appraisal.controller.js';

/** Informe en PDF de una colección, para un seguro o una venta (ADR 053). */
@Module({
  imports: [CollectionsModule],
  controllers: [AppraisalController],
  providers: [
    {
      provide: APPRAISAL_SOURCE,
      inject: [GetCollection, ListItems],
      useFactory: (getCollection: GetCollection, listItems: ListItems) =>
        new CollectionsAppraisalSource(getCollection, listItems),
    },
    { provide: REPORT_RENDERER, useFactory: () => new PdfKitReportRenderer() },
    {
      provide: GenerateAppraisal,
      inject: [APPRAISAL_SOURCE, REPORT_RENDERER, CLOCK],
      useFactory: (source: AppraisalSource, renderer: ReportRenderer, clock: Clock) =>
        new GenerateAppraisal(source, renderer, clock),
    },
  ],
})
export class AppraisalModule {}
