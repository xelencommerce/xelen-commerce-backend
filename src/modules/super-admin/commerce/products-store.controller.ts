import { Body, Controller, Get, HttpCode, Param, Post, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CurrentUser, Permissions, Roles } from '../../../common/decorators/access.js';
import type { AuthenticatedUser } from '../../../types/auth.js';
import { ProductsStoreService } from './products-store.service.js';
import { CommerceResponse } from './commerce-api.js';
import {
  StoreParamsDto,
  StoreSectionParamsDto,
  StoreRecordParamsDto,
  StoreEntityParamsDto,
  StoreQueryDto,
  StoreDetailQueryDto,
  StoreHistoryQueryDto,
  StoreConversationQueryDto,
  StoreExportQueryDto,
  CommercePageDto,
  CustomerPurchasesQueryDto,
} from './dto/commerce-query.dto.js';
import {
  StockPreviewDto,
  ReturnPreviewDto,
  TextPreviewDto,
  SegmentsPreviewDto,
  RemovePreviewDto,
} from './dto/commerce-actions.dto.js';
import {
  CommerceCatalogDto,
  StoreOverviewDto,
  StoreFilterOptionsDto,
  StorePageDto,
  StoreDetailDto,
  StoreHistoryPageDto,
  CustomerPurchasePageDto,
  CustomerNotesPageDto,
  CustomerConversationDto,
  StoreSegmentsDto,
  CommercePreviewDto,
  StoreArtifactDto,
} from './dto/commerce-response.dto.js';
@ApiTags('Super Admin Products & Store — nonproduction samples')
@ApiBearerAuth()
@Roles('SUPER_ADMIN')
@Permissions('platform.dashboard.read')
@Controller('super-admin/products-store')
export class ProductsStoreController {
  constructor(private readonly products: ProductsStoreService) {}
  @Get('catalog')
  @CommerceResponse(
    CommerceCatalogDto,
    'Sample store catalog, supported fields and capabilities. Explicit nonproduction opt-in required.',
  )
  catalog(@CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.products.catalog(user, String(req.id ?? ''));
  }
  @Get('stores/:storeId/overview')
  @CommerceResponse(
    StoreOverviewDto,
    'Fixed Figma KPI cards and actual sample-list counts for the selected store. Never real merchant data.',
  )
  overview(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Param() params: StoreParamsDto,
  ) {
    return this.products.overview(user, String(req.id ?? ''), params.storeId);
  }
  @Get('stores/:storeId/filter-options/:section')
  @CommerceResponse(
    StoreFilterOptionsDto,
    'Section-specific dropdown values and supported ranges. Monetary inputs use cents; inventory uses whole units.',
  )
  filters(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Param() params: StoreSectionParamsDto,
  ) {
    return this.products.filterOptions(user, String(req.id ?? ''), params.storeId, params.section);
  }
  @Get('stores/:storeId/records/:section')
  @CommerceResponse(
    StorePageDto,
    'Search, validated filters, stable sorting and pagination over the selected sample store only.',
  )
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Param() params: StoreSectionParamsDto,
    @Query() query: StoreQueryDto,
  ) {
    return this.products.list(user, String(req.id ?? ''), params.storeId, params.section, query);
  }
  @Get('stores/:storeId/records/:section/:id')
  @CommerceResponse(
    StoreDetailDto,
    'Record-specific reference details. Other records never inherit the supplied headphone/order/return/Sarah profile.',
  )
  detail(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Param() params: StoreRecordParamsDto,
    @Query() query: StoreDetailQueryDto,
  ) {
    return this.products.detail(
      user,
      String(req.id ?? ''),
      params.storeId,
      params.section,
      params.id,
      query,
    );
  }
  @Get('stores/:storeId/records/:section/:id/history')
  @CommerceResponse(
    StoreHistoryPageDto,
    'Catalogue pricing or inventory history. Only supplied entries; no fabricated history to match illustrated page totals.',
  )
  history(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Param() params: StoreRecordParamsDto,
    @Query() query: StoreHistoryQueryDto,
  ) {
    return this.products.history(
      user,
      String(req.id ?? ''),
      params.storeId,
      params.section,
      params.id,
      query,
    );
  }
  @Get('stores/:storeId/customers/:id/purchases')
  @CommerceResponse(
    CustomerPurchasePageDto,
    'Five supplied Sarah orders with actual pagination; the independent reference summary reports twelve.',
  )
  purchases(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Param() params: StoreEntityParamsDto,
    @Query() query: CustomerPurchasesQueryDto,
  ) {
    return this.products.purchases(user, String(req.id ?? ''), params.storeId, params.id, query);
  }
  @Get('stores/:storeId/customers/:id/notes')
  @CommerceResponse(
    CustomerNotesPageDto,
    'Supplied reference notes only. Previewed notes are not persisted.',
  )
  notes(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Param() params: StoreEntityParamsDto,
    @Query() query: CommercePageDto,
  ) {
    return this.products.notes(user, String(req.id ?? ''), params.storeId, params.id, query);
  }
  @Get('stores/:storeId/customers/:id/conversation')
  @CommerceResponse(
    CustomerConversationDto,
    'Sample messages or internal notes; deliveryAvailable=false. No social provider integration.',
  )
  conversation(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Param() params: StoreEntityParamsDto,
    @Query() query: StoreConversationQueryDto,
  ) {
    return this.products.conversation(user, String(req.id ?? ''), params.storeId, params.id, query);
  }
  @Get('stores/:storeId/segments')
  @CommerceResponse(
    StoreSegmentsDto,
    'No persistent segment definitions exist; the frontend currently owns its per-visit draft.',
  )
  segments(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Param() params: StoreParamsDto,
  ) {
    return this.products.segments(user, String(req.id ?? ''), params.storeId);
  }
  @Get('stores/:storeId/orders/:id/export')
  @CommerceResponse(
    StoreArtifactDto,
    'Attributed CSV content or labelled client-print model. No binary PDF, email, billing or export job.',
  )
  exportOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Param() params: StoreEntityParamsDto,
    @Query() query: StoreExportQueryDto,
  ) {
    return this.products.exportOrder(user, String(req.id ?? ''), params.storeId, params.id, query);
  }
  @Post('stores/:storeId/sample-actions/inventory/:id/adjust')
  @HttpCode(200)
  @CommerceResponse(
    CommercePreviewDto,
    'Validate stock values/reason and compute available units. applied=false; inventory remains unchanged.',
  )
  adjust(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Param() params: StoreEntityParamsDto,
    @Body() body: StockPreviewDto,
  ) {
    return this.products.adjust(user, String(req.id ?? ''), params.storeId, params.id, body);
  }
  @Post('stores/:storeId/sample-actions/returns/:id/review')
  @HttpCode(200)
  @CommerceResponse(
    CommercePreviewDto,
    'Validate a pending sample return decision. No refund, label, notification or return state is written.',
  )
  reviewReturn(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Param() params: StoreEntityParamsDto,
    @Body() body: ReturnPreviewDto,
  ) {
    return this.products.reviewReturn(user, String(req.id ?? ''), params.storeId, params.id, body);
  }
  @Post('stores/:storeId/sample-actions/records/:section/:id/remove')
  @HttpCode(200)
  @CommerceResponse(
    CommercePreviewDto,
    'Validate local removal intent. No business record is deleted. Inventory removal is unsupported.',
  )
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Param() params: StoreRecordParamsDto,
    @Body() body: RemovePreviewDto,
  ) {
    return this.products.remove(
      user,
      String(req.id ?? ''),
      params.storeId,
      params.section,
      params.id,
      body.action,
    );
  }
  @Post('stores/:storeId/sample-actions/customers/:id/notes')
  @HttpCode(200)
  @CommerceResponse(
    CommercePreviewDto,
    'Validate note content without storing or returning the message payload.',
  )
  notePreview(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Param() params: StoreEntityParamsDto,
    @Body() body: TextPreviewDto,
  ) {
    return this.products.notePreview(user, String(req.id ?? ''), params.storeId, params.id, body);
  }
  @Post('stores/:storeId/sample-actions/customers/:id/messages')
  @HttpCode(200)
  @CommerceResponse(
    CommercePreviewDto,
    'Validate a sample reply without sending anything. deliveryAttempted=false; no social integration.',
  )
  messagePreview(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Param() params: StoreEntityParamsDto,
    @Body() body: TextPreviewDto,
  ) {
    return this.products.conversationPreview(
      user,
      String(req.id ?? ''),
      params.storeId,
      params.id,
      body,
      'message',
    );
  }
  @Post('stores/:storeId/sample-actions/customers/:id/internal-notes')
  @HttpCode(200)
  @CommerceResponse(
    CommercePreviewDto,
    'Validate sample conversation-note text; no note is stored.',
  )
  internalNotePreview(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Param() params: StoreEntityParamsDto,
    @Body() body: TextPreviewDto,
  ) {
    return this.products.conversationPreview(
      user,
      String(req.id ?? ''),
      params.storeId,
      params.id,
      body,
      'internal-note',
    );
  }
  @Post('stores/:storeId/sample-actions/segments')
  @HttpCode(200)
  @CommerceResponse(
    CommercePreviewDto,
    'Validate unique sample definitions and compute supported counts. Category counts are null; no segments or tags are saved.',
  )
  segmentPreview(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Param() params: StoreParamsDto,
    @Body() body: SegmentsPreviewDto,
  ) {
    return this.products.previewSegments(user, String(req.id ?? ''), params.storeId, body);
  }
}
