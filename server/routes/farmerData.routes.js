import { Router } from 'express';
import {
  listAvailableCentres,
  listAvailableCrops,
  listCurrentCropRates,
} from '../controllers/farmerData.controller.js';
import { recommendCentres } from '../controllers/recommendation.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.use(authenticate, authorize('farmer'));
router.get('/centres', asyncHandler(listAvailableCentres));
router.get('/crops', asyncHandler(listAvailableCrops));
router.get('/crop-rates', asyncHandler(listCurrentCropRates));
router.post('/recommend-centres', asyncHandler(recommendCentres));

export default router;
