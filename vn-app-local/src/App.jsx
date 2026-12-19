import React, { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Route, Routes } from 'react-router-dom';
import PageNotFound from '@/lib/PageNotFound';
import ScrollToTop from '@/components/ScrollToTop';
import Home from '@/pages/Home';
import Editor from '@/pages/Editor';
import Novel from '@/pages/Novel';
import Avatar3DTest from '@/pages/Avatar3DTest';
import Mapa from '@/pages/Mapa';
import AvatarPreview from '@/pages/AvatarPreview';

const AvatarPrototype = lazy(() => import('@/pages/AvatarPrototype'));
const AvatarModularPrototype = lazy(() => import('@/pages/AvatarModularPrototype'));
const AvatarCustomization = lazy(() => import('@/pages/AvatarCustomization'));

function App() {
  return (
    <Router>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/test-3d" element={<Avatar3DTest />} />
        <Route path="/editor" element={<Editor />} />
        <Route path="/novel" element={<Novel />} />
        <Route path="/mapa" element={<Mapa />} />
        <Route path="/avatar-preview" element={<AvatarPreview />} />
        <Route path="/avatar-prototype" element={<Suspense fallback={<div className="fixed inset-0 grid place-items-center bg-[#101114] text-sm text-white/60">Carregando estúdio 3D…</div>}><AvatarPrototype /></Suspense>} />
        <Route path="/avatar-modular-prototype" element={<Suspense fallback={<div className="fixed inset-0 grid place-items-center bg-[#101114] text-sm text-white/60">Carregando bancada modular…</div>}><AvatarModularPrototype /></Suspense>} />
        <Route path="/personalizar" element={<Suspense fallback={<div className="fixed inset-0 grid place-items-center bg-[#090811] text-sm text-white/60">Carregando estúdio de personagens…</div>}><AvatarCustomization /></Suspense>} />
        <Route path="*" element={<PageNotFound />} />
      </Routes>
    </Router>
  );
}

export default App;
