import { useMemo } from 'react';
import { priceCart } from '@/components/sales/till/priceCart';
import type { SalesPageProps } from '@/components/sales/till/tillTypes';
import { useTillScreen, type TillScreen } from '@/components/sales/till/useTillScreen';
import { useTillOrders, type TillOrders } from '@/components/sales/till/useTillOrders';
import { useTillDesk, type TillDesk } from '@/components/sales/till/useTillDesk';
import { useTillCart, type TillCart } from '@/components/sales/till/useTillCart';
import { useTillPayment, type TillPayment } from '@/components/sales/till/useTillPayment';

/** The whole till, as its views see it. */
export type Till = SalesPageProps & TillScreen & TillOrders & TillDesk & TillCart & TillPayment;

/** Runs the till. The steps build on each other, so their order matters. */
export const useTill = (props: SalesPageProps): Till => {
    const raw = useTillScreen(props);
    // Every step below sees the cart at the prices this customer gets for these
    // quantities, so the total, the receipt and the sale cannot disagree.
    const wholesale = props.storeSettings?.wholesaleEnabled === true;
    const buyer = raw.selectedCustomer?.isWholesale === true;
    const priced = useMemo(
        () => priceCart(raw.cart, props.products, wholesale, buyer),
        [raw.cart, props.products, wholesale, buyer],
    );
    const screen: TillScreen = { ...raw, cart: priced };
    const orders = useTillOrders(props, screen);
    const desk = useTillDesk(props, screen);
    const cart = useTillCart(props, { ...screen, ...orders, ...desk });
    const payment = useTillPayment(props, { ...screen, ...orders, ...desk, ...cart });
    return { ...props, ...screen, ...orders, ...desk, ...cart, ...payment };
};
