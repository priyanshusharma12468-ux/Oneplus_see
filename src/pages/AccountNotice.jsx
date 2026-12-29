import {Link} from 'react-router-dom';
import '../styles/account.css';
import '../styles/otp.css';

export default function AccountNotice({privacy}){
  return <main className="identity-screen otp-screen"><article className="identity-panel account-glass">
    <h1>{privacy?'Privacy Policy':'Terms of Service'}</h1>
    {privacy?<><p>Supabase manages your email identity and session. Brevo delivers sign-in codes when enabled. This browser keeps your session and caches activity. Sign out on shared devices.</p>
    <p>Scans and questions go to online AI services for processing. Account history may sync to Supabase. New unprotected scans and chats are normally eligible for cleanup after seven days. Saved items and linked references may remain longer.</p>
    <p>Manage history and local preferences in Library and Settings. Avoid uploading sensitive information.</p></>:<>
    <p>Use your own email address. Keep codes private and only enter them here when you requested a sign-in.</p>
    <p>Only upload content you have permission to share. Do not misuse accounts or disrupt the service. AI answers can contain errors. Check important details independently.</p></>}
    <Link to="/auth">Back to sign in</Link>
  </article></main>;
}
