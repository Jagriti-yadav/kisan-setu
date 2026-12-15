import { Router } from 'express';
import {
  listAvailableCentres,
  listAvailableCrops,
  listCurrentCropRates,
} from '../controllers/farmerData.controller.js';
import { recommendCentres } from '../controllers/recommendation.controller.js';
import { listFarmerMarketPrices } from '../controllers/marketPrice.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.use(authenticate, authorize('farmer'));
router.get('/centres', asyncHandler(listAvailableCentres));
router.get('/crops', asyncHandler(listAvailableCrops));
router.get('/crop-rates', asyncHandler(listCurrentCropRates));
router.get('/market-prices', asyncHandler(listFarmerMarketPrices));
router.use('/market-prices', (error, req, res, next) => {
  if (error.statusCode) return next(error);
  console.error('Farmer market price lookup failed:', error.message);
  return res.status(500).json({ status: 'error', message: 'Market price lookup failed due to a server error' });
});
router.post('/recommend-centres', asyncHandler(recommendCentres));

export default router;
