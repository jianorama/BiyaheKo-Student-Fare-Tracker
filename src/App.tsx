/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { Suspense, lazy, useEffect, useState } from 'react';
import { StudentApp } from './components/StudentApp';

const AdminPortal = lazy(() =>
  import('./components/AdminPortal').then((mod) => ({ default: mod.AdminPortal }))
);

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

  if (adminMode) {
    return (
      <Suspense
        fallback={
          <div className="min-h-screen bg-[#F2F8F7] flex items-center justify-center text-sm text-slate-600">
            Loading portal...
          </div>
        }
      >
        <AdminPortal />
      </Suspense>
    );
  }

  return <StudentApp />;
}
