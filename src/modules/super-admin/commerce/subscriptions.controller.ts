import { Controller, Get, Param, Query, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { CurrentUser, Permissions, Roles } from '../../../common/decorators/access.js';
import type { AuthenticatedUser } from '../../../types/auth.js';
import { SubscriptionsService } from './subscriptions.service.js';
import { CommerceResponse } from './commerce-api.js';
import { PlanParamsDto, SubscriptionQueryDto } from './dto/commerce-query.dto.js';
import {
  SubscriptionOverviewDto,
  SubscriptionPageDto,
  SubscriptionDetailDto,
} from './dto/commerce-response.dto.js';
@ApiTags('Super Admin subscriptions — nonproduction samples')
@ApiBearerAuth()
@Roles('SUPER_ADMIN')
@Permissions('platform.dashboard.read')
@Controller('super-admin/subscriptions')
export class SubscriptionsController {
  constructor(private readonly subscriptions: SubscriptionsService) {}
  @Get('overview')
  @CommerceResponse(
    SubscriptionOverviewDto,
    'Fixed reference KPIs and unavailable billing/editor capabilities.',
  )
  overview(@CurrentUser() user: AuthenticatedUser, @Req() req: Request) {
    return this.subscriptions.overview(user, String(req.id ?? ''));
  }
  @Get('plans')
  @CommerceResponse(
    SubscriptionPageDto,
    'Four sample plans with search, status, sorting and actual pagination.',
  )
  list(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Query() query: SubscriptionQueryDto,
  ) {
    return this.subscriptions.list(user, String(req.id ?? ''), query);
  }
  @Get('plans/:id')
  @CommerceResponse(
    SubscriptionDetailDto,
    'Known sample plan summary. Feature definitions and billing contracts have not been supplied.',
  )
  detail(
    @CurrentUser() user: AuthenticatedUser,
    @Req() req: Request,
    @Param() params: PlanParamsDto,
  ) {
    return this.subscriptions.detail(user, String(req.id ?? ''), params.id);
  }
}
