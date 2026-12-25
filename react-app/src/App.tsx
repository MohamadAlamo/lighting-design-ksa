import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import Home from '@/pages/Home';
import GalleryPage from '@/pages/GalleryPage';
import Designs3dPage from '@/pages/Designs3dPage';
import Design3dViewer from '@/pages/Design3dViewer';
import ClientDesignPage from '@/pages/ClientDesignPage';
import ShopLayout from '@/shop/ShopLayout';
import ShopPage from '@/shop/ShopPage';
import ProductPage from '@/shop/ProductPage';
import CartPage from '@/shop/CartPage';
import CheckoutPage from '@/shop/CheckoutPage';
import OrderPage from '@/shop/OrderPage';
import AccountPage from '@/shop/AccountPage';
import AdminApp from '@/admin/AdminApp';
import TeamPage from '@/team/TeamPage';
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
        <Route path="/3d" element={<Designs3dPage />} />
        <Route path="/3d/:id" element={<Design3dViewer />} />
        <Route path="/d/:token" element={<ClientDesignPage />} />
        <Route path="/shop" element={<ShopLayout />}>
          <Route index element={<ShopPage />} />
          <Route path="cart" element={<CartPage />} />
          <Route path="checkout" element={<CheckoutPage />} />
          <Route path="order/:number" element={<OrderPage />} />
          <Route path="account" element={<AccountPage />} />
          <Route path="account/orders/:number" element={<OrderPage mine />} />
          <Route path=":slug" element={<ProductPage />} />
        </Route>
        <Route path="/admin/*" element={<AdminApp />} />
        <Route path="/team" element={<TeamPage />} />
        <Route path="*" element={<Home />} />
      </Routes>
    </LenisContext.Provider>
  );
}
