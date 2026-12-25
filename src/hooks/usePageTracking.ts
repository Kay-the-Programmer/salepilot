import { useEffect } from "react";
import { useLocation } from "react-router-dom";
import { logPageView, setUserId, setUserProperties } from "../utils/analytics";
import { getCurrentUser } from "../../services/authService";

/** `consent` is the answer about analytics cookies: agreeing counts the page already open. */
const usePageTracking = (consent: string | null) => {
    const location = useLocation();

    useEffect(() => {
        if (location) {
            const user = getCurrentUser();
            if (user) {
                setUserId(user.id);
                setUserProperties({
                    role: user.role,
                    storeId: user.currentStoreId || 'none',
                    plan: user.subscriptionPlan || 'free', // Assuming 'free' as default or handle null
                });
            }
            logPageView(location.pathname + location.search);
        }
    }, [location, consent]);
};

export default usePageTracking;
