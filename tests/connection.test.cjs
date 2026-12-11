const { spawn, spawnSync } = require('node:child_process');
const { mkdtempSync, readdirSync, readFileSync, rmSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join, resolve } = require('node:path');
const assert = require('node:assert/strict');
const directory = mkdtempSync(join(tmpdir(), 'library-connection-'));
const children = [];

function launch(command, args, options, pattern) {
    const child = spawn(command, args, options);
    children.push(child);
    return new Promise((resolve, reject) => {
        let output = '';
        const timer = setTimeout(() => reject(new Error('Server startup timed out: ' + output)), 15000);
        function observe(chunk) {
            output += chunk.toString().replace(/\x1b\[[0-9;]*m/g, '');
            const match = output.match(pattern);
            if (match) { clearTimeout(timer); resolve(match[1]); }
        }
        child.stdout.on('data', observe); child.stderr.on('data', observe);
        child.once('error', error => { clearTimeout(timer); reject(error); });
        child.once('exit', code => { clearTimeout(timer); reject(new Error('Server exited ' + code + ': ' + output)); });
    });
}

(async () => {
    try {
        const sources = readdirSync('com/library').filter(file => file.endsWith('.java')).map(file => resolve('com/library', file));
        const compiled = spawnSync('javac', ['-d', directory, ...sources], { encoding: 'utf8' });
        assert.equal(compiled.status, 0, compiled.stderr);
        const backendPort = await launch('java', ['-cp', directory, 'com.library.AuthServer', '0', join(directory, 'accounts.properties')], {
            env: { ...process.env, APP_ORIGIN: 'http://localhost:3000', SMTP_HOST: '' }
        }, /Account backend running at http:\/\/localhost:(\d+)/);
        const frontendPort = await launch(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '0'], {
            cwd: resolve('frontend'), env: { ...process.env, LIBRARY_API_TARGET: `http://127.0.0.1:${backendPort}` }
        }, /Local:\s+http:\/\/127\.0\.0\.1:(\d+)/);
        const base = `http://127.0.0.1:${frontendPort}`;
        const request = (route, data, cookie) => fetch(base + route, {
            method: data ? 'POST' : 'GET', signal: AbortSignal.timeout(10000),
            headers: { Origin: 'http://localhost:3000', ...(cookie ? { Cookie: cookie } : {}) },
            body: data ? new URLSearchParams(data) : undefined
        });
        const page = await request('/');
        assert.equal(page.status, 200); assert.match(await page.text(), /auth-form/);
        // HTML can load while a proxy accidentally intercepts an imported module.
        for (const path of ['/app.js', '/auth.js', '/api.js', '/registration.js']) {
            const module = await request(path);
            assert.equal(module.status, 200, `${path} must be served by Vite, not Java`);
            assert.match(module.headers.get('content-type'), /javascript/);
            assert.ok(!(await module.text()).includes('No context found for request'));
        }
        const session = await request('/api/session');
        assert.equal(session.status, 401); assert.equal(await session.text(), 'Please sign in.');
        const details = { email: 'connection-test@example.com', name: 'Connection Test', password: 'test-password-123', memberType: 'student' };
        const registration = await request('/api/register', details);
        assert.equal(registration.status, 200, await registration.text());
        const mail = readdirSync(join(directory, 'outbox')).map(file => readFileSync(join(directory, 'outbox', file), 'utf8')).join('\n');
        const token = mail.match(/#verify=([A-Za-z0-9_-]+)/)[1];
        assert.equal((await request('/api/verify', { token })).status, 200);
        const login = await request('/api/login', details);
        assert.equal(login.status, 200, await login.text());
        const cookie = login.headers.get('set-cookie').split(';')[0];
        const library = await request('/api/library', undefined, cookie);
        assert.equal(library.status, 200);
        const state = await library.json();
        assert.equal(state.user.email, details.email); assert.equal(state.members.length, 1);
        assert.ok(state.items.length > 0);
        assert.equal((await request('/api/logout', {}, cookie)).status, 200);
        assert.equal((await request('/api/session', undefined, cookie)).status, 401);
        console.log('PASS: frontend HTML and all JavaScript modules; Vite /api/ proxy → Java; registration, email verification, login cookies, authenticated library data and logout.');
    } finally {
        await Promise.all(children.map(child => child.exitCode === null ? new Promise(resolve => { child.once('exit', resolve); child.kill(); }) : Promise.resolve()));
        rmSync(directory, { recursive: true, force: true });
    }
})().catch(error => { console.error(error); process.exitCode = 1; });
