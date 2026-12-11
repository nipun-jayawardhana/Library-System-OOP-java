import { api } from './api.js';

export function initializeAuth(onSignedIn) {
    const byId = id => document.getElementById(id);
    const screen = byId('auth-screen'), workspace = byId('library-workspace');
    const form = byId('auth-form'), email = byId('auth-email'), password = byId('auth-password');
    const confirm = byId('auth-confirm'), name = byId('auth-name');
    const submit = byId('auth-submit'), toggle = byId('auth-toggle'), message = byId('auth-message');
    const forgot = byId('auth-forgot'), resend = byId('auth-resend');
    let mode = 'login', linkToken = '', busy = false;

    function controls(disabled) {
        busy = disabled;
        for (const button of [submit, toggle, forgot, resend]) button.disabled = disabled;
    }

    function setMode(next) {
        mode = next;
        form.reset();
        message.textContent = '';
        const registering = mode === 'register', resetting = mode === 'reset';
        byId('auth-title').textContent = registering ? 'Create your account' : resetting ? 'Choose a new password' : mode === 'forgot' ? 'Reset your password' : 'Welcome back';
        byId('auth-description').textContent = registering
            ? 'Choose student or staff registration. Staff requests need administrator approval. Verify your email before signing in.'
            : resetting ? 'Use at least 8 characters. This link can be used once.'
            : mode === 'forgot' ? 'We will send a one-time password reset link.' : 'Sign in to open your library workspace.';
        byId('auth-name-group').hidden = !registering;
        byId('auth-type-group').hidden = !registering;
        name.required = registering;
        byId('auth-email-group').hidden = resetting;
        email.required = !resetting;
        byId('auth-password-group').hidden = mode === 'forgot';
        password.required = mode !== 'forgot';
        byId('auth-confirm-group').hidden = !(registering || resetting);
        confirm.required = registering || resetting;
        password.autocomplete = registering || resetting ? 'new-password' : 'current-password';
        submit.textContent = registering ? 'Create account' : resetting ? 'Save new password' : mode === 'forgot' ? 'Send reset link' : 'Sign in';
        toggle.textContent = mode === 'login' ? 'New here? Create an account' : 'Back to sign in';
        forgot.hidden = mode !== 'login';
        resend.hidden = mode !== 'login';
    }

    async function signedIn(user) {
        await onSignedIn(user);
        form.reset();
        screen.hidden = true;
        workspace.hidden = false;
    }

    toggle.addEventListener('click', () => setMode(mode === 'login' ? 'register' : 'login'));
    forgot.addEventListener('click', () => setMode('forgot'));
    resend.addEventListener('click', async () => {
        if (!email.reportValidity() || busy) return;
        controls(true);
        try { message.textContent = await api('request-verification', { email: email.value.trim() }); }
        catch (error) { message.textContent = error.message; }
        finally { controls(false); }
    });

    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (busy) return;
        if ((mode === 'register' || mode === 'reset') && password.value !== confirm.value) {
            message.textContent = 'Passwords do not match.'; confirm.focus(); return;
        }
        controls(true); message.textContent = 'Please wait…';
        try {
            const result = await api(mode === 'reset' ? 'reset-password' : mode, {
                email: email.value.trim(), name: name.value.trim(), password: password.value, token: linkToken,
                memberType: byId('auth-member-type').value
            });
            if (mode === 'login') { await signedIn(result); message.textContent = ''; }
            else { setMode('login'); message.textContent = result; }
        } catch (error) { message.textContent = error.message; }
        finally { controls(false); }
    });

    byId('auth-logout').addEventListener('click', async () => {
        const button = byId('auth-logout'); button.disabled = true;
        try { await api('logout', {}); window.location.reload(); }
        catch { button.textContent = 'Sign out failed — retry'; button.disabled = false; }
    });
    window.addEventListener('session-expired', () => {
        document.querySelectorAll('.modal-overlay.active').forEach(modal => modal.classList.remove('active'));
        workspace.hidden = true; screen.hidden = false; setMode('login');
        message.textContent = 'Your session ended. Please sign in again.';
    });

    async function start() {
        controls(true);
        const params = new URLSearchParams(window.location.hash.slice(1));
        const verification = params.get('verify'), reset = params.get('reset');
        if (verification || reset) {
            // Remove sensitive tokens from the URL immediately.
            window.history.replaceState(null, '', window.location.pathname + window.location.search);
            if (reset) { linkToken = reset; setMode('reset'); controls(false); return; }
            try { message.textContent = await api('verify', { token: verification }); }
            catch (error) { message.textContent = error.message; }
            controls(false); return;
        }
        try { await signedIn(await api('session')); }
        catch (error) { message.textContent = error.message === 'Please sign in.' ? '' : error.message; }
        finally { controls(false); }
    }
    start();
}
