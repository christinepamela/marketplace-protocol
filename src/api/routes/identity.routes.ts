/**
 * Identity Routes (Layer 0)
 * 
 * REST API endpoints for identity management and reputation
 */

import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { createClient } from '@supabase/supabase-js';
import { config } from '../core/config';
import { getProofKeys } from '../core/proof-keys';
import { PERMISSIONS } from '../core/auth';
import { 
  IdentityService,
  ReputationService,
  ProofService
} from '../../core/layer0-identity';
import type {
  RegisterIdentityRequest,
  GenerateProofRequest,
} from '../../core/layer0-identity/types';
import {
  validateBody,
  validateParams,
} from '../middleware/validation.middleware';
import {
  authenticate,
  optionalAuth,
  requirePermissions,
} from '../middleware/auth.middleware';
import { asyncHandler } from '../middleware/error.middleware';
import { NotFoundError, ValidationError } from '../core/errors';
import { ComplianceService } from '../../core/layer4-trust/compliance.service';

const router = Router();

// Initialize Supabase client
const supabase = createClient(
  config.supabaseUrl,
  config.supabaseServiceKey
);

// Initialize services with Supabase client
const identityService = new IdentityService(supabase);
const reputationService = new ReputationService(supabase);
const proofService = new ProofService(supabase);

// Initialize ProofService with signing keys
(async () => {
  try {
    const { privateKeyPem, publicKeyPem } = getProofKeys();
    await proofService.initialize(privateKeyPem, publicKeyPem);
    console.log('✓ ProofService initialized with signing keys');
  } catch (error) {
    console.error('✗ Failed to initialize ProofService:', error);
  }
})();

/**
 * Validation Schemas
 */

// Register identity schema (matches RegisterIdentityRequest)
const registerIdentitySchema = z.object({
  type: z.enum(['kyc', 'nostr', 'anonymous']),
  clientId: z.string(),
  publicProfile: z.object({
    displayName: z.string().min(1),
    country: z.string().optional(),
    businessType: z.enum(['manufacturer', 'artisan', 'trader', 'buyer']),
    avatarUrl: z.string().url().optional(),
    bio: z.string().optional(),
  }),
  email: z.string().email().optional(),
  password: z.string().min(8).optional(),
  kycData: z.any().optional(),
  nostrData: z.any().optional(),
  anonymousData: z.any().optional(),
});

// DID parameter schema
const didParamSchema = z.object({
  did: z.string().regex(/^did:[a-z0-9]+:[a-zA-Z0-9._-]+$/, 'Invalid DID format'),
});

// Generate proof schema (matches GenerateProofRequest)
const generateProofSchema = z.object({
  vendorDid: z.string(),
  validityDays: z.number().optional(),
});

// Refresh token schema ✅ NEW
const refreshTokenSchema = z.object({
  refreshToken: z.string(),
});

/**
 * POST /api/v1/identity/register
 * Register a new identity
 * Public endpoint (no auth required)
 */
router.post(
  '/register',
  validateBody(registerIdentitySchema),
  asyncHandler(async (req: Request, res: Response) => {
    const requestData: RegisterIdentityRequest = req.body;
    
    // Register identity
    const identity = await identityService.registerIdentity(requestData);

    // D15c (S37): Sanctions check for KYC registrations
    if (requestData.type === 'kyc' && requestData.kycData) {
      const complianceService = new ComplianceService(supabase);
      const sanctionResult = await complianceService.checkSanctions({
        identity_did: identity.did,
        full_name: requestData.kycData.ownerName || requestData.publicProfile.displayName,
        check_type: 'kyc_onboarding',
      });

      if (sanctionResult.action === 'blocked') {
        // Roll back registration
        await supabase.from('identities').delete().eq('did', identity.did);
        return res.status(403).json({
          success: false,
          error: {
            code: 'SANCTIONS_BLOCKED',
            message: 'Registration blocked: identity matches a sanctions list entry.',
          },
        });
      }
      // 'flagged' — logged automatically, registration proceeds, compliance team reviews
    }
    
    // Generate JWT tokens
    const jwt = require('jsonwebtoken');
    
    // ✅ CHANGED: Determine token expiry based on identity type
    const isAnonymous = identity.type === 'anonymous';
    const accessTokenExpiry = isAnonymous ? config.jwtAnonymousExpiry : config.jwtExpiry;
    
    // ✅ Define default permissions for all users
const permissions = [
  PERMISSIONS.CATALOG_READ,
  PERMISSIONS.CATALOG_WRITE,
  PERMISSIONS.ORDERS_READ,
  PERMISSIONS.ORDERS_WRITE,
];

// Generate access token (short-lived)
const accessToken = jwt.sign(
  { 
    sub: identity.did,
    did: identity.did,
    type: identity.type,
    clientId: requestData.clientId,
    tokenType: 'access',
    permissions: permissions  // ✅ ADDED
  },
  config.jwtSecret,
  { 
    expiresIn: accessTokenExpiry
  }
);
    
    // ✅ NEW: Generate refresh token (only for non-anonymous users)
    let refreshToken = null;
    if (!isAnonymous) {
      refreshToken = jwt.sign(
    { 
      sub: identity.did,
      did: identity.did,
      type: identity.type,
      clientId: requestData.clientId,
      tokenType: 'refresh',
      permissions: permissions  // ✅ ADDED
    },
    config.jwtRefreshSecret,
    { 
      expiresIn: config.jwtRefreshExpiry
    }
  );
}
    
    res.status(201).json({
      success: true,
      data: {
        did: identity.did,
        token: accessToken,  // ✅ RENAMED: Now explicitly "accessToken"
        refreshToken: refreshToken, // ✅ NEW: Only present for KYC/Nostr users
        expiresIn: accessTokenExpiry, // ✅ NEW: Let client know when to refresh
        status: identity.status,
        initialTrustScore: identity.initialTrustScore,
        createdAt: identity.createdAt,
        identity: identity
      },
    });
  })
);

/**
 * POST /api/v1/identity/login
 * Login with email and password (KYC users only)
 * Public endpoint (no auth required)
 */
router.post(
  '/login',
  validateBody(z.object({
    email: z.string().email(),
    password: z.string().min(1),
  })),
  asyncHandler(async (req: Request, res: Response) => {
    const { email, password } = req.body;
    const jwt = require('jsonwebtoken');

    const identity = await identityService.loginByEmail(email, password);

    if (!identity) {
      return res.status(401).json({
        success: false,
        error: { message: 'Invalid email or password' }
      });
    }

    const permissions = [
      PERMISSIONS.CATALOG_READ,
      PERMISSIONS.CATALOG_WRITE,
      PERMISSIONS.ORDERS_READ,
      PERMISSIONS.ORDERS_WRITE,
    ];

    const accessToken = jwt.sign(
      {
        sub: identity.did,
        did: identity.did,
        type: identity.type,
        clientId: identity.clientId,
        tokenType: 'access',
        permissions,
      },
      config.jwtSecret,
      { expiresIn: config.jwtExpiry }
    );

    const refreshToken = jwt.sign(
      {
        sub: identity.did,
        did: identity.did,
        type: identity.type,
        clientId: identity.clientId,
        tokenType: 'refresh',
        permissions,
      },
      config.jwtRefreshSecret,
      { expiresIn: config.jwtRefreshExpiry }
    );

    res.json({
      success: true,
      data: {
        did: identity.did,
        token: accessToken,
        refreshToken,
        expiresIn: config.jwtExpiry,
        identity,
      },
    });
  })
);

/**
 * POST /api/v1/identity/refresh
 * Refresh access token using refresh token
 * Public endpoint (requires valid refresh token)
 * ✅ NEW ENDPOINT
 */
router.post(
  '/refresh',
  validateBody(refreshTokenSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { refreshToken } = req.body;
    const jwt = require('jsonwebtoken');
    
    try {
      // Verify refresh token
      const payload = jwt.verify(refreshToken, config.jwtRefreshSecret) as any;
      
      // Ensure it's actually a refresh token
      if (payload.tokenType !== 'refresh') {
        throw new ValidationError('Invalid token type');
      }
      
      // Ensure user still exists
      const identity = await identityService.getIdentityByDID(payload.sub);
      if (!identity) {
        throw new NotFoundError('Identity', payload.sub);
      }
      
      // Don't allow refresh for anonymous users
      if (identity.type === 'anonymous') {
        throw new ValidationError('Anonymous users cannot refresh tokens');
      }
      
      // Generate new access token
      // Generate new access token
      const newAccessToken = jwt.sign(
      { 
        sub: payload.sub,
        did: payload.did ?? payload.sub,
        type: payload.type,
        clientId: payload.clientId,
        tokenType: 'access',
        permissions: payload.permissions || [  // ✅ ADDED: Preserve permissions from refresh token
          PERMISSIONS.CATALOG_READ,
          PERMISSIONS.CATALOG_WRITE,
          PERMISSIONS.ORDERS_READ,
          PERMISSIONS.ORDERS_WRITE,
        ]
      },
      config.jwtSecret,
      { 
        expiresIn: config.jwtExpiry
      }
    );
      
      res.json({
        success: true,
        data: {
          token: newAccessToken,
          expiresIn: config.jwtExpiry
        },
      });
    } catch (error: any) {
      if (error.name === 'TokenExpiredError') {
        throw new ValidationError('Refresh token has expired. Please log in again.');
      }
      if (error.name === 'JsonWebTokenError') {
        throw new ValidationError('Invalid refresh token');
      }
      throw error;
    }
  })
);

/**
 * GET /api/v1/identity/:did
 * Get identity details
 * Optional auth (more details if authenticated)
 */
router.get(
  '/:did',
  validateParams(didParamSchema),
  optionalAuth(),
  asyncHandler(async (req: Request, res: Response) => {
    const { did } = req.params;
    
    // Get identity
    const identity = await identityService.getIdentityByDID(did);
    
    if (!identity) {
      throw new NotFoundError('Identity', did);
    }
    
    // Check if requester is viewing their own profile or has permissions
    const isOwnProfile = req.user?.sub === did;
    const hasReadPermission = req.permissions?.includes(PERMISSIONS.IDENTITY_READ);
    
    // Return different levels of detail based on auth
    const response: any = {
      did: identity.did,
      type: identity.type,
      verificationStatus: identity.verificationStatus,
      publicProfile: identity.publicProfile,
      createdAt: identity.createdAt,
    };
    
    // Add sensitive data only for own profile or with permissions
    if (isOwnProfile || hasReadPermission) {
      response.contactInfo = identity.contactInfo;
      response.metadata = identity.metadata;
    }
    
    res.json({
      success: true,
      data: response,
    });
  })
);

/**
 * GET /api/v1/identity/:did/reputation
 * Get reputation score
 * Public endpoint
 */
router.get(
  '/:did/reputation',
  validateParams(didParamSchema),
  asyncHandler(async (req: Request, res: Response) => {
    const { did } = req.params;
    
    // Verify identity exists
    const identity = await identityService.getIdentityByDID(did);
    if (!identity) {
      throw new NotFoundError('Identity', did);
    }
    
    // Get reputation
    const reputation = await reputationService.getReputation(did);
    
    if (!reputation) {
      throw new NotFoundError('Reputation', did);
    }
    
    res.json({
      success: true,
      data: {
        vendorDid: reputation.vendorDid,
        score: reputation.score,
        metrics: {
          transactionsCompleted: reputation.metrics.transactionsCompleted,
          totalTransactionValue: reputation.metrics.totalTransactionValue,
          averageRating: reputation.metrics.averageRating,
          totalRatings: reputation.metrics.totalRatings,
          onTimeDeliveryRate: reputation.metrics.onTimeDeliveryRate,
          responseTimeAvg: reputation.metrics.responseTimeAvg,
          disputesTotal: reputation.metrics.disputesTotal,
        },
        lastUpdated: reputation.lastUpdated,
      },
    });
  })
);

/**
 * POST /api/v1/identity/:did/verify
 * Verify identity (KYC)
 * Requires authentication and verify permission
 */
router.post(
  '/:did/verify',
  validateParams(didParamSchema),
  authenticate(),
  requirePermissions(PERMISSIONS.IDENTITY_VERIFY),
  asyncHandler(async (req: Request, res: Response) => {
    const { did } = req.params;
    
    // Verify identity exists
    const identity = await identityService.getIdentityByDID(did);
    if (!identity) {
      throw new NotFoundError('Identity', did);
    }
    
    // Check if requester can verify this identity
    const isOwnIdentity = req.user?.sub === did;
    const hasVerifyPermission = req.permissions?.includes(PERMISSIONS.IDENTITY_VERIFY);
    
    if (!isOwnIdentity && !hasVerifyPermission) {
      throw new ValidationError('You can only verify your own identity');
    }
    
    // In a real implementation, this would trigger KYC process
    // For now, just return success
    res.json({
      success: true,
      data: {
        message: 'Verification process initiated',
        did,
        status: 'pending',
      },
    });
  })
);

/**
 * POST /api/v1/identity/:did/proof
 * Generate reputation proof
 * Requires authentication
 */
router.post(
  '/:did/proof',
  validateParams(didParamSchema),
  authenticate(),
  asyncHandler(async (req: Request, res: Response) => {
    const { did } = req.params;
    const { validityDays } = req.body;
    
    // Verify identity exists
    const identity = await identityService.getIdentityByDID(did);
    if (!identity) {
      throw new NotFoundError('Identity', did);
    }
    
    // Only allow generating proof for own identity
    if (req.user?.sub !== did) {
      throw new ValidationError('You can only generate proofs for your own identity');
    }
    
    // Get reputation
    const reputation = await reputationService.getReputation(did);
    if (!reputation) {
      throw new NotFoundError('Reputation', did);
    }
    
    // Generate signed proof
    const proofRequest: GenerateProofRequest = {
      vendorDid: did,
      validityDays: validityDays || 30,
    };
    
    const proof = await proofService.generateProof(proofRequest);
    
    res.json({
      success: true,
      data: {
        vendorDid: proof.vendorDid,
        score: proof.score,
        transactionsCompleted: proof.transactionsCompleted,
        averageRating: proof.averageRating,
        generatedAt: proof.generatedAt,
        validUntil: proof.validUntil,
        signature: proof.signature,
        proofVersion: proof.proofVersion,
        protocolVersion: proof.protocolVersion,
      },
    });
  })
);

export default router;