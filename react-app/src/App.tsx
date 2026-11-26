import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import Home from '@/pages/Home';
import GalleryPage from '@/pages/GalleryPage';
import ShopLayout from '@/shop/ShopLayout';
import ShopPage from '@/shop/ShopPage';
import ProductPage from '@/shop/ProductPage';
import AdminApp from '@/admin/AdminApp';
import { LenisContext } from '@/lenis-context';
import { useLenis } from '@/hooks/useLenis';

export default function App() {
  const lenis = useLenis();
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (!hash) window.scrollTo(0, 0);
  }, [pathname, hash]);

  return (
    <LenisContext.Provider value={lenis}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/gallery" element={<GalleryPage />} />
        <Route path="/shop" element={<ShopLayout />}>
          <Route index element={<ShopPage />} />
          <Route path=":slug" element={<ProductPage />} />
        </Route>
        <Route path="/admin/*" element={<AdminApp />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </LenisContext.Provider>
  );
}
