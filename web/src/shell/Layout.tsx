import { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { api, slug } from '../lib/api.ts';
import type { EntitySummary } from '../lib/types.ts';
import { useAuth } from './auth.tsx';

export function Layout() {
  const { user, signOut } = useAuth();
  const [entities, setEntities] = useState<EntitySummary[]>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    api.entities().then((r) => setEntities(r.entities)).catch((e: Error) => setError(e.message));
  }, []);

  const modules = [...new Set(entities.map((e) => e.module))];

  return (
    <div className="layout">
      <aside className="sidebar">
        <div className="brand">Tessera</div>
        {error && <p className="error">{error}</p>}
        <nav aria-label="Entities">
          {modules.map((m) => (
            <div key={m} className="module">
              <h2>{m}</h2>
              {entities.filter((e) => e.module === m).map((e) => (
                <NavLink key={e.name} to={`/app/${slug(e.name)}`}>{e.label}</NavLink>
              ))}
            </div>
          ))}
        </nav>
      </aside>
      <div className="main">
        <header className="topbar">
          <span className="muted">{user?.name} · {user?.email}</span>
          <button type="button" onClick={() => void signOut()}>Sign out</button>
        </header>
        <Outlet />
      </div>
    </div>
  );
}
