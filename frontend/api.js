export async function api(route, fields) {
    let response;
    try {
        response = await fetch(`/api/${route}`, {
            method: fields === undefined ? 'GET' : 'POST',
            credentials: 'same-origin',
            signal: AbortSignal.timeout(15000),
            ...(fields === undefined ? {} : { body: new URLSearchParams(fields) })
        });
    } catch { throw new Error('Cannot reach the account service. Start the Java backend on port 8080, restart the frontend, and try again.'); }
    const body = await response.text();
    if (!response.ok) {
        if (response.status === 401 && route !== 'login' && route !== 'session') {
            window.dispatchEvent(new Event('session-expired'));
        }
        throw new Error(body || (response.status >= 500
            ? 'The backend is unavailable. Start the Java backend on port 8080 and try again.'
            : 'The request failed. Please try again.'));
    }
    return response.headers.get('content-type')?.includes('application/json') ? JSON.parse(body) : body;
}

export function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, character => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[character]);
}
