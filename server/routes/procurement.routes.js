import { Router } from 'express';
import {
  getFinancialOverview,
  getProcurementJourney,
  listAcceptedBookings,
  listArrivedBookings,
  listMyPayments,
  recordPayment,
  recordQuality,
  recordWeighment,
} from '../controllers/procurement.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();
router.use(authenticate);

router.get('/journey/:id', authorize('farmer', 'operator', 'super_admin'), asyncHandler(getProcurementJourney));
router.get('/arrived', authorize('operator', 'super_admin'), asyncHandler(listArrivedBookings));
router.patch('/:id/weighment', authorize('operator', 'super_admin'), asyncHandler(recordWeighment));
router.patch('/:id/quality', authorize('operator', 'super_admin'), asyncHandler(recordQuality));
router.get('/accepted', authorize('operator', 'super_admin'), asyncHandler(listAcceptedBookings));
router.post('/:id/payment', authorize('operator', 'super_admin'), asyncHandler(recordPayment));
router.get('/payments/mine', authorize('farmer'), asyncHandler(listMyPayments));
router.get('/payments/overview', authorize('super_admin'), asyncHandler(getFinancialOverview));

export default router;
