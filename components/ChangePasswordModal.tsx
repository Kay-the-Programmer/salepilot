import React, { useState, useEffect } from 'react';
import { InputField } from './ui/InputField';
import { FormErrorBanner } from './ui/FormErrorBanner';
import { Modal } from './ui/Modal';
import { ModalActions } from './ui/ModalActions';

interface ChangePasswordModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (passwordData: { currentPassword: string, newPassword: string }) => Promise<void>;
}

const ChangePasswordModal: React.FC<ChangePasswordModalProps> = ({ isOpen, onClose, onSave }) => {
    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [error, setError] = useState('');
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (isOpen) {
            setCurrentPassword('');
            setNewPassword('');
            setConfirmPassword('');
            setError('');
            setIsSaving(false);
        }
    }, [isOpen]);

    if (!isOpen) return null;

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        if (!currentPassword || !newPassword || !confirmPassword) {
            setError('All password fields are required.');
            return;
        }
        if (newPassword.length < 8) {
            setError('New password must be at least 8 characters long.');
            return;
        }
        if (newPassword !== confirmPassword) {
            setError('New passwords do not match.');
            return;
        }

        setIsSaving(true);
        try {
            await onSave({ currentPassword, newPassword });
            onClose(); // Close on success
        } catch (err: any) {
            setError(err.message || "An error occurred. Please try again.");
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
        <Modal open={isOpen} onClose={onClose} size="lg" sheet disabled={isSaving} title="Change Password">
                <form onSubmit={handleSubmit} className="flex flex-col min-h-0">
                    <div className="px-6 py-4 space-y-4 overflow-y-auto">
                        <FormErrorBanner message={error} />
                        <InputField
                            label="Current Password"
                            type="password"
                            value={currentPassword}
                            onChange={(e) => setCurrentPassword(e.target.value)}
                            required
                            placeholder="Enter current password"
                        />
                        <InputField
                            label="New Password"
                            type="password"
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                            required
                            placeholder="Min. 8 characters"
                        />
                        <InputField
                            label="Confirm New Password"
                            type="password"
                            value={confirmPassword}
                            onChange={(e) => setConfirmPassword(e.target.value)}
                            required
                            placeholder="Re-enter new password"
                        />
                    </div>
                    <ModalActions
                        onCancel={onClose}
                        submitLabel="Save Password"
                        busyLabel="Saving..."
                        busy={isSaving}
                    />
                </form>
        </Modal>
    );
};

export default ChangePasswordModal;
