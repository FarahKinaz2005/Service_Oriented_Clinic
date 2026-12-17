import {
  Body, Controller, Get, Param, ParseIntPipe, Patch, Post, Query, Req, Res, UseGuards, UseInterceptors,
} from '@nestjs/common';
import type { Response } from 'express';
import { Roles } from '../common/decorators/roles.decorator.js';
import { JwtAuthGuard, type JwtUser } from '../common/guards/jwt-auth.guard.js';
import { RolesGuard } from '../common/guards/roles.guard.js';
import { LoggingInterceptor } from '../common/interceptors/logging.interceptor.js';
import { ParseIdPipe } from '../common/pipes/parse-id.pipe.js';
import { AddMessageDto } from './dto/add-message.dto.js';
import { CreateTicketDto } from './dto/create-ticket.dto.js';
import { UpdateTicketStatusDto } from './dto/update-ticket-status.dto.js';
import { TicketsService } from './tickets.service.js';

type AuthedRequest = { user: JwtUser };

// CONTROLLER: routes only. All logic lives in TicketsService.
// Every ticket route needs a JWT: a patient sees only their own tickets, an admin sees all.
@Controller('tickets')
@UseInterceptors(LoggingInterceptor)
@UseGuards(JwtAuthGuard, RolesGuard)
export class TicketsController {
  constructor(private readonly tickets: TicketsService) {}

  @Post()
  @Roles('patient')
  create(@Body() dto: CreateTicketDto, @Req() req: AuthedRequest) {
    return this.tickets.create(dto, req.user);
  }

  // Patient: own tickets. Admin: every ticket, optional ?status=open
  @Get()
  @Roles('patient', 'admin')
  findAll(@Req() req: AuthedRequest, @Query('status') status?: string) {
    return this.tickets.findAll(req.user, status);
  }

  @Get(':id')
  @Roles('patient', 'admin')
  findOne(@Param('id', ParseIdPipe) id: number, @Req() req: AuthedRequest) {
    return this.tickets.findOneFor(id, req.user);
  }

  // REAL-TIME (HTTP long polling).
  // The request stays open until a message newer than ?after= arrives, the status changes, or ~25 s pass.
  @Get(':id/wait')
  @Roles('patient', 'admin')
  wait(
    @Param('id', ParseIdPipe) id: number,
    @Req() req: AuthedRequest,
    @Res({ passthrough: true }) res: Response,
    @Query('after', new ParseIntPipe({ optional: true })) after?: number,   // built-in pipe: ?after=x -> 400
    @Query('status') status?: string,
  ) {
    // Stop checking the database if the browser closes the tab or aborts the request.
    let clientGone = false;
    res.on('close', () => { if (!res.writableFinished) clientGone = true; });
    return this.tickets.waitForChanges(id, after ?? 0, status, req.user, () => clientGone);
  }

  @Post(':id/messages')
  @Roles('patient', 'admin')
  addMessage(@Param('id', ParseIdPipe) id: number, @Body() dto: AddMessageDto, @Req() req: AuthedRequest) {
    return this.tickets.addMessage(id, dto.text, req.user);
  }

  // Admin: any status. Patient: may only close their own ticket.
  @Patch(':id/status')
  @Roles('patient', 'admin')
  updateStatus(@Param('id', ParseIdPipe) id: number, @Body() dto: UpdateTicketStatusDto, @Req() req: AuthedRequest) {
    return this.tickets.updateStatus(id, dto.status, req.user);
  }
}
