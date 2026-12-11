import { Router } from 'express';
import { getCurrentUser, login, logout, registerFarmer } from '../controllers/auth.controller.js';
import { authenticate } from '../middleware/authenticate.js';
import { asyncHandler } from '../utils/asyncHandler.js';

const router = Router();

router.post('/register', asyncHandler(registerFarmer));
router.post('/login', asyncHandler(login));
router.post('/logout', authenticate, logout);
router.get('/me', authenticate, getCurrentUser);

export default router;
