import { Router } from 'express';
import { getFarmerProfile, updateFarmerProfile } from '../controllers/farmerProfile.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.use(authenticate, authorize('farmer'));
router.get('/', asyncHandler(getFarmerProfile));
router.patch('/', asyncHandler(updateFarmerProfile));

export default router;
