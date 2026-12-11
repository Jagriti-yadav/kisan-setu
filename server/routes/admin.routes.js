import { Router } from 'express';
import {
  createCentre,
  createCrop,
  createCropRate,
  deactivateCentre,
  deactivateCrop,
  deactivateCropRate,
  getDashboardSummary,
  listCentres,
  listCropRates,
  listCrops,
  listSeasons,
  updateCentre,
  updateCrop,
  updateCropRate,
} from '../controllers/admin.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.use(authenticate, authorize('super_admin'));
router.get('/dashboard', asyncHandler(getDashboardSummary));
router.get('/seasons', asyncHandler(listSeasons));

router.get('/centres', asyncHandler(listCentres));
router.post('/centres', asyncHandler(createCentre));
router.patch('/centres/:id', asyncHandler(updateCentre));
router.delete('/centres/:id', asyncHandler(deactivateCentre));

router.get('/crops', asyncHandler(listCrops));
router.post('/crops', asyncHandler(createCrop));
router.patch('/crops/:id', asyncHandler(updateCrop));
router.delete('/crops/:id', asyncHandler(deactivateCrop));

router.get('/crop-rates', asyncHandler(listCropRates));
router.post('/crop-rates', asyncHandler(createCropRate));
router.patch('/crop-rates/:id', asyncHandler(updateCropRate));
router.delete('/crop-rates/:id', asyncHandler(deactivateCropRate));

export default router;
