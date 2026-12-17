
import { useState, useEffect } from 'react';
import { api } from '../services/api';
import { Sk, ListSkeleton } from '../components/ui/Skeleton';
import { ChatBubbleLeftRightIcon } from '../components/icons';
import { waChatLink } from '../utils/whatsapp';

interface SupportContact {
    phone: string;
    message?: string;
}

export default function SupportPage() {
    const [contact, setContact] = useState<SupportContact | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const fetchContact = async () => {
            try {
                // The public endpoint on purpose: this page is reachable from the
                // login screen, and a cashier without `messaging:read` needs it too.
                const data = await api.get<SupportContact>('/whatsapp/support-contact/public');
                setContact(data);
            } catch (err: any) {
                console.error(err);
                setError(err.message || 'Failed to load support contact');
            } finally {
                setIsLoading(false);
            }
        };
        fetchContact();
    }, []);

    if (isLoading) return <div className="p-4 md:p-6 space-y-4"><Sk w={220} h={26} /><ListSkeleton rows={5} avatar={false} label="Loading support" /></div>;

    if (error) {
        return (
            <div className="p-6 text-center text-red-600">
                <p>Unable to load support information. Please try again later.</p>
                <p className="text-sm text-brand-text-muted mt-2">{error}</p>
            </div>
        );
    }

    if (!contact) {
        return (
            <div className="p-6 text-center text-brand-text-muted">
                <p>Support contact details are currently unavailable.</p>
            </div>
        );
    }

    // Through the shared builder: stripping non-digits on its own leaves a
    // local "0977…" as "0977…", which wa.me cannot dial. `waChatLink` puts
    // the country code on and returns null when the number is unusable, so
    // the button is hidden rather than dead.
    const whatsappUrl = waChatLink(contact.phone, 'Hello, I need assistance with my store.');

    return (
        <div className="p-6 max-w-2xl mx-auto">
            <h1 className="text-2xl font-bold text-brand-text mb-6">Contact Support</h1>

            <div className="liquid-glass-card rounded-[2rem] border border-brand-border p-8 text-center space-y-6">
                <div className="w-20 h-20 bg-green-100 text-green-600 rounded-full flex items-center justify-center mx-auto">
                    <ChatBubbleLeftRightIcon className="w-10 h-10" />
                </div>

                <div>
                    <h2 className="text-xl font-bold text-brand-text">Need Help?</h2>
                    <p className="text-brand-text-muted mt-2">
                        {contact.message || "Our support team is available on WhatsApp to assist you with any questions or issues."}
                    </p>
                </div>

                {whatsappUrl && <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-6 py-3 bg-green-500 hover:bg-green-600 text-white font-semibold rounded-full shadow-lg hover:shadow-xl transition-all transform hover:-translate-y-0.5 active:scale-95 transition-all duration-300"
                >
                    <svg viewBox="0 0 24 24" className="w-6 h-6 fill-current">
                        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />                    </svg>
                    Chat on WhatsApp
                </a>}

                {contact.phone && (
                    <div className="text-sm text-brand-text-muted">
                        Or add us manually: <span className="font-medium text-brand-text select-all">{contact.phone}</span>
                    </div>
                )}
            </div>
        </div>
    );
}

