import { lazy, Suspense } from 'react';
import { Routes, Route } from 'react-router-dom';
import { Layout } from './components/Layout';
import { HomePage } from './pages/HomePage';
import { ResortPage } from './pages/ResortPage';
import { FavoritesPage } from './pages/FavoritesPage';

const TrailMapPage = lazy(() => import('./pages/TrailMapPage').then((module) => ({ default: module.TrailMapPage })));

export function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/favorites" element={<FavoritesPage />} />
        <Route path="/resort/:slug" element={<ResortPage />} />
        <Route path="/trails/:slug" element={<Suspense fallback={<div role="status">Loading trail guide…</div>}><TrailMapPage /></Suspense>} />
      </Route>
    </Routes>
  );
}
