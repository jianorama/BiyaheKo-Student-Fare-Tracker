/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect, useState } from 'react';
import { AdminPortal } from './components/AdminPortal';
import { StudentApp } from './components/StudentApp';

function isAdminHash(): boolean {
  return window.location.hash === '#admin-portal';
}

export default function App() {
  const [adminMode, setAdminMode] = useState<boolean>(() => isAdminHash());

  useEffect(() => {
    const onHashChange = () => {
      setAdminMode(isAdminHash());
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  return adminMode ? <AdminPortal /> : <StudentApp />;
}
