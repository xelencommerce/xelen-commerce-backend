import { Body, Controller, Get, Header, HttpCode, Param, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiBody, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CurrentUser, Permissions, Roles } from '../../../common/decorators/access.js';
import { ApiSuccess } from '../../../common/decorators/api-success.js';
import { paymentSections } from './payments.types.js';
import type { AuthenticatedUser } from '../../../types/auth.js';
import { PaymentsService } from './payments.service.js';
import {
  DailyReportQueryDto,
  ExtendedReportQueryDto,
  PaymentsQueryDto,
} from './dto/payments-query.dto.js';
import {
  DailyReportExportDto,
  ExtendedReportExportDto,
  DismissSampleFlagDto,
  SampleRecordActionDto,
  SampleRefundDto,
  SampleThresholdDto,
} from './dto/payments-action.dto.js';
import {
  SampleExtendedReportDto,
  SampleExtendedExportDto,
  SampleActionResponseDto,
  SampleArtifactDto,
  SampleCatalogDto,
  SampleDailyReportDto,
  SamplePaymentDetailDto,
  SamplePaymentPageDto,
  SampleRelatedPageDto,
  SampleReportCatalogDto,
  SampleReportExportDto,
  SampleRiskDetailDto,
  SampleRiskPageDto,
  SampleThresholdResponseDto,
} from './dto/payments-response.dto.js';
@ApiTags('Super Admin payments — nonproduction samples')
@ApiBearerAuth()
@Roles('SUPER_ADMIN')
@Permissions('platform.dashboard.read')
@Controller('super-admin/payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}
  @Get('catalog')
  @Header('Cache-Control', 'no-store')
  @ApiSuccess(SampleCatalogDto)
  @ApiOperation({
    summary:
      'Fixture version, counts and dropdown choices. Explicit nonproduction opt-in required.',
  })
  catalog(@CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.payments.catalog(user, String(req.id ?? ''));
  }
  @Get('records/:section')
  @ApiParam({ name: 'section', enum: [...paymentSections] })
  @Header('Cache-Control', 'no-store')
  @ApiSuccess(SamplePaymentPageDto)
  @ApiOperation({
    summary:
      'Paginated Figma samples. section: ledger, settlements, pending, refunds, chargebacks or failed. Monetary filters use integer cents.',
  })
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Param('section') section: string,
    @Query() query: PaymentsQueryDto,
  ) {
    return this.payments.list(user, String(req.id ?? ''), section, query);
  }
  @Get('records/:section/:id')
  @ApiParam({ name: 'section', enum: [...paymentSections] })
  @Header('Cache-Control', 'no-store')
  @ApiSuccess(SamplePaymentDetailDto)
  @ApiOperation({ summary: 'Known sample details only. Unavailable bank/order/fee data is null.' })
  detail(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Param('section') section: string,
    @Param('id') id: string,
  ) {
    return this.payments.detail(user, String(req.id ?? ''), section, id);
  }
  @Get('records/:section/:id/transactions')
  @ApiParam({ name: 'section', enum: [...paymentSections] })
  @Header('Cache-Control', 'no-store')
  @ApiSuccess(SampleRelatedPageDto)
  @ApiOperation({
    summary:
      'Itemised settlement samples; unavailable relations return available=false, not invented records.',
  })
  related(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Param('section') section: string,
    @Param('id') id: string,
    @Query() query: PaymentsQueryDto,
  ) {
    return this.payments.related(user, String(req.id ?? ''), section, id, query);
  }
  @Get('exports/:section')
  @ApiParam({ name: 'section', enum: [...paymentSections] })
  @Header('Cache-Control', 'no-store')
  @ApiSuccess(SampleArtifactDto)
  @ApiOperation({
    summary:
      'Attributed CSV content for all matching samples; pagination is deliberately ignored. Returned in the standard JSON envelope.',
  })
  exportList(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Param('section') section: string,
    @Query() query: PaymentsQueryDto,
  ) {
    return this.payments.exportRecords(user, String(req.id ?? ''), section, query);
  }
  @Get('exports/:section/:id')
  @ApiParam({ name: 'section', enum: [...paymentSections] })
  @Header('Cache-Control', 'no-store')
  @ApiSuccess(SampleArtifactDto)
  @ApiOperation({
    summary: 'CSV content for one known sample. PDF uses the detail render model on the client.',
  })
  exportRecord(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Param('section') section: string,
    @Param('id') id: string,
    @Query() query: PaymentsQueryDto,
  ) {
    return this.payments.exportRecords(user, String(req.id ?? ''), section, query, id);
  }
  @Get('pending/alert-threshold')
  @Header('Cache-Control', 'no-store')
  @ApiSuccess(SampleThresholdResponseDto)
  threshold(@CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.payments.threshold(user, String(req.id ?? ''));
  }
  @Get('risk-flags')
  @Header('Cache-Control', 'no-store')
  @ApiSuccess(SampleRiskPageDto)
  @ApiOperation({
    summary:
      'Sample risk flags and summary; supports merchant, severity, type, status and UTC date filtering.',
  })
  risks(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Query() query: PaymentsQueryDto,
  ) {
    return this.payments.risks(user, String(req.id ?? ''), query);
  }
  @Get('risk-flags/:id')
  @Header('Cache-Control', 'no-store')
  @ApiSuccess(SampleRiskDetailDto)
  risk(@CurrentUser() user: AuthenticatedUser, @Req() req: Request, @Param('id') id: string) {
    return this.payments.riskDetail(user, String(req.id ?? ''), id);
  }
  @Get('risk-flags/:id/transactions')
  @Header('Cache-Control', 'no-store')
  @ApiSuccess(SampleRelatedPageDto)
  riskRelated(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Param('id') id: string,
    @Query() query: PaymentsQueryDto,
  ) {
    return this.payments.riskRelated(user, String(req.id ?? ''), id, query);
  }
  @Get('reports')
  @Header('Cache-Control', 'no-store')
  @ApiSuccess(SampleReportCatalogDto)
  @ApiOperation({
    summary: 'All five approved reference report choices, with fixed nonproduction sample figures.',
  })
  reports(@CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.payments.reports(user, String(req.id ?? ''));
  }
  @Get('reports/daily')
  @Header('Cache-Control', 'no-store')
  @ApiSuccess(SampleDailyReportDto)
  @ApiOperation({
    summary:
      'Daily Figma figures stay fixed when selected date changes. Unlabelled hourly counts remain null.',
  })
  daily(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Query() query: DailyReportQueryDto,
  ) {
    return this.payments.dailyReport(user, String(req.id ?? ''), query.date);
  }
  @Post('reports/daily/export')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiSuccess(SampleReportExportDto)
  @ApiOperation({
    summary: 'CSV content or client-print model. No PDF renderer, email or report job is invoked.',
  })
  reportExport(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Body() value: DailyReportExportDto,
  ) {
    return this.payments.reportExport(user, String(req.id ?? ''), value);
  }
  @Post('sample-actions/records/:section/:id')
  @ApiParam({ name: 'section', enum: [...paymentSections] })
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiSuccess(SampleActionResponseDto)
  @ApiOperation({
    summary:
      'Validate a flag/remove/retry/cancel-retry preview. Stateless: applied=false; source records never change.',
  })
  recordAction(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Param('section') section: string,
    @Param('id') id: string,
    @Body() value: SampleRecordActionDto,
  ) {
    return this.payments.previewRecord(user, String(req.id ?? ''), section, id, value);
  }
  @Post('sample-actions/risk-flags/:id/dismiss')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiSuccess(SampleActionResponseDto)
  @ApiOperation({
    summary: 'Validate dismissal reason; no compliance record is changed and reason is not stored.',
  })
  dismiss(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Param('id') id: string,
    @Body() value: DismissSampleFlagDto,
  ) {
    return this.payments.previewDismiss(user, String(req.id ?? ''), id, value);
  }
  @Post('sample-actions/risk-flags/:id/remove')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiSuccess(SampleActionResponseDto)
  @ApiBody({
    required: false,
    schema: { type: 'object', additionalProperties: false, maxProperties: 0 },
  })
  removeFlag(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Param('id') id: string,
    @Body() body: unknown,
  ) {
    return this.payments.previewRemoveFlag(user, String(req.id ?? ''), id, body);
  }
  @Post('sample-actions/alert-threshold')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiSuccess(SampleActionResponseDto)
  @ApiOperation({
    summary:
      'Validate all/selected sample thresholds. Zero disables automatic flags. No setting is persisted.',
  })
  previewThreshold(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Body() value: SampleThresholdDto,
  ) {
    return this.payments.previewThreshold(user, String(req.id ?? ''), value);
  }
  @Post('sample-actions/refunds')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiSuccess(SampleActionResponseDto)
  @ApiOperation({
    summary: 'Validate supplied settlement/item/reason references without issuing a refund.',
  })
  refund(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Body() value: SampleRefundDto,
  ) {
    return this.payments.previewRefund(user, String(req.id ?? ''), value);
  }
  @Get('reports/:kind')
  @Header('Cache-Control', 'no-store')
  @ApiParam({ name: 'kind', enum: ['weekly', 'monthly', 'settlement', 'profitability'] })
  @ApiSuccess(SampleExtendedReportDto)
  @ApiOperation({
    summary:
      'Fixed reference report with validated UTC selection and paginated sample tables. No financial calculations.',
  })
  extendedReport(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Param('kind') kind: string,
    @Query() query: ExtendedReportQueryDto,
  ) {
    return this.payments.extendedReport(user, String(req.id ?? ''), kind, query);
  }
  @Post('reports/:kind/export')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @ApiParam({ name: 'kind', enum: ['weekly', 'monthly', 'settlement', 'profitability'] })
  @ApiSuccess(SampleExtendedExportDto)
  @ApiOperation({
    summary:
      'Selected sample sections and merchants as CSV or print model. No email delivery, report job or financial writes.',
  })
  extendedExport(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Param('kind') kind: string,
    @Body() value: ExtendedReportExportDto,
  ) {
    return this.payments.extendedExport(user, String(req.id ?? ''), kind, value);
  }
}
