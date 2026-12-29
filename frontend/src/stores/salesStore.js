import { create } from 'zustand';

const getItemKey = (item) =>
  item.itemKey || (item.itemType === 'service' ? `svc:${item.serviceId}` : `med:${item.medicineId}`);

export const useSalesStore = create((set, get) => ({
  cart: [],
  addToCart: (item) => {
    const { cart } = get();
    const key = getItemKey(item);
    const normalized = { ...item, itemKey: key, itemType: item.itemType || 'medicine' };
    const existing = cart.find((i) => getItemKey(i) === key);

    if (existing) {
      set({
        cart: cart.map((i) =>
          getItemKey(i) === key
            ? { ...i, quantity: Math.round((i.quantity + normalized.quantity) * 1000) / 1000 }
            : i,
        ),
      });
    } else {
      set({ cart: [...cart, normalized] });
    }
  },
  updateQuantity: (itemKey, quantity) =>
    set((s) => ({
      cart: s.cart.map((i) =>
        getItemKey(i) === itemKey || i.medicineId === itemKey
          ? { ...i, quantity: Math.round(quantity * 1000) / 1000 }
          : i,
      ),
    })),
  updatePrice: (itemKey, unitPrice) =>
    set((s) => ({
      cart: s.cart.map((i) =>
        getItemKey(i) === itemKey || i.medicineId === itemKey ? { ...i, unitPrice } : i,
      ),
    })),
  removeFromCart: (itemKey) =>
    set((s) => ({
      cart: s.cart.filter((i) => getItemKey(i) !== itemKey && i.medicineId !== itemKey),
    })),
  clearCart: () => set({ cart: [] }),
}));
