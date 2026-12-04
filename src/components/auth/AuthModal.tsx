import React from 'react';
import Dialog from '../common/Dialog';
import AuthForm from './AuthForm';
import './AuthModal.css';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
}

/** The sign-in form as a pop-up. Everyone signs in on SignInGate's page first; this stays for guests in dev. */
const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;
  return (
    <Dialog title="Save family progress" onClose={onClose}>
      <div className="auth-modal-content">
        <AuthForm variant="modal" onDone={onClose} />
        <button className="comfort-button" onClick={onClose}>Keep playing as a guest</button>
      </div>
    </Dialog>
  );
};

export default AuthModal;
