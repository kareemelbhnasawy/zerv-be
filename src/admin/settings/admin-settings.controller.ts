import { Controller, Get, Patch, Body, UseGuards, Req } from '@nestjs/common';
import { AdminSettingsService } from './admin-settings.service';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiBody } from '@nestjs/swagger';
import { AuthGuard } from '@nestjs/passport';
import { RolesGuard } from 'src/auth/helper/roles.guard';
import { Roles } from 'src/auth/helper/roles.decorator';

@ApiBearerAuth('jwt')
@UseGuards(AuthGuard('jwt'), RolesGuard)
@Roles('ADMIN')
@ApiTags('Admin - Settings')
@Controller('admin/settings')
export class AdminSettingsController {
  constructor(private readonly settingsService: AdminSettingsService) {}

  @Get()
  @ApiOperation({ summary: 'Get business settings' })
  getSettings(@Req() req) {
    return this.settingsService.getSettings(req.user);
  }

  @Patch()
  @ApiOperation({ summary: 'Update business settings' })
  updateSettings(@Body() body: any, @Req() req) {
    return this.settingsService.upsertSettings(req.user, body);
  }

  @Patch('scheduling')
  @ApiOperation({ summary: 'Update scheduling settings' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        defaultBookingDuration: { type: 'number', example: 60 },
        allowWalkIns: { type: 'boolean', example: true },
        bufferTimeBetweenBookings: { type: 'number', example: 15 },
        allowOverbooking: { type: 'boolean', example: false },
        overbookingPercentage: { type: 'number', example: 10 },
        overbookingType: { type: 'string', enum: ['percentage', 'fixed'] },
        overbookingFixedCount: { type: 'number', example: 2 },
        enableWaitlist: { type: 'boolean', example: false },
      },
    },
  })
  updateSchedulingSettings(@Body() body: any, @Req() req) {
    return this.settingsService.updateSchedulingSettings(req.user, body);
  }

  @Patch('booking-policies')
  @ApiOperation({ summary: 'Update booking policies settings' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        autoConfirmation: { type: 'boolean', example: false },
        bookingLeadTime: { type: 'number', example: 2 },
        maxAdvanceBooking: { type: 'number', example: 90 },
        noShowPolicy: {
          type: 'object',
          properties: {
            restrictFutureBookings: { type: 'boolean', example: true },
            restrictAfterCount: { type: 'number', minimum: 1, example: 3 },
          },
        },
      },
    },
  })
  updateBookingPolicies(@Body() body: any, @Req() req) {
    return this.settingsService.updateBookingPolicies(req.user, body);
  }

  @Patch('notifications')
  @ApiOperation({
    summary: 'Update notification settings',
    description:
      'When cancellationAlert.push is true, booking cancellations trigger push notifications for customer and business recipients (if push tokens exist).',
  })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        newBookingAlert: {
          type: 'object',
          properties: {
            email: { type: 'boolean', example: true },
            sms: { type: 'boolean', example: false },
            push: { type: 'boolean', example: true },
          },
        },
        cancellationAlert: {
          type: 'object',
          properties: {
            email: { type: 'boolean', example: true },
            sms: { type: 'boolean', example: true },
            push: { type: 'boolean', example: false },
          },
        },
        customerReminders: {
          type: 'object',
          properties: {
            enabled: { type: 'boolean', example: true },
            beforeHours: {
              type: 'array',
              items: { type: 'number' },
              example: [24, 2],
            },
          },
        },
        staffNotifications: { type: 'boolean', example: true },
        dailyDigest: {
          type: 'object',
          properties: {
            enabled: { type: 'boolean', example: true },
            time: { type: 'string', example: '08:30' },
            recipients: {
              type: 'array',
              items: { type: 'string' },
              example: ['ops@example.com'],
            },
          },
        },
      },
    },
  })
  updateNotificationSettings(@Body() body: any, @Req() req) {
    return this.settingsService.updateNotificationSettings(req.user, body);
  }

  @Patch('payment')
  @ApiOperation({ summary: 'Update payment settings' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        requireDeposit: { type: 'boolean', example: true },
        depositPercentage: { type: 'number', minimum: 0, maximum: 100, example: 25 },
        acceptedPaymentMethods: {
          type: 'array',
          items: {
            type: 'string',
            enum: ['cash', 'card', 'bank_transfer', 'digital_wallet'],
          },
          example: ['cash', 'card', 'bank_transfer'],
        },
        taxRate: { type: 'number', minimum: 0, maximum: 100, example: 15 },
        taxInclusive: { type: 'boolean', example: false },
      },
    },
  })
  updatePaymentSettings(@Body() body: any, @Req() req) {
    return this.settingsService.updatePaymentSettings(req.user, body);
  }

  @Patch('calendar')
  @ApiOperation({ summary: 'Update calendar settings' })
  updateCalendarSettings(@Body() body: any, @Req() req) {
    return this.settingsService.updateCalendarSettings(req.user, body);
  }

  @Patch('branding')
  @ApiOperation({ summary: 'Update branding settings' })
  updateBrandingSettings(@Body() body: any, @Req() req) {
    return this.settingsService.updateBrandingSettings(req.user, body);
  }

  @Patch('customer')
  @ApiOperation({ summary: 'Update customer settings' })
  updateCustomerSettings(@Body() body: any, @Req() req) {
    return this.settingsService.updateCustomerSettings(req.user, body);
  }
}
