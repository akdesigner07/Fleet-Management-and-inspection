import React, { useState, useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ConsortiumAuthProvider } from './context/ConsortiumAuthContext';
import { DriverAuthProvider } from './driver_panel/context/DriverAuthContext';
import Sidebar from './components/Sidebar';
import TopHeader from './components/TopHeader';
import { Menu, Settings, ShieldCheck } from 'lucide-react';
import Login from './pages/Login';
import Signup from './pages/Signup';
import Dashboard from './pages/Dashboard';
import Fleets from './pages/Fleets';
import InspectionDetail from './pages/InspectionDetail';
import LubeLogs from './pages/LubeLogs';
import RepairLogs from './pages/RepairLogs';
import Sharing from './pages/Sharing';
import Invitations from './pages/Invitations';
import Reports from './pages/Reports';
import Drivers from './pages/Drivers';
import DriverDetail from './pages/DriverDetail';
import DriverAssignFleet from './pages/DriverAssignFleet';
import Trips from './pages/Trips';
import TripForm from './pages/TripForm';
import DriverSign from './pages/DriverSign';
import CompanyConsortiumRequests from './pages/CompanyConsortiumRequests';
import SuperAdminEmailTemplates from './pages/SuperAdminEmailTemplates';

// Consortium Panel Pages & Protected Route
import ConsortiumProtectedRoute from './consortium_panel/components/ConsortiumProtectedRoute';
import ConsortiumLogin from './consortium_panel/pages/ConsortiumLogin';
import ConsortiumDashboard from './consortium_panel/pages/ConsortiumDashboard';
import ConsortiumProfile from './consortium_panel/pages/ConsortiumProfile';
import ConsortiumRequests from './consortium_panel/pages/requests/ConsortiumRequests';
import ConsortiumRequestCreate from './consortium_panel/pages/requests/ConsortiumRequestCreate';
import ConsortiumRequestDetail from './consortium_panel/pages/requests/ConsortiumRequestDetail';
import ConsortiumDrugTests from './consortium_panel/pages/drug_tests/ConsortiumDrugTests';
import ConsortiumDrugTestCreate from './consortium_panel/pages/drug_tests/ConsortiumDrugTestCreate';
import ConsortiumClearinghouse from './consortium_panel/pages/clearinghouse/ConsortiumClearinghouse';
import ConsortiumClearinghouseCreate from './consortium_panel/pages/clearinghouse/ConsortiumClearinghouseCreate';
import ConsortiumCompanies from './consortium_panel/pages/ConsortiumCompanies';
import ConsortiumDrivers from './consortium_panel/pages/ConsortiumDrivers';

// Driver Portal Pages & Protected Route
import DriverProtectedRoute from './driver_panel/components/DriverProtectedRoute';
import DriverLayout from './driver_panel/components/DriverLayout';
import DriverLogin from './driver_panel/pages/DriverLogin';
import DriverDashboard from './driver_panel/pages/DriverDashboard';
import DriverAgreements from './driver_panel/pages/DriverAgreements';
import DriverTrips from './driver_panel/pages/DriverTrips';
import DriverTripInspection from './driver_panel/pages/DriverTripInspection';
import DriverInspections from './driver_panel/pages/DriverInspections';
import DriverRepairs from './driver_panel/pages/DriverRepairs';
import DriverLubes from './driver_panel/pages/DriverLubes';

const ProtectedRoute = ({ children }) => {
  const { token, loading } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  
  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);
  
  if (loading) {
    return (
      <div style={{
        display: 'flex',
        height: '100vh',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--bg-main)',
        color: 'var(--text-secondary)'
      }}>
        <div className="animate-pulse">Loading inspection panel...</div>
      </div>
    );
  }
  
  if (!token) {
    return <Navigate to="/login" replace />;
  }
  
  return (
    <div className={`app-container ${sidebarOpen ? 'sidebar-open' : ''}`}>
      {sidebarOpen && (
        <div className="sidebar-backdrop" onClick={() => setSidebarOpen(false)} />
      )}
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="main-layout-wrapper">
        <TopHeader onToggleSidebar={() => setSidebarOpen(!sidebarOpen)} />
        <main className="main-content">
          {children}
        </main>
      </div>
    </div>
  );
};

const SuperAdminRoute = ({ children }) => {
  const { user } = useAuth();
  if (Number(user?.group_id) !== 1) {
    return <Navigate to="/" replace />;
  }
  return children;
};

function App() {
  useEffect(() => {
    const savedTheme = localStorage.getItem('theme');
    if (savedTheme === 'dark') {
      document.body.classList.remove('light-theme');
    } else {
      document.body.classList.add('light-theme');
    }
  }, []);

  return (
    <Router>
      <ConsortiumAuthProvider>
        <AuthProvider>
          <DriverAuthProvider>
            <Routes>
              {/* Existing Company / Owner App Routes */}
              <Route path="/login" element={<Login />} />
              <Route path="/signup" element={<Signup />} />
              
              <Route path="/" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
              <Route path="/fleets" element={<ProtectedRoute><Fleets /></ProtectedRoute>} />
              <Route path="/fleets/inspection/:fleet_id" element={<ProtectedRoute><InspectionDetail /></ProtectedRoute>} />
              <Route path="/lubes" element={<ProtectedRoute><LubeLogs /></ProtectedRoute>} />
              <Route path="/repairs" element={<ProtectedRoute><RepairLogs /></ProtectedRoute>} />
              <Route path="/sharing" element={<ProtectedRoute><Sharing /></ProtectedRoute>} />
              <Route path="/invitations" element={<ProtectedRoute><Invitations /></ProtectedRoute>} />
              <Route path="/reports" element={<ProtectedRoute><Reports /></ProtectedRoute>} />
              <Route path="/consortium-requests" element={<ProtectedRoute><CompanyConsortiumRequests /></ProtectedRoute>} />
              <Route path="/trips" element={<ProtectedRoute><Trips /></ProtectedRoute>} />
              <Route path="/trips/create" element={<ProtectedRoute><TripForm /></ProtectedRoute>} />
              <Route path="/trips/edit/:id" element={<ProtectedRoute><TripForm /></ProtectedRoute>} />
              <Route path="/drivers" element={<ProtectedRoute><Drivers /></ProtectedRoute>} />
              <Route path="/drivers/:driver_id" element={<ProtectedRoute><DriverDetail /></ProtectedRoute>} />
              <Route path="/drivers/:driver_id/assign-fleet" element={<ProtectedRoute><DriverAssignFleet /></ProtectedRoute>} />
              <Route path="/drivers/assign-fleet" element={<ProtectedRoute><DriverAssignFleet /></ProtectedRoute>} />
              <Route path="/driver-sign/:code" element={<DriverSign />} />

              {/* Super Admin Only Routes */}
              <Route path="/superadmin" element={<ProtectedRoute><SuperAdminRoute><Navigate to="/superadmin/email-templates" replace /></SuperAdminRoute></ProtectedRoute>} />
              <Route path="/superadmin/email-templates" element={<ProtectedRoute><SuperAdminRoute><SuperAdminEmailTemplates /></SuperAdminRoute></ProtectedRoute>} />
              <Route path="/superadmin/email-logs" element={<ProtectedRoute><SuperAdminRoute><SuperAdminEmailTemplates /></SuperAdminRoute></ProtectedRoute>} />
              
              {/* Dedicated Consortium Panel Routes (/consortium_panel) */}
              <Route path="/consortium_panel/login" element={<ConsortiumLogin />} />
              <Route path="/consortium_panel/logout" element={<Navigate to="/consortium_panel/login" replace />} />
              
              <Route path="/consortium_panel" element={<Navigate to="/consortium_panel/dashboard" replace />} />
              <Route path="/consortium_panel/dashboard" element={<ConsortiumProtectedRoute><ConsortiumDashboard /></ConsortiumProtectedRoute>} />
              <Route path="/consortium_panel/profile" element={<ConsortiumProtectedRoute><ConsortiumProfile /></ConsortiumProtectedRoute>} />
              
              <Route path="/consortium_panel/requests" element={<ConsortiumProtectedRoute><ConsortiumRequests /></ConsortiumProtectedRoute>} />
              <Route path="/consortium_panel/requests/create" element={<ConsortiumProtectedRoute><ConsortiumRequestCreate /></ConsortiumProtectedRoute>} />
              <Route path="/consortium_panel/requests/view/:id" element={<ConsortiumProtectedRoute><ConsortiumRequestDetail /></ConsortiumProtectedRoute>} />
              
              <Route path="/consortium_panel/drug-tests" element={<ConsortiumProtectedRoute><ConsortiumDrugTests /></ConsortiumProtectedRoute>} />
              <Route path="/consortium_panel/drug-tests/create" element={<ConsortiumProtectedRoute><ConsortiumDrugTestCreate /></ConsortiumProtectedRoute>} />
              <Route path="/consortium_panel/drug-tests/view/:id" element={<ConsortiumProtectedRoute><ConsortiumRequestDetail /></ConsortiumProtectedRoute>} />
              
              <Route path="/consortium_panel/clearinghouse" element={<ConsortiumProtectedRoute><ConsortiumClearinghouse /></ConsortiumProtectedRoute>} />
              <Route path="/consortium_panel/clearinghouse/create" element={<ConsortiumProtectedRoute><ConsortiumClearinghouseCreate /></ConsortiumProtectedRoute>} />
              <Route path="/consortium_panel/clearinghouse/view/:id" element={<ConsortiumProtectedRoute><ConsortiumRequestDetail /></ConsortiumProtectedRoute>} />
              
              <Route path="/consortium_panel/companies" element={<ConsortiumProtectedRoute><ConsortiumCompanies /></ConsortiumProtectedRoute>} />
              <Route path="/consortium_panel/drivers" element={<ConsortiumProtectedRoute><ConsortiumDrivers /></ConsortiumProtectedRoute>} />

              {/* Dedicated Driver Panel Routes (/driver) */}
              <Route path="/driver/login" element={<DriverLogin />} />
              <Route path="/driver/logout" element={<Navigate to="/driver/login" replace />} />
              <Route path="/driver" element={<Navigate to="/driver/dashboard" replace />} />
              <Route path="/driver/dashboard" element={<DriverProtectedRoute><DriverLayout><DriverDashboard /></DriverLayout></DriverProtectedRoute>} />
              <Route path="/driver/trips" element={<DriverProtectedRoute><DriverLayout><DriverTrips /></DriverLayout></DriverProtectedRoute>} />
              <Route path="/driver/trips/:id/inspection" element={<DriverProtectedRoute><DriverLayout><DriverTripInspection /></DriverLayout></DriverProtectedRoute>} />
              <Route path="/driver/agreements" element={<DriverProtectedRoute><DriverLayout><DriverAgreements /></DriverLayout></DriverProtectedRoute>} />
              <Route path="/driver/inspections" element={<DriverProtectedRoute><DriverLayout><DriverInspections /></DriverLayout></DriverProtectedRoute>} />
              <Route path="/driver/repairs" element={<DriverProtectedRoute><DriverLayout><DriverRepairs /></DriverLayout></DriverProtectedRoute>} />
              <Route path="/driver/lubes" element={<DriverProtectedRoute><DriverLayout><DriverLubes /></DriverLayout></DriverProtectedRoute>} />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </DriverAuthProvider>
        </AuthProvider>
      </ConsortiumAuthProvider>
    </Router>
  );
}

export default App;
