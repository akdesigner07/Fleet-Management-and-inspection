import React, { useState, useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import DriverSidebar from './DriverSidebar';
import DriverTopbar from './DriverTopbar';
import '../styles/DriverPanel.css';

const getPageTitle = (pathname) => {
  if (pathname.includes('/driver/dashboard')) return 'Driver Dashboard';
  if (pathname.includes('/driver/trips') && pathname.includes('/inspection')) return 'Driver Log & Inspection';
  if (pathname.includes('/driver/trips')) return 'My Assigned Trips';
  if (pathname.includes('/driver/agreements')) return 'Signed Agreements & Policies';
  if (pathname.includes('/driver/inspections')) return '45-Day Inspections';
  if (pathname.includes('/driver/repairs')) return 'My Repair Records';
  if (pathname.includes('/driver/lubes')) return 'My Lube Records';
  return 'Driver Portal';
};

const DriverLayout = ({ children }) => {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const location = useLocation();
  const pageTitle = getPageTitle(location.pathname);

  // Close sidebar on route change
  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  // Lock body scroll when mobile drawer is open
  useEffect(() => {
    if (sidebarOpen) {
      document.body.classList.add('driver-mobile-drawer-open');
    } else {
      document.body.classList.remove('driver-mobile-drawer-open');
    }
    return () => {
      document.body.classList.remove('driver-mobile-drawer-open');
    };
  }, [sidebarOpen]);

  return (
    <div className={`driver-app-layout ${sidebarOpen ? 'driver-sidebar-open' : ''}`}>
      {/* Mobile Drawer Backdrop Overlay */}
      <div
        className={`driver-sidebar-overlay ${sidebarOpen ? 'active' : ''}`}
        onClick={() => setSidebarOpen(false)}
        aria-hidden="true"
      />

      <DriverSidebar
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
      />

      <div className="driver-main-viewport">
        <DriverTopbar 
          title={pageTitle} 
          onToggleSidebar={() => setSidebarOpen(prev => !prev)}
        />
        <main className="driver-page-body">
          {children || <Outlet />}
        </main>
      </div>
    </div>
  );
};

export default DriverLayout;
