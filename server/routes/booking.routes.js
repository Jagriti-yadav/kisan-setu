import { Router } from 'express';
import {
  createBooking,
  getBookingDetails,
  listAvailableSlots,
  listBookings,
  listMyBookings,
  updateBookingStatus,
} from '../controllers/booking.controller.js';
import { getBookingQueueStatus } from '../controllers/queue.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { authorize } from '../middleware/authorize.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.use(authenticate);
router.get('/available-slots', authorize('farmer'), asyncHandler(listAvailableSlots));
router.post('/', authorize('farmer'), asyncHandler(createBooking));
router.get('/mine', authorize('farmer'), asyncHandler(listMyBookings));
router.get('/:id/queue-status', authorize('farmer', 'operator', 'super_admin'), asyncHandler(getBookingQueueStatus));
router.get('/', authorize('operator', 'super_admin'), asyncHandler(listBookings));
router.get('/:id', authorize('farmer', 'operator', 'super_admin'), asyncHandler(getBookingDetails));
router.patch('/:id/status', authorize('operator', 'super_admin'), asyncHandler(updateBookingStatus));

export default router;
