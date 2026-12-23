import { GoogleLogin, type CredentialResponse } from '@react-oauth/google';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-hot-toast';
import { useAuthStore } from '../../store/authStore';

interface GoogleAuthButtonProps {
  text?: 'signin_with' | 'signup_with' | 'continue_with';
}

const GoogleAuthButton = ({ text = 'continue_with' }: GoogleAuthButtonProps) => {
  const navigate = useNavigate();
  const { loginWithGoogle } = useAuthStore();

  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
  if (!clientId) {
    return null;
  }

  const handleSuccess = async (credentialResponse: CredentialResponse) => {
    if (!credentialResponse.credential) {
      toast.error('Google sign-in did not return a credential');
      return;
    }

    try {
      await loginWithGoogle(credentialResponse.credential);
      toast.success('Signed in with Google!');
      navigate('/');
    } catch (error: any) {
      toast.error(error.response?.data?.error || 'Google sign-in failed');
    }
  };

  const handleError = () => {
    toast.error('Google sign-in failed. Please try again.');
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3 my-1">
        <div className="h-px flex-1 bg-dark-accent" />
        <span className="text-xs text-gray-400 uppercase tracking-wider">or</span>
        <div className="h-px flex-1 bg-dark-accent" />
      </div>
      <div className="flex justify-center">
        <GoogleLogin
          onSuccess={handleSuccess}
          onError={handleError}
          theme="filled_black"
          shape="rectangular"
          size="large"
          text={text}
          width="320"
        />
      </div>
    </div>
  );
};

export default GoogleAuthButton;
