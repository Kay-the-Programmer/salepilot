import React, { useState, useEffect } from 'react';
import { User } from '../types';
import { InputField } from './ui/InputField';
import { FormErrorBanner } from './ui/FormErrorBanner';
import { Modal } from './ui/Modal';
import { ModalActions } from './ui/ModalActions';

interface EditProfileModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (user: { name: string; email: string }) => Promise<void>;
    currentUser: User;
}

const EditProfileModal: React.FC<EditProfileModalProps> = ({ isOpen, onClose, onSave, currentUser }) => {
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [error, setError] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setName(currentUser.name);
            setEmail(currentUser.email);
            setError('');
            setIsSaving(false);
        }
    }, [isOpen, currentUser]);

    if (!isOpen) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!name.trim() || !email.trim()) {
            setError('Name and email are required.');
            return;
        }
        setIsSaving(true);
        setError('');
        try {
            await onSave({ name, email });
            // The parent component (ProfilePage) will close the modal on success
        } catch (err: any) {
            setError(err.message || 'Failed to save profile.');
        } finally {
            setIsSaving(false);
        }
    };

    return (
        // The app's dialog shell, not a hand-rolled overlay. The copy this
        // replaced came with the portal bug the shell exists to prevent, a
        // z-index that differed from its twin's for no reason, and a stray
        // `sm:` — a Tailwind prefix with no class after it — that both
        // copies carried because one was pasted from the other.
        <Modal open={isOpen} onClose={onClose} size="lg" sheet disabled={isSaving} title="Edit Profile">
                <form onSubmit={handleSubmit} className="flex flex-col min-h-0">
                    <div className="px-6 py-4 space-y-4 overflow-y-auto">
                        <FormErrorBanner message={error} />
                        <InputField
                            label="Full Name"
                            name="name"
                            id="name"
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            required
                            placeholder="Enter your full name"
                        />
                        <InputField
                            label="Email"
                            name="email"
                            id="email"
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            required
                            placeholder="Enter your email address"
                        />
                    </div>
                    <ModalActions
                        onCancel={onClose}
                        submitLabel="Save Changes"
                        busyLabel="Saving..."
                        busy={isSaving}
                    />
                </form>
        </Modal>
    );
};

export default EditProfileModal;
