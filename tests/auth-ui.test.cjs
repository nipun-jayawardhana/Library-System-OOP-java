const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ids = [...fs.readFileSync('frontend/index.html', 'utf8').matchAll(/id="([^"]+)"/g)].map(match => match[1]);
const elements = new Map(ids.map(id => [id, {
    hidden: false, value: '', listeners: {},
    addEventListener(event, callback) { this.listeners[event] = callback; },
    reportValidity() { return true; }, focus() {}
}]));
const get = id => { assert.ok(elements.has(id), `Missing HTML element ${id}`); return elements.get(id); };
get('auth-form').reset = () => {
    for (const id of ['auth-email', 'auth-name', 'auth-password', 'auth-confirm']) get(id).value = '';
};
let signedIn = 0, failWorkspace = false;
const calls = [];
const context = vm.createContext({
    document: { getElementById: get }, URLSearchParams,
    window: { location: { hash: '' }, addEventListener() {} },
    api: async (route, fields) => {
        calls.push({ route, fields });
        if (route === 'session') throw new Error('Please sign in.');
        if (route === 'login') return { email: fields.email };
        if (route === 'register') return { email: fields.email };
        throw new Error(`Unexpected route ${route}`);
    },
    onSignedIn: async () => { if (failWorkspace) throw new Error('Library connection failed'); signedIn++; }
});
const source = fs.readFileSync('frontend/auth.js', 'utf8').replace(/^import .*;\r?\n/gm, '').replace('export function', 'function');
vm.runInContext(source + '\ninitializeAuth(onSignedIn);', context);
(async () => {
    await new Promise(resolve => setImmediate(resolve));
    get('auth-toggle').listeners.click();
    get('auth-email').value = 'reader@example.com'; get('auth-name').value = 'Reader';
    get('auth-password').value = get('auth-confirm').value = 'password-123';
    get('auth-member-type').value = 'student';
    await get('auth-form').listeners.submit({ preventDefault() {} });
    assert.equal(signedIn, 1, 'registration signs in immediately without verification');
    assert.equal(get('auth-password').value, '', 'password is cleared after registration');
    assert.ok(!calls.some(call => call.route.includes('verif')));
    get('auth-toggle').listeners.click();
    get('auth-email').value = 'reader@example.com';
    get('auth-password').value = 'password-123';
    await get('auth-form').listeners.submit({ preventDefault() {} });
    assert.equal(signedIn, 2, 'existing accounts sign in using email and password');
    assert.equal(get('auth-screen').hidden, true);
    get('auth-toggle').listeners.click();
    get('auth-email').value = 'new-reader@example.com'; get('auth-name').value = 'Reader';
    get('auth-password').value = get('auth-confirm').value = 'password-123';
    failWorkspace = true;
    await get('auth-form').listeners.submit({ preventDefault() {} });
    assert.match(get('auth-message').textContent, /account was created/);
    assert.equal(get('auth-email').value, 'new-reader@example.com');
    assert.equal(get('auth-submit').textContent, 'Sign in');
    failWorkspace = false;
    get('auth-password').value = 'password-123';
    await get('auth-form').listeners.submit({ preventDefault() {} });
    assert.equal(calls.at(-1).route, 'login', 'retry uses login instead of trying to recreate the saved account');
    console.log('PASS: registration signs in immediately and existing accounts log in without verification.');
})().catch(error => { console.error(error); process.exitCode = 1; });
