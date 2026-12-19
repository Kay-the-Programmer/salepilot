import type { User } from '@/types';
import { useShopData, type ShopData } from '@/app/useShopData';
import { useShopActions, type ShopActions } from '@/app/useShopActions';

/** The shop, as the signed-in screens see it. */
export type Shop = ShopData & ShopActions & { currentUser: User };

/** One shop's data and everything that can be done to it. */
export const useShop = () => {
    const data = useShopData();
    return { ...data, ...useShopActions(data) };
};
