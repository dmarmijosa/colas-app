const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const connect = require('socket.io-client');

const root = path.resolve(__dirname, '..');

function waitForEvent(socket, event) {
    return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => {
            socket.off(event, listener);
            reject(new Error(`Timeout: ${event}`));
        }, 3000);
        function listener(value) {
            clearTimeout(timeout);
            resolve(value);
        }
        socket.once(event, listener);
    });
}

function emitWithAck(socket, event, payload) {
    return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => reject(new Error(`Timeout: ${event}`)), 3000);
        socket.emit(event, payload, response => {
            clearTimeout(timeout);
            resolve(response);
        });
    });
}

test('el servidor conserva la cola frente a peticiones inválidas', { timeout: 15000 }, async (context) => {
    const fixture = await fs.mkdtemp(path.join(os.tmpdir(), 'colas-test-'));
    const clients = [];
    let server;
    context.after(async () => {
        clients.forEach(socket => socket.close());
        if (server && server.exitCode === null && server.signalCode === null) {
            const exited = new Promise(resolve => server.once('exit', resolve));
            server.kill();
            await exited;
        }
        await fs.rm(fixture, { recursive: true, force: true });
    });

    await fs.cp(path.join(root, 'server'), path.join(fixture, 'server'), { recursive: true });
    await fs.symlink(path.join(root, 'node_modules'), path.join(fixture, 'node_modules'), 'junction');
    await fs.writeFile(path.join(fixture, 'server/data/data.json'), JSON.stringify({
        ultimo: 0, hoy: new Date().getDate(), tickets: [], ultimos4: []
    }));
    server = spawn(process.execPath, ['server/server.js'], {
        cwd: fixture, env: { PORT: '0' }, stdio: ['ignore', 'pipe', 'pipe']
    });

    const port = await new Promise((resolve, reject) => {
        let output = '';
        const timeout = setTimeout(() => reject(new Error('El servidor no inició')), 5000);
        server.stdout.on('data', chunk => {
            output += chunk;
            const match = output.match(/Servidor corriendo en puerto (\d+)/);
            if (match) {
                clearTimeout(timeout);
                resolve(Number(match[1]));
            }
        });
        server.once('error', error => { clearTimeout(timeout); reject(error); });
        server.once('exit', code => { clearTimeout(timeout); reject(new Error(`Servidor terminó: ${code}`)); });
    });

    assert.equal((await fetch(`http://127.0.0.1:${port}/socket.io/socket.io.js`)).status, 200);
    async function openClient() {
        const socket = connect(`http://127.0.0.1:${port}`, {
            forceNew: true, reconnection: false, transports: ['websocket']
        });
        clients.push(socket);
        return { socket, state: await waitForEvent(socket, 'estadoActual') };
    }

    const { socket: desk, state } = await openClient();
    const { socket: display } = await openClient();
    assert.equal(state.actual, 'Ticket 0');
    let broadcasts = 0;
    display.on('ultimos4', () => { broadcasts += 1; });

    desk.emit('siguienteTicket', null);
    assert.equal(await emitWithAck(desk, 'siguienteTicket', null), 'Ticket 1');
    desk.emit('atenderTicket', { escritorio: '2' });
    for (const payload of [null, {}, { escritorio: ' ' }, { escritorio: 0 }, { escritorio: {} }, { escritorio: '2.5' }]) {
        assert.equal((await emitWithAck(desk, 'atenderTicket', payload)).err, true);
    }
    const broadcast = waitForEvent(display, 'ultimos4');
    assert.deepEqual(await emitWithAck(desk, 'atenderTicket', { escritorio: '2' }), { numero: 1, escritorio: '2' });
    assert.deepEqual((await broadcast).ultimos4, [{ numero: 1, escritorio: '2' }]);
    assert.equal(await emitWithAck(desk, 'atenderTicket', { escritorio: '2' }), 'No hay tickets');
    assert.equal((await openClient()).state.actual, 'Ticket 1');
    assert.equal(broadcasts, 1);
    const persisted = JSON.parse(await fs.readFile(path.join(fixture, 'server/data/data.json'), 'utf8'));
    assert.equal(persisted.ultimo, 1);
    assert.deepEqual(persisted.tickets, []);
});
