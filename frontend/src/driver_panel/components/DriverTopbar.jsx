import React from 'react';
import { Building2, Menu } from 'lucide-react';
import { useDriverAuth } from '../context/DriverAuthContext';

const DriverTopbar = ({ title, onToggleSidebar }) => {
  const { driver } = useDriverAuth();

  return (
    <header className="driver-topbar">
      <div className="driver-topbar-title-section">
        <button
          type="button"
          className="driver-hamburger-btn"
          onClick={onToggleSidebar}
          aria-label="Toggle navigation menu"
          title="Open Menu"
        >
          <Menu size={20} />
        </button>
        <h1 className="driver-topbar-page-title">{title}</h1>
      </div>

      <div className="driver-topbar-actions">
        {driver?.carrier_name && (
          <div className="driver-company-badge" title={driver.carrier_name}>
            <Building2 size={14} />
            <span>{driver.carrier_name}</span>
          </div>
        )}
      </div>
    </header>
  );
};

export default DriverTopbar;
