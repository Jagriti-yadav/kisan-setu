import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ProtectedRoute, AuthRedirect, PublicOnlyRoute } from '../components/ProtectedRoute';
import DashboardLayout from '../components/DashboardLayout';
import BookSlotPage from '../pages/BookSlotPage';
import BookingDetailsPage from '../pages/BookingDetailsPage';
import BookingManagementPage from '../pages/BookingManagementPage';
import FarmerDashboard from '../pages/FarmerDashboard';
import FarmerLayout from '../components/FarmerLayout';
import MyBookingsPage from '../pages/MyBookingsPage';
import FarmerProfilePage from '../pages/FarmerProfilePage';
import FarmerCentresPage from '../pages/FarmerCentresPage';
import FarmerRatesPage from '../pages/FarmerRatesPage';
import SmartCentreRecommendationPage from '../pages/SmartCentreRecommendationPage';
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
        <Route path="/dashboard/farmer" element={<ProtectedRoute allowedRoles={['farmer']}><FarmerLayout /></ProtectedRoute>}>
          <Route index element={<FarmerDashboard />} />
          <Route path="book" element={<BookSlotPage />} />
          <Route path="bookings" element={<MyBookingsPage />} />
          <Route path="bookings/:bookingId" element={<BookingDetailsPage />} />
          <Route path="profile" element={<FarmerProfilePage />} />
          <Route path="centres" element={<FarmerCentresPage />} />
          <Route path="rates" element={<FarmerRatesPage />} />
          <Route path="recommend-centres" element={<SmartCentreRecommendationPage />} />
        </Route>
        <Route path="/dashboard/operator" element={<ProtectedRoute allowedRoles={['operator']}><OperatorDashboard /></ProtectedRoute>} />
        <Route path="/dashboard/super-admin" element={<ProtectedRoute allowedRoles={['super_admin']}><AdminLayout /></ProtectedRoute>}>
          <Route index element={<SuperAdminDashboard />} />
          <Route path="centres" element={<AdminCentresPage />} />
          <Route path="crops" element={<AdminCropsPage />} />
          <Route path="rates" element={<AdminCropRatesPage />} />
          <Route path="bookings" element={<BookingManagementPage />} />
          <Route path="bookings/:bookingId" element={<BookingDetailsPage />} />
        </Route>
        <Route path="/dashboard/operator/bookings" element={
          <ProtectedRoute allowedRoles={['operator']}><DashboardLayout stats={[]}><BookingManagementPage /></DashboardLayout></ProtectedRoute>
        } />
        <Route path="/dashboard/operator/bookings/:bookingId" element={
          <ProtectedRoute allowedRoles={['operator']}><DashboardLayout stats={[]}><BookingDetailsPage /></DashboardLayout></ProtectedRoute>
        } />
        <Route path="/status" element={<PhaseZeroPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
}
