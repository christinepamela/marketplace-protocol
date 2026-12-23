/**
 * Error Handling System
 * Path: src/api/core/errors.ts
 * 
 * Defines standard error types and response formats
 * Provides consistent error codes across all API endpoints
 */

import { OrderPaymentError } from '../../core/layer2-transaction/order.service';
import { ShipmentForbiddenError } from '../../core/layer3-logistics/tracking.service';
import { DisputeError } from '../../core/layer4-trust/dispute.service';
import { QuoteError } from '../../core/layer3-logistics/quote.service';

// Standard error codes
export enum ErrorCode {
  // Authentication & Authorization
  UNAUTHORIZED = 'UNAUTHORIZED',
  INVALID_TOKEN = 'INVALID_TOKEN',
  TOKEN_EXPIRED = 'TOKEN_EXPIRED',
  INVALID_API_KEY = 'INVALID_API_KEY',
  INSUFFICIENT_PERMISSIONS = 'INSUFFICIENT_PERMISSIONS',
  FORBIDDEN = 'FORBIDDEN',
  
  // Validation
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  INVALID_INPUT = 'INVALID_INPUT',
  MISSING_REQUIRED_FIELD = 'MISSING_REQUIRED_FIELD',
  INVALID_ORDER_STATUS = 'INVALID_ORDER_STATUS',
  
  // Resources
  NOT_FOUND = 'NOT_FOUND',
  ALREADY_EXISTS = 'ALREADY_EXISTS',
  CONFLICT = 'CONFLICT',
  ORDER_NOT_FOUND = 'ORDER_NOT_FOUND',
  
  // Business Logic - Orders
  INVALID_STATUS = 'INVALID_STATUS',
  INSUFFICIENT_BALANCE = 'INSUFFICIENT_BALANCE',
  ESCROW_ALREADY_RELEASED = 'ESCROW_ALREADY_RELEASED',
  ORDER_NOT_PAID = 'ORDER_NOT_PAID',
  
  // Business Logic - Disputes
  DISPUTE_ALREADY_EXISTS = 'DISPUTE_ALREADY_EXISTS',
  DISPUTE_NOT_FOUND = 'DISPUTE_NOT_FOUND',
  DISPUTE_WINDOW_EXPIRED = 'DISPUTE_WINDOW_EXPIRED',
  
  // Business Logic - Ratings
  ALREADY_RATED = 'ALREADY_RATED',
  RATING_NOT_ALLOWED = 'RATING_NOT_ALLOWED',
  
  // Rate Limiting
  RATE_LIMIT_EXCEEDED = 'RATE_LIMIT_EXCEEDED',
  
  // External Services
  PAYMENT_FAILED = 'PAYMENT_FAILED',
  BLOCKCHAIN_ERROR = 'BLOCKCHAIN_ERROR',
  EXTERNAL_SERVICE_ERROR = 'EXTERNAL_SERVICE_ERROR',
  
  // Server
  INTERNAL_ERROR = 'INTERNAL_ERROR',
  DATABASE_ERROR = 'DATABASE_ERROR',
  SERVICE_UNAVAILABLE = 'SERVICE_UNAVAILABLE',
}

// HTTP status code mapping
export const ERROR_STATUS_MAP: Record<ErrorCode, number> = {
  // 401 Unauthorized
  [ErrorCode.UNAUTHORIZED]: 401,
  [ErrorCode.INVALID_TOKEN]: 401,
  [ErrorCode.TOKEN_EXPIRED]: 401,
  [ErrorCode.INVALID_API_KEY]: 401,
  [ErrorCode.INSUFFICIENT_PERMISSIONS]: 403,
  
  // 403 Forbidden
  [ErrorCode.FORBIDDEN]: 403,
  
  // 400 Bad Request
  [ErrorCode.VALIDATION_ERROR]: 400,
  [ErrorCode.INVALID_INPUT]: 400,
  [ErrorCode.MISSING_REQUIRED_FIELD]: 400,
  [ErrorCode.INVALID_ORDER_STATUS]: 400,
  [ErrorCode.INSUFFICIENT_BALANCE]: 400,
  [ErrorCode.ESCROW_ALREADY_RELEASED]: 400,
  [ErrorCode.ORDER_NOT_PAID]: 400,
  [ErrorCode.DISPUTE_WINDOW_EXPIRED]: 400,
  [ErrorCode.RATING_NOT_ALLOWED]: 400,
  
  // 404 Not Found
  [ErrorCode.NOT_FOUND]: 404,
  [ErrorCode.ORDER_NOT_FOUND]: 404,
  [ErrorCode.DISPUTE_NOT_FOUND]: 404,
  
  // 409 Conflict
  [ErrorCode.ALREADY_EXISTS]: 409,
  [ErrorCode.CONFLICT]: 409,
  [ErrorCode.DISPUTE_ALREADY_EXISTS]: 409,
  [ErrorCode.ALREADY_RATED]: 409,
  
  // 429 Too Many Requests
  [ErrorCode.RATE_LIMIT_EXCEEDED]: 429,
  
  // 502 Bad Gateway
  [ErrorCode.PAYMENT_FAILED]: 502,
  [ErrorCode.BLOCKCHAIN_ERROR]: 502,
  [ErrorCode.EXTERNAL_SERVICE_ERROR]: 502,
  
  // 500 Internal Server Error
  [ErrorCode.INTERNAL_ERROR]: 500,
  [ErrorCode.DATABASE_ERROR]: 500,
  [ErrorCode.INVALID_STATUS]: 500,
  
  // 503 Service Unavailable
  [ErrorCode.SERVICE_UNAVAILABLE]: 503,
};

// Error response format
export interface ErrorResponse {
  error: {
    code: ErrorCode;
    message: string;
    details?: Record<string, any>;
    timestamp?: string;
    requestId?: string;
  };
}

// Base API Error class
export class ApiError extends Error {
  public readonly code: ErrorCode;
  public readonly statusCode: number;
  public readonly details?: Record<string, any>;
  public readonly isOperational: boolean;
  
  constructor(
    code: ErrorCode,
    message: string,
    details?: Record<string, any>,
    isOperational = true
  ) {
    super(message);
    
    this.name = this.constructor.name;
    this.code = code;
    this.statusCode = ERROR_STATUS_MAP[code] || 500;
    this.details = details;
    this.isOperational = isOperational;
    
    Error.captureStackTrace(this, this.constructor);
  }
  
  toJSON(): ErrorResponse {
    return {
      error: {
        code: this.code,
        message: this.message,
        details: this.details,
        timestamp: new Date().toISOString(),
      }
    };
  }
}

// Specific error classes for common cases
export class UnauthorizedError extends ApiError {
  constructor(message = 'Authentication required', details?: Record<string, any>) {
    super(ErrorCode.UNAUTHORIZED, message, details);
  }
}

export class ValidationError extends ApiError {
  constructor(message: string, details?: Record<string, any>) {
    super(ErrorCode.VALIDATION_ERROR, message, details);
  }
}

export class NotFoundError extends ApiError {
  constructor(resource: string, id?: string) {
    const message = id 
      ? `${resource} with ID '${id}' not found`
      : `${resource} not found`;
    super(ErrorCode.NOT_FOUND, message, { resource, id });
  }
}

export class ConflictError extends ApiError {
  constructor(message: string, details?: Record<string, any>) {
    super(ErrorCode.CONFLICT, message, details);
  }
}

export class RateLimitError extends ApiError {
  constructor(retryAfter?: number) {
    super(
      ErrorCode.RATE_LIMIT_EXCEEDED,
      'Rate limit exceeded. Please try again later.',
      { retryAfter }
    );
  }
}

export class InternalError extends ApiError {
  constructor(message = 'An internal error occurred', details?: Record<string, any>) {
    super(ErrorCode.INTERNAL_ERROR, message, details, false);
  }
}

// Helper function to check if error is operational
export function isOperationalError(error: Error): boolean {
  if (error instanceof ApiError) {
    return error.isOperational;
  }
  return false;
}

// Helper to convert unknown errors to ApiError
export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) {
    return error;
  }
  
  if (error instanceof Error) {
    return new InternalError(error.message, { originalError: error.name });
  }
  
  return new InternalError('An unknown error occurred');
}

/**
 * D71: map the payment function's SQLSTATEs, thrown by the order service as
 * `OrderPaymentError`, onto the API's status codes. Everything else goes
 * through `toApiError` unchanged.
 */
export function toPaymentApiError(error: unknown): ApiError {
  if (error instanceof OrderPaymentError) {
    if (error.code === 'RK404') {
      return new ApiError(ErrorCode.ORDER_NOT_FOUND, error.message);
    }
    if (error.code === 'RK409') {
      return new ApiError(ErrorCode.INVALID_ORDER_STATUS, error.message);
    }
    return new ApiError(ErrorCode.VALIDATION_ERROR, error.message);
  }
  return toApiError(error);
}

/**
 * B56: the shipment service refuses a caller who is not the shipment's own
 * KYC provider (or, for a cancel, not a party to the order). That is a 403,
 * not a 500. Everything else goes through `toApiError` unchanged.
 */
export function toShipmentApiError(error: unknown): unknown {
  if (error instanceof ShipmentForbiddenError) {
    return new ApiError(ErrorCode.FORBIDDEN, error.message);
  }
  return error;
}

/**
 * D70: map a dispute function's SQLSTATEs, thrown by the dispute service as
 * `DisputeError`, onto the API's status codes. RK400 is a bad request, RK403
 * only the buyer may open, RK404 a missing order, dispute or escrow, and RK409
 * a wrong state (order not delivered, window expired, a dispute already
 * exists, escrow already settled). The function raises RK409 for several
 * different conflicts and names the one in its message, so the API code is the
 * general CONFLICT rather than one of the narrower dispute codes. Everything
 * else goes through `toApiError` unchanged.
 */
export function toDisputeApiError(error: unknown): unknown {
  if (error instanceof DisputeError) {
    if (error.code === 'RK400') {
      return new ApiError(ErrorCode.VALIDATION_ERROR, error.message);
    }
    if (error.code === 'RK403') {
      return new ApiError(ErrorCode.FORBIDDEN, error.message);
    }
    if (error.code === 'RK404') {
      return new ApiError(ErrorCode.NOT_FOUND, error.message);
    }
    return new ApiError(ErrorCode.CONFLICT, error.message);
  }
  return error;
}

/**
 * D39: map a refused quote request, thrown by the quote service as
 * `QuoteError`, onto the API's status codes. RK400 is a bad request, RK404 a
 * missing order, provider, product or quote, and RK409 a conflict with the
 * order, product or quote state (duplicate pending quote, not pending,
 * expired, already accepted). Database failures are plain Error in the
 * service and go through `toApiError` unchanged, so they stay a 500.
 */
export function toQuoteApiError(error: unknown): unknown {
  if (error instanceof QuoteError) {
    if (error.code === 'RK400') {
      return new ApiError(ErrorCode.VALIDATION_ERROR, error.message);
    }
    if (error.code === 'RK404') {
      return new ApiError(ErrorCode.NOT_FOUND, error.message);
    }
    return new ApiError(ErrorCode.CONFLICT, error.message);
  }
  return error;
}
