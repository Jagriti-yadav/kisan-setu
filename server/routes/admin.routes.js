import express, { Router } from 'express';
import { importCentres, previewCentreImport } from '../controllers/adminCentreImport.controller.js';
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
const rawUploadParser = express.raw({ type: '*/*', limit: '2mb' });

function parseUploadBody(req, res, next) {
  rawUploadParser(req, res, (error) => {
    if (!error) return next();
    if (error.type === 'entity.too.large') {
      return res.status(413).json({ status: 'error', message: 'File size must not exceed 2 MB' });
    }
    return next(error);
  });
}

router.use(authenticate, authorize('super_admin'));
router.get('/dashboard', asyncHandler(getDashboardSummary));
router.get('/seasons', asyncHandler(listSeasons));

router.post('/centres/import/preview', parseUploadBody, asyncHandler(previewCentreImport));
router.post('/centres/import', parseUploadBody, asyncHandler(importCentres));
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
