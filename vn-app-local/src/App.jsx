import React from 'react';
import { BrowserRouter as Router, Route, Routes } from 'react-router-dom';
import PageNotFound from '@/lib/PageNotFound';
import ScrollToTop from '@/components/ScrollToTop';
import Home from '@/pages/Home';
import Editor from '@/pages/Editor';
import Novel from '@/pages/Novel';
import Avatar3DTest from '@/pages/Avatar3DTest';
import Mapa from '@/pages/Mapa';
import AvatarPreview from '@/pages/AvatarPreview';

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
        <Route path="*" element={<PageNotFound />} />
      </Routes>
    </Router>
  );
}

export default App;
