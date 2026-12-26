import { useEffect, useState } from 'react';
import { fetchCurrentUser, fetchHealth } from './api.js';
import Dashboard from './components/Dashboard.jsx';
import LandingPage from './components/LandingPage.jsx';
import { LoadingBlock } from './components/ui';

export default function App() {
  const [serverStatus, setServerStatus] = useState('checking');
  const [currentUser, setCurrentUser] = useState(null);
  const [checkingSession, setCheckingSession] = useState(true);

  useEffect(() => {
    let active = true;

    fetchHealth()
      .then((data) => {
        if (active) {
          setServerStatus(data?.status === 'ok' ? 'online' : 'offline');
        }
      })
      .catch(() => {
        if (active) {
          setServerStatus('offline');
        }
      });

    fetchCurrentUser()
      .then((data) => {
        if (active && data?.user) {
          setCurrentUser(data.user);
        }
      })
      .catch(() => {
        if (active) {
          setCurrentUser(null);
        }
      })
      .finally(() => {
        if (active) {
          setCheckingSession(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  if (checkingSession) {
    return (
      <main className="ds-page" style={{ paddingTop: '4rem' }}>
        <LoadingBlock message="Checking your session..." />
      </main>
    );
  }

  if (currentUser) {
    return (
      <Dashboard
        user={currentUser}
        onLoggedOut={() => setCurrentUser(null)}
        onUserUpdated={(updated) => setCurrentUser(updated)}
      />
    );
  }

  return (
    <LandingPage
      serverStatus={serverStatus}
      onSignedIn={(user) => setCurrentUser(user)}
    />
  );
}
