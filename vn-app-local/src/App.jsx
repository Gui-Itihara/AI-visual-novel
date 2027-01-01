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

const HumanLab = lazy(() => import('@/pages/HumanLab'));
const ModelLab = import.meta.env.DEV ? lazy(() => import('@/pages/ModelLab')) : null;
const Laboratorio = lazy(() => import('@/pages/Laboratorio'));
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
        <Route path="/laboratorio" element={<Suspense fallback={null}><Laboratorio /></Suspense>} />
        <Route path="/avatar-preview" element={<AvatarPreview />} />
        <Route path="/personalizar" element={<Suspense fallback={<div className="fixed inset-0 grid place-items-center bg-[#090811] text-sm text-white/60">Carregando estúdio de personagens…</div>}><AvatarCustomization /></Suspense>} />
        {ModelLab && <Route path="/lab-modelos" element={<Suspense fallback={null}><ModelLab /></Suspense>} />}
        <Route path="/human-lab" element={<Suspense fallback={null}><HumanLab /></Suspense>} />
        <Route path="*" element={<PageNotFound />} />
      </Routes>
    </Router>
  );
}

export default App;
