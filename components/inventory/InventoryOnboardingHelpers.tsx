import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Product, Supplier } from '../../types';
import { ONBOARDING_HELPERS } from '../../services/onboardingService';
import { useOnboarding } from '../../contexts/OnboardingContext';
import OnboardingHelper from '../../components/onboarding/OnboardingHelper';
import {
    TruckIcon,
    ArchiveBoxIcon,
} from '../../components/icons';

interface InventoryOnboardingHelpersProps {
    products: Product[];
    suppliers: Supplier[];
    activeTab: 'products' | 'categories';
    /** The owner of a shop that has not switched wholesale on. */
    offerWholesale?: boolean;
}

/** Enough of a catalogue that setting prices in bulk is worth hearing about. */
const WHOLESALE_FROM = 10;

/**
 * Cross-navigation nudges for first-time users. "Add your first product /
 * category" guidance lives in the empty states themselves (ProductList /
 * CategoryList) so it sits exactly where the emptiness is — this component
 * only carries hints that point SOMEWHERE ELSE, and never more than one at
 * a time to keep the page calm.
 */
const InventoryOnboardingHelpers: React.FC<InventoryOnboardingHelpersProps> = ({
    products,
    suppliers,
    activeTab,
    offerWholesale = false,
}) => {
    const navigate = useNavigate();
    const { isHelperDismissed } = useOnboarding();

    // Has products but no suppliers → point to the Suppliers section.
    const showSupplierHelper = activeTab === 'products' && products.length > 0 && suppliers.length === 0
        && !isHelperDismissed(ONBOARDING_HELPERS.ADD_SUPPLIERS);

    if (!showSupplierHelper) {
        if (!offerWholesale || activeTab !== 'products' || products.length < WHOLESALE_FROM) return null;
        return (
            <div className="px-max mx-auto w-full mt-4 md:mt-0 mb-6">
                <OnboardingHelper
                    helperId={ONBOARDING_HELPERS.SELL_WHOLESALE}
                    title="Do you also sell wholesale?"
                    description="Set carton and wholesale prices once. The till charges the right one."
                    icon={<ArchiveBoxIcon />}
                    actionButton={{ label: 'Set it up', onClick: () => navigate('/inv/wholesale') }}
                    variant="compact"
                />
            </div>
        );
    }

    return (
        <div className="px-max mx-auto w-full mt-4 md:mt-0 mb-6">
            <OnboardingHelper
                helperId={ONBOARDING_HELPERS.ADD_SUPPLIERS}
                title="Add your suppliers"
                description="Record who you buy from to raise purchase orders and track restocking."
                icon={<TruckIcon />}
                actionButton={{
                    label: 'Go to Suppliers',
                    onClick: () => navigate('/procure/suppliers')
                }}
                variant="compact"
            />
        </div>
    );
};

export default InventoryOnboardingHelpers;
