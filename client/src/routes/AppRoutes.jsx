import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ProtectedRoute, AuthRedirect, PublicOnlyRoute } from '../components/ProtectedRoute';
import FarmerDashboard from '../pages/FarmerDashboard';
import FarmerRegistrationPage from '../pages/FarmerRegistrationPage';
import LoginPage from '../pages/LoginPage';
import OperatorDashboard from '../pages/OperatorDashboard';
import PhaseZeroPage, { NotFoundPage } from '../pages/PhaseZeroPage';
import SuperAdminDashboard from '../pages/SuperAdminDashboard';
import AdminLayout from '../components/AdminLayout';
import AdminCentresPage from '../pages/AdminCentresPage';
import AdminCropsPage from '../pages/AdminCropsPage';
import AdminCropRatesPage from '../pages/AdminCropRatesPage';

export default function AppRoutes() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<AuthRedirect />} />
        <Route path="/login" element={<PublicOnlyRoute><LoginPage /></PublicOnlyRoute>} />
        <Route path="/register" element={<PublicOnlyRoute><FarmerRegistrationPage /></PublicOnlyRoute>} />
        <Route path="/dashboard/farmer" element={<ProtectedRoute allowedRoles={['farmer']}><FarmerDashboard /></ProtectedRoute>} />
        <Route path="/dashboard/operator" element={<ProtectedRoute allowedRoles={['operator']}><OperatorDashboard /></ProtectedRoute>} />
        <Route path="/dashboard/super-admin" element={<ProtectedRoute allowedRoles={['super_admin']}><AdminLayout /></ProtectedRoute>}>
          <Route index element={<SuperAdminDashboard />} />
          <Route path="centres" element={<AdminCentresPage />} />
          <Route path="crops" element={<AdminCropsPage />} />
          <Route path="rates" element={<AdminCropRatesPage />} />
        </Route>
        <Route path="/status" element={<PhaseZeroPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
}
