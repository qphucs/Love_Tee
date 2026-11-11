import GoogleLogin, { getGoogleClientId, saveGoogleClientId } from './GoogleLogin';

export { getGoogleClientId, saveGoogleClientId, GoogleLogin };

/**
 * GoogleAuthButton wraps GoogleLogin for seamless Google Identity Services integration.
 * Integrates directly with VITE_GOOGLE_CLIENT_ID from .env.
 */
export function GoogleAuthButton({
  onCredentialSuccess,
  onSuccess,
  onError,
  clientId,
  text = 'continue_with',
  disabled = false,
  ...props
}) {
  return (
    <GoogleLogin
      clientId={clientId}
      onCredentialSuccess={onCredentialSuccess}
      onSuccess={onSuccess}
      onError={onError}
      text={text}
      disabled={disabled}
      {...props}
    />
  );
}

export default GoogleAuthButton;
