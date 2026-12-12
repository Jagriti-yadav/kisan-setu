import { Router } from 'express';
import { getAdminQueueOverview, getOperatorQueue } from '../controllers/queue.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.use(authenticate);
router.get('/operator', authorize('operator'), asyncHandler(getOperatorQueue));
router.get('/admin-overview', authorize('super_admin'), asyncHandler(getAdminQueueOverview));

export default router;
