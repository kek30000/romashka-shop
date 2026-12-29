import React, { createContext, useContext, useEffect, useState } from 'react';
import type { BuilderConfig, BuilderPriceResult, Product } from '../types/api';

export interface CartEntry {
  key: string;
  item_type: 'product' | 'custom_bouquet';
  product_id?: number;
  title: string;
  image_url: string;
  unit_price: number;
  quantity: number;
  max_qty: number;
  custom_bouquet?: BuilderConfig;
  custom_summary?: BuilderPriceResult;
}

interface CartContextValue {
  items: CartEntry[];
  totalCount: number;
  subtotal: number;
  addProduct: (product: Product, qty?: number) => void;
  addCustomBouquet: (config: BuilderConfig, priced: BuilderPriceResult) => void;
  updateQty: (key: string, qty: number) => void;
  removeItem: (key: string) => void;
  clearCart: () => void;
}

const CART_STORAGE_KEY = 'romashka_cart_v1';
const CartContext = createContext<CartContextValue | null>(null);

export const CartProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [items, setItems] = useState<CartEntry[]>(() => {
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as CartEntry[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
  }, [items]);

  const addProduct = (product: Product, qty = 1) => {
    if (product.stock_qty <= 0) return;
    const key = `product-${product.id}`;
    setItems((prev) => {
      const idx = prev.findIndex((i) => i.key === key);
      if (idx >= 0) {
        const next = [...prev];
        const target = next[idx];
        next[idx] = {
          ...target,
          unit_price: product.effective_price,
          max_qty: product.stock_qty,
          quantity: Math.min(target.quantity + qty, product.stock_qty),
        };
        return next;
      }
      return [
        ...prev,
        {
          key,
          item_type: 'product',
          product_id: product.id,
          title: product.title,
          image_url: product.image_url,
          unit_price: product.effective_price,
          quantity: Math.min(qty, product.stock_qty),
          max_qty: product.stock_qty,
        },
      ];
    });
  };

  const addCustomBouquet = (config: BuilderConfig, priced: BuilderPriceResult) => {
    const key = `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setItems((prev) => [
      ...prev,
      {
        key,
        item_type: 'custom_bouquet',
        title: priced.title,
        image_url: '/images/bouquet-chamomile.jpg',
        unit_price: priced.total_price,
        quantity: 1,
        max_qty: 10,
        custom_bouquet: config,
        custom_summary: priced,
      },
    ]);
  };

  const updateQty = (key: string, qty: number) => {
    if (qty <= 0) {
      setItems((prev) => prev.filter((i) => i.key !== key));
      return;
    }
    setItems((prev) =>
      prev.map((i) => (i.key === key ? { ...i, quantity: Math.min(qty, i.max_qty) } : i)),
    );
  };

  const removeItem = (key: string) => {
    setItems((prev) => prev.filter((i) => i.key !== key));
  };

  const clearCart = () => setItems([]);

  const totalCount = items.reduce((acc, i) => acc + i.quantity, 0);
  const subtotal = items.reduce((acc, i) => acc + i.unit_price * i.quantity, 0);

  return (
    <CartContext.Provider
      value={{
        items,
        totalCount,
        subtotal,
        addProduct,
        addCustomBouquet,
        updateQty,
        removeItem,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
};

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used inside CartProvider');
  return ctx;
}
